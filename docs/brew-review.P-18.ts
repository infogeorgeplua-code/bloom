/**
 * P-18 · Brew Review: perfil sensorial de la taza, calidad percibida y cumplimiento del perfil buscado.
 * Lógica pura, sin I/O. Compila en `strict`. Los chequeos viven en `check.P-18.ts`.
 *
 * Requiere que `Symptom` (recipe-engine.P-17.ts) incluya 'sabor_extrano' (P-18, bloque A, paso 1).
 *
 * Estándares de referencia (revisados el 14-dic-2026, ver P-18 §8):
 *  - SCA Coffee Value Assessment. Descriptiva (SCA-103): intensidad 0–15 de fragancia, aroma, acidez, cuerpo en boca,
 *    sabor, retrogusto y dulzor; en café filtrado no se evalúa la fragancia. Afectiva (SCA-104): "impresión de calidad"
 *    de 1 a 9 para esas mismas dimensiones + Overall. Separa "qué percibo" de "qué tan bueno es". Bloom lo adapta a 5 niveles (D-41).
 *  - World Brewers Cup 2026 (hoja de jueces, modalidad obligatoria): Aroma, Flavor, Aftertaste, Acidity, Sweetness,
 *    Mouthfeel y Overall, escala 0–9. Aroma se juzga primero y rápido; se sigue evaluando mientras se enfría; Overall
 *    (equilibrio entre componentes y cómo se sostiene al enfriarse) va al final. Intensidad y calidad se tratan por separado.
 *
 * LÍMITE: los rangos y ponderaciones de PROFILE_TARGETS son HIPÓTESIS DE DISEÑO de Bloom (evidencia 'INF'),
 * no valores publicados por la SCA ni por el WBrC (el WBrC pondera todas las dimensiones por igual porque puntúa calidad;
 * Bloom pondera porque mide ajuste a un perfil, que es otra pregunta). El resultado no es una puntuación oficial.
 */
import type { Evidence, Process, Profile, Roast, Symptom } from './recipe-engine.P-17'

export const REVIEW_MODEL_VERSION = 'P-18.1' as const
/** Evidencia de todas las expectativas por perfil. Se sube solo con datos reales de George (P-42). */
export const TARGET_EVIDENCE: Evidence = 'INF'

// ───────────────────────────── Respuestas ─────────────────────────────

export type Level = 1 | 2 | 3 | 4 | 5
/** 'no_percibo' = lo busqué y no está (cuenta como nivel 1). 'no_se' = no sé identificarlo (no cuenta). */
export type Answer = Level | 'no_percibo' | 'no_se'
export type Attr = 'aroma' | 'sabor' | 'dulzor' | 'acidez' | 'cuerpo' | 'claridad' | 'retrogusto' | 'amargor'

/**
 * Orden fijo en pantalla, igual para todos los perfiles (no se reordena por perfil para no sesgar).
 * Sigue el orden de la hoja del WBrC 2026 (aroma, sabor, retrogusto, acidez, dulzor, boca), con una excepción:
 * el retrogusto va después de la boca porque se juzga al tragar. Claridad y amargor, propios de Bloom, van al final.
 */
export const ATTRS: readonly Attr[] = ['aroma', 'sabor', 'acidez', 'dulzor', 'cuerpo', 'claridad', 'retrogusto', 'amargor']

/** Dimensión de la hoja WBrC / SCA a la que corresponde cada atributo. null = adaptación de Bloom (D-41). */
export const STANDARD_DIMENSION: Record<Attr, string | null> = {
  aroma: 'Aroma', sabor: 'Flavor', acidez: 'Acidity', dulzor: 'Sweetness', cuerpo: 'Mouthfeel', retrogusto: 'Aftertaste',
  claridad: null, // el WBrC la evalúa dentro del aroma (complejidad y claridad); Bloom la generaliza a toda la taza
  amargor: null,  // el WBrC lo penaliza dentro del retrogusto; la SCA lo ofrece solo como "sabor principal" opcional
}

export const ATTR_LABEL: Record<Attr, string> = {
  aroma: 'Aroma', sabor: 'Sabor', acidez: 'Acidez', dulzor: 'Dulzor',
  cuerpo: 'Cuerpo', claridad: 'Claridad', retrogusto: 'Retrogusto', amargor: 'Amargor',
}
/** Preguntas de INTENSIDAD (descriptivas): no preguntan si es bueno, solo cuánto hay. */
export const ATTR_QUESTION: Record<Attr, string> = {
  aroma: '¿Qué tan intenso es su aroma?',
  sabor: '¿Qué tan intenso es el sabor en general?',
  acidez: '¿Qué tan intensa es su acidez, esa sensación de frescura?',
  dulzor: '¿Qué tan dulce lo percibes naturalmente?',
  cuerpo: '¿Qué tan lleno o espeso se siente en tu boca?',
  claridad: '¿Qué tan fácil es distinguir sus sabores?',
  retrogusto: '¿Cuánto dura el sabor agradable después de tragar?',
  amargor: '¿Qué tan intenso es su sabor amargo?',
}
/** Extremos de la escala [nivel 1, nivel 5]. Neutros: ninguno dice "bueno" o "malo". Cuerpo y retrogusto siguen las anclas del WBrC 2026. */
export const ATTR_ANCHORS: Record<Attr, readonly [string, string]> = {
  aroma: ['Sutil', 'Intenso'], sabor: ['Suave', 'Intenso'], acidez: ['Baja', 'Alta'], dulzor: ['Imperceptible', 'Pronunciado'],
  cuerpo: ['Ligero', 'Pleno'], claridad: ['Difuso', 'Definido'],
  retrogusto: ['Corto', 'Largo'], amargor: ['Imperceptible', 'Pronunciado'],
}
/** Ayuda de una línea bajo la pregunta, solo donde cambia cómo se cata (WBrC: el aroma se juzga primero y rápido). */
export const ATTR_HINT: Partial<Record<Attr, string>> = {
  aroma: 'Huélelo primero, antes del primer sorbo: se va rápido.',
  retrogusto: 'Espera unos segundos después de tragar.',
}
export const LEVEL_LABEL: Record<Level, string> = { 1: 'Muy bajo', 2: 'Bajo', 3: 'Medio', 4: 'Alto', 5: 'Muy alto' }

/** Valor numérico de una respuesta, o null si no cuenta. */
export function numeric(a: Answer | undefined): Level | null {
  if (a === undefined || a === 'no_se') return null
  if (a === 'no_percibo') return 1
  return a
}

// ───────────────────────────── Perfil buscado (hipótesis de diseño) ─────────────────────────────

export type Rng = readonly [number, number]
export interface Target { range: Rng | null; weight: number }

const T = (r: number | Rng | null, weight: number): Target => ({
  range: r === null ? null : typeof r === 'number' ? [r, r] : r,
  weight,
})

/**
 * Rango esperado y peso (suma 100 por perfil) de cada atributo. `null` = el perfil no espera nada ahí:
 * se registra pero no puntúa (peso 0).
 * Origen: matriz de la propuesta Brew Review (5 perfiles) mapeada a los 6 perfiles de D-33:
 *  Equilibrado → equilibrio_redondez (rangos 2–4 en lugar de un punto 3: equilibrado = nada extremo) ·
 *  Brillante → floral_frutal · Dulce → dulzor · Cuerpo → cuerpo · Claridad → claridad_ligereza.
 * `intensidad` y el atributo `sabor` son nuevos de P-18 (la propuesta no los traía).
 */
export const PROFILE_TARGETS: Record<Profile, Record<Attr, Target>> = {
  equilibrio_redondez: {
    aroma: T([2, 4], 15), sabor: T(null, 0), dulzor: T([2, 4], 20), acidez: T([2, 4], 15),
    cuerpo: T([2, 4], 15), claridad: T([2, 4], 15), retrogusto: T([2, 4], 10), amargor: T([1, 2], 10),
  },
  claridad_ligereza: {
    aroma: T(4, 15), sabor: T(null, 0), dulzor: T(3, 10), acidez: T([3, 4], 15),
    cuerpo: T([1, 3], 5), claridad: T([4, 5], 40), retrogusto: T([3, 4], 10), amargor: T([1, 2], 5),
  },
  dulzor: {
    aroma: T(3, 10), sabor: T(null, 0), dulzor: T([4, 5], 40), acidez: T([2, 3], 15),
    cuerpo: T([3, 4], 10), claridad: T([3, 4], 10), retrogusto: T([3, 4], 5), amargor: T([1, 2], 10),
  },
  floral_frutal: {
    aroma: T(4, 15), sabor: T(null, 0), dulzor: T(3, 10), acidez: T([4, 5], 40),
    cuerpo: T([2, 3], 5), claridad: T(4, 20), retrogusto: T(3, 5), amargor: T([1, 2], 5),
  },
  cuerpo: {
    aroma: T(3, 10), sabor: T(null, 0), dulzor: T([3, 4], 15), acidez: T([2, 3], 10),
    cuerpo: T([4, 5], 40), claridad: T([2, 3], 5), retrogusto: T(4, 15), amargor: T([1, 3], 5),
  },
  intensidad: {
    aroma: T([3, 5], 15), sabor: T([4, 5], 40), dulzor: T([2, 4], 5), acidez: T([2, 4], 5),
    cuerpo: T([3, 5], 5), claridad: T(null, 0), retrogusto: T([4, 5], 20), amargor: T([1, 3], 10),
  },
}

/** Un atributo es "clave" del perfil si pesa ≥ 40. Con 40, estar a 1 nivel ya impide "Perfil conseguido" (máx. 80 %). */
export const KEY_WEIGHT = 40
export const keyAttrsOf = (p: Profile): Attr[] => ATTRS.filter(a => PROFILE_TARGETS[p][a].weight >= KEY_WEIGHT)

export interface ReviewContext { roast: Roast; process: Process | null }
export interface ExpectedTarget { range: Rng | null; weight: number; adjustedBy: string[] }

/**
 * Ajusta lo que se espera según el café, para no prometer lo que ese café no da (INF, P-18 §5.3).
 *  - Tueste medio oscuro / oscuro: la acidez esperada tiene techo (3 / 2) y el amargor admite 1 nivel más.
 *  - Descascarado húmedo y Kopi Luwak: acidez ≤ 2 y cuerpo ≥ 4 (las fuentes lo describen con cuerpo alto y acidez baja).
 */
export function expectedFor(profile: Profile, ctx: ReviewContext): Record<Attr, ExpectedTarget> {
  const out = {} as Record<Attr, ExpectedTarget>
  for (const a of ATTRS) out[a] = { range: PROFILE_TARGETS[profile][a].range, weight: PROFILE_TARGETS[profile][a].weight, adjustedBy: [] }

  const shift = (a: Attr, f: (lo: number, hi: number) => [number, number], note: string) => {
    const r = out[a].range
    if (!r) return
    const [lo, hi] = f(r[0], r[1])
    if (lo !== r[0] || hi !== r[1]) { out[a].range = [lo, hi]; out[a].adjustedBy.push(note) }
  }
  const roastName = ctx.roast.replace('_', ' ')
  const acidCap = ctx.roast === 'medio_oscuro' ? 3 : ctx.roast === 'oscuro' ? 2 : null
  if (acidCap !== null) shift('acidez', (lo, hi) => [Math.min(lo, acidCap), Math.min(hi, acidCap)], `Tueste ${roastName}: acidez esperada hasta ${acidCap}`)
  if (ctx.roast === 'medio_oscuro' || ctx.roast === 'oscuro')
    shift('amargor', (lo, hi) => [lo, Math.min(5, hi + 1)], `Tueste ${roastName}: el amargor admite un nivel más`)
  if (ctx.process === 'descascarado_humedo' || ctx.process === 'kopi_luwak') {
    const who = ctx.process === 'kopi_luwak' ? 'Kopi Luwak' : 'Descascarado húmedo'
    shift('acidez', (lo, hi) => [Math.min(lo, 2), Math.min(hi, 2)], `${who}: acidez esperada hasta 2`)
    shift('cuerpo', (lo, hi) => [Math.max(lo, 4), Math.max(hi, 4)], `${who}: cuerpo esperado desde 4`)
  }
  return out
}

// ───────────────────────────── Cumplimiento ─────────────────────────────

export type Verdict = 'en_rango' | 'inferior' | 'superior' | 'sin_dato' | 'sin_expectativa'
export type ReviewStatus = 'conseguido' | 'muy_cerca' | 'a_medias' | 'necesita_ajustes' | 'incompleta'

export const STATUS_LABEL: Record<ReviewStatus, string> = {
  conseguido: 'Perfil conseguido',
  muy_cerca: 'Muy cerca del perfil',
  a_medias: 'Perfil parcialmente conseguido',
  necesita_ajustes: 'La receta necesita ajustes',
  incompleta: 'Evaluación incompleta',
}
/** Umbrales sobre el porcentaje SIN redondear. */
export const THRESHOLDS = { conseguido: 90, muy_cerca: 75, a_medias: 60 } as const
/** Mínimo de peso respondido (sobre el peso con expectativa) para emitir un estado. */
export const MIN_COVERAGE = 0.6

export interface AttrResult {
  attr: Attr
  expected: Rng | null
  obtained: Level | null
  weight: number
  verdict: Verdict
  /** Niveles fuera del rango (0 si está dentro). */
  distance: number
  /** 1 dentro del rango · 0,5 a un nivel · 0 a dos o más. */
  credit: number
  adjustedBy: string[]
}
export interface ReviewScore {
  modelVersion: typeof REVIEW_MODEL_VERSION
  status: ReviewStatus
  /** Sin redondear. null si la evaluación está incompleta. */
  pct: number | null
  /** Truncado a entero, para que 89,5 % no se muestre como 90 % "conseguido". */
  pctShown: number | null
  /** Peso respondido / peso con expectativa (0–1). */
  coverage: number
  /** Atributos respondidos que caen dentro de su rango, y total de respondidos con expectativa. */
  inRange: number
  answered: number
  keyAttrs: Attr[]
  attrs: AttrResult[]
}

export function scoreReview(profile: Profile, ctx: ReviewContext, answers: Partial<Record<Attr, Answer>>): ReviewScore {
  const exp = expectedFor(profile, ctx)
  const attrs: AttrResult[] = ATTRS.map(attr => {
    const t = exp[attr]
    const v = numeric(answers[attr])
    if (!t.range || t.weight === 0)
      return { attr, expected: null, obtained: v, weight: 0, verdict: 'sin_expectativa' as const, distance: 0, credit: 0, adjustedBy: t.adjustedBy }
    if (v === null)
      return { attr, expected: t.range, obtained: null, weight: t.weight, verdict: 'sin_dato' as const, distance: 0, credit: 0, adjustedBy: t.adjustedBy }
    const [lo, hi] = t.range
    const distance = v < lo ? lo - v : v > hi ? v - hi : 0
    const verdict: Verdict = distance === 0 ? 'en_rango' : v < lo ? 'inferior' : 'superior'
    const credit = distance === 0 ? 1 : distance === 1 ? 0.5 : 0
    return { attr, expected: t.range, obtained: v, weight: t.weight, verdict, distance, credit, adjustedBy: t.adjustedBy }
  })

  const scored = attrs.filter(a => a.weight > 0)
  const answered = scored.filter(a => a.obtained !== null)
  const totalW = scored.reduce((s, a) => s + a.weight, 0)
  const answeredW = answered.reduce((s, a) => s + a.weight, 0)
  const earned = answered.reduce((s, a) => s + a.weight * a.credit, 0)
  const coverage = totalW === 0 ? 0 : answeredW / totalW
  const keyAttrs = keyAttrsOf(profile)
  const keyAnswered = keyAttrs.every(k => attrs.find(a => a.attr === k)?.obtained !== null)
  const base = { modelVersion: REVIEW_MODEL_VERSION, coverage, inRange: answered.filter(a => a.verdict === 'en_rango').length, answered: answered.length, keyAttrs, attrs }

  if (coverage < MIN_COVERAGE || !keyAnswered)
    return { ...base, status: 'incompleta', pct: null, pctShown: null }

  const pct = (earned * 100) / answeredW
  const eps = 1e-9
  const status: ReviewStatus =
    pct + eps >= THRESHOLDS.conseguido ? 'conseguido'
      : pct + eps >= THRESHOLDS.muy_cerca ? 'muy_cerca'
        : pct + eps >= THRESHOLDS.a_medias ? 'a_medias'
          : 'necesita_ajustes'
  return { ...base, status, pct, pctShown: Math.floor(pct + eps) }
}

// ───────────────────────────── Lectura en texto (plantillas, sin LLM, sin red) ─────────────────────────────

const ART: Record<Attr, string> = {
  aroma: 'El aroma', sabor: 'La intensidad de sabor', dulzor: 'El dulzor', acidez: 'La acidez',
  cuerpo: 'El cuerpo', claridad: 'La claridad', retrogusto: 'El retrogusto', amargor: 'El amargor',
}
const BARE: Record<Attr, string> = {
  aroma: 'aroma', sabor: 'intensidad de sabor', dulzor: 'dulzor', acidez: 'acidez',
  cuerpo: 'cuerpo', claridad: 'claridad', retrogusto: 'retrogusto', amargor: 'amargor',
}
const joinEs = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`)

/**
 * Describe qué pasó, sin prometer nada y sin proponer cambios (los cambios salen de diagnoseTasting, D-45).
 * Regla de copy de product §10.4: describe, no promete un resultado sensorial.
 */
export function readout(s: ReviewScore): string[] {
  if (s.status === 'incompleta') return ['Faltan respuestas para comparar tu taza con el perfil.']
  const lines: string[] = []
  for (const k of s.keyAttrs) {
    const r = s.attrs.find(a => a.attr === k)
    if (!r) continue
    lines.push(
      r.verdict === 'en_rango'
        ? `${ART[k]} quedó dentro de lo que buscaba el perfil.`
        : `${ART[k]} quedó ${r.verdict === 'inferior' ? 'por debajo' : 'por encima'} de lo que buscaba el perfil.`,
    )
  }
  const others = s.attrs.filter(a => (a.verdict === 'inferior' || a.verdict === 'superior') && !s.keyAttrs.includes(a.attr))
  if (others.length)
    lines.push(`Tu taza tuvo ${joinEs(others.map(a => `${a.verdict === 'superior' ? 'más' : 'menos'} ${BARE[a.attr]}`))} de lo que buscaba el perfil.`)
  if (!lines.length) lines.push('Tu taza quedó dentro de lo que buscaba el perfil.')
  return lines
}

// ───────────────────────────── Calidad percibida (afectiva) ─────────────────────────────

/**
 * Las mismas 6 dimensiones que puntúan la SCA-104 y la hoja del WBrC (aroma, sabor, acidez, dulzor, boca, retrogusto).
 * El "Overall" de ambas es la nota 1–5 de "¿Qué tal esta receta?", que se pide al final, ya frío (D-47).
 * Claridad y amargor NO tienen calidad propia: se leen dentro del sabor y del retrogusto, como en el WBrC.
 */
export type QualityItem = 'aroma' | 'sabor' | 'acidez' | 'dulzor' | 'boca' | 'retrogusto'
export const QUALITY_ORDER: readonly QualityItem[] = ['aroma', 'sabor', 'acidez', 'dulzor', 'boca', 'retrogusto']
/** Frase de apertura del Paso 2: separa calidad de intensidad (WBrC: una acidez alta o baja puede ser excelente). */
export const QUALITY_INTRO = 'Ahora, según tu gusto: no importa si hay mucho o poco de algo, importa qué tan bueno es.'
export const QUALITY_LABEL: Record<QualityItem, { label: string; question: string }> = {
  aroma: { label: 'Aroma', question: '¿Qué tan agradable es su aroma?' },
  sabor: { label: 'Sabor', question: '¿Qué tan agradables son sus sabores?' },
  acidez: { label: 'Acidez', question: '¿Qué tan agradable es su acidez?' },
  dulzor: { label: 'Dulzor', question: '¿Qué tan agradable es su dulzor?' },
  boca: { label: 'Sensación en boca', question: '¿Qué tan agradable es su textura?' },
  retrogusto: { label: 'Retrogusto', question: '¿Qué tan agradable es lo que queda después de tragar?' },
}
/** Etiquetas de los 5 niveles de calidad. Adaptación de Bloom de la leyenda de la hoja WBrC (aceptable → excelente). */
export const QUALITY_LEVEL_LABEL: Record<Level, string> = { 1: 'Deficiente', 2: 'Aceptable', 3: 'Buena', 4: 'Muy buena', 5: 'Excelente' }
/** Respondidos mínimos (de 6) para mostrar un número: 4 = 67 %, en línea con MIN_COVERAGE. */
export const MIN_QUALITY_ITEMS = 4
/** Promedio de los ítems respondidos (1–5), con 1 decimal. Con menos de MIN_QUALITY_ITEMS no hay puntaje. */
export function qualityScore(q: Partial<Record<QualityItem, Level | null>>): { score: number | null; n: number } {
  const vals = Object.values(q).filter((v): v is Level => typeof v === 'number')
  if (vals.length < MIN_QUALITY_ITEMS) return { score: null, n: vals.length }
  return { score: Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10, n: vals.length }
}

// ───────────────────────────── Sabores (familias de la rueda SCA/WCR) ─────────────────────────────

/**
 * Las 9 familias son las 9 casillas CATA del formulario descriptivo de la SCA (floral, frutal, ácido/fermentado,
 * verde/vegetal, otros, tostado, nueces/cacao, especias, dulce). La SCA limita cuántas se marcan por lista;
 * Bloom pone un máximo de 3 (adaptación) para que la elección sea útil.
 */
export const MAX_FLAVOR_FAMILIES = 3
export type FlavorFamily = 'frutal' | 'floral' | 'dulce' | 'cacao_frutos_secos' | 'especiado' | 'tostado' | 'vegetal' | 'fermentado' | 'otros'
export const FLAVOR_FAMILIES: Record<FlavorFamily, { label: string; examples: string }> = {
  frutal: { label: 'Frutal', examples: 'Cítricos, frutos rojos, frutas tropicales' },
  floral: { label: 'Floral', examples: 'Jazmín, flores' },
  dulce: { label: 'Dulce', examples: 'Caramelo, miel, vainilla' },
  cacao_frutos_secos: { label: 'Cacao y frutos secos', examples: 'Chocolate, almendra, nuez' },
  especiado: { label: 'Especiado', examples: 'Canela, clavo' },
  tostado: { label: 'Tostado', examples: 'Cereales, tabaco, tostado' },
  vegetal: { label: 'Vegetal', examples: 'Hierbas, vegetales' },
  fermentado: { label: 'Ácido o fermentado', examples: 'Agrio, vinoso, fermentado' },
  otros: { label: 'Otros', examples: 'Terroso, madera' },
}

/**
 * Detalle opcional de "Sabor extraño". El formulario afectivo de la SCA marca tres defectos de taza: mohoso,
 * fenólico y papa. Suelen venir del grano o de su proceso, no de la receta, por eso NO cambian la receta (D-45):
 * solo se anotan, y sirven para no culpar al método de algo que no es del método.
 */
export type FlavorDefect = 'mohoso' | 'fenolico' | 'papa'
export const DEFECT_ORDER: readonly FlavorDefect[] = ['mohoso', 'fenolico', 'papa']
export const DEFECT_LABEL: Record<FlavorDefect, string> = { mohoso: 'Mohoso', fenolico: 'Fenólico', papa: 'Papa' }
export const DEFECT_HELP: Record<FlavorDefect, string> = {
  mohoso: 'Olor o sabor a humedad, como de sótano.',
  fenolico: 'Sabor medicinal, como a yodo o antiséptico.',
  papa: 'Sabor a papa cruda, terroso y vegetal.',
}
export const DEFECT_NOTE = 'Estos sabores suelen venir del grano o de su proceso, no de la receta. Se anotan sin cambiar la receta.'

// ───────────────────────────── Un solo vocabulario de síntomas (D-44) ─────────────────────────────

/** Orden en pantalla. El diagnóstico lo decide diagnoseTasting() del motor, no esta lista. */
export const SYMPTOM_ORDER: readonly Symptom[] = [
  'acido_punzante', 'salado', 'aguado', 'final_corto',
  'amargo', 'astringente', 'seco', 'plano',
  'debil_pero_rico', 'demasiado_intenso', 'sabor_extrano', 'me_gusta',
]
export const SYMPTOM_LABEL: Record<Symptom, string> = {
  acido_punzante: 'Ácido punzante', salado: 'Salado', aguado: 'Aguado', final_corto: 'Final corto',
  amargo: 'Amargo', astringente: 'Astringente', seco: 'Seco', plano: 'Plano',
  debil_pero_rico: 'Rico pero débil', demasiado_intenso: 'Demasiado intenso', sabor_extrano: 'Sabor extraño',
  me_gusta: 'Me gusta así',
}
/** Ayuda de una línea (aprende el paladar sin penalizar al principiante). Describe la sensación, no promete nada. */
export const SYMPTOM_HELP: Record<Symptom, string> = {
  acido_punzante: 'Acidez agria o que pica, sin dulzor que la equilibre.',
  salado: 'Un toque salino o de caldo en el fondo.',
  aguado: 'Se siente diluido, con poca concentración.',
  final_corto: 'El sabor se apaga rápido al tragar.',
  amargo: 'Un amargor que domina sobre el resto.',
  astringente: 'Sensación seca o áspera que se queda en la boca.',
  seco: 'Deja la boca seca al final.',
  plano: 'Sabores poco expresivos, sin altos ni bajos.',
  debil_pero_rico: 'El sabor es agradable pero se siente escaso.',
  demasiado_intenso: 'Más fuerza de la que quieres: concentrado, potente.',
  sabor_extrano: 'Una nota inesperada o desagradable que no sabes ubicar. No cambia la receta; queda anotada.',
  me_gusta: 'Nada que corregir en este momento.',
}

/**
 * Migración de los chips de product §10.1 (9) al vocabulario único. Solo se mapea lo que significa lo mismo;
 * el resto va a `legacySymptoms` (texto) y no se inventa equivalencia. Claves en minúsculas.
 */
export const LEGACY_SYMPTOM_MAP: Record<string, Symptom | null> = {
  'muy ácido': 'acido_punzante',
  'muy amargo': 'amargo',
  'seco al final': 'seco',
  'astringente': 'astringente',
  'plano': 'plano',
  'muy intenso': 'demasiado_intenso',
  'vacío': null,
  'falta dulzor': null,   // ahora se ve en el Paso 1 (dulzor bajo), no como chip
  'falta cuerpo': null,   // idem (cuerpo bajo)
}
/** Chips de la propuesta original → vocabulario único. 'Ninguna' se descarta: es 'me_gusta'. */
export const PROPOSAL_SYMPTOM_MAP: Record<string, Symptom> = {
  'demasiado ácido': 'acido_punzante',
  'demasiado amargo': 'amargo',
  'astringente': 'astringente',
  'aguado': 'aguado',
  'demasiado fuerte': 'demasiado_intenso',
  'plano': 'plano',
  'sabor extraño': 'sabor_extrano',
  'ninguna': 'me_gusta',
}
