/**
 * P-16 · Port a Vitest de docs/check.P-16.ts (254 chequeos). La lógica no cambia: el mismo stub del seed
 * v2, los mismos textos esperados; el delta se importa en vez de leerse de process.argv. Además: el
 * mismo flujo sobre el docs/recipes.seed.v2.json REAL, latestVersion en la app, equipmentFor y bypass.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- port literal de check.P-16.ts */
import { describe, expect, it } from 'vitest'
import deltaJson from '../../docs/recipes.seed.v2.2.delta.json'
import seedV2Real from '../../docs/recipes.seed.v2.json'
import { KNOWN_FALSE_POSITIVES, isKnownFalsePositive } from '../../scripts/seed-known-issues.ts'
import {
  applyDelta, validateRecipe, completeness, gearLines, headlineText, prepGearLine, stepGearChips, grinderNote,
  coffeeFitView, latestVersion, gearStateFor, clicksOutOfRange, type Delta, type SeedLike, type RecipeLike, type StepLike,
} from '@/lib/recipe-equipment'

/** Recetas que el delta ganó después de P-16: el chequeo literal de P-16 corre sin ellas */
const AFTER_P16 = new Set(['kasuya-switch-hibrido@1', 'switch']) // P-68 (George, 14 dic): receta y su cafetera en el catálogo
const deltaP16 = {
  ...deltaJson,
  equipmentCatalog: deltaJson.equipmentCatalog.filter((e) => !AFTER_P16.has(e.id)),
  newRecipes: deltaJson.newRecipes.filter((r) => !AFTER_P16.has(r.id)),
}

it('check.P-16: los 254 chequeos pasan', () => {
let n = 0
const ok = (c: boolean, m: string) => { if (!c) throw new Error('FAIL ' + m); n++ }
const eq = (a: unknown, b: unknown, m: string) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} → ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`)

const delta: Delta = structuredClone(deltaP16) as unknown as Delta
const cat = delta.equipmentCatalog
const gear = delta.userGearDefaults

// Stub del seed v2: ids reales y los textos de pasos que nombran implementos (copiados de recipes.seed.v2.json).
const S = (id: string, type: StepLike['type'], text = ''): StepLike => ({ id, type, name: id, instruction: type === 'prep' ? text : null, technique: type === 'prep' ? null : text, startS: type === 'prep' ? null : 0, endS: type === 'prep' ? null : 1 })
const R = (recipeId: string, method: RecipeLike['method'], origin: string, steps: StepLike[]): RecipeLike =>
  ({ id: `${recipeId}@1`, recipeId, number: 1, parentVersionId: null, method, origin, params: { steps } })
const seed: SeedLike = { _meta: { version: '2' }, recipes: [
  R('simpo-brew', 'v60', 'autor', [S('simpo-water', 'prep'), S('simpo-prep', 'prep', 'Muele 15 g · 15 clicks (media). Enjuaga el filtro y precalienta la jarra y las tazas; descarta el agua y tara con el V60 encima.'), S('simpo-bloom', 'pour'), S('simpo-pour2', 'pour'), S('simpo-pause', 'wait'), S('simpo-pour3', 'pour'), S('simpo-drawdown', 'wait')]),
  R('kasuya-46', 'v60', 'campeon', [S('k46-prep', 'prep', 'Muele 20 g, gruesa. Agua a 92 °C. Enjuaga el filtro, precalienta, descarta el agua y tara con el V60 encima.'), ...[1, 2, 3, 4, 5].map((i) => S(`k46-p${i}`, 'pour')), S('k46-drawdown', 'wait', 'Retira el V60 a las 3:30.')]),
  R('kasuya-multipour', 'v60', 'campeon', [S('k10-prep', 'prep', 'Muele 20 g, muy gruesa. Agua a 96 °C. Enjuaga el filtro, precalienta, descarta el agua y tara con el V60 encima.'), ...Array.from({ length: 10 }, (_, i) => S(`k10-p${String(i + 1).padStart(2, '0')}`, 'pour')), S('k10-drawdown', 'wait')]),
  R('video-16-240', 'v60', 'encontrada', [S('vid-prep', 'prep', 'Muele 16 g … tara con el V60 encima.'), S('vid-bloom', 'pour'), ...[1, 2, 3, 4].map((i) => S(`vid-p${i}`, 'pour')), S('vid-drawdown', 'wait')]),
  R('sifon-bluebottle', 'sifon' as RecipeLike['method'], 'referente', [S('bb-filter', 'prep', 'Remoja el filtro de tela al menos 5 min en agua tibia. Colócalo en el fondo del embudo y engánchalo al tubo.'), S('bb-water', 'prep'), S('bb-rise', 'prep'), S('bb-add', 'stir', 'Agrega los 20 g y sumérgelos con la paleta.'), S('bb-steep', 'wait'), S('bb-stir', 'stir', 'Retira el sifón del fuego en un movimiento y agita 10 veces con la paleta.'), S('bb-drawdown', 'wait')]),
  R('sifon-hario', 'sifon' as RecipeLike['method'], 'referente', [S('ha-filter', 'prep'), S('ha-load', 'prep'), S('ha-heat', 'prep'), S('ha-stir', 'stir', 'Remueve suave con la paleta. Un poco de agua queda abajo a propósito.'), S('ha-steep', 'wait'), S('ha-drawdown', 'wait', 'Retira el calor. Al terminar, saca la cámara superior con guantes.')]),
  R('base-v60', 'v60', 'sistema', [S('v60-prep', 'prep', 'Muele 15 g (18 clicks, media-fina). Agua a 92 °C. Enjuaga el filtro, descarta el agua y tara con el V60 encima.'), S('v60-bloom', 'pour'), S('v60-pour1', 'pour'), S('v60-pour2', 'pour'), S('v60-pour3', 'pour'), S('v60-wait', 'wait')]),
  R('base-aeropress', 'aeropress', 'sistema', [S('aero-prep', 'prep'), S('aero-bloom', 'pour'), S('aero-pour', 'pour'), S('aero-wait', 'wait'), S('aero-press', 'press')]),
  R('base-espresso', 'espresso', 'sistema', [S('esp-prep1', 'prep'), S('esp-prep2', 'prep', 'Distribución pareja (WDT o golpecitos), tamp recto (~15 kg).'), S('esp-pre', 'extract'), S('esp-ext', 'extract')]),
] }

// 1) Fusión
const merged = applyDelta(seed, delta)
eq(merged._meta.version, '2.2', 'versión del seed')
eq(merged.recipes.length, 9 + 9 + 5, '9 @1 intactas + 9 @2 + 5 nuevas')
ok(merged.recipes.filter((r) => r.number === 1 && seed.recipes.some((s) => s.id === r.id)).every((r) => !r.equipment), '@1 no se toca')
eq(latestVersion(merged.recipes, 'simpo-brew')?.id, 'simpo-brew@2', 'la vigente de Simpo es @2')
eq(latestVersion(merged.recipes, 'wac-2024-stanica')?.id, 'wac-2024-stanica@1', 'Stanica nueva @1')
let threw = false; try { applyDelta(merged, delta) } catch { threw = true }; ok(threw, 'aplicar dos veces falla')
const current = [...new Set(merged.recipes.map((r) => r.recipeId))].map((id) => latestVersion(merged.recipes, id)!)
eq(current.length, 14, '14 recetas vigentes')

// 2) Validación de todas las vigentes
for (const r of current) { const is = validateRecipe(r, cat); ok(is.length === 0, `${r.recipeId} valida: ${JSON.stringify(is)}`) }
for (const r of current) eq(completeness(r, cat), 'completa', `${r.recipeId} completa`)

// 3) Nuevas recetas: invariantes del seed (P-15)
const TIMED = new Set(['pour', 'wait', 'press', 'extract', 'stir'])
for (const r of delta.newRecipes) {
  const p = r.params as any
  const ids = p.steps.map((s: StepLike) => s.id); eq(new Set(ids).size, ids.length, `${r.recipeId} ids únicos`)
  const timed = p.steps.filter((s: StepLike) => TIMED.has(s.type))
  timed.forEach((s: StepLike, i: number) => {
    ok(s.startS !== null, `${r.recipeId}/${s.id} startS`)
    ok(s.endS === null ? i === timed.length - 1 : s.endS > s.startS!, `${r.recipeId}/${s.id} ventana`)
    if (i > 0) ok(s.startS! >= (timed[i - 1].endS ?? Infinity), `${r.recipeId}/${s.id} orden`)
  })
  const targets = p.steps.map((s: any) => s.targetG).filter((g: number | null) => g !== null)
  ok(targets.every((g: number, i: number) => i === 0 || g > targets[i - 1]), `${r.recipeId} metas acumuladas crecientes`)
  eq(targets[targets.length - 1], p.waterG, `${r.recipeId} última meta = agua de extracción`)
  eq(p.ratio, Math.round((p.waterG / p.doseG) * 10) / 10, `${r.recipeId} ratio = agua/dosis`)
  ok((p.totalMinS === null) === (p.totalMaxS === null), `${r.recipeId} totales ambos o ninguno`)
  ok(r.origin === 'campeon' && (r as any).traceability.url?.startsWith('https://'), `${r.recipeId} trazable`)
}

// 4) Melodrip en Stanica, desde el inicio y en Brew Mode
const st = latestVersion(merged.recipes, 'wac-2024-stanica')!
eq(headlineText(st, cat), 'Esta receta usa Melodrip.', 'aviso desde el inicio')
ok(prepGearLine(st, cat)!.includes('Melodrip') && prepGearLine(st, cat)!.includes('Filtro Aesir'), 'línea de prep')
eq(stepGearChips(st, 'st-p1', gear, cat), [{ label: 'Con Melodrip', state: 'tienes', optional: false }], 'chip vertido 1: lo tienes')
eq(stepGearChips(st, 'st-p2', gear, cat).map((c) => c.label), ['Con Melodrip'], 'chip vertido 2')
eq(stepGearChips(st, 'st-stir', gear, cat), [], 'revuelto sin chip')
const noMelo = { ...gear, has: gear.has.filter((x) => x !== 'melodrip'), hasNot: ['melodrip'] }
eq(stepGearChips(st, 'st-p1', noMelo, cat)[0].state, 'no_tienes', 'sin Melodrip: avisa, no bloquea')
eq(gearLines(st, noMelo, cat).find((l) => l.catalogId === 'melodrip')!.message, 'La receta original lo usa. Puedes prepararla sin él, pero ya no es la receta original.', 'texto sin Melodrip')
eq(gearLines(st, gear, cat).find((l) => l.catalogId === 'filtro-aesir')!.state, 'tienes', 'Aesir: lo tienes')
eq(gearLines(st, { ...gear, has: [] }, cat).find((l) => l.catalogId === 'filtro-aesir')!.message, '¿Lo tienes? Márcalo en Mi equipo.', 'sin dato pregunta')
ok(gearLines(st, gear, cat).find((l) => l.catalogId === 'melodrip')!.whatItDoes!.includes('agitación'), 'qué hace el Melodrip (con fuente)')
eq(grinderNote(st, gear), 'Ajusta a tu 1Zpresso K-Ultra. Referencia del autor: Comandante C40 Mk4 · Red Clix: 58 clicks (870 µm).', 'AeroPress sin rango en K-Ultra: no convierte (P-17)')
eq(grinderNote(st, { ...gear, grinder: null }), 'Referencia del autor: Comandante C40 Mk4 · Red Clix: 58 clicks (870 µm).', 'sin molino declarado')
eq(grinderNote(st, { ...gear, grinder: { label: 'C40', model: 'comandante c40 mk4 · red clix' } }), 'Mismo molino del autor: 58 clicks (870 µm).', 'mismo molino')

// 5) Otras recetas
eq(headlineText(latestVersion(merged.recipes, 'simpo-brew')!, cat), null, 'Simpo sin accesorios especiales')
eq(gearLines(latestVersion(merged.recipes, 'simpo-brew')!, gear, cat).map((l) => l.state), ['tienes', 'tienes'], 'Simpo: tienes V60 y filtro')
const k46 = latestVersion(merged.recipes, 'kasuya-46')!
eq(gearStateFor('v60-ceramico', gear, cat), 'variante', 'variante sigue funcionando')
eq(gearLines(k46, gear, cat)[0].state, 'tienes', 'Kasuya 4:6: V60, lo tienes')
eq(grinderNote(k46, gear), 'Ajusta a tu 1Zpresso K-Ultra. Referencia del autor: Gruesa (como prensa francesa). El autor no publica molino ni clicks.', 'Kasuya 4:6 (prensa): sin rango K-Ultra, no inventa (P-17)')
const simpo = latestVersion(merged.recipes, 'simpo-brew')!; (simpo.params as any).grind = { clicks: 73 }
eq(clicksOutOfRange(simpo, gear), null, '73 clics dentro de V60 con papel 53–92 (K-Ultra, P-17)')
const besp = { ...latestVersion(merged.recipes, 'simpo-brew')!, params: { ...latestVersion(merged.recipes, 'simpo-brew')!.params } }; (besp.params as any).grind = { clicks: 15 }
eq(clicksOutOfRange(besp, gear), '15 clicks está fuera del rango V60 con papel de tu 1Zpresso K-Ultra (53–92).', 'clics de otro molino fuera de rango (P-17)')
eq(grinderNote(latestVersion(merged.recipes, 'kasuya-multipour')!, gear)!.startsWith('Ajusta a tu 1Zpresso K-Ultra'), true, 'Multi-Pour sin categoría: no inventa rango')
eq(gearLines(latestVersion(merged.recipes, 'sifon-bluebottle')!, gear, cat).find((l) => l.catalogId === 'termometro')!.state, 'no_tienes', 'sin termómetro: avisa')
eq(headlineText(latestVersion(merged.recipes, 'wac-2025-nemo-pop')!, cat), 'Esta receta usa AeroPress Flow Control Cap y Tamiz de café.', 'Némo: aviso')
eq(headlineText(latestVersion(merged.recipes, 'wac-2023-tay-wipvasutt')!, cat), 'Esta receta usa Palillo chino.', 'Tay: aviso')
const jl = latestVersion(merged.recipes, 'wac-2022-jibbi-little')!
eq(stepGearChips(jl, 'jl-dilute', gear, cat), [{ label: 'Con Refractómetro (TDS)', state: 'sin_dato', optional: true }], 'refractómetro opcional')
eq(headlineText(jl, cat), 'Esta receta usa Tamiz de café.', 'opcional no entra al aviso')
eq(stepGearChips(latestVersion(merged.recipes, 'base-espresso')!, 'esp-prep2', gear, cat).map((c) => [c.label, c.state]), [['Con Tamper', 'tienes'], ['Con Herramienta WDT', 'sin_dato']], 'espresso')

// 6) Café del autor: sin inferencias
eq(coffeeFitView(latestVersion(merged.recipes, 'simpo-brew')!), null, 'Simpo: sin datos de café → sección oculta')
eq(coffeeFitView(latestVersion(merged.recipes, 'wac-2025-nemo-pop')!), null, 'Némo: la fuente no da café → oculta')
eq(coffeeFitView(latestVersion(merged.recipes, 'kasuya-multipour')!), null, 'Multi-Pour: nota de tueste sin fuente → oculta')
const stv = coffeeFitView(st)!
eq(stv.authorCoffeeLine, 'El autor la preparó con: Etiopía · Guji · Estación de lavado Arsosala · lavado · Heirloom etíope · 1800–1900 m s. n. m. · tostado por Olisipo Coffee.', 'Stanica: café del autor')
eq(stv.roastLevel, null, 'Stanica: la fuente no da tueste → nada')
ok(stv.authorNote!.includes('ajústala'), 'nota del autor')
eq(coffeeFitView(latestVersion(merged.recipes, 'wac-2019-van-bunnik')!)!.roastGuidance, ['Usa una temperatura más baja con tuestes más oscuros.'], 'van Bunnik: guía de tueste con fuente')
eq(coffeeFitView(k46)!.authorCoffeeLine, 'El autor la preparó con: Panamá · Ninety Plus Gesha Estates · natural · Gesha · tostado por Ninety Plus.', 'Kasuya: Gesha natural')
for (const r of current) { const v = coffeeFitView(r); if (v) ok(v.sources.length > 0 && v.sources.every((s) => s.length > 0), `${r.recipeId}: todo con fuente`) }

// 7) La validación atrapa errores
const bad = structuredClone(st) as any
bad.coffeeFit.roastGuidance.push({ text: 'Va mejor con tuestes claros', source: '' })
ok(validateRecipe(bad, cat).some((i) => i.code === 'inferencia'), 'atrapa guía de tueste sin fuente')
const bad2 = structuredClone(st) as any
bad2.equipment.items = bad2.equipment.items.filter((i: any) => i.catalogId !== 'melodrip')
ok(validateRecipe(bad2, cat).some((i) => i.code === 'mencion'), 'atrapa Melodrip mencionado sin estar en implementos')
const bad3 = structuredClone(st) as any
bad3.equipment.items.find((i: any) => i.catalogId === 'melodrip').stepIds = []
ok(validateRecipe(bad3, cat).some((i) => i.code === 'accesorio_sin_paso'), 'atrapa accesorio que no sale en Brew Mode')
const bad4 = structuredClone(st) as any
bad4.equipment.items = bad4.equipment.items.filter((i: any) => i.catalogId !== 'filtro-aesir'); bad4.params.steps = bad4.params.steps.map((s: any) => ({ ...s, technique: s.technique?.replace(/Aesir/g, '') ?? null }))
eq(completeness(bad4, cat), 'incompleta', 'campeón sin filtro = incompleta')
const bad5 = structuredClone(st) as any
bad5.params.steps.splice(2, 0, { ...bad5.params.steps.at(-1), id: 'x' })
ok(validateRecipe(bad5, cat).some((i) => i.code === 'post'), 'atrapa paso post fuera del final')

// 8) Ningún texto promete un resultado sensorial
const PROMISE = /mejora|más dulce|más limpi|garantiza|resalta|realza/i
for (const c of cat) ok(!PROMISE.test(`${c.whatItDoes ?? ''} ${c.withoutIt ?? ''}`), `catálogo ${c.id} sin promesa`)
for (const r of delta.newRecipes) for (const s of (r.params as any).steps) ok(!PROMISE.test(`${s.instruction ?? ''} ${s.technique ?? ''} ${s.purpose ?? ''}`), `${s.id} sin promesa`)

expect(n).toBe(254)
})

describe('P-16 sobre el seed REAL (docs/recipes.seed.v2.json)', () => {
  const delta = deltaJson as unknown as Delta
  const merged = applyDelta(structuredClone(seedV2Real) as unknown as SeedLike, delta)
  const current = [...new Set(merged.recipes.map((r) => r.recipeId))].map((id) => latestVersion(merged.recipes, id)!)

  it('15 vigentes (14 de P-16 + Switch híbrido, P-68), todas completas y sin issues (salvo el falso positivo registrado, P-52)', () => {
    expect(current).toHaveLength(15)
    const issues = current.flatMap((r) => validateRecipe(r, delta.equipmentCatalog))
    expect(issues.filter((i) => !isKnownFalsePositive(i))).toEqual([])
    expect(issues).toEqual(KNOWN_FALSE_POSITIVES) // si el texto cambia, el falso positivo se va y este test avisa
    for (const r of current) expect(completeness(r, delta.equipmentCatalog), r.recipeId).toBe('completa')
  })

  it('las @1 quedan intactas y la app lee el mismo resultado', async () => {
    const real = (seedV2Real as unknown as SeedLike).recipes
    for (const r of real) expect(merged.recipes.find((x) => x.id === r.id)).toEqual(r)
    const { SEED } = await import('@/lib/recipes')
    expect(SEED.recipes.map((r) => r.id)).toEqual(merged.recipes.map((r) => r.id))
  })
})

describe('P-16 en la app: vigente, alias, equipmentFor y bypass', () => {
  it('Otras recetas de AeroPress trae las 5 de campeones y el Recomendado no cambia', async () => {
    const { recipesForMethod, recommendedRecipe } = await import('@/lib/recipes')
    const aero = recipesForMethod('aeropress').map((r) => r.id)
    expect(aero).toEqual(expect.arrayContaining(['wac-2019-van-bunnik@1', 'wac-2022-jibbi-little@1', 'wac-2023-tay-wipvasutt@1', 'wac-2024-stanica@1', 'wac-2025-nemo-pop@1']))
    expect(aero).not.toContain('base-aeropress@1') // solo la vigente
    expect(recommendedRecipe('aeropress')?.id).toBe('base-aeropress@2')
  })

  it('equipmentFor: copia por café, versión ajustada, V1 del motor y receta tuya', async () => {
    const { equipmentFor, seedRecipe, exactSeedRecipe, systemRecipe } = await import('@/lib/recipes')
    const simpo = seedRecipe('simpo-brew@1')!
    // la @1 (brews viejos) muestra los implementos de la vigente
    expect(equipmentFor(exactSeedRecipe('simpo-brew@1')!)?.equipment).toEqual(simpo.equipment)
    const copy = { ...exactSeedRecipe('simpo-brew@1')!, id: 'copia', recipeId: 'cafe:v60:simpo-brew', source: 'engine' as const, parentVersionId: 'simpo-brew@1', equipment: undefined }
    const adjusted = { ...copy, id: 'ajustada', parentVersionId: 'copia', number: 2 }
    const lookup = (id: string) => [copy, adjusted].find((v) => v.id === id)
    const eq = equipmentFor(adjusted, lookup)!
    expect(eq.equipment).toEqual(simpo.equipment)
    expect(eq.params).toEqual(adjusted.params) // los pasos son los de tu versión
    const engineV1 = { ...copy, id: 'motor', parentVersionId: null }
    expect(equipmentFor(engineV1)?.equipment).toEqual(systemRecipe('v60')!.equipment)
    expect(equipmentFor(engineV1)?.coffeeFit).toBeUndefined() // no es la receta del autor
    expect(equipmentFor({ ...copy, id: 'mia', source: 'user' as const, parentVersionId: null })).toBeNull()
  })

  it('Servir con bypass: la taza es el punto medio de targetTotalG y sigue estimada (P-59)', async () => {
    const { seedRecipe } = await import('@/lib/recipes')
    const { planFor, DEFAULT_SERVING_SETUP } = await import('@/features/serving/serving-view')
    const st = seedRecipe('wac-2024-stanica@1')!
    const plan = planFor(st, DEFAULT_SERVING_SETUP, 10)
    expect(st.params.bypass?.targetTotalG).toEqual([130, 135])
    expect(plan?.beverageG).toBe(133) // (130 + 135) / 2, redondeado; antes salía ~64 g con waterG
    expect(plan?.beverageEstimated).toBe(true)
    expect(planFor(st, DEFAULT_SERVING_SETUP, 10, 150)?.beverageG).toBe(150) // pesada: manda la báscula
  })
})
