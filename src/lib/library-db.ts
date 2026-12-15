/**
 * Lectura y escritura de cafés, bolsas, ajustes, Setup y recetas del motor en IndexedDB
 * (fase 3, P-25). Lógica de negocio en features/*; aquí solo persistencia.
 */
import { summarize, type CoffeeSummary } from '@/features/inventory/library'
import { ENGINE_TRACEABILITY, recipeIdFor, type RecipeOutput } from '@/features/recipes/recipe-engine.legacy'
import { ENGINE_VERSION, OBJECTIVE_LABEL, type Objective } from '@/features/recipes/engine-tables.legacy'
import { bestStart } from '@/features/evaluation/brew-adjust'
import { evaluatedBrews } from './evaluation-db'
import { METHOD_LABEL } from '@/features/home/monthly-stats'
import { equipmentFor, SEED, seedRecipe, USER_GEAR_DEFAULTS } from '@/lib/recipes'
import { blendIdFor } from '@/features/brew-mode/water-view'
import { effectiveGear } from '@/features/setup/user-gear'
import type { RecipeLike, UserGear } from '@/lib/recipe-equipment'
import {
  CoffeeInput,
  EMPTY_SETUP,
  migrateSetupValue,
  SetupRecord,
  type BagRecord,
  type CoffeeRecord,
} from '@/lib/schemas/coffee'
import { UserGear as UserGearSchema, type Method, type RecipeVersion } from '@/lib/schemas/recipe-seed'
import type { BloomDB, BrewSessionRecord, RecipeVersionRecord } from './offline-db'

import { kUltraSetup, normalizeGrinder } from '@/features/recipes/grinders'
import { BrewKit as BrewKitSchema, normalizeBrewKit, type BrewKit } from '@/features/setup/brew-kit'

const uuid = () => crypto.randomUUID()

export async function getSetup(db: BloomDB): Promise<SetupRecord> {
  const row = await db.meta.get('setup')
  const parsed = SetupRecord.safeParse(migrateSetupValue(row?.value ?? EMPTY_SETUP, normalizeGrinder))
  return parsed.success ? parsed.data : { ...EMPTY_SETUP, grinder: kUltraSetup() }
}

export async function saveSetup(db: BloomDB, setup: SetupRecord): Promise<void> {
  await db.meta.put({ key: 'setup', value: SetupRecord.parse(setup) })
}

/**
 * Mi equipo (P-16). Sin guardar = el equipo de George del seed (`userGearDefaults`). Se guarda en
 * meta.userGear, solo en el teléfono (P-58). El termómetro sale de setup.thermometer (P-57).
 */
export async function getSavedUserGear(db: BloomDB): Promise<UserGear> {
  const parsed = UserGearSchema.safeParse((await db.meta.get('userGear'))?.value)
  if (!parsed.success) return USER_GEAR_DEFAULTS
  // P-17 (D-39): el molino es siempre el K-Ultra; un Mi equipo guardado con otro molino lo toma del seed
  return { ...(parsed.data as UserGear), grinder: USER_GEAR_DEFAULTS.grinder }
}

export async function getUserGear(db: BloomDB): Promise<UserGear> {
  const [gear, setup] = await Promise.all([getSavedUserGear(db), getSetup(db)])
  return effectiveGear(gear, setup.thermometer)
}

export async function saveUserGear(db: BloomDB, gear: UserGear): Promise<void> {
  await db.meta.put({ key: 'userGear', value: UserGearSchema.parse(gear) })
}

/** Mi equipo P-17: configuraciones que tienes y la Bookoo (meta.brewKit, local). */
export async function getBrewKit(db: BloomDB): Promise<BrewKit> {
  return normalizeBrewKit((await db.meta.get('brewKit'))?.value)
}

export async function saveBrewKit(db: BloomDB, kit: BrewKit): Promise<void> {
  await db.meta.put({ key: 'brewKit', value: BrewKitSchema.parse(kit) })
}

export async function loadSummaries(db: BloomDB, nowEpochMs: number): Promise<CoffeeSummary[]> {
  const [coffees, bags, sessions, adjustments] = await Promise.all([
    db.coffees.toArray(),
    db.bags.toArray(),
    db.brewSessions.toArray(),
    db.stockAdjustments.toArray(),
  ])
  return summarize(coffees, bags, sessions, adjustments, nowEpochMs)
}

export async function loadSummary(db: BloomDB, coffeeId: string, nowEpochMs: number): Promise<CoffeeSummary | null> {
  const coffee = await db.coffees.get(coffeeId)
  if (!coffee) return null
  const [bags, sessions, adjustments] = await Promise.all([
    db.bags.where('coffeeId').equals(coffeeId).toArray(),
    db.brewSessions.toArray(),
    db.stockAdjustments.toArray(),
  ])
  return summarize([coffee], bags, sessions, adjustments, nowEpochMs)[0] ?? null
}

/** "Tengo un café nuevo": crea el café y, si hay gramos, su bolsa 1 */
export async function createCoffee(db: BloomDB, input: CoffeeInput, bagG: number | null, nowEpochMs = Date.now()): Promise<string> {
  const data = CoffeeInput.parse(input)
  const id = uuid()
  await db.transaction('rw', db.coffees, db.bags, async () => {
    await db.coffees.add({ ...data, id, createdAtEpochMs: nowEpochMs, archived: false })
    if (bagG) await db.bags.add(newBagRecord(id, 1, bagG, nowEpochMs))
  })
  return id
}

export async function updateCoffee(db: BloomDB, id: string, input: CoffeeInput): Promise<void> {
  await db.coffees.update(id, CoffeeInput.parse(input))
}

function newBagRecord(coffeeId: string, number: number, initialG: number, nowEpochMs: number): BagRecord {
  return { id: uuid(), coffeeId, number, initialG, openedAtEpochMs: nowEpochMs, status: 'active', finishedAtEpochMs: null }
}

/** Bolsa nueva: la activa anterior (si queda) pasa a terminada */
export async function openBag(db: BloomDB, coffeeId: string, initialG: number, nowEpochMs: number): Promise<void> {
  await db.transaction('rw', db.bags, async () => {
    const bags = await db.bags.where('coffeeId').equals(coffeeId).toArray()
    for (const b of bags.filter((x) => x.status === 'active')) {
      await db.bags.update(b.id, { status: 'finished', finishedAtEpochMs: nowEpochMs })
    }
    await db.bags.add(newBagRecord(coffeeId, bags.length + 1, initialG, nowEpochMs))
  })
}

export async function finishBag(db: BloomDB, bagId: string, nowEpochMs: number): Promise<void> {
  await db.bags.update(bagId, { status: 'finished', finishedAtEpochMs: nowEpochMs })
}

/** "Ajustar gramos": guarda la diferencia como evento (el stock sigue siendo derivado) */
export async function adjustStockTo(db: BloomDB, bagId: string, currentG: number, targetG: number, nowEpochMs: number): Promise<void> {
  const deltaG = Math.round(targetG - currentG)
  if (!deltaG) return
  await db.stockAdjustments.add({ id: uuid(), bagId, deltaG, createdAtEpochMs: nowEpochMs, reason: 'manual' })
}

export async function archiveCoffee(db: BloomDB, id: string, archived: boolean): Promise<void> {
  await db.coffees.update(id, { archived })
}

/** Receta para Brew Mode: primero IndexedDB (motor), luego el seed */
export async function getRecipeVersion(db: BloomDB, id: string): Promise<RecipeVersion | null> {
  const row = await db.recipes.get(id)
  if (row) {
    const { createdAtEpochMs: _omit, ...rest } = row
    void _omit
    return rest
  }
  return seedRecipe(id) ?? null
}

/**
 * R1: si la receta café + método + objetivo ya existe, su mejor punto de partida (bestStart).
 * Una V1 de un motor anterior (P-14) que nunca se evaluó no cuenta: se regenera con P-14.1.
 */
export async function findActiveVersion(db: BloomDB, coffeeId: string | null, method: Method, objective: Objective): Promise<RecipeVersionRecord | null> {
  const rows = await db.recipes.where('recipeId').equals(recipeIdFor(coffeeId, method, objective)).toArray()
  const history = await evaluatedBrews(db, rows.map((r) => r.id))
  const evaluated = new Set(history.map((b) => b.versionId))
  const stale = (r: RecipeVersionRecord) =>
    r.source === 'engine' && !r.parentVersionId && (r.engineVersion ?? 'P-14') !== ENGINE_VERSION && !evaluated.has(r.id)
  return bestStart(rows.filter((r) => !stale(r)), history)
}

/** Guarda la V1 generada por el motor; devuelve su id para Brew Mode */
export async function saveEngineVersion(
  db: BloomDB,
  args: { coffee: CoffeeRecord | null; method: Method; objective: Objective; output: RecipeOutput; nowEpochMs?: number },
): Promise<string> {
  const { coffee, method, objective, output, nowEpochMs = Date.now() } = args
  const id = uuid()
  const name = `${coffee?.name ?? METHOD_LABEL[method]} · ${OBJECTIVE_LABEL[objective]}`
  const recipeId = recipeIdFor(coffee?.id ?? null, method, objective)
  // Si había una V1 vieja sin evaluar (P-14), la nueva toma el número siguiente
  const siblings = await db.recipes.where('recipeId').equals(recipeId).toArray()
  await db.recipes.add({
    id,
    recipeId,
    number: Math.max(0, ...siblings.map((r) => r.number)) + 1,
    parentVersionId: null,
    status: 'active',
    method,
    objective,
    coffeeId: coffee?.id ?? null,
    source: 'engine',
    seedVersion: null,
    name,
    params: output.params,
    traceability: ENGINE_TRACEABILITY,
    engineVersion: output.engineVersion,
    createdAtEpochMs: nowEpochMs,
  })
  return id
}

/**
 * Guarda el brew terminado vinculado al café de la receta y a su bolsa activa:
 * así el stock se descuenta solo (product §13).
 */
export async function saveBrewSession(db: BloomDB, session: BrewSessionRecord): Promise<void> {
  let { coffeeId, bagId } = session
  const recipe = (await db.recipes.get(session.versionId)) ?? seedRecipe(session.versionId) ?? null
  if (!coffeeId) coffeeId = recipe?.coffeeId ?? null
  // Mezcla de agua usada (spec P-15 §7): la "Mezcla de hoy" si la receta la acepta; si no, la predeterminada
  // (P-17 bloque C, D-37: toda receta con agua del hervidor guarda su mezcla; el espresso no)
  let waterBlendId = session.waterBlendId ?? null
  if (!waterBlendId && recipe && recipe.method !== 'espresso') {
    const { baseBlendId } = await getWaterSetup(db)
    waterBlendId = blendIdFor(recipe.params.waterBlendIds, SEED.waterBlends, baseBlendId)
  }
  if (coffeeId && !bagId) {
    const active = (await db.bags.where('coffeeId').equals(coffeeId).toArray())
      .filter((b) => b.status === 'active')
      .sort((a, b) => b.openedAtEpochMs - a.openedAtEpochMs)[0]
    bagId = active?.id ?? null
  }
  // P-17 bloque B: un brew de una receta del motor v2 (o de una versión ajustada de ella) guarda
  // con qué se calculó: café declarado, configuración, perfil, reglas y sello
  const motor = recipe?.params.motor
  const p17 = motor
    ? {
        coffeeInput: session.coffeeInput ?? motor.coffeeInput,
        configId: session.configId ?? motor.configId,
        profile: session.profile ?? motor.profile,
        rules: session.rules ?? motor.rules,
        confidence: session.confidence ?? motor.confidence,
      }
    : {}
  await db.brewSessions.put({ ...session, ...p17, coffeeId, bagId, waterBlendId })
}

/** Setup de agua (spec P-15 §7): la mezcla de hoy; P-15c agrega plan, termómetro y sifón */
export async function getWaterSetup(db: BloomDB): Promise<{ baseBlendId: string | null }> {
  const row = (await db.meta.get('waterSetup'))?.value as { baseBlendId?: unknown } | undefined
  return { baseBlendId: typeof row?.baseBlendId === 'string' ? row.baseBlendId : null }
}

export async function saveBaseBlend(db: BloomDB, baseBlendId: string): Promise<void> {
  const row = ((await db.meta.get('waterSetup'))?.value ?? {}) as Record<string, unknown>
  await db.meta.put({ key: 'waterSetup', value: { ...row, baseBlendId } })
}

// ── Recomendado y R0 (spec P-15 §2.2, D-18, D-19) ───────────────────────

/**
 * R0 paso 1: ¿este café ya tiene historial con este método? → la mejor versión (R1) de la receta
 * que preparaste más recientemente. null si no hay brews evaluados de ese café con ese método.
 */
export async function coffeeHistoryVersion(db: BloomDB, coffeeId: string, method: Method): Promise<RecipeVersionRecord | null> {
  const rows = (await db.recipes.where('coffeeId').equals(coffeeId).toArray()).filter((r) => r.method === method)
  const history = await evaluatedBrews(db, rows.map((r) => r.id))
  const last = history.at(-1)
  if (!last) return null
  const recipeId = rows.find((r) => r.id === last.versionId)?.recipeId
  return bestStart(rows.filter((r) => r.recipeId === recipeId), history)
}

/**
 * Preparar una receta del seed (Recomendado u otra) con un café: se usa una copia de ese café,
 * hija de la plantilla y con los mismos parámetros (choque J). Así el stock descuenta y el
 * aprendizaje (fase 4) ajusta la versión del café, nunca la plantilla (D-18). Si la copia ya
 * existe, R1 elige su mejor versión.
 */
export async function templateVersionForCoffee(
  db: BloomDB,
  coffee: CoffeeRecord,
  template: RecipeVersion,
  nowEpochMs = Date.now(),
): Promise<string> {
  const recipeId = `${coffee.id}:${template.method}:${template.recipeId}`
  const rows = await db.recipes.where('recipeId').equals(recipeId).toArray()
  const best = bestStart(rows, await evaluatedBrews(db, rows.map((r) => r.id)))
  if (best) return best.id
  const id = uuid()
  await db.recipes.add({
    ...template,
    id,
    recipeId,
    number: 1,
    parentVersionId: template.id,
    status: 'active',
    coffeeId: coffee.id,
    source: 'engine',
    seedVersion: null,
    name: `${template.name} · ${coffee.name}`,
    retired: false,
    lockedAtEpochMs: null,
    adjustMeta: null,
    createdAtEpochMs: nowEpochMs,
  })
  return id
}

/**
 * Implementos y café del autor de una versión (P-16, P-54): carga de Dexie la cadena de
 * `parentVersionId` y la resuelve con equipmentFor(). Offline: solo IndexedDB y el seed.
 */
export async function gearRecipeFor(db: BloomDB, version: RecipeVersion): Promise<RecipeLike | null> {
  const chain = new Map<string, RecipeVersion>()
  let id = version.parentVersionId
  while (id && !chain.has(id) && chain.size < 50) {
    const v = await db.recipes.get(id)
    if (!v) break
    chain.set(id, v)
    id = v.parentVersionId
  }
  return equipmentFor(version, (x) => chain.get(x))
}
