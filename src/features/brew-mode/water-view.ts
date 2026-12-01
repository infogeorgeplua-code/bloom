/**
 * Agua del brew (spec P-15 §4, D-22): cuánto calentar y cuánto de cada agua. Puro: arma el plan
 * con water-and-serving.ts (lógica de George, sin cambios) y resuelve las plantillas de los pasos
 * prep ({blend.base.g}, {blend.base.label}, {blend.tesalia.g}, {water.kettleTotalG}).
 */
import { splitBlend, waterPlan, type WaterBlend, type WaterPlan, type WaterUseDefault } from '@/lib/water-and-serving'
import type { Method, RecipeParams } from '@/lib/schemas/recipe-seed'

export interface SourceInfo {
  id: string
  label: string
}

export interface BrewWater {
  plan: WaterPlan | null
  /** Mezclas que acepta la receta, con la etiqueta corta de su base ("Dasani") */
  options: { id: string; baseLabel: string }[]
  blendId: string | null
  /** Reparto del agua del hervidor en la mezcla elegida */
  split: { baseLabel: string; baseG: number; tesaliaG: number } | null
}

/** "Dasani (sin gas)" → "Dasani" */
export const shortLabel = (label: string) => label.replace(/\s*\(.*\)\s*$/, '')

const TESALIA = 'tesalia'

function baseOf(blend: WaterBlend): string | null {
  return [...blend.parts].filter((p) => p.sourceId !== TESALIA).sort((a, b) => b.pct - a.pct)[0]?.sourceId ?? null
}

export function brewWater(args: {
  method: Method
  params: RecipeParams
  blends: readonly WaterBlend[]
  sources: readonly SourceInfo[]
  defaults: Record<Method, readonly WaterUseDefault[]>
  /** Base elegida ("Base de hoy"); si la receta no la acepta, la primera de la receta */
  preferredBlendId: string | null
  cups: number
}): BrewWater {
  const { method, params, blends, sources, defaults, preferredBlendId, cups } = args
  const plan = waterPlan(method, params.waterG, defaults[method], cups)
  const label = (id: string | null) => shortLabel(sources.find((s) => s.id === id)?.label ?? id ?? '')
  const accepted = params.waterBlendIds.map((id) => blends.find((b) => b.id === id)).filter((b): b is WaterBlend => Boolean(b))
  const options = accepted.map((b) => ({ id: b.id, baseLabel: label(baseOf(b)) }))
  const blend = accepted.find((b) => b.id === preferredBlendId) ?? accepted[0] ?? null
  let split: BrewWater['split'] = null
  if (blend && plan) {
    const parts = splitBlend(plan.kettleTotalG, blend)
    const base = baseOf(blend)
    split = {
      baseLabel: label(base),
      baseG: parts.find((p) => p.sourceId === base)?.g ?? 0,
      tesaliaG: parts.find((p) => p.sourceId === TESALIA)?.g ?? 0,
    }
  }
  return { plan, options, blendId: blend?.id ?? null, split }
}

/** Valores de las plantillas; un placeholder sin dato queda tal cual (nunca se inventa) */
export function templateVars(w: BrewWater): Record<string, string> {
  const v: Record<string, string> = {}
  if (w.plan) v['water.kettleTotalG'] = String(w.plan.kettleTotalG)
  if (w.split) {
    v['blend.base.g'] = String(w.split.baseG)
    v['blend.base.label'] = w.split.baseLabel
    v['blend.tesalia.g'] = String(w.split.tesaliaG)
  }
  return v
}

export function fillTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{([a-zA-Z.]+)\}/g, (m, key: string) => vars[key] ?? m)
}

/** Etiquetas del desglose (vista previa) */
export const WATER_USE_LABEL: Record<WaterPlan['items'][number]['kind'], string> = {
  extraccion: 'Extracción (la receta)',
  enjuague_y_precalentado: 'Enjuague del filtro y precalentado',
  remojo_filtro_tela: 'Remojo del filtro de tela, aparte',
  precalentar_tazas: 'Precalentar la taza',
  margen_hervidor: 'Margen del hervidor',
}
