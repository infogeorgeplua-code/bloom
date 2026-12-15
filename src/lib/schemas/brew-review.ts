/**
 * P-18 §6 · BrewReview: lo que guarda la evaluación de la taza ("Evaluar receta", nombre interno Brew Review).
 * Respuestas crudas + copia del perfil, tueste y proceso, y un `snapshot` con la versión del modelo:
 * si mañana cambia la matriz, las tazas viejas conservan el resultado con que se evaluaron.
 * Por ahora solo vive en IndexedDB: Supabase no tiene la columna `review` (P-95).
 */
import { z } from 'zod'
import { ATTRS, DEFECT_ORDER, QUALITY_ORDER, type Attr, type FlavorDefect, type FlavorFamily, type QualityItem } from '@/lib/brew-review'
import { MomentSchema, ProfileSchema } from './brew-p17'
import { ProcessType, RoastLevel } from './coffee'

const LevelSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)])
const AnswerSchema = z.union([LevelSchema, z.literal('no_percibo'), z.literal('no_se')])
const FlavorFamilySchema = z.enum(['frutal', 'floral', 'dulce', 'cacao_frutos_secos', 'especiado', 'tostado', 'vegetal', 'fermentado', 'otros'])
const DefectSchema = z.enum(DEFECT_ORDER as unknown as [FlavorDefect, ...FlavorDefect[]])

export const ReviewStage = z.enum(['perfil', 'calidad', 'momentos', 'nota', 'completa'])
export type ReviewStage = z.infer<typeof ReviewStage>

export const ReviewSnapshot = z.object({
  status: z.enum(['conseguido', 'muy_cerca', 'a_medias', 'necesita_ajustes', 'incompleta']),
  pct: z.number().nullable(),
  pctShown: z.number().nullable(),
  coverage: z.number(),
  inRange: z.number(),
  answered: z.number(),
  quality: z.number().nullable(),
})

export const BrewReview = z.object({
  modelVersion: z.literal('P-18.1'),
  captureMoment: MomentSchema,
  /** null = receta sin perfil (autor, campeón o anterior a P-17): no hay Paso 3 de cumplimiento */
  profile: ProfileSchema.nullable(),
  roast: RoastLevel.nullable(),
  process: ProcessType.nullable(),
  attrs: z.partialRecord(z.enum(ATTRS as unknown as [Attr, ...Attr[]]), AnswerSchema),
  flavorFamilies: z.array(FlavorFamilySchema).max(3),
  quality: z.partialRecord(z.enum(QUALITY_ORDER as unknown as [QualityItem, ...QualityItem[]]), LevelSchema.nullable()),
  defect: DefectSchema.optional(),
  stage: ReviewStage,
  startedAt: z.number(),
  completedAt: z.number().optional(),
  durationMs: z.number().optional(),
  snapshot: ReviewSnapshot.optional(),
  /** Able Kone (P-17 bloque D): tiempo total en segundos y si rebalsó */
  drain: z.object({ totalS: z.number().int().min(0).max(3600), overflow: z.boolean() }).optional(),
})
export type BrewReview = z.infer<typeof BrewReview>

// El compilador comprueba que las familias del esquema no se separen de las de brew-review.ts
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never
const _check: Same<z.infer<typeof FlavorFamilySchema>, FlavorFamily> = true
void _check
