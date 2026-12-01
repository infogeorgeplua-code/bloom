/**
 * Bloom · Agua total, mezcla de agua y plan de servicio — P-15
 * Estado: BORRADOR para confirmar por George (ver P-15 §9, decisiones abiertas A-1…A-8).
 * TypeScript puro, sin I/O, sin Date.now(): todo entra por parámetro (SDD §5).
 *
 * Fuentes:
 * - Doc del proyecto «Bloom: agua, tiempos de servicio en Salinas y maridajes para Geisha y Kopi Luwak» (DOC_AGUA):
 *   fórmulas de dureza/alcalinidad, algoritmo de mezcla, modelo de enfriamiento (T0 82 °C, k 0,026 / 0,022),
 *   clima INAMHI M076, rango 70 → 55 °C, maridajes.
 * - Ristenpart, Cotter & Guinard (2022), Sci Rep: 68–70 °C es el mínimo en que ningún consumidor
 *   calificó el café negro como demasiado frío.
 * - Reglamento World Brewers Cup 2026: aroma al servir; se evalúa cómo se sostiene al enfriarse.
 * - Splendor: finewaters.com (secundaria). Dasani: composición no publicada.
 *
 * PRINCIPIO: los grados objetivo tienen fuente; los minutos son una estimación de modelo (~) y la UI
 * los marca así; ningún texto promete un resultado sensorial (invita a observar).
 */

// Imports ajustados al código real (Method del esquema, Evidence de P-14.1); la lógica no cambia.
import type { Method } from '@/lib/schemas/recipe-seed'
import type { Evidence } from '@/features/recipes/engine-tables'
export type { Method, Evidence }

// ─── Agua: fuentes y mezclas ───────────────────────────────────────────────────────────────────

export interface WaterSource {
  id: string
  label: string
  /** ppm como CaCO3. null = no publicado. */
  hardnessPpm: number | null
  alkalinityPpm: number | null
  /** Segundo valor publicado (p. ej. Tesalia según UCE 2018). Da un rango, no un punto. */
  alkalinityAltPpm?: number | null
  status: 'verificado' | 'inferido' | 'no_publicado'
}

export interface WaterBlend {
  id: string
  label: string
  parts: { sourceId: string; pct: number }[]
}

/** DOC_AGUA §1: dureza = Ca×2,5 + Mg×4,1; alcalinidad = HCO3×0,82 (ambas como CaCO3). */
export const hardnessFromIons = (caMgL: number, mgMgL: number) => caMgL * 2.5 + mgMgL * 4.1
export const alkalinityFromHco3 = (hco3MgL: number) => hco3MgL * 0.82

/** Objetivo SCA 2009 citado en DOC_AGUA: dureza 68, alcalinidad 40. */
export const SCA_TARGET = { hardnessPpm: 68, alkalinityPpm: 40 } as const
export const ALKALINITY_CEILING_PPM = 70

export interface BlendMinerals {
  computable: boolean
  /** Fuentes sin datos publicados: la mezcla no se puede calcular, hay que medir (kit GH/KH). */
  missing: string[]
  hardnessPpm: number | null
  alkalinityPpm: [number, number] | null
  /** Lectura simple de DOC_AGUA: dureza > alcalinidad y alcalinidad cerca de 40. */
  verdict: 'ok' | 'alcalinidad_alta' | 'dureza_menor_que_alcalinidad' | 'no_calculable'
  evidence: Evidence
}

const r1 = (n: number) => Math.round(n * 10) / 10

/** Balance de masa lineal (DOC_AGUA §1). */
export function blendMinerals(blend: WaterBlend, sources: readonly WaterSource[]): BlendMinerals {
  const byId = new Map(sources.map((s) => [s.id, s]))
  const total = blend.parts.reduce((a, p) => a + p.pct, 0)
  if (Math.abs(total - 100) > 0.001) throw new RangeError(`La mezcla ${blend.id} suma ${total} %, no 100 %`)
  const missing = blend.parts
    .map((p) => byId.get(p.sourceId))
    .filter((s): s is WaterSource => !s || s.hardnessPpm === null || s.alkalinityPpm === null)
    .map((s) => s?.label ?? '¿fuente desconocida?')
  if (missing.length > 0) {
    return { computable: false, missing, hardnessPpm: null, alkalinityPpm: null, verdict: 'no_calculable', evidence: 'mecanica' }
  }
  let h = 0
  let kLo = 0
  let kHi = 0
  for (const p of blend.parts) {
    const s = byId.get(p.sourceId)!
    const f = p.pct / 100
    h += f * s.hardnessPpm!
    const a = s.alkalinityPpm!
    const b = s.alkalinityAltPpm ?? a
    kLo += f * Math.min(a, b)
    kHi += f * Math.max(a, b)
  }
  // 70 ppm = techo de alcalinidad de los documentos SCA posteriores (40–70), citados en DOC_AGUA §1.
  const verdict: BlendMinerals['verdict'] =
    h <= kHi ? 'dureza_menor_que_alcalinidad' : kHi > ALKALINITY_CEILING_PPM ? 'alcalinidad_alta' : 'ok'
  return { computable: true, missing: [], hardnessPpm: r1(h), alkalinityPpm: [r1(kLo), r1(kHi)], verdict, evidence: 'mecanica' }
}

/** DOC_AGUA §1: barre 0–100 % y minimiza (H−68)² + 2(K−40)². Devuelve la fracción de A (0..1). */
export function bestFraction(
  a: { hardnessPpm: number; alkalinityPpm: number },
  b: { hardnessPpm: number; alkalinityPpm: number },
  target = SCA_TARGET,
  weights: [number, number] = [1, 2],
  steps = 1000,
): { fractionA: number; hardnessPpm: number; alkalinityPpm: number } {
  let best = { d: Infinity, f: 0, h: 0, k: 0 }
  for (let i = 0; i <= steps; i++) {
    const f = i / steps
    const h = f * a.hardnessPpm + (1 - f) * b.hardnessPpm
    const k = f * a.alkalinityPpm + (1 - f) * b.alkalinityPpm
    const d = weights[0] * (h - target.hardnessPpm) ** 2 + weights[1] * (k - target.alkalinityPpm) ** 2
    if (d < best.d) best = { d, f, h, k }
  }
  return { fractionA: Math.round(best.f * 1000) / 1000, hardnessPpm: r1(best.h), alkalinityPpm: r1(best.k) }
}

/** Reparte gramos enteros por fuente (resto mayor), suma exacta = totalG. */
export function splitBlend(totalG: number, blend: WaterBlend): { sourceId: string; g: number }[] {
  if (!Number.isFinite(totalG) || totalG < 0) throw new RangeError('totalG inválido')
  const raw = blend.parts.map((p) => ({ sourceId: p.sourceId, exact: (totalG * p.pct) / 100 }))
  const out = raw.map((r) => ({ sourceId: r.sourceId, g: Math.floor(r.exact), rem: r.exact - Math.floor(r.exact) }))
  let left = Math.round(totalG) - out.reduce((a, o) => a + o.g, 0)
  for (const o of [...out].sort((x, y) => y.rem - x.rem)) {
    if (left <= 0) break
    o.g += 1
    left -= 1
  }
  return out.map(({ sourceId, g }) => ({ sourceId, g }))
}

// ─── Agua total (lo que calientas) ─────────────────────────────────────────────────────────────

export type WaterUseKind =
  | 'extraccion'
  | 'enjuague_y_precalentado' // enjuague del filtro de papel; esa agua precalienta dripper y jarra
  | 'remojo_filtro_tela' //      sifón: baño tibio aparte, no sale del hervidor
  | 'precalentar_tazas'
  | 'margen_hervidor' //         agua que queda bajo el pico del hervidor

export interface WaterUseDefault {
  kind: Exclude<WaterUseKind, 'extraccion'>
  g?: number
  gPerCup?: number
  fromKettle: boolean
}

export interface WaterPlanItem {
  kind: WaterUseKind
  g: number
  fromKettle: boolean
  evidence: Evidence
}

export interface WaterPlan {
  items: WaterPlanItem[]
  /** Lo que se calienta en el hervidor = Σ items con fromKettle. */
  kettleTotalG: number
  /** Agua aparte (p. ej. remojo del filtro de tela). */
  separateG: number
}

/**
 * Espresso: la caldera no sale del hervidor → plan vacío (null).
 * La extracción es mecánica (receta); los demás usos son punto de partida editable en Setup (heurística de producto).
 */
export function waterPlan(
  method: Method,
  brewWaterG: number,
  defaults: readonly WaterUseDefault[],
  cups: number,
): WaterPlan | null {
  if (method === 'espresso') return null
  if (!Number.isInteger(cups) || cups < 0) throw new RangeError('cups debe ser entero ≥ 0')
  const items: WaterPlanItem[] = [{ kind: 'extraccion', g: brewWaterG, fromKettle: true, evidence: 'mecanica' }]
  for (const d of defaults) {
    const g = d.gPerCup !== undefined ? d.gPerCup * cups : (d.g ?? 0)
    if (g > 0) items.push({ kind: d.kind, g, fromKettle: d.fromKettle, evidence: 'heuristica' })
  }
  const kettleTotalG = items.filter((i) => i.fromKettle).reduce((a, i) => a + i.g, 0)
  const separateG = items.filter((i) => !i.fromKettle).reduce((a, i) => a + i.g, 0)
  return { items, kettleTotalG, separateG }
}

// ─── Enfriamiento (DOC_AGUA §2, ley de Newton calibrada) ──────────────────────────────────────

/** INAMHI M076, Salinas, media mensual (°C). Índice 0 = enero. */
export const SALINAS_AMBIENT_C = [25.1, 25.9, 26.1, 25.4, 24.0, 22.9, 21.7, 21.0, 21.1, 21.8, 22.5, 23.8] as const
export const DEFAULT_AMBIENT_C = 25

export function ambientC(location: 'salinas' | null, monthIndex0: number, override?: number | null): number {
  if (override != null && Number.isFinite(override)) return override
  if (location === 'salinas') return SALINAS_AMBIENT_C[((monthIndex0 % 12) + 12) % 12]
  return DEFAULT_AMBIENT_C
}

/** k por volumen: DOC_AGUA calibra 0,026/min a 240 ml y 0,022/min a 300 ml. Interpolación lineal, acotada. */
export function coolingK(volumeMl: number): number {
  const k = 0.026 + ((volumeMl - 240) * (0.022 - 0.026)) / (300 - 240)
  return Math.min(0.03, Math.max(0.02, Math.round(k * 10000) / 10000))
}

/** Minutos para llegar a targetC. null si nunca llega (target ≤ ambiente o ≥ inicio). */
export function minutesToReach(targetC: number, startC: number, ambient: number, k: number): number | null {
  if (targetC <= ambient || targetC >= startC) return null
  return -Math.log((targetC - ambient) / (startC - ambient)) / k
}

// ─── Plan de servicio («Sirve en 3 tiempos») ───────────────────────────────────────────────────
//
// Decisión de George (29-nov-2026): 1 persona, taza de 78 ml, la gente no bebe
// más de 10 min. La jarra no limita: sirve primero en la taza y el resto queda en la jarra o en el server. Por eso los 3 tiempos caen dentro de 10 min y apuntan a la parte ALTA de la
// ventana ideal (70 → 64 °C): cerca de 68–70 °C nadie calificó el café como demasiado frío
// (UC Davis 2022), mientras que entre 56 y 68 °C un 6–12 % ya lo sintió frío (DOC_AGUA §2).

export interface ServingTarget {
  c: number
  range: [number, number]
}

export const DEFAULT_TARGETS: ServingTarget[] = [
  { c: 70, range: [68, 72] },
  { c: 67, range: [65, 69] },
  { c: 64, range: [62, 66] },
]

export interface ServingInput {
  method: Method
  /** Café en la jarra. null = estimado: agua − retención × dosis. */
  beverageG: number | null
  waterG: number
  doseG: number
  tiempos: number
  /** ml del tiempo 1 (degustación caliente). */
  firstMl: number
  cupMaxMl: number
  ambientC: number
  /** Minutos totales en que la persona bebe. Por defecto 10. */
  windowMin?: number
  /** Minutos que se deja para beber el último tiempo. Por defecto 3. */
  drinkMin?: number
  /** DOC_AGUA asume 82 °C al servir. Un termómetro lo reemplaza. */
  serveStartC?: number
  /** Heurística sin fuente verificada: ~2 g de agua retenida por g de café. */
  retentionGPerG?: number
  /** Heurística sin fuente: grados que pierde el café al pasar de la jarra a la taza precalentada. */
  cupDropC?: number
}

export interface ServingTime {
  index: number
  ml: number
  atMin: number //            cuándo servir, desde «Terminar brew»
  targetC: number //          temperatura ideal al sorber
  rangeC: [number, number]
  jarraC: number //           ~ estimada en la jarra al servir
  cupC: number //             ~ estimada en la taza al servir
  title: string
  instruction: string
  why: string
  observe: string
  evidence: { temp: Evidence; minutes: 'hipotesis'; volume: 'heuristica' }
}

export interface ServingPlan {
  beverageG: number
  beverageEstimated: boolean
  servedMl: number
  leftoverMl: number
  aroma: { text: string; why: string }
  times: ServingTime[]
  warnings: string[]
  notes: string[]
}

export const MIN_TIEMPOS = 3
const floor5 = (n: number) => Math.max(5, Math.floor(n / 5) * 5)

export function targetsFor(n: number): ServingTarget[] {
  if (n === 3) return DEFAULT_TARGETS
  return Array.from({ length: n }, (_, i) => {
    const c = Math.round(70 - (6 * i) / (n - 1))
    return { c, range: [c - 2, c + 2] as [number, number] }
  })
}

export function estimateBeverageG(waterG: number, doseG: number, retention = 2): number {
  return Math.max(0, Math.round(waterG - retention * doseG))
}

/** Temperatura (°C) tras t minutos, ley de Newton (DOC_AGUA §2). */
export function tempAfter(minutes: number, startC: number, ambient: number, k: number): number {
  return ambient + (startC - ambient) * Math.exp(-k * minutes)
}

export function servingPlan(i: ServingInput): ServingPlan | null {
  if (i.method === 'espresso') return null
  const n = Math.max(MIN_TIEMPOS, Math.floor(i.tiempos))
  const windowMin = i.windowMin ?? 10
  const drinkMin = i.drinkMin ?? 3
  const beverageEstimated = i.beverageG == null
  const beverageG = i.beverageG ?? estimateBeverageG(i.waterG, i.doseG, i.retentionGPerG ?? 2)
  const start = i.serveStartC ?? 82
  const drop = i.cupDropC ?? 4
  const cupCap = i.cupMaxMl - 8 // margen para no llenar al borde
  const k = coolingK(beverageG)
  const targets = targetsFor(n)

  // Cuándo: de 1 min a (ventana − tiempo para beber el último), repartido en partes iguales.
  const lastAt = Math.max(1, windowMin - drinkMin)
  const at = Array.from({ length: n }, (_, idx) => Math.round(1 + ((lastAt - 1) * idx) / (n - 1)))

  // Cuánto: T1 corto y caliente; el resto se reparte hasta llenar la taza (más volumen enfría más lento, DOC_AGUA §2).
  const available = beverageG
  const first = Math.min(floor5(i.firstMl), cupCap)
  const rest = Math.min(cupCap, floor5((available - first) / (n - 1)))
  const ml = [first, ...Array.from({ length: n - 1 }, () => rest)]
  const servedMl = ml.reduce((a, b) => a + b, 0)

  const times: ServingTime[] = targets.map((t, idx) => {
    const jarraC = Math.round(tempAfter(at[idx], start, i.ambientC, k))
    const cupC = jarraC - drop
    const isFirst = idx === 0
    const isLast = idx === n - 1
    return {
      index: idx + 1,
      ml: ml[idx],
      atMin: at[idx],
      targetC: t.c,
      rangeC: t.range,
      jarraC,
      cupC,
      title: `Tiempo ${idx + 1}`,
      instruction: `Sirve ${ml[idx]} ml. Vigila la temperatura: ~${t.c} °C es el ideal para este tiempo.`,
      why: isFirst
        ? 'Cerca de 68–70 °C nadie calificó el café como demasiado frío (UC Davis, 2022).'
        : isLast
          ? 'Sigue en la parte alta de la ventana ideal (70 → 55 °C). En el World Brewers Cup se evalúa si el café se sostiene al enfriarse.'
          : 'Parte alta de la ventana ideal de 70 a 55 °C.',
      observe: isFirst
        ? 'Huele y anota lo primero que notas: es tu referencia.'
        : isLast
          ? 'Compara con el tiempo 1: ¿se sostiene?'
          : 'Fíjate si la acidez y los florales se leen distinto que en el tiempo 1.',
      evidence: { temp: isFirst ? 'medida' : 'heuristica', minutes: 'hipotesis', volume: 'heuristica' },
    }
  })

  const warnings: string[] = []
  const notes = [
    'Temperaturas de jarra y taza estimadas con la ley de Newton (±3–5 °C). Con termómetro, manda la lectura.',
    'Si la taza está más caliente que el ideal, espera unos segundos antes de sorber.',
  ]
  if (beverageEstimated) notes.push(`Café en la jarra estimado (${beverageG} g). Pesa la jarra para el dato real.`)

  return {
    beverageG,
    beverageEstimated,
    servedMl,
    leftoverMl: Math.max(0, available - servedMl),
    aroma: {
      text: 'Huele ahora, apenas sirves.',
      why: 'En el World Brewers Cup el aroma se evalúa al servir porque su intensidad baja con la temperatura.',
    },
    times,
    warnings,
    notes,
  }
}

// ─── Maridaje (solo los casos documentados en DOC_AGUA §3) ────────────────────────────────────

export interface Pairing {
  yes: string[]
  no: string[]
  sourceNote: string
}

export const GENERAL_PAIRING_RULES = {
  always: ['Agua para limpiar el paladar entre tiempos.', 'Prueba el bocado antes del café.'],
  never: ['Ceviche y mariscos', 'Picante', 'Ajo', 'Cítricos fuertes'],
} as const

export function pairingFor(c: { variety?: string | null; name?: string | null; process?: string | null }): Pairing | null {
  const norm = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const text = `${norm(c.variety)} ${norm(c.name)} ${norm(c.process)}`
  if (/\b(geisha|gesha)\b/.test(text)) {
    return {
      yes: ['Pan de yuca o de almidón', 'Queso fresco suave', 'Madeleines o galletas de mantequilla', 'Durazno o tarta de frutos rojos', 'Chocolate Nacional ecuatoriano, porción pequeña'],
      no: ['Chocolate pesado o muy dulce', 'Platos muy especiados'],
      sourceNote: 'Reglas generales con respaldo editorial (SCA 25 Magazine, Perfect Daily Grind); bocados específicos de tostadores.',
    }
  }
  if (/kopi\s*luwak|luwak/.test(text)) {
    return {
      yes: ['Chocolate oscuro ≥70 %', 'Queso madurado', 'Nueces o almendras', 'Dátiles', 'Postres de caramelo'],
      no: ['Cítricos', 'Chocolate blanco', 'Cosas muy dulces'],
      sourceNote: 'Esta guía viene de vendedores de Kopi Luwak.',
    }
  }
  return null
}
