/** P-17 bloque A: Mi equipo (8 configuraciones, Bookoo), K-Ultra y el contrato del sync con los campos nuevos. */
import { describe, expect, it } from 'vitest'
import { BREW_KIT_DEFAULTS, configRows, normalizeBrewKit, toggleConfig } from '@/features/setup/brew-kit'
import { K_ULTRA, K_ULTRA_LIMITS, kUltraLabel, kUltraSetup, normalizeGrinder } from '@/features/recipes/grinders'
import { CONFIGS, computeRecipe } from '@/lib/recipe-engine'
import { brewFromRow, brewToRow, coffeeFromRow, coffeeToRow } from '@/lib/sync/rows'
import { BrewSessionRow, CoffeeRow } from '@/lib/sync/schema'
import { varietyIdFromText, type CoffeeRecord } from '@/lib/schemas/coffee'
import type { BrewSessionRecord } from '@/lib/offline-db'

describe('Mi equipo · configuraciones (D-39)', () => {
  it('son exactamente las 8 de CONFIGS, todas activas por defecto, y la báscula Themis Mini (P-19)', () => {
    expect(BREW_KIT_DEFAULTS.configs).toEqual(['v60-papel', 'v60-able', 'v60c-papel', 'switch-papel', 'ap-papel', 'ap-metal', 'apgo-papel', 'sifon-tela'])
    expect(BREW_KIT_DEFAULTS.scale).toEqual({ model: 'themis_mini', firmware: null })
    expect(configRows(BREW_KIT_DEFAULTS)).toHaveLength(CONFIGS.length)
  })
  it('activar y desactivar mantiene el orden y no acepta ids que no existen', () => {
    const off = toggleConfig(BREW_KIT_DEFAULTS, 'v60-able', false)
    expect(off.configs).not.toContain('v60-able')
    expect(toggleConfig(off, 'v60-able', true).configs).toEqual(BREW_KIT_DEFAULTS.configs)
    expect(toggleConfig(off, 'apgo-metal', true)).toBe(off)
    expect(normalizeBrewKit({ configs: ['sifon-tela', 'leburry', 'v60-papel'], scale: { model: 'none', firmware: null } })).toEqual({ configs: ['v60-papel', 'sifon-tela'], scale: { model: 'none', firmware: null } })
    expect(normalizeBrewKit(undefined)).toEqual(BREW_KIT_DEFAULTS)
  })
  it('clics base del motor, con su nota: tuyo, provisional (V60 papel 73) o calibra (AeroPress papel)', () => {
    const rows = Object.fromEntries(configRows(BREW_KIT_DEFAULTS).map((r) => [r.id, r]))
    expect(rows['v60-able']).toMatchObject({ clicks: 100, note: 'tuyo' })
    expect(rows['v60-papel']).toMatchObject({ clicks: 73, note: 'provisional' })
    expect(rows['ap-papel']).toMatchObject({ clicks: 70, note: 'calibra' })
    expect(rows['sifon-tela']).toMatchObject({ clicks: 75, note: 'tuyo' })
  })
})

describe('Molino K-Ultra (D-39, P-65)', () => {
  it('notación v.n.c con el ajuste del cero', () => {
    expect(kUltraLabel(73, kUltraSetup())).toBe('0.7.3')
    expect(kUltraLabel(100, kUltraSetup())).toBe('1.0.0')
    expect(kUltraLabel(73, kUltraSetup(2))).toBe('0.7.5')
  })
  it('rangos de bloom-motor §3.1 y tope de ajuste 43–126; 3 clics por paso', () => {
    expect(K_ULTRA.ranges.v60).toMatchObject({ min: 53, max: 92 })
    expect(K_ULTRA_LIMITS).toEqual({ min: 43, max: 126 })
    expect(K_ULTRA.clicksPerStep).toBe(3)
  })
  it('cualquier molino de antes (el anterior, "Otro", ninguno) pasa a K-Ultra con cero 0; no convierte clics', () => {
    expect(normalizeGrinder({ presetId: 'leburry-38', base: { v60: 15 } })).toEqual(kUltraSetup(0))
    expect(normalizeGrinder({ presetId: null, name: 'Mi molino' })).toEqual(kUltraSetup(0))
    expect(normalizeGrinder(null)).toEqual(kUltraSetup(0))
    expect(normalizeGrinder({ presetId: 'k-ultra', offsetZero: -3 })).toEqual(kUltraSetup(-3))
  })
})

describe('Variedad desde el texto libre (choque 4)', () => {
  it.each([
    ['Geisha', 'geisha'],
    ['Gesha lavado de Boquete', 'geisha'],
    ['Pink Bourbon', 'pink_bourbon'],
    ['SL28', 'sl28_sl34'],
    ['Etíope heirloom', 'etiope'],
    ['Caturra', 'bourbon_typica_caturra'],
    ['Geisha y Caturra', null],
    ['Blend de la casa', null],
    [null, null],
  ] as const)('%s → %s', (text, id) => {
    expect(varietyIdFromText(text)).toBe(id)
  })
})

describe('Sync con los campos P-17 (migración 4)', () => {
  const geisha = { source: 'sin_registrar', roast: 'claro', process: 'natural', variety: 'geisha', altitudeM: null, daysSinceRoast: 9, tags: [] } as const
  const out = computeRecipe({ ...geisha, tags: [] }, { brewer: 'v60', filter: 'papel' }, 'floral_frutal')
  const base: BrewSessionRecord = {
    id: 'b1', versionId: 'v1', method: 'v60', coffeeId: null, bagId: null, startedAtEpochMs: 0, finishedAtEpochMs: 1000,
    gramsUsed: 19.4, durationS: 200, outcome: 'completed', rating: 4, symptoms: [], notes: null, syncState: 'local', waterBlendId: null,
  }

  it('un brew de antes no manda columnas nuevas (la base sin migrar lo sigue aceptando)', () => {
    const row = brewToRow(base, 1000)
    for (const k of ['coffee_input', 'config_id', 'profile', 'rules', 'confidence', 'tasting']) expect(k in row).toBe(false)
    expect(brewFromRow(BrewSessionRow.parse(row))).toMatchObject({ coffeeInput: null, configId: null, profile: null, rules: null, confidence: null, tasting: null })
  })

  it('un brew P-17 va y vuelve igual', () => {
    const b: BrewSessionRecord = {
      ...base,
      coffeeInput: { ...geisha, tags: [] },
      configId: out.configId,
      profile: 'floral_frutal',
      rules: out.rules,
      confidence: out.confidence,
      tasting: { tibio: { symptoms: ['acido_punzante'], tempC: 56, tempEstimated: true } },
    }
    const back = brewFromRow(BrewSessionRow.parse(brewToRow(b, 1000)))
    expect(back).toMatchObject({ coffeeInput: b.coffeeInput, configId: 'v60-papel', profile: 'floral_frutal', rules: out.rules, confidence: out.confidence, tasting: b.tasting })
  })

  it('café: "otro" de una base sin migrar se lee como "Sin registro"; variety_id solo si está definido', () => {
    const c: CoffeeRecord = { id: 'c1', name: 'Wallacea', roaster: null, originCountry: null, variety: null, process: 'kopi_luwak', roastLevel: 'medio', roastDateISO: null, altitudeM: null, createdAtEpochMs: 0, archived: false }
    expect('variety_id' in coffeeToRow(c, 0)).toBe(false)
    expect(coffeeToRow({ ...c, varietyId: 'gayo' }, 0).variety_id).toBe('gayo')
    const old = { ...coffeeToRow(c, 0), process: 'otro' }
    expect(coffeeFromRow(CoffeeRow.parse(old)).process).toBeNull()
  })
})

describe('Aprendizaje (fase 4) con K-Ultra: 3 clics por paso', () => {
  it('paso completo = ±3 clics; medio paso = 1,5 → 2 clics (regla 4 del motor v2)', async () => {
    const { materialize } = await import('@/features/evaluation/brew-adjust')
    const { K_ULTRA_GRIND_STEP } = await import('@/features/recipes/grinders')
    const { systemRecipe } = await import('@/lib/recipes')
    const params = { ...systemRecipe('v60')!.params, grind: { descriptor: 'media-fina', clicks: 73 } }
    const ctx = { method: 'v60' as const, grinder: K_ULTRA_GRIND_STEP, prepAltitudeM: null }
    expect(materialize({ variable: 'grindClicks', delta: -1 }, false, params, ctx)).toMatchObject({ before: 73, after: 70 })
    expect(materialize({ variable: 'grindClicks', delta: -1 }, true, params, ctx)).toMatchObject({ before: 73, after: 71 })
    expect(materialize({ variable: 'grindClicks', delta: 1 }, true, params, ctx)).toMatchObject({ before: 73, after: 75 })
    // fuera de los rangos publicados (43–126) no propone
    expect(materialize({ variable: 'grindClicks', delta: 1 }, false, { ...params, grind: { descriptor: 'x', clicks: 125 } }, ctx)).toBeNull()
  })
})
