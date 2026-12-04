/**
 * Lógica pura de "Sirve en 3 tiempos" (spec P-15 §6, D-23). Los números salen de
 * `servingPlan()` (lógica de George, sin tocar) y de `servingDefaults` del seed.
 * Aquí solo se arma la entrada y se calcula en qué tiempo vas.
 */
import { SEED } from '@/lib/recipes'
import type { Method, RecipeVersion } from '@/lib/schemas/recipe-seed'
import type { BrewServing } from '@/lib/schemas/serving'
import { ambientC, servingPlan, type ServingPlan } from '@/lib/water-and-serving'

export interface ServingSetup {
  /** Taza en ml (Setup, P-15c). Por defecto la del seed (78) */
  cupMaxMl: number
  thermometer: boolean
}

export const DEFAULT_SERVING_SETUP: ServingSetup = { cupMaxMl: SEED.servingDefaults.cupMaxMl, thermometer: false }

const D = SEED.servingDefaults as typeof SEED.servingDefaults & {
  retentionGPerG?: number
  serveStartC?: number
  cupDropC?: number
}

export function canServe(method: Method): boolean {
  return !SEED.servingDefaults.notForMethods.includes(method)
}

/** Plan de servicio de una receta. null si el método no tiene servicio (espresso). */
export function planFor(recipe: Pick<RecipeVersion, 'method' | 'params' | 'serving'>, setup: ServingSetup, monthIndex0: number, beverageG: number | null = null): ServingPlan | null {
  if (!canServe(recipe.method)) return null
  // P-16 (P-59): con dilución final (bypass) la taza es la del bypass, no la del brew. Sin pesar la
  // jarra, la bebida es el punto medio de bypass.targetTotalG del seed, y sigue siendo estimada.
  const bypass = recipe.params.bypass
  const bypassG = beverageG == null && bypass ? Math.round((bypass.targetTotalG[0] + bypass.targetTotalG[1]) / 2) : null
  const plan = servingPlan({
    method: recipe.method,
    beverageG: beverageG ?? bypassG,
    waterG: recipe.params.waterG,
    doseG: recipe.params.doseG,
    tiempos: recipe.serving?.tiempos ?? SEED.servingDefaults.tiempos,
    firstMl: recipe.serving?.firstMl ?? SEED.servingDefaults.firstMl,
    cupMaxMl: setup.cupMaxMl,
    // George sirve en Salinas (spec P-15 §6.3); sin otra ubicación en Setup, ese es el ambiente
    ambientC: ambientC('salinas', monthIndex0),
    windowMin: SEED.servingDefaults.windowMin,
    drinkMin: SEED.servingDefaults.drinkMin,
    retentionGPerG: D.retentionGPerG,
    serveStartC: D.serveStartC,
    cupDropC: D.cupDropC,
  })
  return plan && bypassG != null ? { ...plan, beverageEstimated: true } : plan
}

export interface ServingProgress {
  /** Índice (0-based) del próximo tiempo sin servir; null si ya serviste todos */
  current: number | null
  /** true si ya llegó su minuto */
  due: boolean
  /** ms hasta el minuto del tiempo actual (0 si ya llegó) */
  untilMs: number
  done: boolean
}

export function progress(plan: ServingPlan, serving: BrewServing | null, elapsedMs: number): ServingProgress {
  const served = new Set((serving?.times ?? []).filter((t) => t.servedAtEpochMs !== null).map((t) => t.index))
  const next = plan.times.findIndex((t) => !served.has(t.index))
  if (next < 0) return { current: null, due: false, untilMs: 0, done: true }
  const untilMs = Math.max(0, plan.times[next]!.atMin * 60_000 - elapsedMs)
  return { current: next, due: untilMs === 0, untilMs, done: false }
}

/** Marca un tiempo como servido. Conserva lo anterior; nunca cambia los ml del plan. */
export function markServed(plan: ServingPlan, serving: BrewServing | null, index: number, atEpochMs: number, measuredC: number | null): BrewServing {
  const base: BrewServing = serving ?? {
    beverageG: plan.beverageG,
    beverageMeasured: !plan.beverageEstimated,
    times: plan.times.map((t) => ({ index: t.index, ml: t.ml, servedAtEpochMs: null, measuredC: null })),
  }
  return {
    ...base,
    times: base.times.map((t) => (t.index === index ? { ...t, servedAtEpochMs: atEpochMs, measuredC } : t)),
  }
}

/** Índices cuyo minuto llegó entre dos lecturas del reloj (para vibrar una sola vez) */
export function newlyDue(plan: ServingPlan, prevElapsedMs: number, elapsedMs: number): number[] {
  return plan.times.filter((t) => t.atMin * 60_000 > prevElapsedMs && t.atMin * 60_000 <= elapsedMs).map((t) => t.index)
}
