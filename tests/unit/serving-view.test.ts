import { describe, expect, it } from 'vitest'
import { seedRecipe } from '@/lib/recipes'
import { BrewServing } from '@/lib/schemas/serving'
import { canServe, DEFAULT_SERVING_SETUP, markServed, newlyDue, planFor, progress } from '@/features/serving/serving-view'

const simpo = seedRecipe('simpo-brew@1')!
const NOV = 10

describe('Sirve en 3 tiempos (spec P-15 §6.3, D-23)', () => {
  const plan = planFor(simpo, DEFAULT_SERVING_SETUP, NOV)!

  it('Simpo Brew en noviembre: 40 + 70 + 70 ml en los minutos 1, 4 y 7 (números de la spec)', () => {
    expect(plan.times.map((t) => [t.atMin, t.ml, t.targetC, t.jarraC, t.cupC])).toEqual([
      [1, 40, 70, 80, 76],
      [4, 70, 67, 76, 72],
      [7, 70, 64, 71, 67],
    ])
    expect(plan.leftoverMl).toBe(30)
  })

  it('espresso no tiene servicio', () => {
    expect(canServe('espresso')).toBe(false)
    expect(planFor(seedRecipe('base-espresso@1')!, DEFAULT_SERVING_SETUP, NOV)).toBeNull()
    expect(canServe('sifon')).toBe(true)
  })

  it('una taza más chica (Setup) nunca sirve más de lo que cabe', () => {
    const small = planFor(simpo, { cupMaxMl: 60, thermometer: false }, NOV)!
    expect(Math.max(...small.times.map((t) => t.ml))).toBeLessThanOrEqual(52)
  })

  it('progreso: el tiempo 1 llega en el minuto 1 y el siguiente espera a que sirvas', () => {
    expect(progress(plan, null, 30_000)).toEqual({ current: 0, due: false, untilMs: 30_000, done: false })
    expect(progress(plan, null, 61_000).due).toBe(true)
    const s1 = markServed(plan, null, 1, 1_000, null)
    expect(progress(plan, s1, 61_000)).toMatchObject({ current: 1, due: false })
    const all = [2, 3].reduce((s, i) => markServed(plan, s, i, 2_000, null), s1)
    expect(progress(plan, all, 500_000)).toMatchObject({ current: null, done: true })
  })

  it('lo servido guarda los ml del plan y la lectura del termómetro, y valida con el esquema', () => {
    const s = markServed(plan, null, 2, 1_234, 66.5)
    expect(() => BrewServing.parse(s)).not.toThrow()
    expect(s.beverageMeasured).toBe(false)
    expect(s.times).toEqual([
      { index: 1, ml: 40, servedAtEpochMs: null, measuredC: null },
      { index: 2, ml: 70, servedAtEpochMs: 1_234, measuredC: 66.5 },
      { index: 3, ml: 70, servedAtEpochMs: null, measuredC: null },
    ])
  })

  it('vibra una sola vez por tiempo: solo los minutos que se cruzan entre dos lecturas', () => {
    expect(newlyDue(plan, 59_000, 60_250)).toEqual([1])
    expect(newlyDue(plan, 60_250, 60_500)).toEqual([])
    expect(newlyDue(plan, 0, 7 * 60_000)).toEqual([1, 2, 3])
  })
})
