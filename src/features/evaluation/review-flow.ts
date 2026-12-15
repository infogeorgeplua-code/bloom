/**
 * P-18 · lógica pura del flujo "Evaluar receta" (Brew Review). Sin I/O: lo usan la pantalla,
 * evaluation-db y la migración de Dexie. Los números del cumplimiento salen de `@/lib/brew-review`
 * (fuente de verdad, sin tocar) y el diagnóstico de la receta de `diagnoseTasting` (D-45).
 */
import {
  LEGACY_SYMPTOM_MAP,
  MAX_FLAVOR_FAMILIES,
  scoreReview,
  type FlavorFamily,
  type Level,
  type QualityItem,
  type ReviewScore,
} from '@/lib/brew-review'
import { changeFor, diagnoseTasting, type Family, type Moment, type Symptom, type TastingResult } from '@/lib/recipe-engine'
import type { BrewReview } from '@/lib/schemas/brew-review'
import type { BrewTasting } from '@/lib/schemas/brew-p17'
import type { Symptom as EngineKey } from '@/lib/schemas/evaluation'
import type { Method } from '@/lib/schemas/recipe-seed'
import { SYMPTOM_LABEL as OLD_LABEL } from './adjust-tables'

/** Ids de los 9 chips de product §10.1 (los que guardaba la evaluación de la fase 4) */
const OLD_CHIPS = ['muy_acido', 'muy_amargo', 'seco_final', 'vacio', 'astringente', 'plano', 'muy_intenso', 'falta_dulzor', 'falta_cuerpo'] as const

/**
 * Migración de síntomas (P-18 §6): los chips viejos que significan lo mismo pasan al vocabulario
 * único; los demás quedan como texto. No se inventan equivalencias.
 */
export function migrateLegacySymptoms(ids: string[]): { mapped: Symptom[]; legacy: string[] } {
  const mapped: Symptom[] = []
  const legacy: string[] = []
  for (const id of ids) {
    if (!(OLD_CHIPS as readonly string[]).includes(id)) continue
    const label = OLD_LABEL[id as (typeof OLD_CHIPS)[number]]
    const to = LEGACY_SYMPTOM_MAP[label.toLowerCase()]
    if (to) {
      if (!mapped.includes(to)) mapped.push(to)
    } else legacy.push(label)
  }
  return { mapped, legacy }
}

/** Familia del motor para diagnoseTasting. El espresso no tiene familia: el diagnóstico es el mismo. */
export function familyOf(method: Method): Family {
  return method === 'switch' || method === 'aeropress' || method === 'sifon' ? method : 'v60'
}

export const MOMENT_ORDER: readonly Moment[] = ['caliente', 'tibio', 'al_enfriarse']

/** Síntomas por momento, en la forma que pide diagnoseTasting */
export function tastingSymptoms(t: BrewTasting | null | undefined): Partial<Record<Moment, Symptom[]>> {
  const out: Partial<Record<Moment, Symptom[]>> = {}
  for (const m of MOMENT_ORDER) if (t?.[m]) out[m] = t[m]!.symptoms
  return out
}

/**
 * D-49 (George, 14 dic): una sola cata, al final, cuando la taza ya se enfrió. Se guarda en el momento
 * "al_enfriarse" de `brew.tasting` (el esquema P-17 no cambia).
 */
export const FINAL_MOMENT: Moment = 'al_enfriarse'

/**
 * D-49: calidad en 4 ítems (el recorte que prevé la spec P-18 §4.4 y E-17): sabor, acidez, boca y
 * retrogusto; hay número con 3 respondidos. Aroma y dulzor ya se miden como intensidad en el Paso 1.
 */
export const FINAL_QUALITY: readonly QualityItem[] = ['sabor', 'acidez', 'boca', 'retrogusto']
export const MIN_FINAL_QUALITY = 3
export function finalQualityScore(q: Partial<Record<QualityItem, Level | null>>): { score: number | null; n: number } {
  const vals = FINAL_QUALITY.map((k) => q[k]).filter((v): v is Level => typeof v === 'number')
  if (vals.length < MIN_FINAL_QUALITY) return { score: null, n: vals.length }
  return { score: Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10, n: vals.length }
}

/**
 * Diagnóstico de la cata → claves del motor de ajuste (D-45, un solo cambio por taza).
 * D-49: con una sola cata final ya no hay dos momentos que comparar, así que un diagnóstico en la cata
 * final basta para proponer el cambio (diagnoseTasting lo dejaría como "pista"). La nota decide cuánto (R1–R8).
 * Falta y exceso de extracción a la vez sigue siendo "preguntar": no se cambia nada.
 */
const DIAG_KEY: Record<NonNullable<TastingResult['diagnosis']>, EngineKey> = {
  subextraido: 'subextraido',
  sobreextraido: 'sobreextraido',
  falta_fuerza: 'falta_fuerza',
  sobra_fuerza: 'sobra_fuerza',
}
export function engineSymptoms(method: Method, t: BrewTasting | null | undefined): { result: TastingResult; keys: EngineKey[] } {
  const family = familyOf(method)
  const base = diagnoseTasting(family, tastingSymptoms(t))
  const result: TastingResult =
    base.action === 'pista' && base.diagnosis ? { ...base, action: 'cambiar', change: changeFor(family, base.diagnosis) } : base
  return { result, keys: result.action === 'cambiar' && result.diagnosis ? [DIAG_KEY[result.diagnosis]] : [] }
}

/** "Me gusta así" es excluyente con todos los demás (D-44) */
export function toggleSymptom(current: Symptom[], s: Symptom): Symptom[] {
  if (current.includes(s)) return current.filter((x) => x !== s)
  if (s === 'me_gusta') return ['me_gusta']
  return [...current.filter((x) => x !== 'me_gusta'), s]
}

/** Máximo MAX_FLAVOR_FAMILIES familias: la más vieja sale */
export function toggleFamily(current: FlavorFamily[], f: FlavorFamily): FlavorFamily[] {
  if (current.includes(f)) return current.filter((x) => x !== f)
  return [...current, f].slice(-MAX_FLAVOR_FAMILIES)
}

/** Puntaje del Paso 3. null si la receta no tiene perfil (no hay con qué comparar) */
export function scoreOf(review: BrewReview): ReviewScore | null {
  if (!review.profile || !review.roast) return null
  return scoreReview(review.profile, { roast: review.roast, process: review.process }, review.attrs)
}

export function snapshotOf(review: BrewReview): NonNullable<BrewReview['snapshot']> {
  const s = scoreOf(review)
  const q = finalQualityScore(review.quality).score
  return {
    status: s?.status ?? 'incompleta',
    pct: s?.pct ?? null,
    pctShown: s?.pctShown ?? null,
    coverage: s?.coverage ?? 0,
    inRange: s?.inRange ?? 0,
    answered: s?.answered ?? 0,
    quality: q,
  }
}

/** Primer atributo sin responder: al retomar, la pantalla vuelve ahí */
export function firstUnanswered<K extends string>(order: readonly K[], answers: Partial<Record<K, unknown>>): K | null {
  return order.find((k) => answers[k] === undefined) ?? null
}
