import { describe, expect, it } from 'vitest'
import {
  coffeeIsComplete,
  draftToInput,
  EMPTY_DRAFT,
  experimentalConfigs,
  leverText,
  recipeTitle,
  recordWithDraft,
  reasonText,
  ruleText,
  splitConfigs,
  stepsFor,
  stockInputFromDraft,
  suggestionsFor,
} from '@/features/make-coffee/flow'
import { CONFIGS, computeRecipe } from '@/lib/recipe-engine'
import type { CoffeeRecord } from '@/lib/schemas/coffee'

const ALL = CONFIGS.map((c) => c.id)

describe('P-17 bloque B · flujo de Hacer café', () => {
  it('café primero y método primero llegan a la misma receta con los mismos tres datos (§2.1)', () => {
    expect(stepsFor('cafe')).toEqual(['cafe', 'describir', 'perfil', 'config', 'receta'])
    expect(stepsFor('metodo')).toEqual(['config', 'cafe', 'describir', 'perfil', 'receta'])
  })

  it('George (13 dic): un café del stock con tueste no vuelve a pasar por "Tu café"; lo que completas queda en la ficha', () => {
    expect(stepsFor('cafe', true)).toEqual(['cafe', 'perfil', 'config', 'receta'])
    expect(stepsFor('metodo', true)).toEqual(['config', 'cafe', 'perfil', 'receta'])
    const rec: CoffeeRecord = {
      id: 'c1', createdAtEpochMs: 0, archived: false, name: 'El Aguacate', roaster: 'Tostador', originCountry: 'Ecuador', variety: 'Sidra',
      varietyId: null, process: null, roastLevel: null, roastDateISO: null, altitudeM: null,
    }
    expect(coffeeIsComplete(rec)).toBe(false)
    const merged = recordWithDraft(rec, { ...EMPTY_DRAFT, name: 'otro', roast: 'medio', process: 'anaerobico', variety: 'sidra', altitude: '1800', roastDateISO: '2026-12-01' })
    // Nombre, tostador y origen de la ficha se conservan; tueste, proceso, variedad, altura y fecha se guardan
    expect(merged).toEqual({ name: 'El Aguacate', roaster: 'Tostador', originCountry: 'Ecuador', variety: 'Sidra', varietyId: 'sidra', process: 'anaerobico', roastLevel: 'medio', roastDateISO: '2026-12-01', altitudeM: 1800 })
    expect(coffeeIsComplete({ ...rec, roastLevel: 'medio' })).toBe(true)
    expect(recordWithDraft(rec, { ...EMPTY_DRAFT, roast: 'medio', altitude: 'x' })).toBeNull()
  })

  it('George (13 dic): solo las recomendadas; lo demás que no está bloqueado es sugerencia experimental, con su mejor perfil', () => {
    const { top } = splitConfigs('floral_frutal', ALL, {})
    const exp = experimentalConfigs('floral_frutal', ALL, top)
    expect(exp.map((x) => x.configId)).toEqual(['v60-able'])
    expect(exp[0]!.bestFor).toEqual(['equilibrio_redondez', 'cuerpo'])
  })

  it('George (13 dic): título "café · variedad con perfil…" y la palanca del 4:6 con los gramos de la receta', () => {
    const input = { source: 'stock' as const, name: 'El Aguacate', roast: 'claro' as const, process: 'natural' as const, variety: 'sidra' as const, altitudeM: null, daysSinceRoast: null, tags: [] }
    expect(recipeTitle(input, 'floral_frutal')).toBe('El Aguacate · Sidra con perfil floral o frutal')
    expect(recipeTitle({ ...input, name: 'El Paraíso Sidra' }, 'dulzor')).toBe('El Paraíso Sidra con perfil dulzor')
    expect(recipeTitle({ ...input, name: undefined }, 'dulzor')).toBe('Natural · tueste claro con perfil dulzor')
    const out = computeRecipe(input, { brewer: 'v60', filter: 'papel' }, 'floral_frutal')
    const pours = out.pours46!
    expect(leverText(out.lever, pours)).toBe(`El 1.er vertido (${pours[0]} g) es mayor que el 2.º (${pours[1]! - pours[0]!} g): así reparte Kasuya el 4:6 para una taza más brillante.`)
    expect(leverText({ kind: 'ninguna', text: 'Sin palanca.', ev: null }, pours)).toBe('Sin palanca.')
  })

  it('el tueste es obligatorio; "No sé" queda null y la altura se valida', () => {
    expect(draftToInput(EMPTY_DRAFT, 'sin_registrar', '2026-12-13')).toEqual({ ok: false, errors: ['roast'] })
    expect(draftToInput({ ...EMPTY_DRAFT, roast: 'claro', altitude: '9000' }, 'sin_registrar', '2026-12-13')).toEqual({ ok: false, errors: ['altitude'] })
    const r = draftToInput({ ...EMPTY_DRAFT, roast: 'claro', process: 'natural', variety: 'geisha', roastDateISO: '2026-12-04' }, 'sin_registrar', '2026-12-13')
    expect(r).toEqual({ ok: true, input: { source: 'sin_registrar', roast: 'claro', process: 'natural', variety: 'geisha', altitudeM: null, daysSinceRoast: 9, tags: [] } })
  })

  it('"Guardar en mi stock" necesita nombre y lleva los mismos datos a la ficha', () => {
    expect(stockInputFromDraft({ ...EMPTY_DRAFT, roast: 'claro' })).toBeNull()
    expect(stockInputFromDraft({ ...EMPTY_DRAFT, name: ' Wallacea ', roast: 'medio', process: 'kopi_luwak', altitude: '1400' })).toMatchObject({
      name: 'Wallacea', roastLevel: 'medio', process: 'kopi_luwak', varietyId: null, altitudeM: 1400, roastDateISO: null,
    })
  })

  it('Floral: 2 recomendadas de V60 y las bloqueadas, con su razón, en el resto (§2.2)', () => {
    const { top, rest } = splitConfigs('floral_frutal', ALL, {})
    expect(top.map((r) => r.configId)).toEqual(['v60-papel', 'v60c-papel'])
    expect(rest.find((r) => r.configId === 'ap-papel')?.blockedReason).toContain('Floral o frutal no tiene palanca')
    expect(rest.find((r) => r.configId === 'v60-able')?.blockedReason).toBeNull()
    expect(suggestionsFor('floral_frutal', ALL)[0]).toBe('v60-papel')
    // Solo tu equipo: sin V60 papel, la sugerencia es otra que sí tienes
    expect(suggestionsFor('floral_frutal', ['ap-papel', 'v60-able'])).toEqual(['v60-able'])
  })

  it('textos sin emojis y con el signo de cada regla', () => {
    expect(reasonText('Tienes una versión \u2B50 de este café con esta configuración.')).toBe('Tienes una versión bloqueada de este café con esta configuración.')
    expect(ruleText({ id: 'proceso.natural', label: 'Natural', dTempC: -1.5, dClicks: 2, ev: 'TOST' })).toBe('Natural · −1,5 °C · +2 clicks · Tostador')
    expect(ruleText({ id: 'frescura', label: 'Frescura: 9 días', dTempC: 0, dClicks: 0, ev: 'CAMP' })).toBe('Frescura: 9 días · sin cambio · Campeón')
  })
})

describe('George (13 dic): cada configuración recomendada con su propia razón', () => {
  it('Dulzor: el Switch dice su 2.ª fase y el V60 su 4:6, no la misma frase', async () => {
    const { configReason } = await import('@/features/make-coffee/flow')
    const { configLabel, filterLine } = await import('@/features/make-coffee/motor-recipe')
    const input = { source: 'stock' as const, name: 'El Aguacate', roast: 'medio' as const, process: null, variety: null, altitudeM: null, daysSinceRoast: null, tags: [] }
    expect(configReason('dulzor', 'switch-papel', input, 'x')).toBe('2.ª fase a 70 °C · Kasuya')
    expect(configReason('dulzor', 'v60-papel', input, 'x')).toBe('4:6 con el 1.er vertido menor · Kasuya')
    expect(configLabel('switch-papel')).toBe('Hario Switch · papel')
    expect(configLabel('v60-papel')).toBe('Hario V60 · papel')
    expect(filterLine('ap-metal')).toBe('Filtro: disco metálico para tu AeroPress')
    expect(filterLine('switch-papel')).toBe('Filtro: de papel para tu Hario Switch')
  })
})
