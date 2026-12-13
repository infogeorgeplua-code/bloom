/**
 * Derivados de presentación del paso con tiempo (DS §3.24, §3.26; spec P-15 §5.3 y D-25).
 * Puro y testeado: los componentes solo pintan lo que devuelve.
 */
import type { RingStatus } from '@/components'
import { formatDuration } from '@/lib/format'
import type { Method, RecipeParams, RecipeStep } from '@/lib/schemas/recipe-seed'
import { activeStepAt, isLastStep, msUntilChange, WARN_BEFORE_MS } from './brew-machine'

export interface TimedView {
  step: RecipeStep
  /** Índice en `params.steps` (base 0) */
  index: number
  isLast: boolean
  ring: { elapsedMs: number; durationMs: number; mode: 'grams' | 'time' | 'action'; primary: string; caption?: string }
  /** null: sin línea bajo el anillo (último paso sin tiempo total publicado) */
  status: RingStatus | null
  /** "Primer vertido → 140 g de agua"; null en el último paso */
  after: string | null
}

const targetSuffix = (method: Method) => (method === 'espresso' ? 'en taza' : 'de agua')

export function afterText(params: RecipeParams, index: number, method: Method): string | null {
  const next = params.steps[index + 1]
  if (!next) return null
  return next.targetG ? `${next.name} → ${next.targetG} g ${targetSuffix(method)}` : next.name
}

/** Centro del anillo en un paso 'stir': "Agita 10 veces"; sin conteo, la técnica corta (spec P-15 §5.3) */
export function stirText(step: RecipeStep): string {
  if (step.count) return `Agita ${step.count} ${step.count === 1 ? 'vez' : 'veces'}`
  return step.technique ?? step.name
}

export function timedView(params: RecipeParams, elapsed: number, method: Method): TimedView {
  const a = activeStepAt(params, elapsed)
  const isLast = isLastStep(params, a.index)
  const step = a.step
  // Último paso sin endS: sin duración propia; el anillo muestra el tiempo total (spec P-15 §5.3)
  const durationMs = step.endS === null ? 0 : (step.endS - (step.startS ?? 0)) * 1000
  const stepElapsed = a.kind === 'hold' ? durationMs : elapsed - (step.startS ?? 0) * 1000
  const ringElapsed = Math.min(stepElapsed, durationMs)

  const ring: TimedView['ring'] =
    step.type === 'stir' && step.endS !== null
      ? { elapsedMs: ringElapsed, durationMs, mode: 'action', primary: stirText(step) }
      : {
          elapsedMs: ringElapsed,
          durationMs,
          mode: step.targetG ? 'grams' : 'time',
          primary: step.targetG ? String(step.targetG) : formatDuration(elapsed / 1000),
        }

  // George (13 dic): en el último paso sin meta de gramos (la decantación), el centro cuenta lo que
  // falta para retirar el filtro hasta el tiempo máximo; sin la línea "sobre la meta".
  if (isLast && params.totalMaxS !== null && ring.mode === 'time') {
    const leftMs = Math.max(0, params.totalMaxS * 1000 - elapsed)
    const drip = method === 'v60' || method === 'switch'
    return {
      step,
      index: a.index,
      isLast,
      ring: {
        elapsedMs: Math.min(elapsed, params.totalMaxS * 1000),
        durationMs: params.totalMaxS * 1000,
        mode: 'time',
        primary: formatDuration(Math.ceil(leftMs / 1000)),
        caption: leftMs > 0 ? (drip ? 'retira el filtro en' : 'termina en') : drip ? 'retira el filtro ya' : 'es la hora',
      },
      status: null,
      after: afterText(params, a.index, method),
    }
  }

  let status: RingStatus | null
  if (isLast) {
    if (params.totalMinS === null || params.totalMaxS === null) {
      // Sin tiempo total publicado: nunca "En la ventana objetivo" (spec P-15 §5.3)
      status = null
    } else {
      const min = params.totalMinS * 1000
      const max = params.totalMaxS * 1000
      if (elapsed < min) status = { kind: 'remaining', seconds: Math.ceil((min - elapsed) / 1000) }
      else if (elapsed <= max) status = { kind: 'inWindow' }
      // George (13 dic): sin "+0:17 sobre la meta"; el reloj de arriba ya dice el total
      else status = null
    }
  } else {
    const until = msUntilChange(params, elapsed) ?? 0
    if (until > 0 && until <= WARN_BEFORE_MS) status = { kind: 'changing', seconds: Math.ceil(until / 1000) }
    else if (a.kind === 'hold') status = { kind: 'next', seconds: Math.ceil(a.nextStartInMs / 1000) }
    else status = { kind: 'remaining', seconds: Math.ceil(a.untilEndMs / 1000) }
  }

  return { step, index: a.index, isLast, ring, status, after: afterText(params, a.index, method) }
}

const POINT_TEXT: Record<RecipeParams['tempPoint'], string> = {
  hervidor: '',
  camara_superior: ' en la cámara superior',
  esfera_inferior: ' en la esfera',
  caldera: '',
}

const comma = (x: number) => String(x).replace('.', ',')

/** "92 °C" · "85–90,5 °C en la cámara superior" · null si la fuente no publica temperatura */
export function tempText(params: RecipeParams): string | null {
  if (params.tempC !== null) return `${comma(params.tempC)} °C`
  if (params.tempRangeC) return `${comma(params.tempRangeC[0])}–${comma(params.tempRangeC[1])} °C${POINT_TEXT[params.tempPoint]}`
  return null
}

/** "Primer paso: vierte 45 g de agua a 92 °C" (Figma 04) · sifón: "Primer paso: agrega el café" */
export function firstStepText(params: RecipeParams, method: Method): string {
  const first = params.steps.find((s) => s.type !== 'prep')!
  const temp = tempText(params)
  const at = temp && first.type !== 'stir' ? ` a ${temp}` : ''
  if (first.targetG && method !== 'espresso') return `Primer paso: vierte ${first.targetG} g de agua${at}`
  return `Primer paso: ${first.name.toLowerCase()}${at}`
}

/** D-25: un solo tiempo por paso, el de inicio ("0:45"); null en prep */
export function stepStartText(step: RecipeStep): string | null {
  return step.startS === null ? null : formatDuration(step.startS)
}

/** D-25: una sola meta ("Termina antes de 2:00" = totalMaxS); null sin tiempo total publicado */
export function goalText(params: RecipeParams): string | null {
  return params.totalMaxS === null ? null : `Termina antes de ${formatDuration(params.totalMaxS)}`
}

/** Solo el número para filas con unidad aparte: "92", "85–90,5"; "—" si no se publica */
export function tempValue(params: RecipeParams): string {
  if (params.tempC !== null) return comma(params.tempC)
  if (params.tempRangeC) return `${comma(params.tempRangeC[0])}–${comma(params.tempRangeC[1])}`
  return '—'
}
