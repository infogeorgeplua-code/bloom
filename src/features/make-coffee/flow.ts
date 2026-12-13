/**
 * Hacer café v2 (P-17 §2–§6): orden de pasos, borrador del café y textos de la receta.
 * Lógica pura: las pantallas solo la muestran.
 */
import {
  CONFIGS,
  checkProfile,
  coffeeTitle,
  computeRecipe,
  PROFILE_LABEL,
  recommendConfigs,
  type Agitation,
  type AppliedRule,
  type CoffeeInput,
  type Confidence,
  type ConfigRec,
  type Evidence,
  type Lever,
  type Process,
  type Profile,
  type Roast,
  type Variety,
} from '@/lib/recipe-engine'
import { daysSinceRoast } from '@/lib/recipe-math'
import { formatNumber } from '@/lib/format'
import { VARIETY_LABEL, type CoffeeInput as CoffeeFormInput, type CoffeeRecord } from '@/lib/schemas/coffee'
import { configById } from './motor-recipe'

/** Flujo principal: café primero. Secundario (D-38): método primero */
export type FlowMode = 'cafe' | 'metodo'
export type FlowStep = 'cafe' | 'describir' | 'perfil' | 'config' | 'receta'

/**
 * Pasos del flujo. George (13 dic): la ficha de un café del stock con tueste ya se guardó una vez,
 * así que "Tu café" no se vuelve a mostrar (`skipDescribe`).
 */
export function stepsFor(mode: FlowMode, skipDescribe = false): FlowStep[] {
  const all: FlowStep[] = mode === 'cafe' ? ['cafe', 'describir', 'perfil', 'config', 'receta'] : ['config', 'cafe', 'describir', 'perfil', 'receta']
  return skipDescribe ? all.filter((s) => s !== 'describir') : all
}

/** Un café del stock con tueste ya tiene lo que pide el motor: no se vuelve a revisar */
export const coffeeIsComplete = (c: CoffeeRecord): boolean => c.roastLevel !== null

/** Lo que completas en "Tu café" se guarda en la ficha (George, 13 dic): sale una sola vez */
export function recordWithDraft(c: CoffeeRecord, d: CoffeeDraft): CoffeeFormInput | null {
  const altitude = parseAltitude(d.altitude)
  if (altitude === 'error') return null
  return {
    name: c.name,
    roaster: c.roaster,
    originCountry: c.originCountry,
    variety: c.variety,
    varietyId: d.variety,
    process: d.process,
    roastLevel: d.roast,
    roastDateISO: d.roastDateISO || null,
    altitudeM: altitude,
  }
}

/** Orden de la rejilla de perfiles (§4) */
export const PROFILES: Profile[] = ['equilibrio_redondez', 'claridad_ligereza', 'dulzor', 'floral_frutal', 'cuerpo', 'intensidad']

// ── Borrador del café (§3) ───────────────────────────────────────────────────────────

export interface CoffeeDraft {
  name: string
  roast: Roast | null
  process: Process | null
  variety: Variety | null
  altitude: string
  roastDateISO: string
}

export const EMPTY_DRAFT: CoffeeDraft = { name: '', roast: null, process: null, variety: null, altitude: '', roastDateISO: '' }

export function draftFromRecord(c: CoffeeRecord): CoffeeDraft {
  return {
    name: c.name,
    roast: c.roastLevel,
    process: c.process,
    variety: c.varietyId ?? null,
    altitude: c.altitudeM === null ? '' : String(c.altitudeM),
    roastDateISO: c.roastDateISO ?? '',
  }
}

/** Lo de siempre sin la ficha: los días de entonces ya no sirven, quedan sin dato */
export function draftFromInput(c: CoffeeInput): CoffeeDraft {
  return { name: c.name ?? '', roast: c.roast, process: c.process, variety: c.variety, altitude: c.altitudeM === null ? '' : String(c.altitudeM), roastDateISO: '' }
}

export type DraftError = 'roast' | 'altitude' | 'date'

export function parseAltitude(s: string): number | null | 'error' {
  const t = s.trim()
  if (!t) return null
  const n = Number(t.replace(',', '.'))
  return Number.isInteger(n) && n >= 0 && n <= 3000 ? n : 'error'
}

/** Borrador → lo que recibe el motor. Lo que no sabes queda null: esa fila no se aplica. */
export function draftToInput(
  d: CoffeeDraft,
  source: CoffeeInput['source'],
  todayISO: string,
): { ok: true; input: CoffeeInput } | { ok: false; errors: DraftError[] } {
  const errors: DraftError[] = []
  const altitude = parseAltitude(d.altitude)
  if (!d.roast) errors.push('roast')
  if (altitude === 'error') errors.push('altitude')
  if (d.roastDateISO && d.roastDateISO > todayISO) errors.push('date')
  if (errors.length || !d.roast || altitude === 'error') return { ok: false, errors }
  const name = d.name.trim()
  return {
    ok: true,
    input: {
      source,
      ...(name ? { name } : {}),
      roast: d.roast,
      process: d.process,
      variety: d.variety,
      altitudeM: altitude,
      daysSinceRoast: d.roastDateISO ? daysSinceRoast(d.roastDateISO, todayISO) : null,
      tags: [],
    },
  }
}

/** "Guardar en mi stock" (§3): el café descrito pasa a la biblioteca con los mismos datos */
export function stockInputFromDraft(d: CoffeeDraft): CoffeeFormInput | null {
  const name = d.name.trim()
  const altitude = parseAltitude(d.altitude)
  if (!name || altitude === 'error') return null
  return {
    name: name.slice(0, 80),
    roaster: null,
    originCountry: null,
    variety: null,
    varietyId: d.variety,
    process: d.process,
    roastLevel: d.roast,
    roastDateISO: d.roastDateISO || null,
    altitudeM: altitude,
  }
}

// ── Configuración y perfil (§2.2, §5) ────────────────────────────────────────────────

/** Las 8 configuraciones del motor que tienes en Mi equipo, en su orden */
export const ownedConfigs = (kitConfigs: string[]) => CONFIGS.filter((c) => kitConfigs.includes(c.id))

export const isBlocked = (profile: Profile, configId: string): boolean => {
  const c = configById(configId)
  return c ? !checkProfile(profile, c.config).allowed : true
}

export const blockedReason = (profile: Profile, configId: string): string | null => {
  const c = configById(configId)
  return c ? checkProfile(profile, c.config).reason : null
}

/** Para un perfil bloqueado: las 2 configuraciones de tu equipo que sí lo sirven (§2.2, "Bloom sugiere") */
export const suggestionsFor = (profile: Profile, owned: string[]): string[] => recommendConfigs(profile, owned).slice(0, 2).map((r) => r.configId)

/** Recomendadas (2) y el resto de tu equipo (§5): recommendConfigs nunca sugiere algo bloqueado */
export function splitConfigs(
  profile: Profile,
  owned: string[],
  opts: { starred?: string[]; lastUsed?: string | null },
): { top: ConfigRec[]; rest: { configId: string; blockedReason: string | null }[] } {
  const recs = recommendConfigs(profile, owned, opts)
  const top = recs.slice(0, 2)
  const rest = owned.filter((id) => !top.some((r) => r.configId === id)).map((id) => ({ configId: id, blockedReason: isBlocked(profile, id) ? blockedReason(profile, id) : null }))
  return { top, rest }
}

/**
 * "Sugerencia experimental" (George, 13 dic): lo que tienes, no bloqueado y fuera de las dos
 * recomendadas. `bestFor`: los perfiles en los que esa configuración sí sale recomendada.
 */
export function experimentalConfigs(
  profile: Profile,
  owned: string[],
  top: ConfigRec[],
): { configId: string; bestFor: Profile[] }[] {
  return owned
    .filter((id) => !top.some((r) => r.configId === id) && !isBlocked(profile, id))
    .map((id) => ({
      configId: id,
      bestFor: PROFILES.filter((p) => p !== profile && recommendConfigs(p, owned).slice(0, 2).some((r) => r.configId === id)),
    }))
    // George (13 dic): una sola sugerencia, la que más se ajusta (la que sí sale recomendada en algún perfil)
    .sort((a, b) => b.bestFor.length - a.bestFor.length)
    .slice(0, 1)
}

/**
 * Por qué se recomienda cada configuración (George, 13 dic): la palanca propia de ese método,
 * no la frase común del perfil, que repetía "Switch híbrido" en el V60.
 */
export function configReason(profile: Profile, configId: string, input: CoffeeInput | null, fallback: string): string {
  const c = configById(configId)
  if (!c || !input || isBlocked(profile, configId)) return fallback
  const lever = computeRecipe(input, c.config, profile).lever
  if (lever.kind === 'reparto_46') return `4:6 con el 1.er vertido ${lever.split === 'dulce' ? 'menor' : 'mayor'} · Kasuya`
  if (lever.kind === 'switch_fase2') return `2.ª fase a ${formatNumber(lever.tempC)} °C · Kasuya`
  if (lever.kind === 'ratio') return lever.pct > 0 ? 'Un poco más de agua por gramo' : 'Menos agua por gramo, más concentrada'
  return fallback
}

// ── Textos ───────────────────────────────────────────────────────────────────────────

/** "El Aguacate · Sidra": nombre y variedad (si el nombre no la dice ya); sin nombre, el título del motor */
export function coffeeName(c: CoffeeInput): string {
  const variety = c.variety ? VARIETY_LABEL[c.variety] : null
  if (!c.name) return coffeeTitle(c)
  return variety && !c.name.toLowerCase().includes(variety.toLowerCase()) ? `${c.name} · ${variety}` : c.name
}

/** Título de "Tu receta" (George, 13 dic): "El Aguacate · Sidra con perfil floral o frutal" */
export const recipeTitle = (c: CoffeeInput, profile: Profile): string => `${coffeeName(c)} con perfil ${PROFILE_LABEL[profile].toLowerCase()}`

/**
 * La palanca del perfil en palabras claras (George, 13 dic). En el 4:6 los gramos salen de los
 * vertidos de la receta; la fuente (Kasuya) se mantiene. El resto, el texto del motor.
 */
export function leverText(lever: Lever, pours: number[]): string {
  if (lever.kind !== 'reparto_46' || pours.length < 2) return lever.text
  const first = pours[0]!
  const second = pours[1]! - pours[0]!
  const more = lever.split === 'brillante'
  return `El 1.er vertido (${formatNumber(first)} g) es ${more ? 'mayor' : 'menor'} que el 2.º (${formatNumber(second)} g): así reparte Kasuya el 4:6 para una taza más ${more ? 'brillante' : 'dulce'}.`
}


export const EVIDENCE_TEXT: Record<Evidence, string> = {
  SCA: 'SCA',
  CAMP: 'Campeón',
  FAB: 'Fabricante',
  TUYO: 'Tu dato',
  TOST: 'Tostador',
  COM: 'Comunidad',
  INF: 'Inferido',
}

export const CONFIDENCE_TEXT: Record<Confidence, { label: string; detail: string }> = {
  base_solida: { label: 'Base sólida', detail: 'Todas las reglas vienen de la SCA, campeones, fabricantes o tus propios datos.' },
  base_media: { label: 'Base media', detail: 'La regla más débil viene de tostadores.' },
  experimental: { label: 'Experimental', detail: 'Alguna regla es de la comunidad o inferida: tu cata manda.' },
}

export const AGITATION_TEXT: Record<Agitation, string> = {
  sin_agitar: 'sin agitar',
  baja: 'baja',
  normal: 'normal',
  media_alta: 'media-alta',
  alta: 'alta',
}

/** Sin emojis en la UI (CLAUDE.md): la razón del motor marca la versión bloqueada con una estrella */
const STAR = '\u2B50'
const EYE = '\u{1F441}'
export const reasonText = (reason: string): string =>
  reason.replaceAll(`versión ${STAR}`, 'versión bloqueada').replaceAll(STAR, '').replaceAll(EYE, '').replace(/\s+/g, ' ').trim()

const signed = (n: number, unit: string) => `${n > 0 ? '+' : '−'}${formatNumber(Math.abs(n))} ${unit}`

/** "Natural · −1,5 °C · +2 clicks · Tostador" (§6.2). Los efectos en cero no se escriben. */
export function ruleText(r: AppliedRule): string {
  const parts = [r.label]
  if (r.dTempC) parts.push(signed(r.dTempC, '°C'))
  if (r.dClicks) parts.push(signed(r.dClicks, Math.abs(r.dClicks) === 1 ? 'click' : 'clicks'))
  if (!r.dTempC && !r.dClicks) parts.push('sin cambio')
  parts.push(EVIDENCE_TEXT[r.ev])
  return parts.join(' · ')
}
