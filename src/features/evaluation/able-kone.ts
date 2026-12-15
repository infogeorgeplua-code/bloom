/**
 * P-17 bloque D, punto 14 · Able Kone: la molienda se ajusta por el drenaje (`ableKoneGrindHint` del motor v2).
 * George (14 dic, P-107): en Able Kone **manda el drenaje**. Si el drenaje pide un cambio de molienda, ese es el
 * único cambio de la taza; la cata queda como texto. Puro, sin I/O.
 */
import { ableKoneGrindHint, type TastingResult } from '@/lib/recipe-engine'
import { materialize, type AdjustContext, type AdjustOutcome, type AdjustVersion, type EvaluatedBrew } from './brew-adjust'

/** Configuración V60 + filtro metálico Able Kone (motor v2) */
export const ABLE_KONE_CONFIG = 'v60-able'

/** Meta de tiempo total del V60 que usa la pista (3:00–3:30) */
export const ABLE_KONE_TARGET_S: readonly [number, number] = [180, 210]

export interface DrainAnswer {
  /** Tiempo total, desde el primer vertido hasta que dejó de gotear */
  totalS: number
  overflow: boolean
}

export interface DrainResult extends DrainAnswer {
  /** Clics que pide la pista: +3 más grueso, −3 más fino, 0 dejarla */
  change: number
  why: string
}

export const isAbleKone = (configId: string | null | undefined) => configId === ABLE_KONE_CONFIG

/** "3:45" → 225. También acepta segundos sueltos ("225"). null = no se entiende */
export function parseClock(text: string): number | null {
  const t = text.trim()
  const m = t.match(/^(\d{1,2}):([0-5]\d)$/)
  if (m) return Number(m[1]) * 60 + Number(m[2])
  if (/^\d{1,4}$/.test(t)) return Number(t)
  return null
}

/** 225 → "3:45" */
export function formatClock(totalS: number): string {
  const s = Math.max(0, Math.round(totalS))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** El sabor que usa la pista sale del diagnóstico de la cata final */
export function tasteOf(d: TastingResult['diagnosis'] | null | undefined): 'debil_acido' | 'amargo_seco' | undefined {
  if (d === 'subextraido') return 'debil_acido'
  if (d === 'sobreextraido') return 'amargo_seco'
  return undefined
}

/**
 * La pista de drenaje convertida en propuesta (nunca se aplica sola). No toca una receta bloqueada ni la
 * propuesta de bloquear (nota 5). Si el drenaje está en la meta, no hay cambio: la cata queda como texto.
 */
export function drainOutcome(args: {
  outcome: AdjustOutcome
  current: AdjustVersion
  latest: EvaluatedBrew
  drain: DrainAnswer
  diagnosis: TastingResult['diagnosis'] | null
  ctx: AdjustContext
}): { outcome: AdjustOutcome; drain: DrainResult } {
  const { outcome, current, latest, drain, ctx } = args
  const hint = ableKoneGrindHint(drain.totalS, { overflow: drain.overflow, taste: tasteOf(args.diagnosis) })
  const result: DrainResult = { ...drain, change: hint.change, why: hint.why }
  if (current.status === 'locked' || outcome.kind === 'lock_proposal' || outcome.kind === 'unlock_suggestion') return { outcome, drain: result }
  if (hint.change === 0) return { outcome: { kind: 'keep', hint: null }, drain: result }
  // ±3 clics = 1 paso completo del K-Ultra
  const ch = materialize({ variable: 'grindClicks', delta: Math.sign(hint.change) }, false, current.params, ctx)
  if (!ch) return { outcome: { kind: 'no_option', symptoms: latest.symptoms.slice(0, 2) }, drain: result }
  return {
    outcome: {
      kind: 'propose',
      base: current,
      changes: [ch],
      // R5 (paso completo): así R6 sabe revertir si la versión nueva sale peor
      meta: { rule: 'R5', symptoms: latest.symptoms.slice(0, 2), ratingLevel: latest.rating, changes: [ch], tried: ['grindClicks'], fromSessionId: latest.sessionId },
    },
    drain: result,
  }
}
