/** Port de docs/check.P-18.ts (P-18 bloque A, paso 2): los mismos chequeos, sin cambiar ninguno. */
import { describe, expect, it } from 'vitest'
import {
  ATTRS, ATTR_ANCHORS, ATTR_HINT, ATTR_LABEL, ATTR_QUESTION, DEFECT_HELP, DEFECT_LABEL, DEFECT_NOTE, DEFECT_ORDER,
  FLAVOR_FAMILIES, KEY_WEIGHT, LEGACY_SYMPTOM_MAP, MAX_FLAVOR_FAMILIES, MIN_COVERAGE, MIN_QUALITY_ITEMS, PROFILE_TARGETS,
  PROPOSAL_SYMPTOM_MAP, QUALITY_INTRO, QUALITY_LABEL, QUALITY_LEVEL_LABEL, QUALITY_ORDER, REVIEW_MODEL_VERSION,
  STANDARD_DIMENSION, SYMPTOM_HELP, SYMPTOM_LABEL, SYMPTOM_ORDER, expectedFor, keyAttrsOf, numeric, qualityScore, readout,
  scoreReview,
  type Answer, type Attr, type ReviewContext,
} from '@/lib/brew-review'
import type { Profile } from '@/lib/recipe-engine'

let pass = 0, fail = 0
const failures: string[] = []
const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; failures.push(m) } }
const eq = <T>(a: T, b: T, m: string) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} (obtuvo ${JSON.stringify(a)}, esperaba ${JSON.stringify(b)})`)

const PROFILES = Object.keys(PROFILE_TARGETS) as Profile[]
const medio: ReviewContext = { roast: 'medio', process: 'lavado' }

// ── Tablas ──
for (const p of PROFILES) {
  const w = ATTRS.reduce((s, a) => s + PROFILE_TARGETS[p][a].weight, 0)
  eq(w, 100, `${p}: los pesos suman 100`)
  for (const a of ATTRS) {
    const t = PROFILE_TARGETS[p][a]
    ok(t.range === null ? t.weight === 0 : t.weight > 0, `${p}.${a}: sin rango ⇒ peso 0, con rango ⇒ peso > 0`)
    if (t.range) ok(t.range[0] >= 1 && t.range[1] <= 5 && t.range[0] <= t.range[1], `${p}.${a}: rango válido dentro de 1–5`)
  }
}
eq(keyAttrsOf('dulzor'), ['dulzor'], 'clave de Dulzor')
eq(keyAttrsOf('floral_frutal'), ['acidez'], 'clave de Floral o frutal')
eq(keyAttrsOf('cuerpo'), ['cuerpo'], 'clave de Cuerpo')
eq(keyAttrsOf('claridad_ligereza'), ['claridad'], 'clave de Claridad y ligereza')
eq(keyAttrsOf('intensidad'), ['sabor'], 'clave de Intensidad')
eq(keyAttrsOf('equilibrio_redondez'), [], 'Equilibrio y redondez no tiene atributo clave')

// Propiedad: un atributo clave a 1 nivel de su rango impide "Perfil conseguido" (máx. 80 %) — por eso no hay compuerta aparte.
for (const p of PROFILES) for (const k of keyAttrsOf(p)) {
  const t = PROFILE_TARGETS[p]
  const ans: Partial<Record<Attr, Answer>> = {}
  for (const a of ATTRS) { const r = t[a].range; if (r) ans[a] = (a === k ? (r[0] > 1 ? r[0] - 1 : r[1] + 1) : r[0]) as Answer }
  const s = scoreReview(p, { roast: 'medio', process: null }, ans)
  ok((s.pct ?? 100) <= 80 + 1e-9 && s.status !== 'conseguido', `${p}: clave a 1 nivel ⇒ ≤ 80 % y no "conseguido"`)
}

// ── numeric ──
eq(numeric('no_percibo'), 1, 'no_percibo cuenta como nivel 1')
eq(numeric('no_se'), null, 'no_se no cuenta')
eq(numeric(undefined), null, 'sin respuesta no cuenta')
eq(numeric(4), 4, 'nivel 4')

// ── Ejemplo A (spec §5.4): Dulzor, tueste medio, lavado ──
const A: Partial<Record<Attr, Answer>> = { aroma: 3, sabor: 3, dulzor: 4, acidez: 2, cuerpo: 5, claridad: 2, retrogusto: 3, amargor: 2 }
const sA = scoreReview('dulzor', medio, A)
eq(sA.pct, 90, 'Ejemplo A: 90 %')
eq(sA.pctShown, 90, 'Ejemplo A: se muestra 90')
eq(sA.status, 'conseguido', 'Ejemplo A: Perfil conseguido')
eq(sA.inRange, 5, 'Ejemplo A: 5 de 7 en rango')
eq(sA.answered, 7, 'Ejemplo A: 7 atributos puntúan (sabor no)')
eq(sA.attrs.find(a => a.attr === 'cuerpo')?.verdict, 'superior', 'Ejemplo A: cuerpo superior')
eq(sA.attrs.find(a => a.attr === 'claridad')?.verdict, 'inferior', 'Ejemplo A: claridad inferior')
eq(sA.attrs.find(a => a.attr === 'sabor')?.verdict, 'sin_expectativa', 'sabor se registra pero no puntúa en Dulzor')
eq(readout(sA), ['El dulzor quedó dentro de lo que buscaba el perfil.', 'Tu taza tuvo más cuerpo y menos claridad de lo que buscaba el perfil.'], 'Ejemplo A: lectura')

// ── El ejemplo de la propuesta original (cuerpo 4, claridad 3) cae dentro de los rangos de su propia matriz ──
const sOrig = scoreReview('dulzor', medio, { aroma: 3, dulzor: 4, acidez: 2, cuerpo: 4, claridad: 3, retrogusto: 3, amargor: 2 })
eq(sOrig.pct, 100, 'Propuesta original: con la matriz Dulce (cuerpo 3–4, claridad 3–4) el ejemplo daría 100 %, sin desvíos')

// ── Truncado: 89,47 % no debe mostrarse como 90 ──
const sTrunc = scoreReview('dulzor', medio, { aroma: 3, dulzor: 4, acidez: 2, cuerpo: 5, claridad: 2, amargor: 2 }) // sin retrogusto
ok(Math.abs((sTrunc.pct ?? 0) - 89.4736842) < 1e-6, `89,47 % sin retrogusto (obtuvo ${sTrunc.pct})`)
eq(sTrunc.pctShown, 89, 'se muestra 89, no 90')
eq(sTrunc.status, 'muy_cerca', 'y el estado es "Muy cerca"')

// ── Respuestas faltantes ──
eq(scoreReview('dulzor', medio, { aroma: 3, acidez: 2, cuerpo: 3 }).status, 'incompleta', 'sin el atributo clave ⇒ incompleta')
eq(scoreReview('dulzor', medio, { dulzor: 4 }).status, 'incompleta', 'cobertura < 60 % ⇒ incompleta')
eq(scoreReview('dulzor', medio, { dulzor: 4 }).pct, null, 'incompleta no da porcentaje')
ok(MIN_COVERAGE === 0.6, 'cobertura mínima 60 %')
eq(scoreReview('dulzor', medio, { ...A, dulzor: 'no_se' }).status, 'incompleta', 'no_se en el atributo clave ⇒ incompleta')
const sNoPerc = scoreReview('dulzor', medio, { ...A, dulzor: 'no_percibo' })
eq(sNoPerc.attrs.find(a => a.attr === 'dulzor')?.verdict, 'inferior', 'no_percibo dulzor ⇒ por debajo del rango')
ok(sNoPerc.status !== 'conseguido', 'sin dulzor no hay Perfil conseguido en Dulzor')
const sSkip = scoreReview('dulzor', medio, { ...A, retrogusto: 'no_se', claridad: undefined })
ok(sSkip.pct !== null && sSkip.coverage < 1 && sSkip.coverage >= MIN_COVERAGE, 'omitir atributos da evaluación parcial, no inventa precisión')
eq(readout(scoreReview('dulzor', medio, { dulzor: 4 })), ['Faltan respuestas para comparar tu taza con el perfil.'], 'lectura de incompleta')

// ── Estados por umbral (Equilibrio y redondez, sin atributo clave) ──
const bal: Partial<Record<Attr, Answer>> = { aroma: 3, dulzor: 3, acidez: 3, cuerpo: 3, claridad: 3, retrogusto: 3, amargor: 1 }
eq(scoreReview('equilibrio_redondez', medio, bal).status, 'conseguido', 'taza equilibrada ⇒ conseguido')
eq(scoreReview('equilibrio_redondez', medio, { ...bal, aroma: 4, dulzor: 4, cuerpo: 4 }).status, 'conseguido', 'equilibrio tolera 4 (rango 2–4)')
eq(scoreReview('equilibrio_redondez', medio, { ...bal, cuerpo: 5 }).pct, 92.5, 'un atributo a 1 nivel de 2–4 ⇒ 92,5 %')
eq(scoreReview('equilibrio_redondez', medio, { ...bal, aroma: 5, cuerpo: 5 }).status, 'muy_cerca', 'dos atributos fuera ⇒ muy cerca')
eq(scoreReview('equilibrio_redondez', medio, { aroma: 5, dulzor: 5, acidez: 5, cuerpo: 5, claridad: 5, retrogusto: 5, amargor: 5 }).status, 'necesita_ajustes', 'todo extremo ⇒ necesita ajustes')

// ── Ajuste por café (INF) ──
const eOsc = expectedFor('floral_frutal', { roast: 'oscuro', process: 'lavado' })
eq(eOsc.acidez.range, [2, 2], 'Floral con tueste oscuro: acidez esperada con techo 2')
ok(eOsc.acidez.adjustedBy.length === 1 && eOsc.amargor.adjustedBy.length === 1, 'se informa por qué cambió lo esperado')
eq(eOsc.amargor.range, [1, 3], 'tueste oscuro: el amargor admite un nivel más')
const eKL = expectedFor('dulzor', { roast: 'medio', process: 'kopi_luwak' })
eq(eKL.acidez.range, [2, 2], 'Kopi Luwak: acidez ≤ 2')
eq(eKL.cuerpo.range, [4, 4], 'Kopi Luwak: cuerpo ≥ 4')
eq(expectedFor('dulzor', { roast: 'medio', process: 'lavado' }).acidez.adjustedBy, [], 'medio + lavado no se ajusta')
eq(expectedFor('dulzor', { roast: 'claro', process: null }).cuerpo.range, [3, 4], 'claro + sin proceso no se ajusta')
// El rango base no se muta entre llamadas
expectedFor('floral_frutal', { roast: 'oscuro', process: 'kopi_luwak' })
eq(PROFILE_TARGETS.floral_frutal.acidez.range, [4, 5], 'PROFILE_TARGETS no se muta')

// ── Intensidad usa el atributo `sabor` ──
const sInt = scoreReview('intensidad', medio, { aroma: 4, sabor: 5, dulzor: 3, acidez: 3, cuerpo: 4, retrogusto: 4, amargor: 2 })
eq(sInt.status, 'conseguido', 'Intensidad con sabor 5 ⇒ conseguido')
eq(scoreReview('intensidad', medio, { aroma: 4, sabor: 2, dulzor: 3, acidez: 3, cuerpo: 4, retrogusto: 4, amargor: 2 }).status === 'conseguido', false, 'Intensidad con sabor 2 no se consigue')

// ── Calidad (afectiva): las mismas 6 dimensiones que puntúan la SCA-104 y el WBrC ──
eq(QUALITY_ORDER.length, 6, '6 ítems de calidad')
eq([...QUALITY_ORDER], ['aroma', 'sabor', 'acidez', 'dulzor', 'boca', 'retrogusto'], 'orden de calidad = orden de la hoja')
for (const k of QUALITY_ORDER) ok(QUALITY_LABEL[k].question.endsWith('?') && !!QUALITY_LABEL[k].label, `calidad ${k}: pregunta y etiqueta`)
eq(Object.values(QUALITY_LEVEL_LABEL), ['Deficiente', 'Aceptable', 'Buena', 'Muy buena', 'Excelente'], 'etiquetas de los 5 niveles de calidad')
ok(/no importa si hay mucho o poco/.test(QUALITY_INTRO), 'la apertura separa calidad de intensidad')
eq(MIN_QUALITY_ITEMS, 4, 'mínimo 4 de 6 para mostrar un número')
eq(qualityScore({ aroma: 4, sabor: 5, acidez: 4, dulzor: 4, boca: 5, retrogusto: 4 }), { score: 4.3, n: 6 }, 'calidad: promedio 4,3')
eq(qualityScore({ aroma: 4, sabor: 5, acidez: 4, dulzor: null, boca: 5, retrogusto: null }), { score: 4.5, n: 4 }, 'calidad: con 4 de 6 ya hay puntaje')
eq(qualityScore({ aroma: 4, sabor: 5, acidez: 4 }), { score: null, n: 3 }, 'calidad: con 3 de 6 no hay puntaje')
eq(qualityScore({}), { score: null, n: 0 }, 'calidad: vacía no da puntaje')
// Cumplimiento y calidad son independientes: una taza puede cumplir el perfil y ser desagradable
ok(scoreReview('dulzor', medio, A).status === 'conseguido' && qualityScore({ aroma: 1, sabor: 2, acidez: 1, dulzor: 2, boca: 1, retrogusto: 2 }).score === 1.5, 'cumplir el perfil no implica calidad')

// ── Alineación con las hojas (WBrC 2026 / SCA) ──
eq([...ATTRS], ['aroma', 'sabor', 'acidez', 'dulzor', 'cuerpo', 'claridad', 'retrogusto', 'amargor'], 'orden de los atributos')
eq(ATTRS.filter(a => STANDARD_DIMENSION[a] === null), ['claridad', 'amargor'], 'solo claridad y amargor son adaptaciones de Bloom')
eq(ATTRS.filter(a => STANDARD_DIMENSION[a] !== null).length, 6, '6 de 8 atributos corresponden a una dimensión de la hoja')
eq(
  [...new Set(QUALITY_ORDER.map(k => STANDARD_DIMENSION[k === 'boca' ? 'cuerpo' : k]))].sort(),
  ['Acidity', 'Aftertaste', 'Aroma', 'Flavor', 'Mouthfeel', 'Sweetness'],
  'calidad cubre las 6 dimensiones que puntúan las hojas (el 7.º, Overall, es la nota 1–5)',
)
eq(ATTR_ANCHORS.retrogusto, ['Corto', 'Largo'], 'retrogusto como duración (ancla del WBrC: Long/Short)')
eq(ATTR_ANCHORS.cuerpo, ['Ligero', 'Pleno'], 'cuerpo como lleno/delgado (ancla del WBrC: Full/Thin)')
ok(ATTRS[0] === 'aroma', 'el aroma va primero: se juzga apenas se sirve')
ok(!!ATTR_HINT.aroma && !!ATTR_HINT.retrogusto, 'pistas de aroma y retrogusto')
// Las preguntas de intensidad no preguntan si es bueno o malo
const QUALITY_WORDS = /agradabl|excelent|bueno|buena|malo|mala|vibrante|armonios/i
for (const a of ATTRS) {
  ok(ATTR_QUESTION[a].endsWith('?') && !!ATTR_LABEL[a], `atributo ${a}: etiqueta y pregunta`)
  ok(!QUALITY_WORDS.test(ATTR_QUESTION[a]) || a === 'retrogusto', `intensidad ${a}: la pregunta no mide agrado`)
  ok(!ATTR_ANCHORS[a].some(t => QUALITY_WORDS.test(t)), `intensidad ${a}: anclas neutras`)
}

// ── Sabores y defectos (SCA) ──
eq(Object.keys(FLAVOR_FAMILIES).length, 9, '9 familias = las 9 casillas CATA de la SCA')
eq(MAX_FLAVOR_FAMILIES, 3, 'máximo 3 familias')
eq([...DEFECT_ORDER], ['mohoso', 'fenolico', 'papa'], 'los 3 defectos del formulario afectivo SCA')
for (const d of DEFECT_ORDER) ok(!!DEFECT_LABEL[d] && !!DEFECT_HELP[d], `defecto ${d}: etiqueta y ayuda`)
ok(/no de la receta/.test(DEFECT_NOTE) && /sin cambiar la receta/.test(DEFECT_NOTE), 'los defectos no cambian la receta')

// ── Vocabulario de síntomas ──
eq(SYMPTOM_ORDER.length, 12, '12 chips: 10 con diagnóstico + sabor extraño + me gusta')
ok(new Set(SYMPTOM_ORDER).size === 12, 'sin duplicados')
for (const s of SYMPTOM_ORDER) ok(!!SYMPTOM_LABEL[s] && !!SYMPTOM_HELP[s], `síntoma ${s}: etiqueta y ayuda`)
for (const [k, v] of Object.entries(LEGACY_SYMPTOM_MAP)) ok(v === null || SYMPTOM_ORDER.includes(v), `legado "${k}" apunta a un síntoma válido`)
eq(Object.keys(LEGACY_SYMPTOM_MAP).length, 9, 'los 9 chips de product §10.1 están cubiertos')
for (const [k, v] of Object.entries(PROPOSAL_SYMPTOM_MAP)) ok(SYMPTOM_ORDER.includes(v), `propuesta "${k}" apunta a un síntoma válido`)
eq(Object.keys(PROPOSAL_SYMPTOM_MAP).length, 8, 'los 8 chips de la propuesta están cubiertos')

// ── Copy: ningún texto promete un resultado sensorial ni usa "gr" ──
const FORBIDDEN = /\b(mejora(rá|rás)?|garantiza|asegura|logrará|conseguirás|gr)\b/i
const texts = [
  ...Object.values(SYMPTOM_HELP), ...Object.values(SYMPTOM_LABEL), ...readout(sA), ...readout(sNoPerc),
  ...readout(scoreReview('equilibrio_redondez', medio, { ...bal, cuerpo: 5 })),
  ...Object.values(ATTR_QUESTION), ...Object.values(ATTR_HINT), QUALITY_INTRO, ...QUALITY_ORDER.map(k => QUALITY_LABEL[k].question),
  ...Object.values(DEFECT_HELP), DEFECT_NOTE, ...Object.values(FLAVOR_FAMILIES).map(f => f.label),
]
for (const t of texts) ok(!FORBIDDEN.test(t), `copy sin promesas: "${t}"`)

eq(REVIEW_MODEL_VERSION, 'P-18.1', 'versión del modelo')
void KEY_WEIGHT

describe('P-18 · brew-review (check.P-18.ts)', () => {
  it('los 296 chequeos pasan', () => {
    expect(failures).toEqual([])
    expect(fail).toBe(0)
    expect(pass).toBe(296)
  })
})
