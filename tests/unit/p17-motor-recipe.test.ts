import { describe, expect, it } from 'vitest'
import { computeRecipe, type CoffeeInput } from '@/lib/recipe-engine'
import { coffeeInputFromRecord, motorParams, switchTargets, templateFor } from '@/features/make-coffee/motor-recipe'
import { RecipeParams, type MotorMeta } from '@/lib/schemas/recipe-seed'
import type { CoffeeRecord } from '@/lib/schemas/coffee'

const GEISHA: CoffeeInput = { source: 'sin_registrar', name: 'Geisha', roast: 'claro', process: 'natural', variety: 'geisha', altitudeM: null, daysSinceRoast: 9, tags: [] }
const KOPI: CoffeeInput = { source: 'sin_registrar', name: 'Wallacea', roast: 'medio', process: 'kopi_luwak', variety: null, altitudeM: null, daysSinceRoast: 20, tags: [] }

function build(coffee: CoffeeInput, configId: string, brewer: Parameters<typeof computeRecipe>[1], profile: Parameters<typeof computeRecipe>[2]) {
  const out = computeRecipe(coffee, brewer, profile)
  const meta: MotorMeta = { coffeeInput: coffee, configId, profile, rules: out.rules, confidence: out.confidence }
  return { out, params: RecipeParams.parse(motorParams(out, meta)) }
}

describe('P-17 bloque B · receta del motor para Brew Mode (§6.1)', () => {
  it('ejemplo A: Geisha natural claro · V60 papel · Floral → 94 °C, 0.7.0, 19,4 g / 300 g, 70/120/180/240/300', () => {
    const { out, params } = build(GEISHA, 'v60-papel', { brewer: 'v60', filter: 'papel' }, 'floral_frutal')
    expect(out.kUltra).toBe('0.7.0')
    expect(params.tempC).toBe(94)
    expect(params.doseG).toBe(19.4)
    expect(params.waterG).toBe(300)
    expect(params.grind).toMatchObject({ clicks: 70, descriptor: 'K-Ultra 0.7.0' })
    const pours = params.steps.filter((s) => s.type === 'pour')
    expect(pours.map((s) => s.targetG)).toEqual([70, 120, 180, 240, 300])
    // Tiempos del seed (kasuya-46): 0, 0:45, 1:30, 2:10, 2:40
    expect(pours.map((s) => s.startS)).toEqual([0, 45, 90, 130, 160])
    expect(pours[1]!.technique).toBe('Vierte hasta 120 g.')
    const prep = params.steps[0]!
    expect(prep.instruction).toContain('Muele 19,4 g a 0.7.0 (70 clicks) en tu K-Ultra.')
    expect(prep.instruction).toContain('Agua a 94 °C.')
    expect(prep.instruction).not.toMatch(/gruesa|92 °C/)
    expect(params.motor).toMatchObject({ configId: 'v60-papel', profile: 'floral_frutal', confidence: { level: 'base_media' } })
    expect(params.totalMaxS).toBe(templateFor('v60')!.params.totalMaxS)
  })

  it('tueste oscuro en V60: el 60 % va en 2 vertidos y el último toma la ventana de los dos últimos', () => {
    const { params } = build({ ...GEISHA, roast: 'oscuro', process: null, variety: null }, 'v60-papel', { brewer: 'v60', filter: 'papel' }, 'equilibrio_redondez')
    const pours = params.steps.filter((s) => s.type === 'pour')
    expect(pours).toHaveLength(4)
    expect(pours.at(-1)).toMatchObject({ targetG: 300, startS: 130, endS: 180, name: 'Vertido 4' })
  })

  it('ejemplo B: Kopi Luwak · AeroPress disco → 82 °C, 0.7.2, 13,3 g / 200 g, bloom 27 g', () => {
    const { params } = build(KOPI, 'ap-metal', { brewer: 'aeropress', filter: 'metal_aeropress' }, 'equilibrio_redondez')
    expect(params.tempC).toBe(82)
    expect(params.grind.clicks).toBe(72)
    expect(params.doseG).toBe(13.3)
    const pours = params.steps.filter((s) => s.type === 'pour')
    expect(pours.map((s) => s.targetG)).toEqual([27, 200])
    expect(params.warnings.join(' ')).toContain('Estás preparando Kopi Luwak')
  })

  it('sifón: la plantilla Blue Bottle con los gramos, la molienda y la temperatura del motor', () => {
    const { out, params } = build({ ...GEISHA, process: 'lavado', variety: null, daysSinceRoast: null }, 'sifon-tela', { brewer: 'sifon', filter: 'tela' }, 'equilibrio_redondez')
    const text = params.steps.map((s) => `${s.instruction ?? ''} ${s.technique ?? ''}`).join(' ')
    expect(text).toContain(`Vierte ${String(out.waterG)} g de agua`)
    expect(text).toContain(`a ${out.kUltra} (${out.clicks} clicks)`)
    expect(text).not.toMatch(/\b300 g|\b20 g|85–90 °C/)
    expect(params.warnings.join(' ')).not.toContain('85–90')
  })

  it('Switch: parámetros del motor (2 temperaturas, 0.8.0 de base) y los pasos de Kasuya híbrido (P-68)', () => {
    const { out, params } = build({ ...GEISHA, roast: 'medio', process: null, variety: null, daysSinceRoast: null }, 'switch-papel', { brewer: 'switch', filter: 'papel' }, 'dulzor')
    expect(out.tempPhase2C).toBe(70)
    expect(params.tempNote).toBe('2.ª fase a 70 °C')
    expect(params.grind.clicks).toBe(80)
    const timed = params.steps.filter((s) => s.type !== 'prep')
    const [a, b] = switchTargets(out.waterG)
    expect(timed.map((s) => [s.type, s.startS, s.endS, s.targetG])).toEqual([
      ['pour', 0, 30, a],
      ['pour', 30, 60, b],
      ['wait', 60, 75, null],
      ['pour', 75, 105, out.waterG],
      ['wait', 105, 180, null],
    ])
    expect(timed[0]!.technique).toBe(`Válvula abierta: vierte hasta ${a} g a ${out.tempC} °C.`)
    expect(timed[3]!.technique).toBe(`Cierra la válvula y vierte hasta ${out.waterG} g con el agua a 70 °C.`)
    expect(timed.map((s) => s.refLabel)).toEqual([null, null, '~1:00', null, '~3:00'])
    expect([params.totalMinS, params.totalMaxS]).toEqual([180, 185])
    expect(switchTargets(280)).toEqual([60, 120, 280])
    expect(templateFor('switch')?.recipeId).toBe('kasuya-switch-hibrido')
  })

  it('café del stock: sin tueste no hay receta; los días salen de la fecha de tueste', () => {
    const c = { id: 'c1', name: 'Finca', roaster: null, originCountry: null, variety: null, varietyId: 'geisha', process: 'natural', roastLevel: null, roastDateISO: '2026-12-04', altitudeM: null, createdAtEpochMs: 0, archived: false } as CoffeeRecord
    expect(coffeeInputFromRecord(c, '2026-12-13')).toBeNull()
    expect(coffeeInputFromRecord({ ...c, roastLevel: 'claro' }, '2026-12-13')).toMatchObject({ source: 'stock', roast: 'claro', variety: 'geisha', daysSinceRoast: 9 })
  })
})
