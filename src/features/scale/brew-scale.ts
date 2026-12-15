/**
 * P-19 bloque C · Brew Mode con báscula (lógica pura, testeada).
 * Rediseño de George (15 dic): el anillo tiene tres zonas fijas, iguales con y sin báscula:
 *   1. instrucción (1–2 palabras, el único lugar para órdenes y avisos)
 *   2. número grande (con báscula: el peso real)
 *   3. referencia corta ("de 50", o "+3 g" si te pasas)
 * Debajo del anillo solo va el tiempo del paso.
 */
import { formatDuration } from '@/lib/format'
import {
  TARGET_DEFAULTS, WEIGHT_IGNORED_STEP_TYPES, isStable, pourAccuracy, pourPace, pourStatus,
  type PourTarget, type Sample, type ScaleUse, type TargetOpts,
} from '@/lib/scale/bookoo'
import type { Method, RecipeParams, RecipeStep } from '@/lib/schemas/recipe-seed'

// ───────────────────────────── Metas ─────────────────────────────

export function scaleUseFor(method: Method): ScaleUse {
  if (method === 'espresso') return 'espresso'
  if (method === 'aeropress' || method === 'sifon') return 'immersion'
  return 'pour_over'
}

export const targetOptsFor = (method: Method): TargetOpts => TARGET_DEFAULTS[scaleUseFor(method)]

/** Espresso y dosis con un decimal; vertidos en gramos enteros (DS §7). */
export const decimalsFor = (method: Method): 0 | 1 => (method === 'espresso' ? 1 : 0)

/** Pasos donde el peso guía: vertidos y extracción con meta. press y stir nunca (D-56). */
export function isWeighedStep(step: RecipeStep): boolean {
  if (!step.targetG) return false
  if ((WEIGHT_IGNORED_STEP_TYPES as readonly string[]).includes(step.type)) return false
  return step.type === 'pour' || step.type === 'extract'
}

/**
 * "Más lento" solo en pasos con ventana de tiempo real. Con tiempos "~" (Switch híbrido, P-68) no:
 * la ventana no es un dato y el aviso sería inventado.
 * P-120 (15 dic, probado con la traza V60 del spike): en V60, AeroPress y sifón la ventana del paso incluye
 * la espera (50 g en 45 s, pero se vierten en ~10 s), así que `pourPace` marcaba "rápido" en cada vertido
 * normal. Hasta que George decida, solo el espresso (la ventana es el tiempo de extracción) lo muestra.
 */
export function paceAllowed(step: RecipeStep, method: Method): boolean {
  if (method !== 'espresso') return false
  if (step.refLabel?.includes('~')) return false
  return step.startS !== null && step.endS !== null
}

/** Meta acumulada del vertido y la del vertido anterior (las metas del seed son acumuladas: 50 → 120 → 180). */
export function pourTargetFor(params: RecipeParams, index: number, method: Method): PourTarget | null {
  const step = params.steps[index]
  if (!step || !isWeighedStep(step)) return null
  let prevTargetG = 0
  for (let i = index - 1; i >= 0; i--) {
    const t = params.steps[i].targetG
    if (t) {
      prevTargetG = t
      break
    }
  }
  const windowS = paceAllowed(step, method) ? step.endS! - step.startS! : null
  return { targetG: step.targetG!, prevTargetG, windowS }
}

// ───────────────────────────── Tara ─────────────────────────────

/** El spike vio una tara de 3,4 s (lo normal: 90–190 ms). Pasado este tiempo, Bloom resta el peso él mismo. */
export const TARE_SETTLE_MS = 4000
const ZERO_TOL_G = 0.5

/**
 * Tara automática al empezar el brew (07). Bloom muestra 0 desde el primer instante:
 * mientras la báscula no confirma, resta el peso que había (`baseG`). Si la báscula se pone en cero
 * (lectura ≈ 0 o una caída del tamaño de `baseG`), deja de restar. Si no, sigue restando: tara de software.
 */
export interface TareState {
  atMs: number
  baseG: number
  mode: 'pendiente' | 'bascula' | 'software'
  lastRawG: number
}

export function startTare(atMs: number, rawG: number): TareState {
  return { atMs, baseG: rawG, mode: Math.abs(rawG) <= ZERO_TOL_G ? 'bascula' : 'pendiente', lastRawG: rawG }
}

export function applyTare(t: TareState | null, tMs: number, rawG: number): { tare: TareState | null; g: number } {
  if (!t) return { tare: null, g: rawG }
  let mode = t.mode
  if (mode === 'pendiente' && tMs >= t.atMs) {
    const zeroed = Math.abs(rawG) <= ZERO_TOL_G
    const dropped = Math.abs(t.lastRawG - rawG - t.baseG) <= Math.max(ZERO_TOL_G, Math.abs(t.baseG) * 0.2)
    if (zeroed || dropped) mode = 'bascula'
    else if (tMs - t.atMs > TARE_SETTLE_MS) mode = 'software'
  }
  const next: TareState = { ...t, mode, lastRawG: rawG }
  return { tare: next, g: mode === 'bascula' ? rawG : rawG - t.baseG }
}

// ───────────────────────────── Anillo con báscula ─────────────────────────────

export type ScaleRingKind = 'vierte' | 'lento' | 'para' | 'meta'

export interface ScaleRingView {
  kind: ScaleRingKind
  /** Zona 1: "Vierte" · "Más lento" · "Para" · "En la meta" */
  instruction: string
  /** Zona 2: el peso real, sin unidad ("38", "36,4") */
  primary: string
  /** Zona 3: "de 50" (meta sin unidad) o "+3 g" si te pasas */
  reference: string
  referenceTone: 'muted' | 'warning'
  /** 0–1: cuánto llevas de ESTE vertido (de la meta anterior a esta) */
  progress: number
}

export const INSTRUCTION: Record<ScaleRingKind, string> = {
  vierte: 'Vierte',
  lento: 'Más lento',
  para: 'Para',
  meta: 'En la meta',
}

const num = (g: number, decimals: 0 | 1) => {
  const v = decimals === 0 ? Math.round(g) : Math.round(g * 10) / 10
  const s = decimals === 0 ? String(v) : v.toFixed(1).replace('.', ',')
  return s === '-0' || s === '-0,0' ? s.slice(1) : s
}

export function scaleRingView(
  weightG: number,
  flowGps: number,
  target: PourTarget,
  opts: TargetOpts,
  decimals: 0 | 1,
): ScaleRingView {
  const st = pourStatus(weightG, flowGps, target, opts)
  const over = st.kind === 'pasado'
  let kind: ScaleRingKind
  if (st.kind === 'para_ya') kind = 'para'
  else if (st.kind === 'en_meta' || over) kind = 'meta'
  else if (st.kind === 'vertiendo' && pourPace(flowGps, target, st.progress) === 'rapido') kind = 'lento'
  else kind = 'vierte'
  return {
    kind,
    instruction: INSTRUCTION[kind],
    primary: num(weightG, decimals),
    reference: over ? `+${num(st.overG, decimals)} g` : `de ${num(target.targetG, decimals)}`,
    referenceTone: over ? 'warning' : 'muted',
    progress: st.progress,
  }
}

// ───────────────────────────── Lo que se guarda ─────────────────────────────

export interface PourLog {
  stepId: string
  targetG: number
  finalG: number
  deltaG: number
  withinTol: boolean
}

export function closePour(stepId: string, target: PourTarget, finalG: number, opts: TargetOpts): PourLog {
  const r1 = Math.round(finalG * 10) / 10
  return { stepId, targetG: target.targetG, finalG: r1, ...pourAccuracy(target.targetG, r1, opts.tolG) }
}

/** Fracción del brew con lecturas: segundos con al menos un paquete ÷ segundos del brew. */
export function coverage(samples: readonly Sample[], durationMs: number): number {
  const total = Math.ceil(durationMs / 1000)
  if (total <= 0) return 0
  const seen = new Set<number>()
  for (const s of samples) if (s.tMs >= 0 && s.tMs < total * 1000) seen.add(Math.floor(s.tMs / 1000))
  return Math.round((seen.size / total) * 100) / 100
}

/** Peso máximo antes del retiro del gotero (o en todo el brew). */
export function maxWater(samples: readonly Sample[], untilMs: number | null): number | null {
  let max: number | null = null
  for (const s of samples) if (untilMs === null || s.tMs < untilMs) max = max === null ? s.g : Math.max(max, s.g)
  return max === null ? null : Math.round(max * 10) / 10
}

/** El peso quieto y dentro de la tolerancia: lo usa el e2e y el resumen. */
export const settledAt = (samples: readonly Sample[]) => isStable(samples)

// ───────────────────────────── Resumen ─────────────────────────────

/** "Vertidos: 4 de 5 en la meta (±2 g)" · null sin vertidos medidos */
export function poursSummary(pours: readonly PourLog[], tolG: number): string | null {
  if (!pours.length) return null
  const ok = pours.filter((p) => p.withinTol).length
  const tol = Number.isInteger(tolG) ? String(tolG) : String(tolG).replace('.', ',')
  return `Vertidos: ${ok} de ${pours.length} en la meta (±${tol} g)`
}

/** "Retiraste el gotero a las 3:12" · null si no se detectó */
export function dripperSummary(dripperRemovedAtS: number | null): string | null {
  return dripperRemovedAtS === null ? null : `Retiraste el gotero a las ${formatDuration(dripperRemovedAtS)}`
}

// ───────────────────────────── Paso con tiempo ─────────────────────────────

/**
 * Qué muestra el anillo en el paso actual. null = como hoy, por tiempo: sin báscula, sin lectura,
 * o en pasos sin meta (wait, press, stir). Si la báscula se pierde a mitad, vuelve al tiempo al instante (D-51).
 */
export function ringScaleFor(
  params: RecipeParams,
  index: number,
  method: Method,
  live: { weightG: number | null; flowGps: number | null },
  on: boolean,
): ScaleRingView | null {
  if (!on || live.weightG === null) return null
  const target = pourTargetFor(params, index, method)
  if (!target) return null
  return scaleRingView(live.weightG, live.flowGps ?? 0, target, targetOptsFor(method), decimalsFor(method))
}

/** Con báscula, debajo del anillo solo va el tiempo: "33 s" (sin "restantes", sin "Cambia en"). */
export function scaleStatus<T extends { kind: string }>(status: T | null): T | { kind: 'seconds'; seconds: number } | null {
  if (!status) return null
  if ('seconds' in status && typeof (status as { seconds?: unknown }).seconds === 'number') {
    return { kind: 'seconds', seconds: (status as unknown as { seconds: number }).seconds }
  }
  return status
}
