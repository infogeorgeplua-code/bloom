import Dexie, { type Table } from 'dexie'
import type { BrewServing } from '@/lib/schemas/serving'
import type { Method, RecipeVersion } from '@/lib/schemas/recipe-seed'
import type { BagRecord, CoffeeRecord, StockAdjustmentRecord } from '@/lib/schemas/coffee'
import { LEGACY_RECIPE_IDS, LEGACY_SEED_IDS, SEED, SEED_LOAD_VERSION, seedRecipes } from '@/lib/recipes'
import type { RecipeOrigin } from '@/lib/schemas/recipe-seed'

/** Brew en curso (SDD §3.4). Solo anclas: el tiempo se deriva, nunca se acumula. */
export interface ActiveBrewRecord {
  id: 'current'
  schemaVersion: 1
  versionId: string
  status: 'prep' | 'countdown' | 'running' | 'paused' | 'post'
  prepIndex: number
  /** P-16: paso post actual y el tiempo del brew fijado al terminar los pasos con tiempo */
  postIndex?: number
  finishedElapsedMs?: number | null
  countdownStartedAtEpochMs: number | null
  t0EpochMs: number | null
  pausedAtEpochMs: number | null
  totalPausedMs: number
  warnedStepIds: string[]
  /** Latido: se reescribe cada 1 s (D-08) */
  updatedAtEpochMs: number
}

/** Brew terminado (SDD §3.2). Se guarda al tocar "Terminar brew"; la calificación llega en la fase 4. */
export interface BrewSessionRecord {
  id: string
  versionId: string
  method: Method
  coffeeId: string | null
  bagId: string | null
  startedAtEpochMs: number
  finishedAtEpochMs: number
  gramsUsed: number
  durationS: number
  outcome: 'completed' | 'abandoned'
  rating: 1 | 2 | 3 | 4 | 5 | null
  symptoms: string[]
  notes: string | null
  syncState: 'local' | 'synced'
  /** Mezcla de agua usada (spec P-15 §7); null si la receta no tiene mezclas */
  waterBlendId?: string | null
  /** Lo servido en "Sirve en 3 tiempos" (P-15b); null si no se sirvió con la app */
  serving?: BrewServing | null
}

/** Fuentes y mezclas de agua (spec P-15 §4): id con prefijo 'src:' o 'blend:' */
export interface WaterRecord {
  id: string
  kind: 'source' | 'blend'
  value: unknown
}

export interface SyncOpRecord {
  seq?: number
  op: unknown
  createdAtEpochMs: number
  attempts: number
}

export type RecipeVersionRecord = RecipeVersion & { createdAtEpochMs: number }

export class BloomDB extends Dexie {
  recipes!: Table<RecipeVersionRecord, string>
  activeBrew!: Table<ActiveBrewRecord, string>
  brewSessions!: Table<BrewSessionRecord, string>
  syncQueue!: Table<SyncOpRecord, number>
  meta!: Table<{ key: string; value: unknown }, string>
  coffees!: Table<CoffeeRecord, string>
  bags!: Table<BagRecord, string>
  stockAdjustments!: Table<StockAdjustmentRecord, string>
  water!: Table<WaterRecord, string>

  constructor(name = 'bloom') {
    super(name)
    this.version(1).stores({
      recipes: 'id, recipeId, method, source',
      activeBrew: 'id',
      brewSessions: 'id, versionId, finishedAtEpochMs, syncState',
      syncQueue: '++seq, createdAtEpochMs',
      meta: 'key',
    })
    // v2 (fase 3, P-25): cafés, bolsas y ajustes de stock locales. Solo agrega stores e índices:
    // las filas de v1 (recetas, brews, brew en curso) se conservan tal cual.
    this.version(2).stores({
      recipes: 'id, recipeId, method, source, coffeeId',
      brewSessions: 'id, versionId, finishedAtEpochMs, syncState, coffeeId, bagId',
      coffees: 'id, createdAtEpochMs',
      bags: 'id, coffeeId, status',
      stockAdjustments: 'id, bagId',
    })
    // v3 (spec P-15 §7; choque C: la v2 de la spec ya existía): agua, índice de origen y ids del
    // seed v2. `retired` no se indexa: IndexedDB no acepta booleanos como clave (se filtra en memoria).
    this.version(3)
      .stores({ recipes: 'id, recipeId, method, source, coffeeId, origin', water: 'id' })
      .upgrade(async (tx) => migrateToV3(tx))
  }
}

const ORIGIN_BY_SOURCE: Record<'seed' | 'engine' | 'user', RecipeOrigin> = { seed: 'sistema', engine: 'motor', user: 'experimento' }
const mapId = (id: string | null | undefined) => (id ? (LEGACY_SEED_IDS[id] ?? id) : (id ?? null))
const mapRecipeId = (id: string) => LEGACY_RECIPE_IDS[id] ?? id

/**
 * Migración v2 → v3 (no borra datos): `source → origin`, `retired = false` y los ids del seed v1
 * pasan a los del seed v2 en recetas, versiones derivadas, brews, el brew en curso y la cola del
 * sync (choque E; en Supabase lo hace la migración SQL 2 en la misma operación).
 */
export async function migrateToV3(tx: import('dexie').Transaction): Promise<void> {
  const recipes = tx.table<RecipeVersionRecord, string>('recipes')
  for (const r of await recipes.toArray()) {
    const id = mapId(r.id) as string
    const next: RecipeVersionRecord = {
      ...r,
      id,
      recipeId: mapRecipeId(r.recipeId),
      parentVersionId: mapId(r.parentVersionId),
      origin: r.origin ?? ORIGIN_BY_SOURCE[r.source],
      retired: r.retired ?? false,
    }
    if (id !== r.id) await recipes.delete(r.id)
    await recipes.put(next)
  }
  await tx.table<BrewSessionRecord, string>('brewSessions').toCollection().modify((b) => {
    b.versionId = mapId(b.versionId) as string
  })
  await tx.table<ActiveBrewRecord, string>('activeBrew').toCollection().modify((a) => {
    a.versionId = mapId(a.versionId) as string
  })
  await tx.table<SyncOpRecord, number>('syncQueue').toCollection().modify((e) => {
    const op = e.op as { table?: string; id?: string }
    if (op?.table === 'recipe_versions' && op.id) op.id = mapId(op.id) as string
  })
  const meta = tx.table<{ key: string; value: unknown }, string>('meta')
  if (!(await meta.get('defaultRecipeByMethod'))) await meta.put({ key: 'defaultRecipeByMethod', value: SEED.defaultRecipeByMethod })
  await meta.put({ key: 'schemaVersion', value: 3 })
}

let instance: BloomDB | null = null

/** Una sola conexión por pestaña; solo en el navegador. */
export function getDb(): BloomDB {
  instance ??= new BloomDB()
  return instance
}

/**
 * Carga idempotente del seed (SDD §3.2): si cambió la versión, reescribe las recetas seed
 * sin tocar recetas del motor o del usuario ni los brews.
 */
export async function ensureSeed(db: BloomDB, nowEpochMs: number): Promise<void> {
  const current = await db.meta.get('seedVersion')
  if (current?.value === SEED_LOAD_VERSION) return
  await db.transaction('rw', db.recipes, db.meta, db.water, async () => {
    // Fase 4: conserva lo que es tuyo de una receta base (bloqueo/revertida y fecha de alta)
    const existing = new Map((await db.recipes.bulkGet(seedRecipes().map((r) => r.id))).filter(Boolean).map((r) => [r!.id, r!]))
    await db.recipes.bulkPut(
      seedRecipes().map((r) => {
        const old = existing.get(r.id)
        return old
          ? { ...r, status: old.status, lockedAtEpochMs: old.lockedAtEpochMs ?? null, createdAtEpochMs: old.createdAtEpochMs }
          : { ...r, createdAtEpochMs: nowEpochMs }
      }),
    )
    // Agua del seed (spec P-15 §4): las mezclas propias (P-15c) no se pisan
    await db.water.bulkPut([
      ...SEED.waterSources.map((s) => ({ id: `src:${s.id}`, kind: 'source' as const, value: s })),
      ...SEED.waterBlends.map((b) => ({ id: `blend:${b.id}`, kind: 'blend' as const, value: b })),
    ])
    if (!(await db.meta.get('defaultRecipeByMethod'))) await db.meta.put({ key: 'defaultRecipeByMethod', value: SEED.defaultRecipeByMethod })
    await db.meta.put({ key: 'seedVersion', value: SEED_LOAD_VERSION })
    await db.meta.put({ key: 'schemaVersion', value: 3 })
  })
}

/** Preferencias del Brew Mode guardadas en `meta` */
export async function getHapticsEnabled(db: BloomDB): Promise<boolean> {
  const row = await db.meta.get('haptics')
  return row?.value !== false
}

export async function setHapticsEnabled(db: BloomDB, enabled: boolean): Promise<void> {
  await db.meta.put({ key: 'haptics', value: enabled })
}
