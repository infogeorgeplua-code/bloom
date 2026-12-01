import { z } from 'zod'
import { AdjustMeta } from './evaluation'

/**
 * Esquema de recetas (SDD §3.5 + spec P-15 §5.1 y §7, seed v2). P-15 manda donde choca con SDD §3.1/§3.5.
 */

/** Íconos de paso permitidos (DS §2.8). glass-water, flame y rotate-cw: TODO(ds-pendiente): P-30 */
export const StepIcon = z.enum(['list-checks', 'droplet', 'citrus', 'bean', 'sparkles', 'hourglass', 'gauge', 'glass-water', 'flame', 'rotate-cw'])
export type StepIcon = z.infer<typeof StepIcon>

/** 'stir' (P-15, D-21): paso con tiempo sin meta de gramos; `count` = veces que agitas */
export const StepType = z.enum(['prep', 'pour', 'wait', 'press', 'extract', 'stir'])
export type StepType = z.infer<typeof StepType>

/** Orden de empate y de los selectores: V60, AeroPress, Espresso, Sifón (P-15 §5.2) */
export const Method = z.enum(['v60', 'aeropress', 'espresso', 'sifon'])
export type Method = z.infer<typeof Method>
export const METHODS: Method[] = ['v60', 'aeropress', 'espresso', 'sifon']

/** Origen de una receta (spec P-15 §7). seed v1 → sistema; motor → motor; user → experimento */
export const RecipeOrigin = z.enum(['autor', 'campeon', 'referente', 'sistema', 'encontrada', 'experimento', 'motor'])
export type RecipeOrigin = z.infer<typeof RecipeOrigin>

/** Dónde se mide la temperatura (sifón: embudo o esfera; espresso: caldera) */
export const TempPoint = z.enum(['hervidor', 'camara_superior', 'esfera_inferior', 'caldera'])
export type TempPoint = z.infer<typeof TempPoint>

export const RecipeStep = z
  .object({
    id: z.string().min(1),
    type: StepType,
    name: z.string().min(1),
    icon: StepIcon,
    /** Solo prep: qué hacer con las manos libres. Puede llevar plantillas {blend.base.g}… (P-15 §4.3) */
    instruction: z.string().nullable(),
    /** Texto de propósito sensorial; null si no hay uno con fuente (S-16) */
    purpose: z.string().nullable(),
    technique: z.string().nullable(),
    /** Meta ACUMULADA en la báscula; null en prep, stir y pasos sin meta */
    targetG: z.number().positive().nullable(),
    /** Ventana de referencia en segundos desde t0; null en prep (D-10) */
    startS: z.number().nonnegative().nullable(),
    /** null permitido SOLO en el último paso con tiempo: lo termina el usuario (D-17, P-15 §5.1) */
    endS: z.number().positive().nullable(),
    /** Etiqueta corta de referencia ("1:10", "~1 min") */
    refLabel: z.string().nullable().default(null),
    optional: z.boolean(),
    /** 'stir': veces que agitas. null = sin conteo */
    count: z.number().int().positive().nullable().default(null),
  })
  .superRefine((s, ctx) => {
    const timed = s.type !== 'prep'
    if (timed && s.startS === null) ctx.addIssue({ code: 'custom', message: `${s.id}: un paso con tiempo necesita startS` })
    if (!timed && (s.startS !== null || s.endS !== null || s.targetG !== null)) {
      ctx.addIssue({ code: 'custom', message: `${s.id}: un paso prep no tiene ventana ni meta` })
    }
    if (timed && s.startS !== null && s.endS !== null && s.endS <= s.startS) {
      ctx.addIssue({ code: 'custom', message: `${s.id}: endS debe ser mayor que startS` })
    }
    if (s.type === 'stir' && s.targetG !== null) ctx.addIssue({ code: 'custom', message: `${s.id}: stir no lleva meta de gramos` })
    if (s.count !== null && s.type !== 'stir') ctx.addIssue({ code: 'custom', message: `${s.id}: count solo en stir` })
  })
export type RecipeStep = z.infer<typeof RecipeStep>

export const RecipeParams = z
  .object({
    doseG: z.number().positive(),
    /** Agua total (espresso: gramos en taza) */
    waterG: z.number().positive(),
    /** Ratio publicado (agua/dosis). Opcional en versiones previas a la v2 */
    ratio: z.number().positive().nullable().optional(),
    /** null solo si la fuente no publica temperatura (sifón Hario) */
    tempC: z.number().min(80).max(100).nullable(),
    tempRangeC: z.tuple([z.number(), z.number()]).nullable().default(null),
    tempPoint: TempPoint.default('hervidor'),
    tempNote: z.string().optional(),
    grind: z.object({ descriptor: z.string(), clicks: z.number().positive().nullable(), reference: z.string().nullable().optional() }),
    /** Mezclas de agua que acepta la receta; [] = la del Setup */
    waterBlendIds: z.array(z.string()).default([]),
    waterNote: z.string().optional(),
    steps: z.array(RecipeStep).min(2),
    /** null solo si la fuente no publica tiempo total; ambos o ninguno */
    totalMinS: z.number().positive().nullable(),
    totalMaxS: z.number().positive().nullable(),
    warnings: z.array(z.string()),
  })
  .superRefine((p, ctx) => {
    const firstTimed = p.steps.findIndex((s) => s.type !== 'prep')
    if (firstTimed < 0) ctx.addIssue({ code: 'custom', message: 'La receta necesita al menos un paso con tiempo' })
    // Los prep van primero (D-10)
    if (p.steps.slice(firstTimed).some((s) => s.type === 'prep')) {
      ctx.addIssue({ code: 'custom', message: 'Los pasos prep van antes de los pasos con tiempo' })
    }
    const timed = p.steps.slice(firstTimed)
    if (timed[0]?.startS !== 0) ctx.addIssue({ code: 'custom', message: 'El primer paso con tiempo empieza en 0 (t0)' })
    let lastTarget = 0
    for (let i = 0; i < timed.length; i++) {
      const s = timed[i]!
      const next = timed[i + 1]
      if (s.endS === null && next) ctx.addIssue({ code: 'custom', message: `${s.id}: endS null solo en el último paso con tiempo` })
      if (next && s.endS !== null && next.startS !== null && next.startS < s.endS) {
        ctx.addIssue({ code: 'custom', message: `${s.id} y ${next.id} se solapan` })
      }
      if (s.targetG !== null) {
        if (s.targetG <= lastTarget) ctx.addIssue({ code: 'custom', message: `${s.id}: la meta acumulada debe crecer` })
        lastTarget = s.targetG
      }
    }
    if ((p.totalMinS === null) !== (p.totalMaxS === null)) ctx.addIssue({ code: 'custom', message: 'totalMinS y totalMaxS: ambos o ninguno' })
    if (p.totalMinS !== null && p.totalMaxS !== null && p.totalMaxS < p.totalMinS) {
      ctx.addIssue({ code: 'custom', message: 'totalMaxS < totalMinS' })
    }
    if (p.tempC === null && p.tempRangeC === null && p.tempPoint !== 'esfera_inferior') {
      ctx.addIssue({ code: 'custom', message: 'Sin tempC hace falta tempRangeC (salvo agua recién hervida en la esfera)' })
    }
  })
export type RecipeParams = z.infer<typeof RecipeParams>

export const Traceability = z.object({
  kind: z.enum(['regla_tecnica', 'campeon', 'barista', 'historial', 'personal', 'autor']),
  label: z.string(),
  status: z.enum(['observado', 'verificado', 'inferido']),
  url: z.string().url().nullable(),
  urlsSecondary: z.array(z.string().url()).optional(),
  verifiedBy: z.string().optional(),
  verificationTodo: z.string().optional(),
  year: z.number().int().nullable(),
  championRef: z.string().nullable(),
})

export const Serving = z.object({ tiempos: z.number().int().min(3), firstMl: z.number().positive() })
export type Serving = z.infer<typeof Serving>

export const RecipeVersion = z
  .object({
    id: z.string().min(1),
    recipeId: z.string().min(1),
    number: z.number().int().positive(),
    parentVersionId: z.string().nullable(),
    status: z.enum(['active', 'locked', 'reverted']),
    method: Method,
    /** Versiones previas a la v2 no lo traen: la migración Dexie v3 lo completa (seed → sistema…) */
    origin: RecipeOrigin.optional(),
    objective: z.string().nullable(),
    coffeeId: z.string().nullable(),
    source: z.enum(['seed', 'engine', 'user']),
    seedVersion: z.string().nullable().optional(),
    /** Nombre visible: "Simpo Brew". Obligatorio si origin = 'autor' */
    name: z.string().min(1),
    author: z.object({ name: z.string().min(1) }).nullable().optional(),
    /** Oculta de los selectores; nunca se borra (hay brews que la referencian) */
    retired: z.boolean().optional(),
    params: RecipeParams,
    /** null = sin servicio (espresso) */
    serving: Serving.nullable().optional(),
    traceability: Traceability,
    /** Convenciones de Bloom sin fuente: se muestran como ~ */
    assumptions: z.array(z.string()).optional(),
    /** Tablas con que el motor generó la V1 ("P-14.1"); null en seed y en versiones previas a P-14.1 */
    engineVersion: z.string().nullable().optional(),
    /** Solo en versiones creadas por el motor de ajuste (fase 4) */
    adjustMeta: AdjustMeta.nullable().optional(),
    lockedAtEpochMs: z.number().nullable().optional(),
  })
  .superRefine((r, ctx) => {
    if (r.origin === 'autor' && !r.author?.name) ctx.addIssue({ code: 'custom', message: `${r.id}: receta de autor sin autor` })
  })
export type RecipeVersion = z.infer<typeof RecipeVersion>

// ── Agua y servicio del seed v2 (spec P-15 §4, §6) ───────────────────────

export const WaterSourceSeed = z.object({
  id: z.string(),
  label: z.string(),
  kind: z.string(),
  mgL: z.record(z.string(), z.number().nullable()),
  hardnessPpm: z.number().nullable(),
  alkalinityPpm: z.number().nullable(),
  alkalinityAltPpm: z.number().nullable().optional(),
  tdsMgL: z.number().optional(),
  ph: z.number().optional(),
  status: z.enum(['verificado', 'inferido', 'no_publicado']),
  source: z.string(),
  note: z.string().optional(),
})

export const WaterBlendSeed = z.object({
  id: z.string(),
  label: z.string(),
  parts: z.array(z.object({ sourceId: z.string(), pct: z.number().positive() })).min(1),
  author: z.string().optional(),
  note: z.string().optional(),
})

export const WaterUseDefaultSeed = z.object({
  kind: z.enum(['enjuague_y_precalentado', 'remojo_filtro_tela', 'precalentar_tazas', 'margen_hervidor']),
  g: z.number().optional(),
  gPerCup: z.number().optional(),
  fromKettle: z.boolean(),
})

export const RecipeSeedFile = z.object({
  _meta: z.object({ version: z.string(), updated: z.string() }).passthrough(),
  waterSources: z.array(WaterSourceSeed),
  waterBlends: z.array(WaterBlendSeed),
  waterPlanDefaults: z.object({ v60: z.array(WaterUseDefaultSeed), aeropress: z.array(WaterUseDefaultSeed), espresso: z.array(WaterUseDefaultSeed), sifon: z.array(WaterUseDefaultSeed) }).passthrough(),
  servingDefaults: z
    .object({
      tiempos: z.number(),
      personas: z.number(),
      windowMin: z.number(),
      drinkMin: z.number(),
      firstMl: z.number(),
      cupMaxMl: z.number(),
      notForMethods: z.array(Method),
    })
    .passthrough(),
  /** Receta predefinida ("Recomendado") por método: recipeId */
  defaultRecipeByMethod: z.record(Method, z.string()),
  setupDefaults: z.record(z.string(), z.unknown()).optional(),
  recipes: z.array(RecipeVersion).min(1),
})
export type RecipeSeedFile = z.infer<typeof RecipeSeedFile>
