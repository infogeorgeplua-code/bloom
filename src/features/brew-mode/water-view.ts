/**
 * Agua del brew (spec P-15 §4, D-22): cuánto calentar y cuánto de cada agua. Puro: arma el plan
 * con water-and-serving.ts (lógica de George, sin cambios) y resuelve las plantillas de los pasos
 * prep ({blend.base.g}, {blend.base.label}, {blend.add.g}, {blend.add.label}, {water.kettleTotalG}).
 * P-17 bloque C (D-37): toda receta usa la mezcla predeterminada (Splendor + Panna) si no eliges otra.
 */
import { blendMinerals, splitBlend, waterPlan, type WaterBlend, type WaterPlan, type WaterSource, type WaterUseDefault } from '@/lib/water-and-serving'
import { METHODS, type Method, type RecipeParams } from '@/lib/schemas/recipe-seed'

/** Fuente con su etiqueta; los minerales son opcionales (sin ellos no hay aviso de alcalinidad) */
export type SourceInfo = Pick<WaterSource, 'id' | 'label'> & Partial<WaterSource>

/** Mezcla del seed: `default` = predeterminada (D-37); `retired` = fuera de los selectores */
export type SeedBlend = WaterBlend & { default?: boolean; retired?: boolean }

export interface BrewWater {
  plan: WaterPlan | null
  /** Mezclas que puedes elegir para esta receta, con su etiqueta corta ("Splendor + Panna") */
  options: { id: string; label: string }[]
  blendId: string | null
  /** Reparto del agua del hervidor: la base (la parte mayor) + el complemento */
  split: { baseLabel: string; baseG: number; addLabel: string; addG: number } | null
  /** Alcalinidad de la mezcla elegida, en ppm (rango por el bicarbonato de la base). null = no calculable */
  alkalinityPpm: [number, number] | null
  /** Aviso de agua según el perfil (lo agrega useBrewWater); null = ninguno */
  notice?: string | null
}

/** "Dasani (sin gas)" → "Dasani" */
export const shortLabel = (label: string) => label.replace(/\s*\(.*\)\s*$/, '')

/** La base de una mezcla es su parte mayor; el complemento, la siguiente */
function partsOf(blend: WaterBlend): { base: string | null; add: string | null } {
  const sorted = [...blend.parts].sort((a, b) => b.pct - a.pct)
  return { base: sorted[0]?.sourceId ?? null, add: sorted[1]?.sourceId ?? null }
}

/**
 * Mezclas que acepta una receta (P-17 bloque C, D-37): las que declara y siguen activas; si no declara
 * ninguna activa (las recetas del motor, o Simpo con sus mezclas de Tesalia retiradas), todas las activas.
 * La predeterminada va primero.
 */
export function blendsFor<B extends SeedBlend>(waterBlendIds: readonly string[], blends: readonly B[]): B[] {
  const active = blends.filter((b) => !b.retired)
  const declared = waterBlendIds.map((id) => active.find((b) => b.id === id)).filter((b): b is B => Boolean(b))
  const list = declared.length ? declared : active
  return [...list].sort((a, b) => Number(Boolean(b.default)) - Number(Boolean(a.default)))
}

/** La mezcla de esta taza: la "Base de hoy" si la receta la acepta; si no, la predeterminada */
export function blendIdFor(waterBlendIds: readonly string[], blends: readonly SeedBlend[], preferredBlendId: string | null): string | null {
  const list = blendsFor(waterBlendIds, blends)
  return (list.find((b) => b.id === preferredBlendId) ?? list[0])?.id ?? null
}

export function brewWater(args: {
  method: Method
  params: RecipeParams
  blends: readonly SeedBlend[]
  sources: readonly SourceInfo[]
  defaults: Record<Method, readonly WaterUseDefault[]>
  /** Base elegida ("Base de hoy"); si la receta no la acepta, la predeterminada */
  preferredBlendId: string | null
  cups: number
}): BrewWater {
  const { method, params, blends, sources, defaults, preferredBlendId, cups } = args
  const plan = waterPlan(method, params.waterG, defaults[method], cups)
  const label = (id: string | null) => shortLabel(sources.find((s) => s.id === id)?.label ?? id ?? '')
  const accepted = method === 'espresso' ? [] : blendsFor(params.waterBlendIds, blends)
  const options = accepted.map((b) => ({ id: b.id, label: b.label }))
  const blend = accepted.find((b) => b.id === preferredBlendId) ?? accepted[0] ?? null
  let split: BrewWater['split'] = null
  if (blend && plan) {
    const parts = splitBlend(plan.kettleTotalG, blend)
    const { base, add } = partsOf(blend)
    split = {
      baseLabel: label(base),
      baseG: parts.find((p) => p.sourceId === base)?.g ?? 0,
      addLabel: label(add),
      addG: parts.find((p) => p.sourceId === add)?.g ?? 0,
    }
  }
  let alkalinityPpm: BrewWater['alkalinityPpm'] = null
  if (blend) {
    const full = sources.filter((s): s is WaterSource => s.hardnessPpm !== undefined && s.alkalinityPpm !== undefined && s.status !== undefined)
    const m = blendMinerals(blend, full)
    alkalinityPpm = m.computable ? m.alkalinityPpm : null
  }
  return { plan, options, blendId: blend?.id ?? null, split, alkalinityPpm }
}

/**
 * Aviso de agua para Floral o frutal (P-17 §7.2): con alcalinidad alta el bicarbonato amortigua la acidez.
 * Solo si la mezcla elegida pasa de 45 ppm y hay otra activa más baja (la de Epsom). Sin promesa de sabor.
 */
export function acidityWaterNotice(
  w: BrewWater,
  profile: string | null | undefined,
  blends: readonly SeedBlend[],
  sources: readonly SourceInfo[],
): string | null {
  if (profile !== 'floral_frutal' || !w.alkalinityPpm || w.alkalinityPpm[1] <= 45) return null
  const full = sources.filter((s): s is WaterSource => s.hardnessPpm !== undefined && s.alkalinityPpm !== undefined && s.status !== undefined)
  const lower = w.options
    .map((o) => blends.find((b) => b.id === o.id))
    .filter((b): b is SeedBlend => Boolean(b) && b!.id !== w.blendId)
    .map((b) => ({ b, m: blendMinerals(b, full) }))
    .filter((x) => x.m.computable && x.m.alkalinityPpm![1] <= 45)[0]
  if (!lower) return null
  const r = (n: number) => Math.round(n)
  const [lo, hi] = w.alkalinityPpm
  const [lo2, hi2] = lower.m.alkalinityPpm!
  return `Con esta mezcla la alcalinidad es de ~${r(lo)}–${r(hi)} ppm: el bicarbonato amortigua la acidez. ${lower.b.label} la baja a ~${r(lo2)}–${r(hi2)} ppm.`
}

/** Valores de las plantillas; un placeholder sin dato queda tal cual (nunca se inventa) */
export function templateVars(w: BrewWater): Record<string, string> {
  const v: Record<string, string> = {}
  if (w.plan) v['water.kettleTotalG'] = String(w.plan.kettleTotalG)
  if (w.split) {
    v['blend.base.g'] = String(w.split.baseG)
    v['blend.base.label'] = w.split.baseLabel
    v['blend.add.g'] = String(w.split.addG)
    v['blend.add.label'] = w.split.addLabel
    // Plantilla del seed v2 (Simpo, mezclas con Tesalia): solo si el complemento es Tesalia
    if (w.split.addLabel === 'Tesalia') v['blend.tesalia.g'] = String(w.split.addG)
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

/** Lo que editas en Setup → Agua (P-15c). Sin dato, el seed manda. */
export interface WaterOverrides {
  blendBasePct?: Record<string, number>
  planG?: Record<string, number>
}

/** Aplica tus mezclas y tu plan de agua sobre los del seed (sin tocar el seed). */
export function withWaterSetup<B extends WaterBlend, D extends Partial<Record<Method, readonly WaterUseDefault[]>>>(
  blends: readonly B[],
  defaults: D,
  o: WaterOverrides | undefined,
): { blends: B[]; defaults: Record<Method, WaterUseDefault[]> } {
  const outBlends = blends.map((b) => {
    const pct = o?.blendBasePct?.[b.id]
    if (pct === undefined || b.parts.length !== 2) return b
    const { base } = partsOf(b)
    return { ...b, parts: b.parts.map((p) => ({ ...p, pct: p.sourceId === base ? pct : 100 - pct })) }
  })
  const outDefaults = Object.fromEntries(
    // Solo los métodos: el seed trae además claves como _status
    METHODS.map((m) => [
      m,
      // El seed de agua no trae Switch: usa los usos del V60 (enjuague del papel)
      (defaults[m] ?? (m === 'switch' ? defaults.v60 : undefined) ?? []).map((d) => {
        const g = o?.planG?.[`${m}.${d.kind}`]
        if (g === undefined) return { ...d }
        return d.gPerCup !== undefined ? { ...d, gPerCup: g } : { ...d, g }
      }),
    ]),
  ) as Record<Method, WaterUseDefault[]>
  return { blends: outBlends, defaults: outDefaults }
}
