/**
 * P-17 bloque B: persistencia de las recetas del motor v2 en IndexedDB (offline).
 * R0 (§6.4): versión bloqueada o mejor calificada de café + configuración + perfil; si no, el motor.
 * Lógica de negocio en features/make-coffee; aquí solo lectura y escritura.
 */
import { bestStart } from '@/features/evaluation/brew-adjust'
import { ENGINE_V2, motorParams, methodOfConfig, MOTOR_TRACEABILITY, motorRecipeId } from '@/features/make-coffee/motor-recipe'
import type { CoffeeInput, EngineOutput, Profile } from '@/lib/recipe-engine'
import type { MotorMeta } from '@/lib/schemas/recipe-seed'
import { evaluatedBrews } from './evaluation-db'
import type { BloomDB, BrewSessionRecord, RecipeVersionRecord } from './offline-db'

const uuid = () => crypto.randomUUID()

/** Clave del café en la receta: el id del stock; un café sin registrar no comparte historial */
const coffeeKey = (coffeeId: string | null) => coffeeId ?? `libre-${uuid()}`

/**
 * R0 paso 1: tu versión de este café con esta configuración y este perfil, solo si ya la evaluaste
 * o la bloqueaste. Una V1 sin evaluar no cuenta: el motor la recalcula con los datos de hoy.
 */
export async function motorStart(db: BloomDB, coffeeId: string | null, configId: string, profile: Profile): Promise<RecipeVersionRecord | null> {
  if (!coffeeId) return null
  const rows = await db.recipes.where('recipeId').equals(motorRecipeId(coffeeId, configId, profile)).toArray()
  const history = await evaluatedBrews(db, rows.map((r) => r.id))
  if (!history.length && !rows.some((r) => r.status === 'locked')) return null
  return bestStart(rows, history)
}

/** Guarda la receta calculada como versión nueva (V1 o la siguiente de su receta) y devuelve su id */
export async function saveMotorVersion(
  db: BloomDB,
  args: { coffeeId: string | null; coffeeInput: CoffeeInput; profile: Profile; output: EngineOutput; nowEpochMs?: number },
): Promise<string> {
  const { coffeeId, coffeeInput, profile, output, nowEpochMs = Date.now() } = args
  const method = methodOfConfig(output.configId)
  if (!method) throw new Error(`Configuración sin método: ${output.configId}`)
  const recipeId = motorRecipeId(coffeeKey(coffeeId), output.configId, profile)
  const siblings = coffeeId ? await db.recipes.where('recipeId').equals(recipeId).toArray() : []
  const meta: MotorMeta = { coffeeInput, configId: output.configId, profile, rules: output.rules, confidence: output.confidence }
  const id = uuid()
  await db.recipes.add({
    id,
    recipeId,
    number: Math.max(0, ...siblings.map((r) => r.number)) + 1,
    parentVersionId: null,
    status: 'active',
    method,
    origin: 'motor',
    objective: profile,
    coffeeId,
    source: 'engine',
    seedVersion: null,
    name: output.title,
    params: motorParams(output, meta),
    traceability: MOTOR_TRACEABILITY,
    engineVersion: ENGINE_V2,
    createdAtEpochMs: nowEpochMs,
  })
  return id
}

/** Configuraciones con una versión bloqueada de este café (recommendConfigs: `starred`) */
export async function starredConfigs(db: BloomDB, coffeeId: string | null): Promise<string[]> {
  if (!coffeeId) return []
  const rows = await db.recipes.where('coffeeId').equals(coffeeId).toArray()
  return [...new Set(rows.filter((r) => r.status === 'locked' && r.params.motor).map((r) => r.params.motor!.configId))]
}

/** La última taza terminada que se hizo con el motor v2 ("Lo de siempre" y `lastUsed`) */
export async function lastMotorBrew(db: BloomDB): Promise<(BrewSessionRecord & { configId: string; profile: Profile; coffeeInput: CoffeeInput }) | null> {
  const rows = await db.brewSessions.orderBy('finishedAtEpochMs').reverse().toArray()
  const last = rows.find((b) => b.outcome === 'completed' && b.configId && b.profile && b.coffeeInput)
  return (last as (BrewSessionRecord & { configId: string; profile: Profile; coffeeInput: CoffeeInput }) | undefined) ?? null
}
