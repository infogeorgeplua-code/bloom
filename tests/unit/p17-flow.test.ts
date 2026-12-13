import { describe, expect, it } from 'vitest'
import {
  draftToInput,
  EMPTY_DRAFT,
  reasonText,
  ruleText,
  splitConfigs,
  stepsFor,
  stockInputFromDraft,
  suggestionsFor,
} from '@/features/make-coffee/flow'
import { CONFIGS } from '@/lib/recipe-engine'

const ALL = CONFIGS.map((c) => c.id)

describe('P-17 bloque B · flujo de Hacer café', () => {
  it('café primero y método primero llegan a la misma receta con los mismos tres datos (§2.1)', () => {
    expect(stepsFor('cafe')).toEqual(['cafe', 'describir', 'perfil', 'config', 'receta'])
    expect(stepsFor('metodo')).toEqual(['config', 'cafe', 'describir', 'perfil', 'receta'])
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
