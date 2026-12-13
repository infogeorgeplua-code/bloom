/**
 * Formulario "Agregar receta" (product §15 con los cambios de spec P-15 §2.4, P-15c): el borrador
 * en texto (lo que escribes) y su paso a una RecipeVersion validada con el esquema del seed.
 * Puro y testeado. Ningún número se inventa: lo que dejas vacío queda null o no se guarda.
 */
import { RecipeVersion, type Method, type RecipeStep, type StepIcon, type StepType, type TempPoint } from '@/lib/schemas/recipe-seed'

export type DraftOrigin = 'autor' | 'experimento'

export interface DraftStep {
  key: string
  type: StepType
  name: string
  /** Solo prep */
  instruction: string
  /** "0:45" desde el inicio; solo pasos con tiempo */
  start: string
  /** Meta acumulada en la báscula (g); solo pour */
  targetG: string
  /** Veces que agitas; solo stir */
  count: string
  technique: string
  purpose: string
}

export interface RecipeDraft {
  origin: DraftOrigin
  name: string
  author: string
  method: Method
  doseG: string
  waterG: string
  tempC: string
  grindDescriptor: string
  grindClicks: string
  /** "Termina antes de" (m:ss); vacío = la fuente no publica tiempo total */
  totalMax: string
  /** "No antes de" (m:ss), opcional */
  totalMin: string
  waterBlendIds: string[]
  tiempos: number
  firstMl: number
  useAsRecommended: boolean
  steps: DraftStep[]
}

export const STEP_TYPE_LABEL: Record<StepType, string> = {
  prep: 'Preparación',
  pour: 'Vertido',
  wait: 'Espera',
  stir: 'Agitar',
  press: 'Presión',
  extract: 'Extracción',
}

const ICON: Record<StepType, StepIcon> = {
  prep: 'list-checks',
  pour: 'droplet',
  wait: 'hourglass',
  stir: 'rotate-cw',
  press: 'gauge',
  extract: 'gauge',
}

let seq = 0
export const newStepKey = () => `new:${Date.now().toString(36)}${(seq++).toString(36)}`

export function emptyStep(type: StepType): DraftStep {
  return { key: newStepKey(), type, name: '', instruction: '', start: '', targetG: '', count: '', technique: '', purpose: '' }
}

export function emptyDraft(method: Method, author: string): RecipeDraft {
  return {
    origin: 'autor',
    name: '',
    author,
    method,
    doseG: '',
    waterG: '',
    tempC: '',
    grindDescriptor: '',
    grindClicks: '',
    totalMax: '',
    totalMin: '',
    waterBlendIds: [],
    tiempos: 3,
    firstMl: 40,
    useAsRecommended: false,
    steps: [emptyStep('prep'), { ...emptyStep('pour'), start: '0:00' }],
  }
}

/** "1:05" → 65; "45" → 45; vacío o inválido → null */
export function parseClock(text: string): number | null {
  const t = text.trim()
  if (!t) return null
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(t)
  if (m) return Number(m[1]) * 60 + Number(m[2])
  if (/^\d{1,4}$/.test(t)) return Number(t)
  return null
}

export function formatClock(s: number | null): string {
  if (s === null) return ''
  return `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`
}

/** Acepta coma decimal; vacío → null; texto inválido → NaN */
export function parseNum(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : Number.NaN
}

export function draftFromVersion(v: RecipeVersion, useAsRecommended: boolean): RecipeDraft {
  const p = v.params
  return {
    origin: v.origin === 'experimento' ? 'experimento' : 'autor',
    name: v.name,
    author: v.author?.name ?? '',
    method: v.method,
    doseG: String(p.doseG),
    waterG: String(p.waterG),
    tempC: p.tempC === null ? '' : String(p.tempC),
    grindDescriptor: p.grind.descriptor,
    grindClicks: p.grind.clicks === null ? '' : String(p.grind.clicks),
    totalMax: formatClock(p.totalMaxS),
    totalMin: p.totalMinS !== null && p.totalMinS !== p.totalMaxS ? formatClock(p.totalMinS) : '',
    waterBlendIds: [...p.waterBlendIds],
    tiempos: v.serving?.tiempos ?? 3,
    firstMl: v.serving?.firstMl ?? 40,
    useAsRecommended,
    steps: p.steps.map((s) => ({
      key: s.id,
      type: s.type,
      name: s.name,
      instruction: s.instruction ?? '',
      start: formatClock(s.startS),
      targetG: s.targetG === null ? '' : String(s.targetG),
      count: s.count === null ? '' : String(s.count),
      technique: s.technique ?? '',
      purpose: s.purpose ?? '',
    })),
  }
}

const TEMP_POINT: Record<Method, TempPoint> = { v60: 'hervidor', aeropress: 'hervidor', espresso: 'caldera', sifon: 'camara_superior', switch: 'hervidor' }

export interface BuildContext {
  id: string
  recipeId: string
  number: number
  parentVersionId: string | null
}

export type BuildResult = { ok: true; version: RecipeVersion } | { ok: false; errors: string[] }

/** Borrador → RecipeVersion (source 'user'). Errores en español, para mostrarlos en el formulario. */
export function buildVersion(d: RecipeDraft, ctx: BuildContext): BuildResult {
  const errors: string[] = []
  const name = d.name.trim()
  const author = d.author.trim()
  if (!name) errors.push('Ponle nombre a la receta.')
  if (d.origin === 'autor' && !author) errors.push('Una receta de autor necesita autor.')
  const doseG = parseNum(d.doseG)
  const waterG = parseNum(d.waterG)
  if (doseG === null || Number.isNaN(doseG) || doseG <= 0) errors.push('Escribe los gramos de café.')
  if (waterG === null || Number.isNaN(waterG) || waterG <= 0) errors.push('Escribe los gramos de agua.')
  const tempC = parseNum(d.tempC)
  if (tempC !== null && (Number.isNaN(tempC) || tempC < 80 || tempC > 100)) errors.push('La temperatura va entre 80 y 100 °C.')
  if (tempC === null && d.method !== 'sifon') errors.push('Escribe la temperatura del agua.')
  if (!d.grindDescriptor.trim()) errors.push('Describe la molienda (por ejemplo, “media”).')
  const clicks = parseNum(d.grindClicks)
  if (clicks !== null && (Number.isNaN(clicks) || clicks <= 0)) errors.push('Los clicks son un número mayor que 0.')
  const totalMax = parseClock(d.totalMax)
  const totalMin = parseClock(d.totalMin)
  if (d.totalMax.trim() && totalMax === null) errors.push('Escribe el tiempo total como 2:30.')
  if (d.totalMin.trim() && totalMin === null) errors.push('Escribe el tiempo mínimo como 2:00.')
  if (totalMin !== null && totalMax === null) errors.push('Con “No antes de” también va “Termina antes de”.')

  const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'paso'
  const timed = d.steps.filter((s) => s.type !== 'prep')
  if (!timed.length) errors.push('Agrega al menos un paso con tiempo.')
  const firstTimed = d.steps.findIndex((s) => s.type !== 'prep')
  if (firstTimed >= 0 && d.steps.slice(firstTimed).some((s) => s.type === 'prep')) errors.push('Los pasos de preparación van antes de los pasos con tiempo.')

  const starts = timed.map((s) => parseClock(s.start))
  const steps: RecipeStep[] = d.steps.map((s, i) => {
    const label = `Paso ${i + 1}`
    if (!s.name.trim()) errors.push(`${label}: ponle nombre.`)
    const id = s.key.startsWith('new:') ? `${slug(name)}-${i + 1}-${s.key.slice(-4)}` : s.key
    if (s.type === 'prep') {
      return {
        id,
        type: 'prep',
        name: s.name.trim() || label,
        icon: ICON.prep,
        instruction: s.instruction.trim() || null,
        purpose: null,
        technique: null,
        targetG: null,
        startS: null,
        endS: null,
        refLabel: null,
        optional: false,
        count: null,
      }
    }
    const t = timed.indexOf(s)
    const startS = starts[t] ?? null
    if (startS === null) errors.push(`${label}: escribe cuándo empieza (m:ss).`)
    const nextStart = starts[t + 1]
    const endS = nextStart !== undefined ? nextStart : totalMax !== null && startS !== null && totalMax > startS ? totalMax : null
    const target = s.type === 'pour' ? parseNum(s.targetG) : null
    if (s.type === 'pour' && (target === null || Number.isNaN(target) || target <= 0)) errors.push(`${label}: escribe hasta cuántos gramos viertes.`)
    const count = s.type === 'stir' ? parseNum(s.count) : null
    if (count !== null && (Number.isNaN(count) || !Number.isInteger(count) || count <= 0)) errors.push(`${label}: las veces son un número entero.`)
    return {
      id,
      type: s.type,
      name: s.name.trim() || label,
      icon: ICON[s.type],
      instruction: null,
      purpose: s.purpose.trim() || null,
      technique: s.technique.trim() || null,
      targetG: target !== null && !Number.isNaN(target) ? target : null,
      startS,
      endS,
      refLabel: null,
      optional: false,
      count: count !== null && !Number.isNaN(count) ? count : null,
    }
  })
  if (errors.length) return { ok: false, errors: [...new Set(errors)] }

  const candidate = {
    id: ctx.id,
    recipeId: ctx.recipeId,
    number: ctx.number,
    parentVersionId: ctx.parentVersionId,
    status: 'active' as const,
    method: d.method,
    origin: d.origin,
    objective: null,
    coffeeId: null,
    source: 'user' as const,
    seedVersion: null,
    name,
    author: d.origin === 'autor' ? { name: author } : null,
    retired: false,
    params: {
      doseG: doseG!,
      waterG: waterG!,
      ratio: Math.round((waterG! / doseG!) * 10) / 10,
      tempC,
      tempRangeC: null,
      // Sifón sin temperatura: agua recién hervida en la esfera (como Hario)
      tempPoint: tempC === null ? ('esfera_inferior' as const) : TEMP_POINT[d.method],
      grind: { descriptor: d.grindDescriptor.trim(), clicks: clicks ?? null },
      waterBlendIds: d.method === 'espresso' ? [] : d.waterBlendIds,
      steps,
      totalMinS: totalMax === null ? null : (totalMin ?? totalMax),
      totalMaxS: totalMax,
      warnings: [],
    },
    serving: d.method === 'espresso' ? null : { tiempos: d.tiempos, firstMl: d.firstMl },
    traceability: {
      kind: d.origin === 'autor' ? ('autor' as const) : ('personal' as const),
      label: d.origin === 'autor' ? `Receta de autor · ${name} · ${author}` : `Experimento · ${name}`,
      status: 'observado' as const,
      url: null,
      year: null,
      championRef: null,
    },
    engineVersion: null,
    adjustMeta: null,
    lockedAtEpochMs: null,
  }
  const parsed = RecipeVersion.safeParse(candidate)
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.map((i) => friendly(i.message)) }
  return { ok: true, version: parsed.data }
}

/** Los mensajes del esquema hablan de ids; en el formulario se leen así */
function friendly(message: string): string {
  if (message.includes('la meta acumulada debe crecer')) return 'Las metas de gramos tienen que ir creciendo, paso a paso.'
  if (message.includes('se solapan') || message.includes('endS debe ser mayor')) return 'Cada paso tiene que empezar después del anterior.'
  if (message.includes('El primer paso con tiempo empieza en 0')) return 'El primer paso con tiempo empieza en 0:00.'
  if (message.includes('totalMaxS < totalMinS')) return '“No antes de” tiene que ser menor que “Termina antes de”.'
  if (message.includes('min(2)') || message.includes('>=2') || message.includes('at least 2')) return 'La receta necesita al menos dos pasos.'
  return message
}
