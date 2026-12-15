/**
 * P-17 bloque C · Agua v3 (D-37, P-17 §7): Splendor + Panna predeterminada, Splendor + Epsom seleccionable,
 * Tesalia retirada, aviso de alcalinidad en Floral o frutal y "el agua fue el cambio de esta taza".
 */
import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { SEED, SEED_LOAD_VERSION, seedRecipe } from '@/lib/recipes'
import { blendMinerals, splitBlend } from '@/lib/water-and-serving'
import { acidityWaterNotice, blendsFor, brewWater, withWaterSetup } from '@/features/brew-mode/water-view'
import type { Method, RecipeParams } from '@/lib/schemas/recipe-seed'
import { BloomDB, ensureSeed, type BrewSessionRecord } from '@/lib/offline-db'
import { saveBaseBlend, saveBrewSession, saveSetup } from '@/lib/library-db'
import { evaluateBrew } from '@/lib/evaluation-db'
import { kUltraSetup } from '@/features/recipes/grinders'

const source = (id: string) => SEED.waterSources.find((s) => s.id === id)!
const blend = (id: string) => SEED.waterBlends.find((b) => b.id === id)!
const water = (params: RecipeParams, method: Method = 'v60', preferred: string | null = null) =>
  brewWater({
    method,
    params,
    blends: SEED.waterBlends,
    sources: SEED.waterSources,
    defaults: withWaterSetup(SEED.waterBlends, SEED.waterPlanDefaults, undefined).defaults,
    preferredBlendId: preferred,
    cups: 1,
  })

describe('seed v3 de agua', () => {
  it('versión 3: el teléfono recarga las recetas', () => {
    expect(SEED._meta.version).toBe('3')
    expect(SEED_LOAD_VERSION).toBe('3+textos5')
  })
  it('Splendor: Ca 6,57 · Mg 1,26 · HCO3 41–44 → dureza ~22, alcalinidad ~34–36 (inferido)', () => {
    const s = source('splendor')
    expect(s.mgL).toMatchObject({ ca: 6.57, mg: 1.26, hco3: 41 })
    expect(s.hardnessPpm).toBeCloseTo(6.57 * 2.5 + 1.26 * 4.1, 1)
    expect(s.alkalinityPpm).toBeCloseTo(41 * 0.82, 1)
    expect(s.alkalinityAltPpm).toBeCloseTo(44 * 0.82, 1)
    expect(s.status).toBe('inferido')
  })
  it('Acqua Panna: Ca 31,5 · Mg 6,5 · HCO3 106 → dureza ~105, alcalinidad ~87', () => {
    const s = source('panna')
    expect(s.hardnessPpm).toBeCloseTo(31.5 * 2.5 + 6.5 * 4.1, 1)
    expect(s.alkalinityPpm).toBeCloseTo(106 * 0.82, 1)
  })
  it('Dasani inferida con aviso de sodio ~100 mg/L; Tesalia retirada; Epsom concentrado 1000 / 0', () => {
    expect(source('dasani')).toMatchObject({ status: 'inferido', mgL: { na: 100 } })
    expect(source('dasani').note).toMatch(/sodio ~100 mg\/L/)
    expect(source('tesalia').retired).toBe(true)
    expect(source('epsom-concentrado')).toMatchObject({ hardnessPpm: 1000, alkalinityPpm: 0 })
    expect(source('epsom-concentrado').note).toMatch(/no se bebe directo/)
  })
  it('una sola predeterminada activa: Splendor 650 + Panna 350; las de Tesalia retiradas, no borradas', () => {
    expect(SEED.waterBlends.filter((b) => b.default && !b.retired).map((b) => b.id)).toEqual(['splendor-panna'])
    expect(blend('splendor-panna').parts).toEqual([{ sourceId: 'splendor', pct: 65 }, { sourceId: 'panna', pct: 35 }])
    expect(blend('splendor-epsom').parts).toEqual([{ sourceId: 'splendor', pct: 95.2 }, { sourceId: 'epsom-concentrado', pct: 4.8 }])
    expect(blend('simpo-dasani').retired).toBe(true)
    expect(blend('simpo-splendor').retired).toBe(true)
    expect(blendsFor([], SEED.waterBlends).map((b) => b.id)).toEqual(['splendor-panna', 'splendor-epsom'])
  })
  it('minerales con los rangos de P-17 (no los 34–41 del doc de agua, P-104)', () => {
    const a = blendMinerals(blend('splendor-panna'), SEED.waterSources)
    expect(a.hardnessPpm).toBeCloseTo(50.9, 1)
    expect(a.alkalinityPpm!.map(Math.round)).toEqual([52, 54])
    const b = blendMinerals(blend('splendor-epsom'), SEED.waterSources)
    expect(b.hardnessPpm).toBeCloseTo(68.6, 1)
    expect(b.alkalinityPpm!.map(Math.round)).toEqual([32, 34])
  })
})

describe('toda receta usa la mezcla predeterminada', () => {
  it('criterio de listo: V60 con 550 g a calentar = 358 g de Splendor + 192 g de Panna', () => {
    const w = water(seedRecipe('kasuya-46@2')!.params)
    expect(w.plan?.kettleTotalG).toBe(550)
    expect(w.split).toEqual({ baseLabel: 'Splendor', baseG: 358, addLabel: 'Acqua Panna', addG: 192 })
    expect(splitBlend(550, blend('splendor-panna'))).toEqual([{ sourceId: 'splendor', g: 358 }, { sourceId: 'panna', g: 192 }])
  })
  it('cada receta vigente con agua del hervidor reparte su mezcla; el espresso no', () => {
    for (const r of SEED.recipes.filter((x) => !x.retired)) {
      const w = water(r.params, r.method)
      if (r.method === 'espresso') expect(w.split).toBeNull()
      else expect(w.blendId, r.id).toBe('splendor-panna')
    }
  })
})

describe('aviso de alcalinidad en Floral o frutal (P-17 §7.2)', () => {
  const params = seedRecipe('kasuya-46@2')!.params
  it('con la predeterminada y perfil Floral o frutal, nombra la mezcla con Epsom', () => {
    const w = water(params)
    expect(acidityWaterNotice(w, 'floral_frutal', SEED.waterBlends, SEED.waterSources)).toBe(
      'Con esta mezcla la alcalinidad es de ~52–54 ppm: el bicarbonato amortigua la acidez. Splendor + Epsom la baja a ~32–34 ppm.',
    )
  })
  it('sin aviso en otro perfil o con la mezcla de Epsom', () => {
    expect(acidityWaterNotice(water(params), 'dulzor', SEED.waterBlends, SEED.waterSources)).toBeNull()
    expect(acidityWaterNotice(water(params, 'v60', 'splendor-epsom'), 'floral_frutal', SEED.waterBlends, SEED.waterSources)).toBeNull()
  })
})

describe('D-37: el agua fue el cambio de esta taza', () => {
  let db: BloomDB
  afterEach(() => db?.close())
  let t = 1000
  const session = (id: string): BrewSessionRecord => ({
    id, versionId: 'kasuya-46@2', method: 'v60', coffeeId: null, bagId: null, startedAtEpochMs: ++t, finishedAtEpochMs: ++t,
    gramsUsed: 20, durationS: 210, outcome: 'completed', rating: null, symptoms: [], notes: null, syncState: 'local',
  })

  it('misma agua: propone; otra agua: no propone y dice qué agua cambió', async () => {
    db = new BloomDB(`bloom-water-v3-${Date.now()}`)
    await ensureSeed(db, 1)
    await saveSetup(db, { grinder: kUltraSetup(), brewAltitudeM: null })
    const rate = async (id: string) => {
      await saveBrewSession(db, session(id))
      return evaluateBrew(db, { sessionId: id, rating: 2, symptoms: ['muy_amargo'], notes: null, todayISO: '2026-12-14' })
    }
    const first = await rate('a')
    expect(first?.waterChange).toBeNull()
    expect((await db.brewSessions.get('a'))?.waterBlendId).toBe('splendor-panna')

    const same = await rate('b')
    expect(same?.waterChange).toBeNull()
    expect(same?.outcome.kind).not.toBe('keep')

    await saveBaseBlend(db, 'splendor-epsom')
    const changed = await rate('c')
    expect(changed?.waterChange).toEqual({ from: 'Splendor + Panna', to: 'Splendor + Epsom' })
    expect(changed?.outcome).toEqual({ kind: 'keep', hint: null })
  })
})
