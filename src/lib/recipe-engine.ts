/**
 * P-17 · Motor de recetas v2: café primero → perfil → configuración (cafetera + filtro) → receta.
 * Fuente de las tablas: `bloom-motor-de-recetas.md` v1.0 (12-dic-2026) y `Fuentes ratios de cafe.md`.
 * Lógica pura, sin I/O. Compila en `strict`. Los chequeos viven en `check.P-17.ts`.
 *
 * Reglas del motor (bloom-motor-de-recetas §1):
 *  1. El tueste fija la temperatura de partida; el resto son deltas.
 *  2. Altura y variedad no se suman: si hay altura, gana la altura.
 *  3. Topes: deltas ≤ ±4 °C y ≤ ±6 clics sobre la receta del tueste.
 *  4. Rangos → centro; en clics, ,5 se redondea alejándose de cero.
 *  5. Ratio = centro de la intersección método ∩ tueste ∩ proceso; si no se cruzan, gana el método.
 *  6. Agitación = la más baja de las filas aplicadas.
 *  8. Un solo cambio por taza.
 * Agregados de P-17 (marcados): configuración cafetera+filtro, perfil con UNA palanca, evidencia por fila,
 * cata en 3 temperaturas.
 */

// ───────────────────────────── Tipos ─────────────────────────────

export type Evidence = 'SCA' | 'CAMP' | 'FAB' | 'TUYO' | 'TOST' | 'COM' | 'INF'
export type Confidence = 'base_solida' | 'base_media' | 'experimental'

export type Roast = 'ligero' | 'claro' | 'medio' | 'medio_oscuro' | 'oscuro'
export type Process =
  | 'lavado' | 'honey' | 'natural' | 'anaerobico' | 'cofermentado'
  | 'nitrogeno' | 'descascarado_humedo' | 'descafeinado' | 'kopi_luwak'
export type Variety =
  | 'geisha' | 'etiope' | 'sl28_sl34' | 'sidra' | 'pink_bourbon' | 'chiroso'
  | 'bourbon_typica_caturra' | 'castillo' | 'ombligon' | 'pacamara_maragogype' | 'gayo'
export type Family = 'v60' | 'switch' | 'aeropress' | 'sifon'
export type Brewer = 'v60' | 'v60_ceramica' | 'switch' | 'aeropress' | 'aeropress_go' | 'sifon'
export type Filter = 'papel' | 'able_kone' | 'metal_aeropress' | 'tela'
/** P-17 v1.1: Equilibrio y Redondez se fusionan (daban la misma receta). */
export type Profile =
  | 'equilibrio_redondez' | 'claridad_ligereza' | 'dulzor'
  | 'floral_frutal' | 'cuerpo' | 'intensidad'

export const PROFILE_LABEL: Record<Profile, string> = {
  equilibrio_redondez: 'Equilibrio y redondez', claridad_ligereza: 'Claridad y ligereza', dulzor: 'Dulzor',
  floral_frutal: 'Floral o frutal', cuerpo: 'Cuerpo', intensidad: 'Intensidad',
}
export type Agitation = 'sin_agitar' | 'baja' | 'normal' | 'media_alta' | 'alta'

/** Lo que el usuario declara del café. Todo es 👁 (lo dice él), aunque no esté en el stock. */
export interface CoffeeInput {
  source: 'stock' | 'sin_registrar'
  name?: string
  roast: Roast
  process: Process | null          // null = "no sé"
  variety: Variety | null          // null = "no sé"
  altitudeM: number | null         // null = la bolsa no lo dice
  daysSinceRoast: number | null    // null = "no sé"
  tags: string[]
}

export interface BrewConfig { brewer: Brewer; filter: Filter }

type Range = [number, number]

// ───────────────────────────── Tablas ─────────────────────────────

export const FAMILY_OF: Record<Brewer, Family> = {
  v60: 'v60', v60_ceramica: 'v60', switch: 'switch',
  aeropress: 'aeropress', aeropress_go: 'aeropress', sifon: 'sifon',
}

/**
 * Configuraciones del equipo de George (12-dic-2026, v1.2). Molino: solo 1Zpresso K-Ultra (el Leburry sale).
 * AeroPress Go: solo papel. Switch: solo papel por ahora (el Able Kone le calza, pero no se usa al inicio).
 */
export const CONFIGS: { id: string; config: BrewConfig; label: string }[] = [
  { id: 'v60-papel', config: { brewer: 'v60', filter: 'papel' }, label: 'V60 · papel' },
  { id: 'v60-able', config: { brewer: 'v60', filter: 'able_kone' }, label: 'V60 · Able Kone' },
  { id: 'v60c-papel', config: { brewer: 'v60_ceramica', filter: 'papel' }, label: 'V60 cerámico · papel' },
  { id: 'switch-papel', config: { brewer: 'switch', filter: 'papel' }, label: 'Switch · papel' },
  { id: 'ap-papel', config: { brewer: 'aeropress', filter: 'papel' }, label: 'AeroPress · papel' },
  { id: 'ap-metal', config: { brewer: 'aeropress', filter: 'metal_aeropress' }, label: 'AeroPress · disco metálico' },
  { id: 'apgo-papel', config: { brewer: 'aeropress_go', filter: 'papel' }, label: 'AeroPress Go · papel' },
  { id: 'sifon-tela', config: { brewer: 'sifon', filter: 'tela' }, label: 'Sifón · tela' },
]

interface MethodRow {
  ratio: Range; defaultWaterG: number; time: string; technique: string; firstLever: string; ev: Evidence
}
/** bloom-motor §3.1 */
export const METHOD: Record<Family, MethodRow> = {
  sifon: { ratio: [15, 18], defaultWaterG: 360, time: 'Contacto 60–90 s · total 3:00–4:00', technique: 'Doble agitación: al echar el café y antes de quitar el fuego', firstLever: 'Tiempo de contacto ±15 s', ev: 'CAMP' },
  switch: { ratio: [14, 16], defaultWaterG: 280, time: '≈3:00', technique: 'Abierta 60 g + 60 g; cerrar; resto a 70 °C; ~30 s cerrada; abrir', firstLever: 'Temperatura de la 2.ª fase', ev: 'CAMP' },
  v60: { ratio: [14, 16.7], defaultWaterG: 300, time: '3:00–3:30', technique: '4:6: el 40 % en 2 vertidos; el 60 % en 1–3', firstLever: 'Tamaño del 1.er vertido', ev: 'CAMP' },
  aeropress: { ratio: [15, 18], defaultWaterG: 200, time: 'Infusión 1:00–2:15', technique: 'Infusión y prensa; si es concentrado, diluir al final', firstLever: 'Molienda primero, luego temperatura', ev: 'CAMP' },
}

/** Clics base por configuración (K-Ultra, cero de fábrica). P-17: separa filtro. */
export const BASE_CLICKS: Record<string, { clicks: number; ev: Evidence; note: string }> = {
  'v60-able': { clicks: 100, ev: 'TUYO', note: 'Tu punto 1.0.0 con Able Kone (plan Degustación Kopi Luwak).' },
  'v60-papel': { clicks: 73, ev: 'TOST', note: 'Centro del rango V60 con papel en K-Ultra (53–92, Honest Coffee Guide). Provisional: calibra.' },
  'v60c-papel': { clicks: 73, ev: 'TOST', note: 'Igual que V60 con papel. El cerámico pide más precalentado, no otra molienda.' },
  'switch-papel': { clicks: 80, ev: 'TUYO', note: 'Tu punto 0.8.0.' },
  'ap-metal': { clicks: 70, ev: 'TUYO', note: 'Tu punto 0.7.0 con disco de acero.' },
  'ap-papel': { clicks: 70, ev: 'INF', note: 'Tu 0.7.0 es con disco metálico; con papel no hay dato tuyo. Calibra.' },
  'apgo-papel': { clicks: 70, ev: 'INF', note: 'Sin dato tuyo con papel. Calibra.' },
  'sifon-tela': { clicks: 75, ev: 'TUYO', note: 'Tu punto 0.7.5.' },
}

interface RoastRow { tempPerc: Range; tempAP: Range; dClicks: Range; ratio: Range; agitation: Agitation; restDays: string; ev: Evidence }
/** bloom-motor §3.2 */
export const ROAST: Record<Roast, RoastRow> = {
  ligero: { tempPerc: [95, 99], tempAP: [90, 99], dClicks: [-5, -3], ratio: [15, 17], agitation: 'alta', restDays: '≥10', ev: 'CAMP' },
  claro: { tempPerc: [93, 95], tempAP: [85, 85], dClicks: [-3, -2], ratio: [15, 17], agitation: 'media_alta', restDays: '7–14', ev: 'CAMP' },
  medio: { tempPerc: [88, 92], tempAP: [85, 85], dClicks: [0, 0], ratio: [15, 16], agitation: 'normal', restDays: '4–10', ev: 'CAMP' },
  medio_oscuro: { tempPerc: [85, 88], tempAP: [80, 85], dClicks: [1, 2], ratio: [14, 15], agitation: 'baja', restDays: '3–7', ev: 'CAMP' },
  oscuro: { tempPerc: [82, 86], tempAP: [80, 80], dClicks: [2, 4], ratio: [13, 15], agitation: 'sin_agitar', restDays: '3–7', ev: 'CAMP' },
}

interface DeltaRow { dTemp: Range; dClicks: Range; ratio: Range | null; agitation: Agitation | null; ev: Evidence; label: string }
/** bloom-motor §3.3. `cofermentado` usa la fila de anaeróbico (el doc las agrupa). */
export const PROCESS: Record<Process, DeltaRow> = {
  lavado: { dTemp: [0, 1], dClicks: [-2, 0], ratio: [15, 17], agitation: 'normal', ev: 'TOST', label: 'Lavado' },
  honey: { dTemp: [0, 0], dClicks: [1, 1], ratio: [15, 16], agitation: 'normal', ev: 'TOST', label: 'Honey' },
  natural: { dTemp: [-2, -1], dClicks: [2, 2], ratio: [15, 16], agitation: 'baja', ev: 'TOST', label: 'Natural' },
  anaerobico: { dTemp: [-4, -2], dClicks: [2, 4], ratio: [13, 15], agitation: 'baja', ev: 'CAMP', label: 'Anaeróbico' },
  cofermentado: { dTemp: [-4, -2], dClicks: [2, 4], ratio: [13, 15], agitation: 'baja', ev: 'COM', label: 'Co-fermentado (fila de anaeróbico)' },
  nitrogeno: { dTemp: [-2, -1], dClicks: [1, 2], ratio: [15, 16], agitation: 'baja', ev: 'INF', label: 'Macerado con nitrógeno' },
  descascarado_humedo: { dTemp: [-3, -1], dClicks: [2, 2], ratio: [15, 15], agitation: 'baja', ev: 'INF', label: 'Descascarado húmedo' },
  descafeinado: { dTemp: [-2, -1], dClicks: [1, 2], ratio: [14, 16], agitation: 'normal', ev: 'TOST', label: 'Descafeinado' },
  // P-17 v1.1: Kopi Luwak es una opción con nombre propio. Por dentro usa los números de descascarado húmedo
  // (Gayo, bloom-motor §3.5); en pantalla siempre dice "Kopi Luwak".
  kopi_luwak: { dTemp: [-3, -1], dClicks: [2, 2], ratio: [15, 15], agitation: 'baja', ev: 'INF', label: 'Kopi Luwak' },
}

/** Título que ve el usuario. Kopi Luwak va primero para que siempre se reconozca. */
export function coffeeTitle(c: CoffeeInput): string {
  const parts: string[] = []
  if (c.process === 'kopi_luwak') parts.push('Kopi Luwak')
  if (c.name && c.name !== 'Kopi Luwak') parts.push(c.name)
  if (c.process && c.process !== 'kopi_luwak') parts.push(PROCESS[c.process].label)
  parts.push(`tueste ${c.roast.replace('_', ' ')}`)
  return parts.join(' · ')
}

/** bloom-motor §3.4 */
export function altitudeRow(m: number): { id: 'alta' | 'media' | 'baja'; row: DeltaRow } {
  if (m > 1700) return { id: 'alta', row: { dTemp: [1, 2], dClicks: [-3, -2], ratio: [15, 17], agitation: 'media_alta', ev: 'TOST', label: 'Altura > 1.700 m' } }
  if (m >= 1200) return { id: 'media', row: { dTemp: [0, 0], dClicks: [0, 0], ratio: [15, 16], agitation: 'normal', ev: 'TOST', label: 'Altura 1.200–1.700 m' } }
  return { id: 'baja', row: { dTemp: [-2, -2], dClicks: [2, 3], ratio: [15, 16], agitation: 'baja', ev: 'TOST', label: 'Altura < 1.200 m' } }
}

/** bloom-motor §3.5 (sin ratio ni agitación propia) */
export const VARIETY: Record<Variety, DeltaRow> = {
  geisha: { dTemp: [1, 2], dClicks: [-2, -2], ratio: null, agitation: null, ev: 'TOST', label: 'Geisha' },
  etiope: { dTemp: [1, 2], dClicks: [-2, -2], ratio: null, agitation: null, ev: 'TOST', label: 'Etíope' },
  sl28_sl34: { dTemp: [1, 2], dClicks: [-2, -2], ratio: null, agitation: null, ev: 'INF', label: 'SL28 / SL34' },
  sidra: { dTemp: [1, 1], dClicks: [-2, -1], ratio: null, agitation: null, ev: 'INF', label: 'Sidra' },
  pink_bourbon: { dTemp: [1, 1], dClicks: [-1, -1], ratio: null, agitation: null, ev: 'INF', label: 'Pink Bourbon' },
  chiroso: { dTemp: [0, 0], dClicks: [0, 0], ratio: null, agitation: null, ev: 'INF', label: 'Chiroso' },
  bourbon_typica_caturra: { dTemp: [0, 0], dClicks: [0, 0], ratio: null, agitation: null, ev: 'INF', label: 'Bourbon · Typica · Caturra' },
  castillo: { dTemp: [-1, -1], dClicks: [1, 1], ratio: null, agitation: null, ev: 'INF', label: 'Castillo' },
  ombligon: { dTemp: [-2, -1], dClicks: [2, 2], ratio: null, agitation: null, ev: 'INF', label: 'Ombligón' },
  pacamara_maragogype: { dTemp: [-2, -2], dClicks: [2, 3], ratio: null, agitation: null, ev: 'TOST', label: 'Pacamara · Maragogype' },
  gayo: { dTemp: [-1, -1], dClicks: [1, 1], ratio: null, agitation: null, ev: 'INF', label: 'Gayo · Abyssinia · Catimor' },
}

/** bloom-motor §3.6 */
export function freshnessRow(days: number) {
  if (days <= 3) return { id: 'muy_fresco', bloomX: 3, bloomS: 60, dClicks: [1, 2] as Range, ev: 'TOST' as Evidence }
  if (days <= 14) return { id: 'ideal', bloomX: 2, bloomS: 45, dClicks: [0, 0] as Range, ev: 'CAMP' as Evidence }
  if (days <= 30) return { id: 'estable', bloomX: 2, bloomS: 30, dClicks: [-1, 0] as Range, ev: 'INF' as Evidence }
  return { id: 'maduro', bloomX: 2, bloomS: 30, dClicks: [-2, -1] as Range, ev: 'INF' as Evidence }
}

// ───────────────────────────── Utilidades ─────────────────────────────

const AGIT_ORDER: Agitation[] = ['sin_agitar', 'baja', 'normal', 'media_alta', 'alta']
const EV_RANK: Record<Evidence, number> = { SCA: 6, CAMP: 5, FAB: 5, TUYO: 5, TOST: 3, COM: 1, INF: 0 }

export const center = (r: Range) => (r[0] + r[1]) / 2
/** Regla 4: ,5 en clics se redondea alejándose de cero. */
export function roundClicks(x: number): number {
  const s = Math.sign(x), a = Math.abs(x)
  return s * (a - Math.floor(a) >= 0.5 ? Math.ceil(a) : Math.floor(a))
}
export function intersect(rs: Range[]): Range | null {
  const lo = Math.max(...rs.map(r => r[0])), hi = Math.min(...rs.map(r => r[1]))
  return lo <= hi ? [lo, hi] : null
}
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const r1 = (x: number) => Math.round(x * 10) / 10

/** K-Ultra: 1 clic = 20 µm, 10 por número, 100 por vuelta. `offset` = tu cero real. */
export function kUltra(clicks: number, offset = 0): string {
  const c = clicks + offset
  return `${Math.floor(c / 100)}.${Math.floor((c % 100) / 10)}.${c % 10}`
}

export function confidenceOf(evs: Evidence[]): { min: Evidence; level: Confidence } {
  const min = evs.reduce((a, b) => (EV_RANK[b] < EV_RANK[a] ? b : a))
  const level: Confidence = EV_RANK[min] >= 5 ? 'base_solida' : EV_RANK[min] >= 3 ? 'base_media' : 'experimental'
  return { min, level }
}

export const configId = (c: BrewConfig) =>
  CONFIGS.find(x => x.config.brewer === c.brewer && x.config.filter === c.filter)?.id ?? null

// ───────────────────────────── Perfil (una palanca) ─────────────────────────────

export type Lever =
  | { kind: 'ninguna'; text: string; ev: Evidence | null }
  | { kind: 'ratio'; pct: number; text: string; ev: Evidence }
  | { kind: 'reparto_46'; split: 'dulce' | 'brillante'; text: string; ev: Evidence }
  | { kind: 'switch_fase2'; tempC: number; text: string; ev: Evidence }

/** P-17 §4: cada perfil mueve UNA variable, y solo donde hay respaldo. */
export function profileLever(p: Profile, f: Family): Lever {
  switch (p) {
    case 'equilibrio_redondez':
      return { kind: 'ninguna', text: 'Partimos de la receta calculada para tu café, sin palanca extra.', ev: null }
    case 'claridad_ligereza':
      return { kind: 'ratio', pct: +6, text: 'Un poco más de agua por gramo: la taza queda menos concentrada.', ev: 'TOST' }
    case 'intensidad':
      return { kind: 'ratio', pct: -6, text: 'Menos agua por gramo: la taza sale más concentrada.', ev: 'SCA' }
    case 'dulzor':
      if (f === 'v60') return { kind: 'reparto_46', split: 'dulce', text: '4:6 con el 1.er vertido menor que el 2.º (Kasuya: más dulce).', ev: 'CAMP' }
      if (f === 'switch') return { kind: 'switch_fase2', tempC: 70, text: '2.ª fase a 70 °C (Kasuya: más baja = más dulce).', ev: 'CAMP' }
      return { kind: 'ratio', pct: +6, text: 'Un poco más de agua por gramo (en goteo, menos concentración se percibió más dulce: Frost 2020).', ev: 'TOST' }
    case 'floral_frutal':
      if (f === 'v60') return { kind: 'reparto_46', split: 'brillante', text: '4:6 con el 1.er vertido mayor que el 2.º (Kasuya: más brillante).', ev: 'CAMP' }
      return { kind: 'ninguna', text: 'Con este método no hay una palanca con respaldo para este perfil; lo afinamos con tu cata.', ev: null }
    case 'cuerpo':
      return { kind: 'ninguna', text: 'El cuerpo lo da sobre todo el filtro (metal o inmersión), no un número de la receta.', ev: 'TOST' }
  }
}

// ───────────────────────────── Receta ─────────────────────────────

export interface AppliedRule { id: string; label: string; dTempC: number; dClicks: number; ev: Evidence }

export interface EngineOutput {
  title: string
  configId: string
  family: Family
  tempC: number
  tempPhase2C: number | null           // solo Switch
  clicks: number
  kUltra: string
  ratio: number
  waterG: number
  doseG: number
  bloom: { waterG: number; seconds: number } | null
  agitation: Agitation
  pours46: number[] | null             // metas acumuladas en la báscula (V60)
  time: string
  technique: string
  lever: Lever
  rules: AppliedRule[]
  capped: { temp: boolean; clicks: boolean }
  confidence: { min: Evidence; level: Confidence }
  warnings: string[]
}

/** 4:6 de Kasuya: 40 % en 2 vertidos (dulce: 1.º menor) y 60 % en 3 vertidos (2 en oscuros). */
export function fourSix(waterG: number, split: 'dulce' | 'brillante' | 'neutro', darkRoast: boolean): number[] {
  const forty = waterG * 0.4
  const share = split === 'dulce' ? 5 / 12 : split === 'brillante' ? 7 / 12 : 0.5
  const p1 = Math.round(forty * share)
  const p2 = Math.round(forty) - p1
  const n60 = darkRoast ? 2 : 3
  const sixty = waterG - p1 - p2
  const each = sixty / n60
  const acc = [p1, p1 + p2]
  for (let i = 1; i <= n60; i++) acc.push(i === n60 ? waterG : Math.round(p1 + p2 + each * i))
  return acc
}

// ───────────────────────────── Bloqueo de perfil sin palanca (D-38) ─────────────────────────────

export interface ProfileCheck { allowed: boolean; reason: string | null }

/**
 * Un perfil se bloquea en una configuración donde no tiene ninguna palanca con respaldo:
 *  - Floral o frutal fuera de la familia V60 (la única palanca publicada es el 4:6 de Kasuya).
 *  - Cuerpo con filtro de papel (la palanca del cuerpo es el filtro: metal o tela).
 * Bloquear = la combinación no se puede preparar; Bloom sugiere configuraciones que sí sirven.
 */
export function checkProfile(profile: Profile, config: BrewConfig): ProfileCheck {
  const fam = FAMILY_OF[config.brewer]
  if (profile === 'floral_frutal' && fam !== 'v60')
    return { allowed: false, reason: `Floral o frutal no tiene palanca con ${CONFIG_LABEL(config)}: solo el 4:6 del V60 la tiene (Kasuya).` }
  if (profile === 'cuerpo' && config.filter === 'papel')
    return { allowed: false, reason: `Cuerpo no tiene palanca con papel: el cuerpo lo da el filtro metálico o de tela.` }
  return { allowed: true, reason: null }
}
const CONFIG_LABEL = (c: BrewConfig) => CONFIGS.find(x => x.config.brewer === c.brewer && x.config.filter === c.filter)?.label ?? c.brewer

/** Para el flujo "método primero": qué perfiles se pueden elegir con esta configuración. */
export function profilesFor(config: BrewConfig): { profile: Profile; check: ProfileCheck }[] {
  return (Object.keys(PROFILE_LABEL) as Profile[]).map(profile => ({ profile, check: checkProfile(profile, config) }))
}

export function computeRecipe(coffee: CoffeeInput, config: BrewConfig, profile: Profile, waterG?: number): EngineOutput {
  const id = configId(config)
  if (!id) throw new Error(`Configuración inexistente: ${config.brewer}+${config.filter}`)
  const chk = checkProfile(profile, config)
  if (!chk.allowed) throw new Error(`Perfil bloqueado: ${chk.reason}`)
  const family = FAMILY_OF[config.brewer]
  const m = METHOD[family]
  const roast = ROAST[coffee.roast]
  const base = BASE_CLICKS[id]
  const warnings: string[] = []
  const rules: AppliedRule[] = []

  // 1. Temperatura de partida: la fija el tueste.
  let tempStart: number
  if (family === 'aeropress') tempStart = center(roast.tempAP)
  else if (family === 'sifon') tempStart = clamp(center(roast.tempPerc), 88, 93)          // P-17: rango de cámara superior
  else if (family === 'switch') tempStart = clamp(center(roast.tempPerc), 85, 96)         // bloom-motor §3.2, nota Switch
  else tempStart = center(roast.tempPerc)
  const roastClicks = roundClicks(center(roast.dClicks))
  rules.push({ id: `tueste.${coffee.roast}`, label: `Tueste ${coffee.roast.replace('_', ' ')}`, dTempC: 0, dClicks: roastClicks, ev: roast.ev })

  // 2. Deltas
  let dT = 0, dC = 0
  const ratioRanges: Range[] = [m.ratio, roast.ratio]
  const agitations: Agitation[] = [roast.agitation]

  if (coffee.process) {
    const p = PROCESS[coffee.process]
    const t = center(p.dTemp), c = roundClicks(center(p.dClicks))
    dT += t; dC += c
    if (p.ratio) ratioRanges.push(p.ratio)
    if (p.agitation) agitations.push(p.agitation)
    rules.push({ id: `proceso.${coffee.process}`, label: p.label, dTempC: t, dClicks: c, ev: p.ev })
  }
  if (coffee.altitudeM != null) {
    const a = altitudeRow(coffee.altitudeM)
    const t = center(a.row.dTemp), c = roundClicks(center(a.row.dClicks))
    dT += t; dC += c
    if (a.row.agitation) agitations.push(a.row.agitation)
    rules.push({ id: `altura.${a.id}`, label: a.row.label, dTempC: t, dClicks: c, ev: a.row.ev })
  } else if (coffee.variety || coffee.process === 'kopi_luwak') {
    // Kopi Luwak sin variedad declarada → grano Gayo (bloom-motor §3.5), rotulado como Kopi Luwak.
    const vid: Variety = coffee.variety ?? 'gayo'
    const v = VARIETY[vid]
    const t = center(v.dTemp), c = roundClicks(center(v.dClicks))
    dT += t; dC += c
    const label = coffee.process === 'kopi_luwak' && !coffee.variety ? 'Kopi Luwak · grano Gayo' : v.label
    rules.push({ id: `variedad.${vid}`, label, dTempC: t, dClicks: c, ev: v.ev })
  }
  let bloom: EngineOutput['bloom'] = null
  let bloomX = 2, bloomS = 45
  if (coffee.daysSinceRoast != null) {
    const fr = freshnessRow(coffee.daysSinceRoast)
    const c = roundClicks(center(fr.dClicks))
    dC += c
    bloomX = fr.bloomX; bloomS = fr.bloomS
    rules.push({ id: `frescura.${fr.id}`, label: `Frescura: ${coffee.daysSinceRoast} días`, dTempC: 0, dClicks: c, ev: fr.ev })
    if ((coffee.roast === 'ligero' || coffee.roast === 'claro') && coffee.daysSinceRoast < 7)
      warnings.push('Tueste claro con menos de 7 días: conviene esperar unos días (reposo).')
  }

  // 3. Topes (regla 3)
  const capped = { temp: Math.abs(dT) > 4, clicks: Math.abs(dC) > 6 }
  dT = clamp(dT, -4, 4); dC = clamp(dC, -6, 6)

  // 4. Ratio (regla 5)
  const inter = intersect(ratioRanges)
  if (!inter) warnings.push('Los rangos de ratio no se cruzan: se usa el del método.')
  let ratio = center(inter ?? m.ratio)

  // 5. Perfil: una palanca
  const lever = profileLever(profile, family)
  let pours46: number[] | null = null
  let tempPhase2: number | null = family === 'switch' ? 70 : null
  if (lever.kind === 'ratio') ratio = clamp(r1(ratio * (1 + lever.pct / 100)), m.ratio[0], m.ratio[1])
  if (lever.ev) rules.push({ id: `perfil.${profile}`, label: `Perfil: ${PROFILE_LABEL[profile]}`, dTempC: 0, dClicks: 0, ev: lever.ev })

  const water = waterG ?? m.defaultWaterG
  const dose = r1(water / ratio)
  const dark = coffee.roast === 'oscuro' || coffee.roast === 'medio_oscuro'
  if (family === 'v60') {
    const split = lever.kind === 'reparto_46' ? lever.split : 'neutro'
    pours46 = fourSix(water, split, dark)
    bloom = { waterG: pours46[0], seconds: bloomS }               // en 4:6 el 1.er vertido es el bloom
  } else if (family !== 'sifon') {
    bloom = { waterG: Math.round(dose * bloomX), seconds: bloomS }
  }

  // 6. Agitación (regla 6)
  const agitation = agitations.reduce((a, b) => (AGIT_ORDER.indexOf(b) < AGIT_ORDER.indexOf(a) ? b : a))

  // 7. Avisos de configuración
  if (config.filter === 'able_kone') warnings.push('Able Kone: no hay regla única (las fuentes se contradicen). Ajusta por el drenaje: mide el tiempo total con la Bookoo y usa ableKoneGrindHint().')
  if (base.ev === 'INF') warnings.push(base.note)
  if (config.brewer === 'v60_ceramica') warnings.push('V60 cerámico: precalienta bien el cono (más agua de enjuague).')
  if (config.brewer === 'aeropress_go') warnings.push('AeroPress Go: la cámara es más pequeña. Confirma tu máximo de agua antes de preparar.')
  if (coffee.process === 'kopi_luwak') warnings.push('Estás preparando Kopi Luwak. No hay recetas publicadas con mediciones: es experimental y tu cata manda.')

  const clicks = base.clicks + roastClicks + dC
  const tempC = r1(tempStart + dT)
  const evs = [m.ev, base.ev, ...rules.map(r => r.ev)]

  return {
    title: coffeeTitle(coffee), configId: id, family, tempC, tempPhase2C: lever.kind === 'switch_fase2' ? lever.tempC : tempPhase2,
    clicks, kUltra: kUltra(clicks), ratio, waterG: water, doseG: dose, bloom, agitation, pours46,
    time: m.time, technique: m.technique, lever, rules, capped, confidence: confidenceOf(evs), warnings,
  }
}

// ───────────────────────────── Recomendación de configuración ─────────────────────────────

/** Qué configuración sirve mejor a cada perfil. Solo filtro y tipo de extracción, con fuente. */
const PROFILE_PREFS: Record<Profile, { prefer: string[]; why: string; ev: Evidence | null }> = {
  claridad_ligereza: { prefer: ['v60-papel', 'v60c-papel', 'switch-papel', 'ap-papel'], why: 'El papel retiene finos y aceites: taza más limpia (AeroPress, Cook\'s Illustrated).', ev: 'FAB' },
  floral_frutal: { prefer: ['v60-papel', 'v60c-papel'], why: 'Papel + 4:6 con 1.er vertido mayor: es el único método con palanca publicada para brillo (Kasuya).', ev: 'CAMP' },
  dulzor: { prefer: ['switch-papel', 'v60-papel', 'v60c-papel'], why: 'Switch híbrido (2.ª fase a 70 °C) y 4:6 dulce son palancas de campeón para dulzor.', ev: 'CAMP' },
  cuerpo: { prefer: ['ap-metal', 'v60-able', 'sifon-tela'], why: 'El metal deja pasar finos y aceites: más cuerpo (Cook\'s Illustrated, AeroPress).', ev: 'FAB' },
  intensidad: { prefer: ['ap-papel', 'ap-metal', 'apgo-papel'], why: 'AeroPress acepta ratios cortas (los campeones trabajan concentrado y diluyen).', ev: 'CAMP' },
  equilibrio_redondez: { prefer: ['ap-metal', 'v60-able', 'sifon-tela'], why: 'Sin historial, Bloom sugiere filtro metálico o inmersión para una taza más redonda.', ev: 'INF' },
}
/** En Equilibrio y redondez manda lo que ya conoces: la última configuración va antes que la sugerencia. */
const HISTORY_FIRST: Profile[] = ['equilibrio_redondez']

export interface ConfigRec { configId: string; rank: number; reason: string; ev: Evidence | null }

/**
 * Orden: 1) configuración con versión ⭐ para este café, 2) preferencia del perfil (en orden),
 * 3) la última usada, 4) el resto. Solo entre las configuraciones que el usuario tiene.
 */
export function recommendConfigs(
  profile: Profile, owned: string[], opts: { starred?: string[]; lastUsed?: string | null } = {},
): ConfigRec[] {
  const pref = PROFILE_PREFS[profile]
  const out: ConfigRec[] = []
  const push = (id: string, reason: string, ev: Evidence | null) => {
    const cfg = CONFIGS.find(c => c.id === id)?.config
    if (!cfg || !checkProfile(profile, cfg).allowed) return            // D-38: nunca recomienda algo bloqueado
    if (owned.includes(id) && !out.some(o => o.configId === id)) out.push({ configId: id, rank: out.length + 1, reason, ev })
  }
  for (const id of opts.starred ?? []) push(id, 'Tienes una versión ⭐ de este café con esta configuración.', 'TUYO')
  if (opts.lastUsed && HISTORY_FIRST.includes(profile)) push(opts.lastUsed, 'La última que usaste.', null)
  for (const id of pref.prefer) push(id, pref.why, pref.ev)
  if (opts.lastUsed) push(opts.lastUsed, 'La última que usaste.', null)
  for (const id of owned) push(id, 'Disponible en tu equipo.', null)
  return out
}

// ───────────────────────────── Cata en 3 temperaturas ─────────────────────────────

export type Moment = 'caliente' | 'tibio' | 'al_enfriarse'
export type Symptom =
  | 'acido_punzante' | 'salado' | 'aguado' | 'final_corto'
  | 'amargo' | 'astringente' | 'seco' | 'plano'
  | 'debil_pero_rico' | 'demasiado_intenso' | 'sabor_extrano'
  | 'me_gusta'

export const MOMENTS: Record<Moment, { targetC: Range; label: string }> = {
  caliente: { targetC: [62, 70], label: 'Caliente' },   // SCA: catar <71 °C; BH: empezar a beber a 65 °C
  tibio: { targetC: [52, 60], label: 'Tibio' },
  al_enfriarse: { targetC: [40, 48], label: 'Al enfriarse' }, // BH: tercera pasada ~45 °C
}

type Diag = 'subextraido' | 'sobreextraido' | 'falta_fuerza' | 'sobra_fuerza'
const SYMPTOM_DIAG: Partial<Record<Symptom, Diag>> = {
  acido_punzante: 'subextraido', salado: 'subextraido', aguado: 'subextraido', final_corto: 'subextraido',
  amargo: 'sobreextraido', astringente: 'sobreextraido', seco: 'sobreextraido', plano: 'sobreextraido',
  debil_pero_rico: 'falta_fuerza', demasiado_intenso: 'sobra_fuerza',
}

export interface TastingResult {
  action: 'cambiar' | 'pista' | 'sin_cambio' | 'preguntar'
  diagnosis: Diag | null
  change: { variable: string; value: string; why: string } | null
  momentsWithDiag: Moment[]
}

/**
 * P-17 §6 (heurística, INF): un diagnóstico que aparece en ≥ 2 momentos → un cambio.
 * En 1 solo momento → pista (R3: actúa si se repite en la próxima taza).
 * Diagnósticos de extracción opuestos → no cambia y pregunta.
 */
export function diagnoseTasting(family: Family, tasting: Partial<Record<Moment, Symptom[]>>): TastingResult {
  const byDiag = new Map<Diag, Moment[]>()
  for (const mo of Object.keys(tasting) as Moment[]) {
    const seen = new Set<Diag>()
    for (const s of tasting[mo] ?? []) { const d = SYMPTOM_DIAG[s]; if (d) seen.add(d) }
    for (const d of seen) byDiag.set(d, [...(byDiag.get(d) ?? []), mo])
  }
  if (byDiag.has('subextraido') && byDiag.has('sobreextraido'))
    return { action: 'preguntar', diagnosis: null, change: null, momentsWithDiag: [] }
  if (byDiag.size === 0) return { action: 'sin_cambio', diagnosis: null, change: null, momentsWithDiag: [] }

  const [diag, moments] = [...byDiag.entries()].sort((a, b) => b[1].length - a[1].length)[0]
  if (moments.length < 2) return { action: 'pista', diagnosis: diag, change: null, momentsWithDiag: moments }

  const change = changeFor(family, diag)
  return { action: 'cambiar', diagnosis: diag, change, momentsWithDiag: moments }
}

/** Brújula de bloom-motor §6, con la palanca primera del método cuando aplica a la extracción. */
export function changeFor(family: Family, d: Diag): { variable: string; value: string; why: string } {
  if (d === 'falta_fuerza') return { variable: 'ratio', value: '1 punto más baja (p. ej. 1:16 → 1:15)', why: 'La ratio decide la fuerza.' }
  if (d === 'sobra_fuerza') return { variable: 'ratio', value: '1 punto más alta, o diluye', why: 'La ratio decide la fuerza.' }
  const sub = d === 'subextraido'
  if (family === 'sifon') return { variable: 'contacto', value: sub ? '+15 s' : '−15 s', why: 'Palanca primera del sifón.' }
  return { variable: 'molienda', value: sub ? '−3 clics (más fino)' : '+3 clics (más grueso)', why: 'Cambio 1 de la brújula: molienda, temperatura y tiempo deciden la extracción.' }
}

// ───────────────────────────── Able Kone: molienda por drenaje ─────────────────────────────

/**
 * P-17 v1.1 (INF). Las fuentes se contradicen sobre si el Able Kone va más fino o más grueso que el papel
 * (ver P-17 §5.1). Lo que sí coincide: con muy fino rebalsa o drena lento; con muy grueso pasa rápido y sin cama
 * que filtre. Por eso se ajusta por el drenaje, con la meta de tiempo del V60 (3:00–3:30).
 */
export function ableKoneGrindHint(totalS: number, opts: { overflow?: boolean; sediment?: boolean; taste?: 'debil_acido' | 'amargo_seco' | 'bien' } = {}):
  { change: number; why: string } {
  if (opts.overflow) return { change: +3, why: 'Rebalsó: muele más grueso.' }
  if (totalS > 210) return { change: +3, why: 'Drenó después de 3:30: muele más grueso.' }
  if (totalS < 180 && opts.taste === 'debil_acido') return { change: -3, why: 'Drenó antes de 3:00 y supo débil: muele más fino para que la cama de café filtre.' }
  if (opts.sediment && totalS < 180) return { change: -3, why: 'Mucho sedimento con drenaje rápido: más fino arma una cama que retiene finos.' }
  return { change: 0, why: 'Drenaje dentro de la meta: deja la molienda.' }
}
