/** P-18: lógica del flujo de evaluación (sin pantalla) y su puente con el motor de ajuste R1–R8 (D-45). */
import { describe, expect, it } from 'vitest'
import { engineSymptoms, estimateCupTempC, momentForTemp, snapshotOf, toggleFamily, toggleSymptom } from '@/features/evaluation/review-flow'
import { DIAGNOSIS } from '@/features/evaluation/adjust-tables'
import type { BrewReview } from '@/lib/schemas/brew-review'

const caliente = (symptoms: string[]) => ({ symptoms, tempC: null, tempEstimated: true }) as never

describe('Para la próxima taza: solo diagnoseTasting (D-45)', () => {
  it('ácido punzante en tibio y al enfriarse → cambiar: subextraído → molienda 1 paso más fina (−3 clics del K-Ultra)', () => {
    const r = engineSymptoms('v60', { tibio: caliente(['acido_punzante']), al_enfriarse: caliente(['acido_punzante']) })
    expect(r.result.action).toBe('cambiar')
    expect(r.result.change?.value).toBe('−3 clics (más fino)')
    expect(r.keys).toEqual(['subextraido'])
    expect(DIAGNOSIS.subextraido[0]).toEqual({ variable: 'grindClicks', delta: -1 })
  })
  it('en un solo momento → pista, sin cambio', () => {
    const r = engineSymptoms('v60', { caliente: caliente(['acido_punzante']) })
    expect(r.result.action).toBe('pista')
    expect(r.keys).toEqual([])
  })
  it('sabor extraño no cambia la receta', () => {
    const r = engineSymptoms('v60', { caliente: caliente(['sabor_extrano']), tibio: caliente(['sabor_extrano']) })
    expect(r.result.action).toBe('sin_cambio')
    expect(r.keys).toEqual([])
  })
  it('señales opuestas → preguntar, sin cambio', () => {
    expect(engineSymptoms('v60', { caliente: caliente(['acido_punzante']), tibio: caliente(['amargo']) }).keys).toEqual([])
  })
})

describe('Chips', () => {
  it('"Me gusta así" es excluyente', () => {
    expect(toggleSymptom(['amargo', 'seco'], 'me_gusta')).toEqual(['me_gusta'])
    expect(toggleSymptom(['me_gusta'], 'amargo')).toEqual(['amargo'])
    expect(toggleSymptom(['amargo'], 'amargo')).toEqual([])
  })
  it('máximo 3 familias de sabor', () => {
    expect(toggleFamily(['frutal', 'floral', 'dulce'], 'tostado')).toEqual(['floral', 'dulce', 'tostado'])
  })
})

describe('Temperatura de la cata (~)', () => {
  it('se enfría con el tiempo y cae en su momento', () => {
    const t0 = estimateCupTempC({ minutes: 0, beverageG: 260, ambientC: 25, startC: 82, cupDropC: 4 })
    const t15 = estimateCupTempC({ minutes: 15, beverageG: 260, ambientC: 25, startC: 82, cupDropC: 4 })
    expect(t0).toBe(78)
    expect(t15).toBeLessThan(t0)
    expect(momentForTemp(66)).toBe('caliente')
    expect(momentForTemp(55)).toBe('tibio')
    expect(momentForTemp(44)).toBe('al_enfriarse')
  })
})

describe('Snapshot (P-18 §6)', () => {
  it('ejemplo A de §5.4 → conseguido, 90 %, 5 de 7; calidad aparte', () => {
    const review: BrewReview = {
      modelVersion: 'P-18.1', captureMoment: 'caliente', profile: 'dulzor', roast: 'medio', process: 'lavado',
      attrs: { aroma: 3, sabor: 3, dulzor: 4, acidez: 2, cuerpo: 5, claridad: 2, retrogusto: 3, amargor: 2 },
      flavorFamilies: [], quality: { aroma: 4, sabor: 5, acidez: 4 }, stage: 'completa', startedAt: 0,
    }
    expect(snapshotOf(review)).toEqual({ status: 'conseguido', pct: 90, pctShown: 90, coverage: 1, inRange: 5, answered: 7, quality: null })
  })
  it('sin perfil (receta de autor) no hay cumplimiento', () => {
    const review = { modelVersion: 'P-18.1', captureMoment: 'caliente', profile: null, roast: null, process: null, attrs: { aroma: 3 }, flavorFamilies: [], quality: {}, stage: 'calidad', startedAt: 0 } as BrewReview
    expect(snapshotOf(review).status).toBe('incompleta')
  })
})
