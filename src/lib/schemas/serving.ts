import { z } from 'zod'

/**
 * Lo servido en la pantalla "Sirve en 3 tiempos" (spec P-15 §6 y §7, D-23).
 * Se guarda en la BrewSession y se sincroniza (migración SQL 3).
 */
export const ServedTime = z.object({
  index: z.number().int().min(1),
  ml: z.number().min(0),
  servedAtEpochMs: z.number().nullable(),
  /** Solo con termómetro (Setup). null = sin lectura */
  measuredC: z.number().min(0).max(100).nullable(),
})
export type ServedTime = z.infer<typeof ServedTime>

export const BrewServing = z.object({
  beverageG: z.number().min(0),
  /** false = estimado (agua − retención × dosis) */
  beverageMeasured: z.boolean(),
  times: z.array(ServedTime).max(12),
})
export type BrewServing = z.infer<typeof BrewServing>
