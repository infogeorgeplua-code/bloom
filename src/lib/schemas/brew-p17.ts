/**
 * P-17 (bloque A, paso 4): lo que cada BrewSession guarda del motor v2 para poder aprender.
 * Café declarado, configuración, perfil, reglas aplicadas, sello de confianza y cata por momento.
 * Los tipos salen del motor (`@/lib/recipe-engine`); estos esquemas los validan en Dexie y en el sync,
 * y el compilador comprueba que no se separen del motor.
 */
import { z } from 'zod'
import type {
  AppliedRule as EngineAppliedRule,
  CoffeeInput as EngineCoffeeInput,
  Confidence as EngineConfidence,
  Evidence as EngineEvidence,
  Moment as EngineMoment,
  Profile as EngineProfile,
  Symptom as EngineSymptom,
} from '@/lib/recipe-engine'
import { ProcessType, RoastLevel, VarietyId } from './coffee'

export const EngineEvidenceSchema = z.enum(['SCA', 'CAMP', 'FAB', 'TUYO', 'TOST', 'COM', 'INF'])
export const ConfidenceLevel = z.enum(['base_solida', 'base_media', 'experimental'])
export const ProfileSchema = z.enum(['equilibrio_redondez', 'claridad_ligereza', 'dulzor', 'floral_frutal', 'cuerpo', 'intensidad'])
export const MomentSchema = z.enum(['caliente', 'tibio', 'al_enfriarse'])
export const SymptomSchema = z.enum([
  'acido_punzante', 'salado', 'aguado', 'final_corto',
  'amargo', 'astringente', 'seco', 'plano',
  'debil_pero_rico', 'demasiado_intenso', 'sabor_extrano',
  'me_gusta',
])

export const BrewCoffeeInput = z.object({
  source: z.enum(['stock', 'sin_registrar']),
  name: z.string().max(80).optional(),
  roast: RoastLevel,
  process: ProcessType.nullable(),
  variety: VarietyId.nullable(),
  altitudeM: z.number().int().min(0).max(3000).nullable(),
  daysSinceRoast: z.number().int().min(0).nullable(),
  tags: z.array(z.string()),
})

export const AppliedRuleSchema = z.object({
  id: z.string(),
  label: z.string(),
  dTempC: z.number(),
  dClicks: z.number(),
  ev: EngineEvidenceSchema,
})

export const BrewConfidence = z.object({ min: EngineEvidenceSchema, level: ConfidenceLevel })

/** Un momento de la cata (D-36): síntomas, y la temperatura medida o estimada (~). */
export const TastingMoment = z.object({
  symptoms: z.array(SymptomSchema),
  tempC: z.number().nullable(),
  /** true = estimada con el modelo de enfriamiento (badge "~"); false = termómetro */
  tempEstimated: z.boolean(),
})
export const BrewTasting = z.object({
  caliente: TastingMoment.optional(),
  tibio: TastingMoment.optional(),
  al_enfriarse: TastingMoment.optional(),
})
export type BrewTasting = z.infer<typeof BrewTasting>

/** Campos P-17 de una BrewSession. Todos opcionales: los brews de antes no los tienen (null). */
export const BrewP17Fields = z.object({
  coffeeInput: BrewCoffeeInput.nullable().optional(),
  configId: z.string().nullable().optional(),
  profile: ProfileSchema.nullable().optional(),
  rules: z.array(AppliedRuleSchema).nullable().optional(),
  confidence: BrewConfidence.nullable().optional(),
  tasting: BrewTasting.nullable().optional(),
})
export type BrewP17Fields = z.infer<typeof BrewP17Fields>

// ── El compilador comprueba que estos esquemas no se separen del motor ──
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never
const _checks: [
  Same<z.infer<typeof EngineEvidenceSchema>, EngineEvidence>,
  Same<z.infer<typeof ConfidenceLevel>, EngineConfidence>,
  Same<z.infer<typeof ProfileSchema>, EngineProfile>,
  Same<z.infer<typeof MomentSchema>, EngineMoment>,
  Same<z.infer<typeof SymptomSchema>, EngineSymptom>,
  Same<z.infer<typeof AppliedRuleSchema>, EngineAppliedRule>,
  Same<Omit<z.infer<typeof BrewCoffeeInput>, 'name'>, Omit<EngineCoffeeInput, 'name'>>,
] = [true, true, true, true, true, true, true]
void _checks
