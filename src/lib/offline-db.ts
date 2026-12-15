import Dexie, { type Table } from 'dexie'
import type { BrewServing } from '@/lib/schemas/serving'
import type { Method, RecipeVersion } from '@/lib/schemas/recipe-seed'
import type { BagRecord, CoffeeRecord, StockAdjustmentRecord } from '@/lib/schemas/coffee'
import { LEGACY_RECIPE_IDS, LEGACY_SEED_IDS, SEED, SEED_LOAD_VERSION, USER_GEAR_DEFAULTS, seedRecipes } from '@/lib/recipes'
import { migrateSetupValue, varietyIdFromText } from '@/lib/schemas/coffee'
import { normalizeGrinder } from '@/features/recipes/grinders'
import type { RecipeOrigin } from '@/lib/schemas/recipe-seed'
import type { BrewP17Fields } from '@/lib/schemas/brew-p17'
import type { BrewReview } from './schemas/brew-review'
import { migrateLegacySymptoms } from '@/features/evaluation/review-flow'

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
  // P-17 (D-30…D-37): café declarado, configuración, perfil, reglas, sello y cata por momento.
  // null en brews de antes de P-17 y en recetas de autor preparadas tal cual.
  coffeeInput?: BrewP17Fields['coffeeInput']
  configId?: string | null
  profile?: BrewP17Fields['profile']
  rules?: BrewP17Fields['rules']
  confidence?: BrewP17Fields['confidence']
  tasting?: BrewP17Fields['tasting']
  /** P-18: evaluación de la taza (perfil, calidad, etapa, snapshot). Solo local por ahora (P-95). */
  review?: BrewReview | null
  /** P-18: chips de product §10.1 sin equivalente en el vocabulario único (texto, D-44) */
  legacySymptoms?: string[]
  /** P-19 bloque C: lo que midió la báscula (solo local, D-59: no sube a Supabase) */
  scale?: BrewScaleRecord | null
  /** P-19: de dónde salió el tiempo total. Solo local hasta que George decida (P-119 del prompt) */
  totalTimeSource?: 'bascula' | 'manual'
}

/** P-19 §4.2: báscula durante el brew. `trace` a 5 Hz con downsample() (~15 KB por brew de 4 min). */
export interface BrewScaleRecord {
  model: 'themis_mini' | 'themis_ultra'
  deviceName: string | null
  firmware: string | null
  /** 0–1: fracción del brew con lecturas */
  coverage: number
  disconnects: number
  /** [ms desde t0, g] */
  trace: Array<[number, number]>
  pours: Array<{ stepId: string; targetG: number; finalG: number; deltaG: number; withinTol: boolean }>
  /** Segundos desde t0 (D-55) */
  dripperRemovedAtS: number | null
  /** Peso máximo antes del retiro */
  maxWaterG: number | null
  /** Cómo quedó la tara al empezar: la báscula se puso en cero, o Bloom restó el peso */
  tare: 'bascula' | 'software' | null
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
    // v4 (P-17, bloque A): BrewSession con café declarado, configuración, perfil, reglas, sello y cata;
    // cafés con tuestes/procesos del motor v2 y variedad aparte; molino K-Ultra. No borra datos.
    this.version(4)
      .stores({ brewSessions: 'id, versionId, finishedAtEpochMs, syncState, coffeeId, bagId, configId' })
      .upgrade(async (tx) => migrateToV4(tx))
    // v5 (P-18): evaluación de la taza (review) y chips viejos pasados al vocabulario único.
    // Índice en la etapa para encontrar la cata pendiente sin recorrer todos los brews.
    this.version(5)
      .stores({ brewSessions: 'id, versionId, finishedAtEpochMs, syncState, coffeeId, bagId, configId, review.stage' })
      .upgrade(async (tx) => migrateToV5(tx))
    // v6 (P-19 bloque C): BrewSession gana `scale` y `totalTimeSource`, opcionales. Sin índices nuevos y
    // sin tocar los brews viejos: la versión queda declarada para que el esquema avance en orden.
    this.version(6).stores({})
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

/** Campos P-17 de una BrewSession: los brews de antes quedan en null (no se inventa nada). */
const P17_BREW_FIELDS = ['coffeeInput', 'configId', 'profile', 'rules', 'confidence', 'tasting'] as const

/**
 * Migración v3 → v4 (P-17, choques 4 y 6 decididos por George el 12 dic). No borra ninguna fila:
 * - brewSessions: los 6 campos P-17 en null (y waterBlendId en null si faltaba).
 * - coffees: proceso "otro" → null ("Sin registro"); `varietyId` desde el texto libre solo si nombra una
 *   variedad sin ambigüedad (si no, null). El texto libre se queda como nota.
 * - Setup y Mi equipo: el molino pasa a 1Zpresso K-Ultra con el cero de fábrica (D-39).
 * Lo que cambia en cafés y Setup se marca para subir a la nube (cola del sync).
 */
export async function migrateToV4(tx: import('dexie').Transaction): Promise<void> {
  await tx.table<BrewSessionRecord, string>('brewSessions').toCollection().modify((b) => {
    for (const f of P17_BREW_FIELDS) if (b[f] === undefined) b[f] = null
    if (b.waterBlendId === undefined) b.waterBlendId = null
  })
  const changed: string[] = []
  await tx.table<Omit<CoffeeRecord, 'process'> & { process: string | null }, string>('coffees').toCollection().modify((c) => {
    let touched = false
    if (c.process === 'otro') {
      c.process = null
      touched = true
    }
    if (c.varietyId === undefined) {
      c.varietyId = varietyIdFromText(c.variety)
      touched = true
    }
    if (touched) changed.push(c.id)
  })
  const meta = tx.table<{ key: string; value: unknown }, string>('meta')
  const setup = await meta.get('setup')
  if (setup) await meta.put({ key: 'setup', value: migrateSetupValue(setup.value, normalizeGrinder) })
  const gear = await meta.get('userGear')
  if (gear?.value && typeof gear.value === 'object') await meta.put({ key: 'userGear', value: { ...gear.value, grinder: USER_GEAR_DEFAULTS.grinder } })
  const ops = [...changed.map((id) => ({ table: 'coffees', id })), ...(setup ? [{ table: 'profiles', id: 'me' }] : [])]
  if (ops.length) await tx.table('syncQueue').bulkAdd(ops.map((op) => ({ op, createdAtEpochMs: Date.now(), attempts: 0 })))
}

/**
 * Migración v4 → v5 (P-18 §6, no borra datos): los chips de product §10.1 de cada brew pasan al
 * vocabulario único con LEGACY_SYMPTOM_MAP; lo que no tiene equivalente va a legacySymptoms como texto.
 * `symptoms` no se toca: es la entrada del motor de ajuste (R1–R8) y debe seguir igual.
 * Los mapeados se anotan en el momento "caliente": la evaluación de antes era una sola, al terminar (P-96).
 */
export async function migrateToV5(tx: import('dexie').Transaction): Promise<void> {
  await tx.table<BrewSessionRecord, string>('brewSessions').toCollection().modify((b) => {
    if (b.review === undefined) b.review = null
    const { mapped, legacy } = migrateLegacySymptoms(b.symptoms ?? [])
    if (legacy.length) b.legacySymptoms = legacy
    if (mapped.length && !b.tasting) b.tasting = { caliente: { symptoms: mapped, tempC: null, tempEstimated: true } }
  })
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
    await db.meta.put({ key: 'schemaVersion', value: 4 })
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
