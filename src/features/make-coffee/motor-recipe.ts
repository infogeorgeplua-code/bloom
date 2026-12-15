/**
 * P-17 bloque B (§6.1): de la salida del motor v2 a una receta que Brew Mode puede preparar.
 * Los números (dosis, agua, temperatura, clics, vertidos) son del motor; los pasos y sus tiempos
 * salen de la plantilla del método en el seed, escalada: V60 → kasuya-46, sifón → Blue Bottle,
 * AeroPress → base AeroPress, Switch → Kasuya híbrido (P-68, George 14 dic; tiempos con ~).
 * Lógica pura: sin Dexie ni React.
 */
import {
  BASE_CLICKS,
  CONFIGS,
  FAMILY_OF,
  METHOD,
  type BrewConfig,
  type CoffeeInput,
  type EngineOutput,
  type Family,
  type Profile,
} from '@/lib/recipe-engine'
import { daysSinceRoast } from '@/lib/recipe-math'
import { currentSeedRecipes } from '@/lib/recipes'
import { formatNumber } from '@/lib/format'
import type { CoffeeRecord } from '@/lib/schemas/coffee'
import type { MotorMeta, Method, RecipeParams, RecipeStep, RecipeVersion } from '@/lib/schemas/recipe-seed'

export const ENGINE_V2 = 'P-17'

export const FAMILY_METHOD: Record<Family, Method> = { v60: 'v60', switch: 'switch', aeropress: 'aeropress', sifon: 'sifon' }

/** Plantilla de pasos de cada familia (spec P-17 §6.1; el Switch desde P-68). */
export const TEMPLATE_RECIPE_ID: Record<Family, string | null> = {
  v60: 'kasuya-46',
  sifon: 'sifon-bluebottle',
  aeropress: 'base-aeropress',
  switch: 'kasuya-switch-hibrido',
}

export const configById = (id: string): { id: string; config: BrewConfig; label: string } | null => CONFIGS.find((c) => c.id === id) ?? null
/** George (13 dic): el V60 de Hario y el Hario Switch se distinguen por su nombre */
const CONFIG_NAME: Record<string, string> = {
  'v60-papel': 'Hario V60 · papel',
  'v60-able': 'Hario V60 · Able Kone',
  'v60c-papel': 'Hario V60 cerámico · papel',
  'switch-papel': 'Hario Switch · papel',
}
export const configLabel = (id: string): string => CONFIG_NAME[id] ?? configById(id)?.label ?? id

/** "Filtro: de papel para tu Hario V60" (George, 13 dic: según el método) */
const FILTER_NAME: Record<string, string> = { papel: 'de papel', able_kone: 'metálico Able Kone', metal_aeropress: 'disco metálico', tela: 'de tela' }
const BREWER_NAME: Record<string, string> = { v60: 'Hario V60', v60_ceramica: 'Hario V60 cerámico', switch: 'Hario Switch', aeropress: 'AeroPress', aeropress_go: 'AeroPress Go', sifon: 'sifón' }
export function filterLine(id: string): string | null {
  const c = configById(id)
  if (!c) return null
  return `Filtro: ${FILTER_NAME[c.config.filter] ?? c.config.filter} para tu ${BREWER_NAME[c.config.brewer] ?? c.config.brewer}`
}
export const familyOfConfig = (id: string): Family | null => {
  const c = configById(id)
  return c ? FAMILY_OF[c.config.brewer] : null
}
export const methodOfConfig = (id: string): Method | null => {
  const f = familyOfConfig(id)
  return f ? FAMILY_METHOD[f] : null
}

/** La versión vigente de la plantilla del método, ya con la capa de textos del seed */
export function templateFor(family: Family): RecipeVersion | null {
  const id = TEMPLATE_RECIPE_ID[family]
  return id ? (currentSeedRecipes().find((r) => r.recipeId === id) ?? null) : null
}

/**
 * Café del stock → lo que recibe el motor (§3 A). Sin tueste no hay receta: la pantalla lo pide.
 * Lo que declaras es observado; lo que falta queda null ("No sé"): el motor no aplica esa fila.
 */
export function coffeeInputFromRecord(c: CoffeeRecord, todayISO: string): CoffeeInput | null {
  if (!c.roastLevel) return null
  return {
    source: 'stock',
    name: c.name,
    roast: c.roastLevel,
    process: c.process,
    variety: c.varietyId ?? null,
    altitudeM: c.altitudeM,
    daysSinceRoast: c.roastDateISO && c.roastDateISO <= todayISO ? daysSinceRoast(c.roastDateISO, todayISO) : null,
    tags: [],
  }
}

/** Identidad de la receta del motor: café + configuración + perfil (R0, §6.4) */
export const motorRecipeId = (coffeeKey: string, configId: string, profile: Profile): string => `motor:${coffeeKey}:${configId}:${profile}`

export const MOTOR_TRACEABILITY: RecipeVersion['traceability'] = {
  kind: 'regla_tecnica',
  label: 'Motor de Bloom: receta calculada para tu café con reglas con fuente',
  status: 'inferido',
  url: null,
  year: null,
  championRef: null,
}

const g = (n: number) => formatNumber(n)

/** Partes de la proporción de la técnica híbrida (motor: "Abierta 60 g + 60 g; cerrar; resto a 70 °C") */
const SWITCH_OPEN_G = [60, 120]
const SWITCH_REF_WATER_G = 280

/** Metas abiertas del Switch escaladas al agua de hoy (en 280 g son 60 y 120, las del motor) */
export function switchTargets(waterG: number): [number, number, number] {
  const k = waterG / SWITCH_REF_WATER_G
  return [Math.round(SWITCH_OPEN_G[0]! * k), Math.round(SWITCH_OPEN_G[1]! * k), waterG]
}

const step = (s: Partial<RecipeStep> & Pick<RecipeStep, 'id' | 'type' | 'name' | 'icon'>): RecipeStep => ({
  instruction: null,
  purpose: null,
  technique: null,
  targetG: null,
  startS: null,
  endS: null,
  refLabel: null,
  optional: false,
  count: null,
  ...s,
})

/** Frases de la preparación de la plantilla que no llevan números (lo demás lo escribe el motor) */
function prepTail(template: RecipeVersion | null): string[] {
  const prep = template?.params.steps.find((s) => s.type === 'prep')
  return (prep?.instruction ?? '')
    .split(/\n|(?<=\.)\s+/)
    .map((x) => x.trim())
    .filter((x) => x && !/\d/.test(x))
}

function grindLine(out: EngineOutput): string {
  return `Muele ${g(out.doseG)} g a ${out.kUltra} (${out.clicks} clicks) en tu K-Ultra.`
}

/** Cambia los gramos y la temperatura de la plantilla por los de hoy (sifón) */
function scaleText(text: string | null, template: RecipeVersion, out: EngineOutput): string | null {
  if (!text) return text
  const swap = (s: string, from: number, to: string) => s.replace(new RegExp(`(^|[^\\d,])${String(from).replace('.', ',')} g`, 'g'), `$1${to} g`)
  let t = swap(text, template.params.waterG, g(out.waterG))
  t = swap(t, template.params.doseG, g(out.doseG))
  return t.replace(/\d+–\d+ °C/g, `${g(out.tempC)} °C`)
}

function v60Steps(out: EngineOutput, template: RecipeVersion): RecipeStep[] {
  const prep = step({ id: 'm-prep', type: 'prep', name: 'Prepara', icon: 'list-checks', instruction: [grindLine(out), `Agua a ${g(out.tempC)} °C.`, ...prepTail(template)].join('\n') })
  const tp = template.params.steps.filter((s) => s.type === 'pour')
  const wait = template.params.steps.filter((s) => s.type === 'wait')
  const targets = out.pours46 ?? []
  const pours = targets.map((target, i) => {
    const last = i === targets.length - 1
    // En tuestes oscuros el 60 % va en 2 vertidos: el último toma la ventana de los dos últimos del seed
    const src = last ? tp[tp.length - 1]! : tp[i]!
    const startS = last && targets.length < tp.length ? tp[i]!.startS : src.startS
    return { ...src, id: `m-p${i + 1}`, name: i === 0 ? src.name : `Vertido ${i + 1}`, startS, targetG: target, technique: `Vierte hasta ${g(target)} g.` }
  })
  return [prep, ...pours, ...wait.map((w) => ({ ...w }))]
}

function aeropressSteps(out: EngineOutput, template: RecipeVersion): RecipeStep[] {
  const prep = step({ id: 'm-prep', type: 'prep', name: 'Prepara', icon: 'list-checks', instruction: [grindLine(out), `Agua a ${g(out.tempC)} °C.`, ...prepTail(template)].join('\n') })
  const timed = template.params.steps.filter((s) => s.type !== 'prep')
  const pourIdx = timed.map((s, i) => (s.type === 'pour' ? i : -1)).filter((i) => i >= 0)
  return [
    prep,
    ...timed.map((s, i) => {
      if (s.type !== 'pour') return { ...s }
      const isBloom = i === pourIdx[0] && pourIdx.length > 1
      return { ...s, targetG: isBloom && out.bloom ? out.bloom.waterG : out.waterG }
    }),
  ]
}

function sifonSteps(out: EngineOutput, template: RecipeVersion): RecipeStep[] {
  return template.params.steps.map((s) => {
    let instruction = scaleText(s.instruction, template, out)
    // La molienda del motor va donde la plantilla dice "muele"
    if (instruction) instruction = instruction.replace(/muele (\d+(?:,\d+)?) g\./i, (_m, n: string) => `muele ${n} g a ${out.kUltra} (${out.clicks} clicks).`)
    return { ...s, instruction, technique: scaleText(s.technique, template, out) }
  })
}

/**
 * Switch híbrido de Kasuya (P-68): los tiempos de la plantilla (con ~) y las metas del motor. Las metas
 * abiertas escalan con el agua de hoy; las temperaturas son las del motor (1.ª fase y 2.ª a 70 °C).
 */
function switchSteps(out: EngineOutput, template: RecipeVersion | null): RecipeStep[] {
  const [a, b, total] = switchTargets(out.waterG)
  const t2 = out.tempPhase2C ?? 70
  const prep = step({
    id: 'm-prep',
    type: 'prep',
    name: 'Prepara',
    icon: 'list-checks',
    instruction: [
      grindLine(out),
      `Agua a ${g(out.tempC)} °C para la 1.ª fase.`,
      'Enjuaga el filtro con la válvula abierta, descarta el agua y tara.',
    ].join('\n'),
  })
  // Sin plantilla (no debería pasar): un solo paso que terminas tú
  if (!template) {
    return [
      prep,
      step({
        id: 'm-switch',
        type: 'pour',
        name: 'Switch híbrido',
        icon: 'droplet',
        targetG: total,
        startS: 0,
        endS: null,
        technique: `Válvula abierta: vierte hasta ${g(a)} g y luego hasta ${g(b)} g. Cierra la válvula y vierte hasta ${g(total)} g con el agua a ${g(t2)} °C. Abre y deja drenar.`,
      }),
    ]
  }
  const pours = template.params.steps.filter((x) => x.type === 'pour')
  const target = new Map(pours.map((p, i) => [p.id, [a, b, total][i] ?? total]))
  const tpl = template.params
  const swapNums = (text: string | null): string | null => {
    if (!text) return text
    let t = text
    for (const p of pours) t = t.replace(new RegExp(`(^|[^\\d,])${p.targetG} g`, 'g'), `$1${g(target.get(p.id)!)} g`)
    return t.replace(new RegExp(`${tpl.tempC} °C`, 'g'), `${g(out.tempC)} °C`).replace(/70 °C/g, `${g(t2)} °C`)
  }
  return [
    prep,
    ...tpl.steps
      .filter((x) => x.type !== 'prep')
      .map((x) => ({
        ...x,
        id: `m-${x.id}`,
        ...(x.type === 'pour' ? { targetG: target.get(x.id) ?? x.targetG } : {}),
        technique: swapNums(x.technique),
        instruction: swapNums(x.instruction),
      })),
  ]
}

/** Receta preparable (RecipeParams) a partir de la salida del motor */
export function motorParams(out: EngineOutput, meta: MotorMeta): RecipeParams {
  const template = templateFor(out.family)
  const steps =
    out.family === 'v60' && template
      ? v60Steps(out, template)
      : out.family === 'aeropress' && template
        ? aeropressSteps(out, template)
        : out.family === 'sifon' && template
          ? sifonSteps(out, template)
          : switchSteps(out, template)
  const templateWarnings = out.family === 'sifon' && template ? template.params.warnings.map((w) => scaleText(w, template, out)!) : []
  return {
    doseG: out.doseG,
    waterG: out.waterG,
    ratio: out.ratio,
    tempC: out.tempC,
    tempRangeC: null,
    tempPoint: template?.params.tempPoint ?? 'hervidor',
    ...(out.tempPhase2C !== null ? { tempNote: `2.ª fase a ${g(out.tempPhase2C)} °C` } : {}),
    grind: { descriptor: `K-Ultra ${out.kUltra}`, clicks: out.clicks, reference: BASE_CLICKS[out.configId]?.note ?? null },
    waterBlendIds: template?.params.waterBlendIds ?? [],
    steps,
    totalMinS: template?.params.totalMinS ?? null,
    totalMaxS: template?.params.totalMaxS ?? null,
    warnings: shownWarnings([...templateWarnings, ...out.warnings]),
    motor: meta,
  }
}

/** Texto de tiempo y técnica del método (motor §3.1), para la pantalla de la receta */
export const methodSummary = (family: Family) => ({ time: METHOD[family].time, technique: METHOD[family].technique })

/**
 * Avisos del motor que no son para ti (George, 14 dic): el de Able Kone nombra una función del código y pide
 * la Bookoo; desde el bloque D la evaluación pregunta el tiempo de drenaje (P-107). Se quitan al generar la
 * receta y también al mostrar versiones ya guardadas que lo traen.
 */
const INTERNAL_WARNING = /^Able Kone: no hay regla única/

export function shownWarnings(warnings: readonly string[]): string[] {
  return warnings.filter((w) => !INTERNAL_WARNING.test(w))
}
