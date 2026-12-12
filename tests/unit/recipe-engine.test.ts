/**
 * P-17 bloque A, paso 2: los chequeos de docs/check.P-17.ts portados a Vitest.
 * Copia literal de los chequeos; el arnés cuenta y exige 212.
 */
import { describe, expect, it } from 'vitest'
import {
  computeRecipe, recommendConfigs, ableKoneGrindHint, coffeeTitle, checkProfile, profilesFor, diagnoseTasting, fourSix, kUltra, roundClicks, intersect,
  CONFIGS, BASE_CLICKS, type CoffeeInput, type Profile,
} from '@/lib/recipe-engine'

let pass = 0, fail = 0
const failures: string[] = []
function ok(cond: boolean, msg: string) { if (cond) pass++; else { fail++; failures.push(msg) } }
const eq = (a: unknown, b: unknown, msg: string) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`)

// El cuerpo es docs/check.P-17.ts tal cual (solo cambian el import y el arnés).
const run = () => {
// Utilidades
eq(roundClicks(-2.5), -3, 'roundClicks −2,5'); eq(roundClicks(2.5), 3, 'roundClicks 2,5'); eq(roundClicks(-0.5), -1, 'roundClicks −0,5')
eq(kUltra(96), '0.9.6', 'kUltra 96'); eq(kUltra(100), '1.0.0', 'kUltra 100'); eq(kUltra(73), '0.7.3', 'kUltra 73')
eq(intersect([[14, 16.7], [15, 17], [15, 16]]), [15, 16], 'intersección V60/claro/natural')
eq(intersect([[15, 16], [13, 14]]), null, 'sin intersección')
for (const c of CONFIGS) ok(!!BASE_CLICKS[c.id], `base de clics para ${c.id}`)

// Ejemplo del doc (bloom-motor §1): Etiopía natural · claro · 2.000 m · 9 días · V60 (Able Kone)
const etiopia: CoffeeInput = { source: 'sin_registrar', roast: 'claro', process: 'natural', variety: 'etiope', altitudeM: 2000, daysSinceRoast: 9, tags: [] }
const e = computeRecipe(etiopia, { brewer: 'v60', filter: 'able_kone' }, 'equilibrio_redondez')
eq(e.tempC, 94, 'ejemplo doc: temperatura'); eq(e.clicks, 96, 'ejemplo doc: clics'); eq(e.kUltra, '0.9.6', 'ejemplo doc: v.n.c')
eq(e.ratio, 15.5, 'ejemplo doc: ratio'); eq(e.doseG, 19.4, 'ejemplo doc: dosis 300 g')
eq(e.agitation, 'baja', 'ejemplo doc: agitación'); ok(!e.rules.some(r => r.id.startsWith('variedad')), 'con altura, la variedad no suma')

// Ejemplo A: Geisha natural claro, sin altura, 9 días, V60 papel, Floral
const geisha: CoffeeInput = { source: 'sin_registrar', roast: 'claro', process: 'natural', variety: 'geisha', altitudeM: null, daysSinceRoast: 9, tags: [] }
const a = computeRecipe(geisha, { brewer: 'v60', filter: 'papel' }, 'floral_frutal')
eq(a.tempC, 94, 'A temp'); eq(a.clicks, 70, 'A clics'); eq(a.kUltra, '0.7.0', 'A k-ultra'); eq(a.ratio, 15.5, 'A ratio')
eq(a.pours46, [70, 120, 180, 240, 300], 'A 4:6 brillante'); eq(a.bloom, { waterG: 70, seconds: 45 }, 'A bloom = 1.er vertido')
eq(a.confidence.level, 'base_media', 'A confianza'); ok(a.rules.some(r => r.id === 'variedad.geisha'), 'A usa variedad sin altura')

// Ejemplo B: Kopi Luwak (descascarado húmedo + Gayo), medio, 20 días, AeroPress disco, Redondez
const kopi: CoffeeInput = { source: 'stock', name: 'Wallacea', roast: 'medio', process: 'kopi_luwak', variety: null, altitudeM: null, daysSinceRoast: 20, tags: [] }
const b = computeRecipe(kopi, { brewer: 'aeropress', filter: 'metal_aeropress' }, 'equilibrio_redondez')
eq(b.tempC, 82, 'B temp'); eq(b.clicks, 72, 'B clics'); eq(b.ratio, 15, 'B ratio'); eq(b.doseG, 13.3, 'B dosis 200 g')
eq(b.bloom, { waterG: 27, seconds: 30 }, 'B bloom 2× 30 s'); eq(b.confidence.level, 'experimental', 'B experimental (filas INF)')
ok(b.warnings.some(w => w.includes('Kopi Luwak')), 'B aviso Kopi Luwak')
eq(b.title, 'Kopi Luwak · Wallacea · tueste medio', 'B título reconocible')
ok(b.rules.some(r => r.label === 'Kopi Luwak') && b.rules.some(r => r.label === 'Kopi Luwak · grano Gayo'), 'B reglas rotuladas Kopi Luwak')
ok(!b.rules.some(r => r.label.startsWith('Descascarado') || r.label.startsWith('Gayo')), 'B no muestra descascarado ni Gayo sueltos')
const kopiDH = computeRecipe({ ...kopi, process: 'descascarado_humedo', variety: 'gayo', name: undefined }, { brewer: 'aeropress', filter: 'metal_aeropress' }, 'equilibrio_redondez')
eq([kopiDH.tempC, kopiDH.clicks, kopiDH.ratio], [b.tempC, b.clicks, b.ratio], 'Kopi Luwak = mismos números que descascarado + Gayo')
ok(coffeeTitle(geisha).indexOf('Kopi') === -1, 'Geisha no dice Kopi Luwak')

// 4:6
eq(fourSix(300, 'dulce', false), [50, 120, 180, 240, 300], '4:6 dulce 300 (P-14.2)')
eq(fourSix(300, 'dulce', true), [50, 120, 210, 300], '4:6 oscuro: 60 % en 2')
for (const w of [240, 250, 300, 360]) for (const s of ['dulce', 'brillante', 'neutro'] as const) {
  const p = fourSix(w, s, false); ok(p[p.length - 1] === w, `4:6 termina en ${w}`)
  ok(p.every((x, i) => i === 0 || x > p[i - 1]), `4:6 monótono ${w} ${s}`)
  ok(Math.abs(p[1] - w * 0.4) <= 1, `4:6 40 % ${w} ${s}`)
}

// Topes: anaeróbico + baja altura + muy fresco en oscuro
const extremo: CoffeeInput = { source: 'sin_registrar', roast: 'oscuro', process: 'anaerobico', variety: null, altitudeM: 900, daysSinceRoast: 2, tags: [] }
const x = computeRecipe(extremo, { brewer: 'v60', filter: 'papel' }, 'equilibrio_redondez')
ok(x.capped.temp && x.capped.clicks, 'topes activos en caso extremo')
eq(x.tempC, 80, 'tope −4 °C sobre 84'); eq(x.clicks, 73 + 3 + 6, 'tope +6 clics sobre receta del tueste')
eq(x.pours46?.length, 4, 'oscuro: 4 vertidos')

// Aviso de reposo
const fresco = computeRecipe({ ...geisha, daysSinceRoast: 4 }, { brewer: 'v60', filter: 'papel' }, 'equilibrio_redondez')
ok(fresco.warnings.some(w => w.includes('reposo')), 'claro < 7 días avisa reposo')

// Perfil: una sola palanca
const profiles: Profile[] = ['equilibrio_redondez', 'claridad_ligereza', 'dulzor', 'floral_frutal', 'cuerpo', 'intensidad']
const baseV = computeRecipe(geisha, { brewer: 'v60', filter: 'papel' }, 'equilibrio_redondez')
for (const p of profiles) for (const c of CONFIGS) {
  if (!checkProfile(p, c.config).allowed) continue
  const r = computeRecipe(geisha, c.config, p)
  const base = computeRecipe(geisha, c.config, 'equilibrio_redondez')
  const changed = [r.ratio !== base.ratio, r.tempC !== base.tempC, r.clicks !== base.clicks,
    JSON.stringify(r.pours46) !== JSON.stringify(base.pours46), r.tempPhase2C !== base.tempPhase2C].filter(Boolean).length
  ok(changed <= 1, `una palanca: ${p} en ${c.id}`)
  ok(r.tempC === base.tempC && r.clicks === base.clicks, `perfil no toca temp ni molienda: ${p} ${c.id}`)
}
ok(computeRecipe(geisha, { brewer: 'aeropress', filter: 'papel' }, 'intensidad').ratio < computeRecipe(geisha, { brewer: 'aeropress', filter: 'papel' }, 'equilibrio_redondez').ratio, 'intensidad baja la ratio')
eq(computeRecipe(geisha, { brewer: 'switch', filter: 'papel' }, 'dulzor').tempPhase2C, 70, 'Switch dulzor 2.ª fase 70')
ok(baseV.pours46![0] === 60, '4:6 neutro 60/60')

// Rangos de temperatura por método
for (const r of ['ligero', 'claro', 'medio', 'medio_oscuro', 'oscuro'] as const) {
  const s = computeRecipe({ ...geisha, roast: r, process: null, variety: null }, { brewer: 'sifon', filter: 'tela' }, 'equilibrio_redondez')
  ok(s.tempC >= 88 && s.tempC <= 93, `sifón en 88–93 (${r})`); ok(s.bloom === null, 'sifón sin bloom')
  const sw = computeRecipe({ ...geisha, roast: r, process: null, variety: null }, { brewer: 'switch', filter: 'papel' }, 'equilibrio_redondez')
  ok(sw.tempC >= 85 && sw.tempC <= 96, `Switch 1.ª fase en 85–96 (${r})`)
}

// Recomendación
const owned = CONFIGS.map(c => c.id)
eq(recommendConfigs('cuerpo', owned)[0].configId, 'ap-metal', 'cuerpo → AeroPress metal')
eq(recommendConfigs('floral_frutal', owned)[0].configId, 'v60-papel', 'floral → V60 papel')
eq(recommendConfigs('dulzor', owned)[0].configId, 'switch-papel', 'dulzor → Switch')
eq(recommendConfigs('cuerpo', owned, { starred: ['sifon-tela'] })[0].configId, 'sifon-tela', '⭐ gana')
eq(recommendConfigs('equilibrio_redondez', owned, { lastUsed: 'v60-papel' })[0].configId, 'v60-papel', 'equilibrio y redondez → última primero')
eq(recommendConfigs('equilibrio_redondez', owned)[0].configId, 'ap-metal', 'equilibrio y redondez sin historial → metal')
ok(recommendConfigs('cuerpo', ['v60-papel']).every(r => r.configId === 'v60-papel'), 'solo lo que tienes')
eq(recommendConfigs('equilibrio_redondez', owned).length, owned.length, 'lista completa sin duplicados')
ok(recommendConfigs('cuerpo', owned).every(r => !r.configId.endsWith('papel')), 'cuerpo nunca recomienda papel')
ok(recommendConfigs('floral_frutal', owned).every(r => r.configId.startsWith('v60')), 'floral solo recomienda V60')
// D-38: bloqueos
ok(!checkProfile('floral_frutal', { brewer: 'aeropress', filter: 'papel' }).allowed, 'floral + AeroPress bloqueado')
ok(!checkProfile('floral_frutal', { brewer: 'switch', filter: 'papel' }).allowed, 'floral + Switch bloqueado')
ok(!checkProfile('floral_frutal', { brewer: 'sifon', filter: 'tela' }).allowed, 'floral + sifón bloqueado')
ok(checkProfile('floral_frutal', { brewer: 'v60', filter: 'able_kone' }).allowed, 'floral + V60 Able Kone permitido')
ok(!checkProfile('cuerpo', { brewer: 'v60', filter: 'papel' }).allowed, 'cuerpo + papel bloqueado')
ok(checkProfile('cuerpo', { brewer: 'sifon', filter: 'tela' }).allowed, 'cuerpo + tela permitido')
let threw = false; try { computeRecipe(geisha, { brewer: 'aeropress', filter: 'papel' }, 'floral_frutal') } catch { threw = true }
ok(threw, 'computeRecipe rechaza combinación bloqueada')
eq(profilesFor({ brewer: 'aeropress', filter: 'papel' }).filter(x => !x.check.allowed).map(x => x.profile), ['floral_frutal', 'cuerpo'], 'AeroPress papel: 2 perfiles bloqueados')
eq(profilesFor({ brewer: 'v60', filter: 'papel' }).filter(x => !x.check.allowed).map(x => x.profile), ['cuerpo'], 'V60 papel: solo cuerpo bloqueado')
ok(!CONFIGS.some(c => c.id === 'apgo-metal'), 'AeroPress Go solo con papel')
ok(!CONFIGS.some(c => c.config.brewer === 'switch' && c.config.filter !== 'papel'), 'Switch solo con papel')

// Cata
eq(diagnoseTasting('v60', { caliente: ['me_gusta'], tibio: ['acido_punzante'], al_enfriarse: ['acido_punzante', 'aguado'] }).change?.value, '−3 clics (más fino)', 'sub en 2 momentos → más fino')
eq(diagnoseTasting('v60', { al_enfriarse: ['astringente'] }).action, 'pista', 'un solo momento → pista')
eq(diagnoseTasting('v60', { caliente: ['amargo'], al_enfriarse: ['acido_punzante'] }).action, 'preguntar', 'opuestos → preguntar')
eq(diagnoseTasting('sifon', { tibio: ['amargo'], al_enfriarse: ['seco'] }).change?.value, '−15 s', 'sifón → contacto')
eq(diagnoseTasting('aeropress', { caliente: ['debil_pero_rico'], tibio: ['debil_pero_rico'] }).change?.variable, 'ratio', 'fuerza → ratio')
eq(diagnoseTasting('v60', { caliente: ['me_gusta'], tibio: ['me_gusta'] }).action, 'sin_cambio', 'todo bien → sin cambio')

eq(ableKoneGrindHint(240).change, 3, 'Able Kone lento → grueso')
eq(ableKoneGrindHint(190, { overflow: true }).change, 3, 'Able Kone rebalsa → grueso')
eq(ableKoneGrindHint(150, { taste: 'debil_acido' }).change, -3, 'Able Kone rápido y débil → fino')
eq(ableKoneGrindHint(195).change, 0, 'Able Kone en meta → igual')
ok(computeRecipe(geisha, { brewer: 'v60', filter: 'able_kone' }, 'dulzor').warnings.some(w => w.includes('drenaje')), 'aviso Able Kone por drenaje')
}
run()

describe('P-17 · motor v2: los 212 chequeos de docs/check.P-17.ts', () => {
  it('pasan todos', () => {
    expect(failures).toEqual([])
    expect(fail).toBe(0)
  })
  it('son exactamente 212', () => {
    expect(pass + fail).toBe(212)
  })
})

describe('P-17 · src/lib/recipe-engine.ts es la copia de docs/recipe-engine.P-17.ts', () => {
  it('no se editó a mano (los imports no cambian: el motor no importa nada)', async () => {
    const { readFileSync } = await import('node:fs')
    expect(readFileSync('src/lib/recipe-engine.ts', 'utf8')).toBe(readFileSync('docs/recipe-engine.P-17.ts', 'utf8'))
  })
})
