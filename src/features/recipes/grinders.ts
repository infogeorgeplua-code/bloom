/**
 * Molino (P-17, D-39): único molino, 1Zpresso K-Ultra. Ningún otro molino queda en la app.
 * Notación y rangos: bloom-motor-de-recetas §2 y §3.1. Los clics base por configuración viven en el
 * motor v2 (`BASE_CLICKS` de `@/lib/recipe-engine`): aquí no se repiten.
 * Bloom guarda clics enteros desde el cero de fábrica y muestra `v.n.c` con `kUltra(clics, offset)`.
 */
import { BASE_CLICKS, kUltra, type Evidence, type Family } from '@/lib/recipe-engine'
import type { GrinderSetup } from '@/lib/schemas/coffee'
import type { Method } from '@/lib/schemas/recipe-seed'

export const K_ULTRA_ID = 'k-ultra'

export const K_ULTRA = {
  id: K_ULTRA_ID,
  name: '1Zpresso K-Ultra',
  micronsPerClick: 20,
  clicksPerNumber: 10,
  clicksPerTurn: 100,
  /**
   * Rango K-Ultra por método, desde el cero de fábrica (bloom-motor §3.1, guía «Ratios de café»).
   * V60: el rango es con papel; con Able Kone tu punto (100) queda por encima (P-17 §5.1b).
   */
  ranges: {
    v60: { min: 53, max: 92, note: 'con papel', ev: 'TOST' },
    switch: { min: 54, max: 122, note: null, ev: 'TOST' },
    aeropress: { min: 43, max: 126, note: null, ev: 'TOST' },
    sifon: { min: 50, max: 105, note: null, ev: 'TOST' },
  } satisfies Record<Family, { min: number; max: number; note: string | null; ev: Evidence }>,
  /** Un cambio de molienda de la brújula = 3 clics (P-17 §8.3, `changeFor`). */
  clicksPerStep: 3,
} as const

/** Tope de ajuste: el borde de los rangos publicados (43–126). Fuera de ahí Bloom no propone. */
export const K_ULTRA_LIMITS = {
  min: Math.min(...Object.values(K_ULTRA.ranges).map((r) => r.min)),
  max: Math.max(...Object.values(K_ULTRA.ranges).map((r) => r.max)),
}

/** Setup por defecto: K-Ultra con el cero de fábrica (P-65, antes "P-35" en P-17: `offset_cero = 0` hasta calibrar). */
export function kUltraSetup(offsetZero = 0): GrinderSetup {
  return { presetId: K_ULTRA_ID, name: K_ULTRA.name, offsetZero }
}

/** Lo que muestra la UI: `0.7.3` con tu cero calibrado. */
export const kUltraLabel = (clicks: number, g: GrinderSetup | null) => kUltra(clicks, g?.offsetZero ?? 0)

/**
 * Clics de partida para las recetas del flujo anterior (por método, sin filtro): la configuración
 * de referencia de cada método en el motor v2. Espresso no tiene dato en K-Ultra → null (descriptor).
 */
const METHOD_CONFIG: Partial<Record<Method, string>> = { v60: 'v60-papel', aeropress: 'ap-metal', sifon: 'sifon-tela' }
export function baseClicksFor(method: Method): number | null {
  const id = METHOD_CONFIG[method]
  return id ? BASE_CLICKS[id].clicks : null
}

/**
 * Cualquier molino guardado antes de P-17 (el anterior u "Otro") pasa a K-Ultra con el cero de fábrica.
 * null también: George tiene un solo molino (D-39). Nunca convierte clics entre molinos (D-26).
 */
export function normalizeGrinder(raw: unknown): GrinderSetup {
  if (raw && typeof raw === 'object' && (raw as { presetId?: unknown }).presetId === K_ULTRA_ID) {
    const off = (raw as { offsetZero?: unknown }).offsetZero
    return kUltraSetup(typeof off === 'number' && Number.isInteger(off) ? off : 0)
  }
  return kUltraSetup(0)
}

/**
 * Paso de molienda para el aprendizaje (fase 4): 3 clics por paso dentro de los rangos publicados.
 * Medio paso = 1,5 → 2 clics (regla 4 del motor v2: ,5 se redondea alejándose de cero).
 */
export const K_ULTRA_GRIND_STEP = { clicksPerStep: K_ULTRA.clicksPerStep, minClicks: K_ULTRA_LIMITS.min, maxClicks: K_ULTRA_LIMITS.max, roundHalf: true }
