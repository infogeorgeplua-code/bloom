/** P-18 + D-49: lógica del flujo de evaluación (sin pantalla) y su puente con el motor de ajuste R1–R8 (D-45). */
import { describe, expect, it } from 'vitest'
import { engineSymptoms, finalQualityScore, snapshotOf, toggleFamily, toggleSymptom } from '@/features/evaluation/review-flow'
import { DIAGNOSIS } from '@/features/evaluation/adjust-tables'
import type { BrewReview } from '@/lib/schemas/brew-review'

const final = (symptoms: string[]) => ({ al_enfriarse: { symptoms, tempC: null, tempEstimated: true } }) as never
const caliente = (symptoms: string[]) => ({ symptoms, tempC: null, tempEstimated: true }) as never

describe('Para la próxima taza: solo diagnoseTasting (D-45)', () => {
  it('ácido punzante en tibio y al enfriarse → cambiar: subextraído → molienda 1 paso más fina (−3 clics del K-Ultra)', () => {
    const r = engineSymptoms('v60', { tibio: caliente(['acido_punzante']), al_enfriarse: caliente(['acido_punzante']) })
    expect(r.result.action).toBe('cambiar')
    expect(r.result.change?.value).toBe('−3 clics (más fino)')
    expect(r.keys).toEqual(['subextraido'])
    expect(DIAGNOSIS.subextraido[0]).toEqual({ variable: 'grindClicks', delta: -1 })
  })
  it('D-49: la cata final sola decide → cambiar', () => {
    const r = engineSymptoms('v60', final(['acido_punzante']))
    expect(r.result.action).toBe('cambiar')
    expect(r.keys).toEqual(['subextraido'])
    expect(engineSymptoms('v60', final(['amargo'])).keys).toEqual(['sobreextraido'])
    expect(engineSymptoms('v60', final(['aguado'])).keys.length).toBe(1)
  })
  it('D-49: sifón → la palanca es el contacto', () => {
    expect(engineSymptoms('sifon', final(['acido_punzante'])).result.change?.variable).toBe('contacto')
  })
  it('"Me gusta así" o nada marcado → sin cambio', () => {
    expect(engineSymptoms('v60', final(['me_gusta'])).result.action).toBe('sin_cambio')
    expect(engineSymptoms('v60', final([])).keys).toEqual([])
  })
  it('sabor extraño no cambia la receta', () => {
    const r = engineSymptoms('v60', { caliente: caliente(['sabor_extrano']), tibio: caliente(['sabor_extrano']) })
    expect(r.result.action).toBe('sin_cambio')
    expect(r.keys).toEqual([])
  })
  it('señales opuestas → preguntar, sin cambio', () => {
    expect(engineSymptoms('v60', final(['acido_punzante', 'amargo'])).result.action).toBe('preguntar')
    expect(engineSymptoms('v60', final(['acido_punzante', 'amargo'])).keys).toEqual([])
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

describe('Calidad en 4 ítems (D-49)', () => {
  it('sabor, acidez, boca y retrogusto; número con 3', () => {
    expect(finalQualityScore({ sabor: 4, acidez: 4 })).toEqual({ score: null, n: 2 })
    expect(finalQualityScore({ sabor: 4, acidez: 5, boca: 3 })).toEqual({ score: 4, n: 3 })
    // Aroma y dulzor (de evaluaciones de antes) no cuentan
    expect(finalQualityScore({ aroma: 1, dulzor: 1, sabor: 5, acidez: 5, boca: 5, retrogusto: 4 })).toEqual({ score: 4.8, n: 4 })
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
