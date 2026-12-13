/**
 * Cálculos de receta que no son "el motor": límites de temperatura por método y techo por ebullición
 * local, definición de ratio, redondeo de agua, reescalado de metas y frescura del café.
 * P-17: los usan el motor v2 (`@/lib/recipe-engine`), el aprendizaje (fase 4) y las fichas de café.
 * Salieron del motor P-14.1 (hoy `features/recipes/*.legacy.ts`) para que no haya dos versiones.
 * La frescura sale del motor v2 (bloom-motor §3.6): no hay otra tabla de ventanas.
 */
import type { Method, RecipeStep } from '@/lib/schemas/recipe-seed'
import { freshnessRow, type Roast } from '@/lib/recipe-engine'

/**
 * Vocabulario de evidencia de P-14.1 que usan agua y servicio (P-15) y el aprendizaje (fase 4).
 * El motor v2 tiene el suyo (SCA · CAMP · FAB · TUYO · TOST · COM · INF).
 */
export type Evidence =
  | 'mecanica' //   aritmética o física verificable (balance de masa, presión atmosférica)
  | 'medida' //     estudio sensorial revisado por pares, en ese mismo método
  | 'heuristica' // práctica profesional consistente o extrapolación razonable, sin ensayo controlado
  | 'hipotesis' //  plausible, no demostrada; solo con ENABLE_HYPOTHESIS_RULES

// ─── Temperatura: límites por método y techo por altitud de preparación ───────────────────────

/** Guardrails, no recomendaciones. Seeds de product §9: V60 92, AeroPress 88, espresso 93. */
export const TEMP_LIMITS_BY_METHOD: Record<Method, [number, number]> = {
  sifon: [85, 100], //   guardrail (spec P-15 §5.2): Blue Bottle 85–90 °C, Hario agua recién hervida
  v60: [85, 96], //       centro SCA filtrado 94 ± 2 °C en contacto [SCA_2018]
  aeropress: [80, 96], // recetas WAC 84–96 °C; instrucción clásica 80 °C [WAC_SEEDS]
  espresso: [88, 96], //  rango ensayado en [ANDUEZA_2003]
  switch: [85, 96], //    1.ª fase: bloom-motor §3.2, nota Switch (la 2.ª fase a 70 °C va aparte)
}

/** Hervidor abierto = la ebullición local es el techo. La caldera de espresso está presurizada. */
export const OPEN_KETTLE: Record<Method, boolean> = { v60: true, aeropress: true, sifon: true, espresso: false, switch: true }

/**
 * Punto de ebullición del agua (°C) a una altitud (m). Atmósfera estándar + ecuación de Antoine.
 * Es una estimación: el clima mueve la presión ±1 hPa-decenas. Guayaquil ~100, Cuenca ~91,5, Quito ~90,5.
 * null si no se conoce la altitud: no se infiere.
 */
export function localBoilingPointC(altitudeM: number | null | undefined): number | null {
  if (altitudeM == null || !Number.isFinite(altitudeM)) return null
  const h = Math.max(0, altitudeM)
  const pressurePa = 101325 * Math.pow(1 - 2.25577e-5 * h, 5.25588)
  const mmHg = pressurePa / 133.322
  const t = 1730.63 / (8.07131 - Math.log10(mmHg)) - 233.426
  return Math.round(t * 10) / 10
}

export interface ClampedTemp {
  tempC: number
  cappedBy: 'metodo_min' | 'metodo_max' | 'ebullicion' | null
  /** Texto para la UI cuando el techo físico recorta la receta. */
  warning: string | null
}

/** Aplica límites del método y, en hervidor abierto, el techo de ebullición local (redondeado a 0,5 hacia abajo). */
export function clampTempC(targetC: number, method: Method, prepAltitudeM: number | null | undefined): ClampedTemp {
  const [min, max] = TEMP_LIMITS_BY_METHOD[method]
  const boiling = OPEN_KETTLE[method] ? localBoilingPointC(prepAltitudeM) : null
  const ceiling = boiling == null ? max : Math.min(max, Math.floor(boiling * 2) / 2)

  if (targetC > ceiling) {
    const byBoiling = boiling != null && ceiling < max
    return {
      tempC: ceiling,
      cappedBy: byBoiling ? 'ebullicion' : 'metodo_max',
      warning: byBoiling
        ? `A tu altitud el agua hierve a ~${fmt(boiling)} °C. La receta pedía ${fmt(targetC)} °C; usamos ${fmt(ceiling)} °C.`
        : null,
    }
  }
  if (targetC < min) return { tempC: min, cappedBy: 'metodo_min', warning: null }
  return { tempC: targetC, cappedBy: null, warning: null }
}

const fmt = (n: number) => n.toLocaleString('es-EC', { maximumFractionDigits: 1 })

// ─── Ratio por método ──────────────────────────────────────────────────────────────────────────

/** Qué divide cada método. El bypass nunca entra en 'agua_extraccion'. */
export const RATIO_DEFINITION: Record<Method, 'agua_extraccion_sobre_dosis' | 'bebida_en_taza_sobre_dosis'> = {
  v60: 'agua_extraccion_sobre_dosis', //      240 / 15 = 16
  aeropress: 'agua_extraccion_sobre_dosis', // 200 / 15 = 13,3 (seed sin bypass)
  espresso: 'bebida_en_taza_sobre_dosis', //  36 / 18 = 2
  sifon: 'agua_extraccion_sobre_dosis', //    300 / 20 = 15 (spec P-15 §5.2)
  switch: 'agua_extraccion_sobre_dosis',
}

/** Filtrado en gramos enteros; espresso (bebida en taza) con un decimal: 32,4 g */
export function roundWater(method: Method, g: number): number {
  return RATIO_DEFINITION[method] === 'bebida_en_taza_sobre_dosis' ? Math.round(g * 10) / 10 : Math.round(g)
}

/** Reescala las metas acumuladas al nuevo total de agua (siempre crecientes; la última = el total) */
export function scaleTargets(steps: RecipeStep[], fromWater: number, toWater: number, method: Method): RecipeStep[] {
  if (fromWater === toWater) return steps
  let last = 0
  return steps.map((s) => {
    if (s.targetG === null) return s
    const isLast = s.targetG === fromWater
    const scaled = isLast ? toWater : roundWater(method, (s.targetG * toWater) / fromWater)
    const t = Math.max(last + (method === 'espresso' ? 0.1 : 1), scaled)
    last = t
    return { ...s, targetG: t }
  })
}

// ─── Frescura (del motor v2) ───────────────────────────────────────────────────────────────────

/** Días enteros entre dos fechas ISO (yyyy-mm-dd); nunca negativo */
export function daysSinceRoast(roastDateISO: string, todayISO: string): number {
  const day = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))
  return Math.max(0, Math.round((day(todayISO) - day(roastDateISO)) / 86_400_000))
}

/** Estados de UI de la ficha. Orientativos: nunca bloquean un café ni dicen "caducó". */
export type RoastWindowState = 'reposo' | 'en_ventana' | 'fuera_de_ventana'

export interface RoastWindow {
  days: number
  state: RoastWindowState
}

/**
 * Frescura según el motor v2 (bloom-motor §3.6):
 * - reposo: 0–3 días (muy fresco), o tueste ligero/claro con menos de 7 días (aviso de reposo).
 * - fuera de ventana: más de 30 días (maduro).
 * - en ventana: el resto (ideal o estable).
 */
export function roastWindow(roastDateISO: string, todayISO: string, roast: Roast | null): RoastWindow {
  const days = daysSinceRoast(roastDateISO, todayISO)
  const fr = freshnessRow(days).id
  const lightRest = (roast === 'ligero' || roast === 'claro') && days < 7
  const state: RoastWindowState = fr === 'muy_fresco' || lightRest ? 'reposo' : fr === 'maduro' ? 'fuera_de_ventana' : 'en_ventana'
  return { days, state }
}
