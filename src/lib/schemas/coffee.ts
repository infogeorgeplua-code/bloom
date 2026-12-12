import { z } from 'zod'
import { VARIETY, type Process, type Roast, type Variety } from '@/lib/recipe-engine'

/** Fichas de café, bolsas y Setup (fase 3, P-25). Campo desconocido = null, nunca "N/A". */

/**
 * P-17 (D-31): tuestes, procesos y variedades del motor v2 (`@/lib/recipe-engine`). Los enums se
 * comprueban contra los tipos del motor al compilar: si el motor cambia, esto no compila.
 * "Sin registro" = null (choque 4, George 12-dic: el antiguo "otro" migra a null).
 */
export const ProcessType = z.enum([
  'lavado', 'honey', 'natural', 'anaerobico', 'cofermentado',
  'nitrogeno', 'descascarado_humedo', 'descafeinado', 'kopi_luwak',
])
export type ProcessType = z.infer<typeof ProcessType>

export const RoastLevel = z.enum(['ligero', 'claro', 'medio', 'medio_oscuro', 'oscuro'])
export type RoastLevel = z.infer<typeof RoastLevel>

/** Variedad para el motor (choque 4): campo aparte del texto libre `variety`, que queda como nota. */
export const VarietyId = z.enum([
  'geisha', 'etiope', 'sl28_sl34', 'sidra', 'pink_bourbon', 'chiroso',
  'bourbon_typica_caturra', 'castillo', 'ombligon', 'pacamara_maragogype', 'gayo',
])
export type VarietyId = z.infer<typeof VarietyId>

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never
const _sameProcess: Same<ProcessType, Process> = true
const _sameRoast: Same<RoastLevel, Roast> = true
const _sameVariety: Same<VarietyId, Variety> = true
void [_sameProcess, _sameRoast, _sameVariety]

/** Nombres en pantalla (P-17 §3). Kopi Luwak siempre con su nombre (§3.1). */
/** Proceso sin dato (null). George (12 dic): "Sin registro", en lugar del antiguo "Otro". */
export const PROCESS_NONE_LABEL = 'Sin registro'

export const PROCESS_LABEL: Record<ProcessType, string> = {
  lavado: 'Lavado',
  honey: 'Honey',
  natural: 'Natural',
  anaerobico: 'Anaeróbico',
  cofermentado: 'Co-fermentado',
  nitrogeno: 'Macerado con nitrógeno',
  descascarado_humedo: 'Descascarado húmedo',
  descafeinado: 'Descafeinado',
  kopi_luwak: 'Kopi Luwak',
}

export const ROAST_LABEL: Record<RoastLevel, string> = {
  ligero: 'Ligero (muy claro)',
  claro: 'Claro',
  medio: 'Medio',
  medio_oscuro: 'Medio-oscuro',
  oscuro: 'Oscuro',
}

/** Las etiquetas salen de la tabla del motor (bloom-motor §3.5): una sola fuente. */
export const VARIETY_LABEL: Record<VarietyId, string> = Object.fromEntries(
  VarietyId.options.map((v) => [v, VARIETY[v].label]),
) as Record<VarietyId, string>

/**
 * Lectura de la variedad desde el texto libre (migración v4): solo cuando el texto nombra una sola
 * variedad sin ambigüedad. Si no, null ("Sin registro"): no se adivina.
 */
const VARIETY_WORDS: Array<[VarietyId, RegExp]> = [
  ['geisha', /\bg[ée]i?sha\b/i],
  ['sl28_sl34', /\bsl[- ]?(28|34)\b/i],
  ['pink_bourbon', /\bpink\s+bourbon\b/i],
  ['sidra', /\bsidra\b/i],
  ['chiroso', /\bchiroso\b/i],
  ['castillo', /\bcastillo\b/i],
  ['ombligon', /\bomblig[oó]n\b/i],
  ['pacamara_maragogype', /\b(pacamara|maragog[iy]pe)\b/i],
  ['gayo', /\b(gayo|abyssinia|catimor)\b/i],
  ['etiope', /\b(et[ií]ope|ethiopian|heirloom|landrace)\b/i],
  ['bourbon_typica_caturra', /\b(bourbon|typica|t[ií]pica|caturra)\b/i],
]
export function varietyIdFromText(text: string | null | undefined): VarietyId | null {
  if (!text) return null
  const hits = new Set<VarietyId>()
  for (const [id, re] of VARIETY_WORDS) if (re.test(text)) hits.add(id)
  if (hits.has('pink_bourbon')) hits.delete('bourbon_typica_caturra')
  return hits.size === 1 ? [...hits][0] : null
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** Lo que el formulario "Tengo un café nuevo" entrega (validado antes de guardar) */
export const CoffeeInput = z.object({
  name: z.string().trim().min(1, 'Ponle un nombre').max(80),
  roaster: z.string().trim().max(80).nullable(),
  originCountry: z.string().trim().max(60).nullable(),
  variety: z.string().trim().max(60).nullable(),
  /** P-17: variedad para el motor; null = "Sin registro". Opcional: un registro de antes sigue siendo válido */
  varietyId: VarietyId.nullable().optional(),
  process: ProcessType.nullable(),
  roastLevel: RoastLevel.nullable(),
  roastDateISO: z.string().regex(ISO_DATE, 'Fecha no válida').nullable(),
  altitudeM: z.number().int().min(0, 'Revisa la altitud').max(3000, 'Revisa la altitud').nullable(),
})
export type CoffeeInput = z.infer<typeof CoffeeInput>

export const BagInput = z.object({
  initialG: z.number().int().min(1, 'Revisa los gramos').max(5000, 'Revisa los gramos'),
})

export interface CoffeeRecord extends CoffeeInput {
  id: string
  createdAtEpochMs: number
  /** Oculto de la biblioteca (no se borra: sus brews siguen contando) */
  archived: boolean
}

export interface BagRecord {
  id: string
  coffeeId: string
  /** 1, 2, 3… por café */
  number: number
  initialG: number
  openedAtEpochMs: number
  status: 'active' | 'finished'
  finishedAtEpochMs: number | null
}

/** Ajuste manual de gramos (P-11, adelantado por P-25): positivo suma, negativo resta */
export interface StockAdjustmentRecord {
  id: string
  bagId: string
  deltaG: number
  createdAtEpochMs: number
  reason: 'manual'
}

/**
 * Molino (P-17, D-39): solo 1Zpresso K-Ultra. `offsetZero` = tu cero real (P-65, default 0).
 * Los clics base por configuración viven en el motor v2; aquí no se guardan.
 * Un Setup de antes (el anterior u "Otro") se normaliza al leerlo (`normalizeGrinder`).
 */
export const GrinderSetup = z.object({
  presetId: z.literal('k-ultra'),
  name: z.string().trim().min(1).max(60),
  offsetZero: z.number().int().min(-50).max(50),
})
export type GrinderSetup = z.infer<typeof GrinderSetup>

export const SiphonHeat = z.enum(['alcohol', 'butano', 'halogeno'])
export const SiphonFilter = z.enum(['tela', 'papel', 'metal'])

export const SetupRecord = z.object({
  grinder: GrinderSetup.nullable(),
  /** Altitud donde preparas, para el punto de ebullición (no la del cultivo) */
  brewAltitudeM: z.number().int().min(0).max(5000).nullable(),
  // Spec P-15 §5.4 y §6 (P-15c). Opcionales: un Setup de antes sigue siendo válido
  /** Con termómetro, el servicio pide la lectura de cada tiempo */
  thermometer: z.boolean().optional(),
  /** Taza que usas para servir, en ml (seed: 78) */
  cupMaxMl: z.number().int().min(40).max(500).optional(),
  siphon: z.object({ heat: SiphonHeat.nullable(), filter: SiphonFilter.nullable() }).optional(),
  /**
   * Tu agua (spec P-15 §4, P-15c): % de la base de cada mezcla (Tesalia = el resto) y gramos del
   * plan de agua por "método.uso". Sin dato, manda el seed.
   */
  water: z
    .object({
      blendBasePct: z.record(z.string(), z.number().int().min(50).max(100)).optional(),
      planG: z.record(z.string(), z.number().int().min(0).max(1000)).optional(),
    })
    .optional(),
  /** "Usar como Recomendado" (spec P-15 §2.4, D-19): recipeId por método. Sin dato, el del seed */
  recommendedByMethod: z.record(z.string(), z.string()).optional(),
  /** Tu nombre como autor de recetas (spec P-15 §2.1) */
  authorName: z.string().trim().max(60).nullable().optional(),
})
export type SetupRecord = z.infer<typeof SetupRecord>

export const EMPTY_SETUP: SetupRecord = { grinder: null, brewAltitudeM: null }

/**
 * Setup guardado antes de P-17: el molino (el anterior, "Otro" o ninguno) se reemplaza por el K-Ultra
 * antes de validar, para no perder el resto del Setup (altitud, agua, termómetro…).
 */
export function migrateSetupValue(raw: unknown, normalizeGrinder: (g: unknown) => GrinderSetup): unknown {
  if (!raw || typeof raw !== 'object') return raw
  return { ...(raw as Record<string, unknown>), grinder: normalizeGrinder((raw as { grinder?: unknown }).grinder) }
}
