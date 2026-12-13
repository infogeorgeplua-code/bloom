/** LEGACY (P-17): motor P-14.1 del flujo viejo de Hacer café. Se borra con el motor en el bloque D. */
import { describe, expect, it } from 'vitest'
import {
  ENGINE_VERSION,
  OBJECTIVE_RULES,
  PREFERENCE_TO_OBJECTIVE,
  PRIORITY_TEXT,
  PRIORITY_TEXT_NO_CHANGE,
  ROAST_TEMP_ADJUST,
  SOURCES,
  ruleFor,
  type TechnicalObjective,
} from '@/features/recipes/engine-tables.legacy'
import { kUltraSetup } from '@/features/recipes/grinders'
import { baseRecipe, generateRecipe, grindFor, recipeIdFor, resolveObjective, type EngineCoffee } from '@/features/recipes/recipe-engine.legacy'
import { roundWater } from '@/lib/recipe-math'
import { EMPTY_SETUP, type RoastLevel, type SetupRecord } from '@/lib/schemas/coffee'
import { RecipeParams, type Method } from '@/lib/schemas/recipe-seed'

// Sifón no tiene reglas de objetivo (todo BASE, spec P-15 §5.2): se prueba aparte
const METHODS: Exclude<Method, 'sifon' | 'switch'>[] = ['v60', 'aeropress', 'espresso']
const TODAY = '2026-11-04'
const KU: SetupRecord = { grinder: kUltraSetup(), brewAltitudeM: null }
const coffee = (c: Partial<EngineCoffee> = {}): EngineCoffee => ({
  id: 'c1', roastLevel: null, process: null, altitudeM: null, roastDateISO: null, ...c,
})

/** Para probar un objetivo técnico, incluido 'intensidad' (solo se alcanza por la preferencia "intenso") */
function gen(method: Method, objective: TechnicalObjective, c: EngineCoffee | null = null, setup = EMPTY_SETUP, enableHypotheses = false) {
  return objective === 'intensidad'
    ? generateRecipe({ method, objective: 'para_alguien_mas', preference: 'intenso', coffee: c, setup, todayISO: TODAY, enableHypotheses })
    : generateRecipe({ method, objective, coffee: c, setup, todayISO: TODAY, enableHypotheses })
}

describe('OBJECTIVE_RULES (P-14.1): cada fila, con hipótesis apagadas y encendidas', () => {
  for (const [objective, byMethod] of Object.entries(OBJECTIVE_RULES) as [TechnicalObjective, (typeof OBJECTIVE_RULES)['dulce']][]) {
    for (const method of METHODS) {
      const rule = byMethod[method]
      for (const on of [false, true]) {
        it(`${objective} · ${method} · hipótesis ${on ? 'on' : 'off'}`, () => {
          const base = baseRecipe(method).params
          const out = gen(method, objective, null, KU, on)
          const applies = rule.variable !== null && (rule.evidence !== 'hipotesis' || on)
          // Un objetivo mueve UNA variable (principio 1)
          const objectiveChanges = out.changes.filter((c) => c.label.startsWith('Objetivo'))
          expect(objectiveChanges.length).toBe(applies ? 1 : 0)
          expect(out.params.tempC).toBe(applies && rule.variable === 'tempC' ? base.tempC! + rule.delta : base.tempC)
          expect(out.params.waterG).toBe(
            applies && rule.variable === 'ratioPct' ? roundWater(method, base.waterG * (1 + rule.delta / 100)) : base.waterG,
          )
          // Nada más se mueve: dosis, molienda, bloom ni técnica
          expect(out.params.doseG).toBe(base.doseG)
          expect(out.params.grind.clicks).toBe(grindFor(method, 0, KU))
          expect(out.params.steps.map((s) => [s.startS, s.endS, s.technique])).toEqual(base.steps.map((s) => [s.startS, s.endS, s.technique]))
          expect(out.objectiveEvidence).toBe(applies ? rule.evidence : null)
          if (objective !== 'equilibrado') {
            const prefix = objective === 'intensidad' ? 'Para alguien más. ' : ''
            expect(out.priority).toBe(prefix + (applies ? PRIORITY_TEXT[objective] : PRIORITY_TEXT_NO_CHANGE))
          }
          expect(() => RecipeParams.parse(out.params)).not.toThrow()
          // Cada fuente citada existe
          for (const s of rule.sources) expect(SOURCES[s].url).toMatch(/^https:\/\//)
        })
      }
    }
  }

  it('ruleFor apaga las hipótesis por defecto', () => {
    expect(ruleFor('brillante', 'v60').variable).toBeNull()
    expect(ruleFor('brillante', 'v60', true)).toMatchObject({ variable: 'tempC', delta: -1 })
  })

  it('valores de referencia: dulce V60 254 g, intensidad V60 226 g, cuerpo e intensidad espresso 32,4 g', () => {
    expect(gen('v60', 'dulce').params.waterG).toBe(254)
    expect(gen('aeropress', 'dulce').params.waterG).toBe(212)
    expect(gen('v60', 'intensidad').params.waterG).toBe(226)
    expect(gen('espresso', 'cuerpo').params.waterG).toBe(32.4)
    expect(gen('espresso', 'intensidad').params.waterG).toBe(32.4)
    expect(gen('espresso', 'claridad').params.waterG).toBe(36)
    expect(gen('espresso', 'claridad', null, EMPTY_SETUP, true).params.waterG).toBe(39.6)
  })

  it('las metas acumuladas se reescalan y la última es el agua total', () => {
    const targets = gen('v60', 'dulce').params.steps.map((s) => s.targetG).filter((t): t is number => t !== null)
    expect(targets).toEqual([48, 148, 212, 254])
    const esp = gen('espresso', 'intensidad').params.steps.map((s) => s.targetG).filter((t): t is number => t !== null)
    expect(esp.at(-1)).toBe(32.4)
  })

  it('equilibrado sin café ni molino = receta base (sin clicks inventados)', () => {
    const out = gen('v60', 'equilibrado')
    const base = baseRecipe('v60').params
    expect(out.params).toMatchObject({ tempC: base.tempC, waterG: base.waterG, grind: { descriptor: base.grind.descriptor, clicks: null } })
    expect(out.changes).toEqual([])
    expect(out.priority).toBe('Partimos de la receta base.')
    expect(out.engineVersion).toBe(ENGINE_VERSION)
  })
})

describe('PREFERENCE_TO_OBJECTIVE (P-14.1): cada fila', () => {
  for (const [pref, obj] of Object.entries(PREFERENCE_TO_OBJECTIVE)) {
    it(`${pref} → ${obj}`, () => {
      expect(resolveObjective('para_alguien_mas', pref as keyof typeof PREFERENCE_TO_OBJECTIVE)).toBe(obj)
      const out = generateRecipe({ method: 'v60', objective: 'para_alguien_mas', preference: pref as never, coffee: null, setup: EMPTY_SETUP, todayISO: TODAY })
      expect(out.technicalObjective).toBe(obj)
      expect(out.priority.startsWith('Para alguien más.')).toBe(true)
    })
  }
  it('sin preferencia: equilibrado (default de SDD §5.3)', () => {
    expect(resolveObjective('para_alguien_mas', null)).toBe('equilibrado')
  })
  it('los demás objetivos pasan tal cual', () => {
    expect(resolveObjective('brillante', 'floral')).toBe('brillante')
  })
})

describe('ROAST_TEMP_ADJUST: cada fila (heurística)', () => {
  for (const [level, d] of Object.entries(ROAST_TEMP_ADJUST) as [RoastLevel, number][]) {
    it(`${level}: ${d} °C`, () => {
      const out = gen('v60', 'equilibrado', coffee({ roastLevel: level }))
      expect(out.params.tempC).toBe(92 + d)
      expect(out.changes.filter((c) => c.variable === 'tempC').map((c) => c.evidence)).toEqual(d ? ['heuristica'] : [])
    })
  }
  it('proceso y altitud del cultivo ya no mueven la temperatura (P-14.1 principio 5)', () => {
    const out = gen('aeropress', 'equilibrado', coffee({ process: 'natural', altitudeM: 900 }))
    expect(out.params.tempC).toBe(88)
    expect(out.changes).toEqual([])
  })
})

describe('Frescura en el flujo viejo (sale del motor v2, recipe-math)', () => {
  it('solo avisa: no mueve números', () => {
    const fresh = gen('v60', 'equilibrado', coffee({ roastDateISO: '2026-11-02' }))
    expect(fresh.params.tempC).toBe(92)
    expect(fresh.params.warnings.some((w) => w.includes('muy fresco'))).toBe(true)
    expect(gen('v60', 'equilibrado', coffee({ roastDateISO: '2026-09-01' })).params.warnings.some((w) => w.includes('orientativa'))).toBe(true)
  })
})

describe('Temperatura en el flujo viejo (techo de ebullición de recipe-math)', () => {
  it('en Quito el V60 base queda en 90,5 °C con aviso', () => {
    const out = gen('v60', 'equilibrado', null, { grinder: null, brewAltitudeM: 2850 })
    expect(out.params.tempC).toBe(90.5)
    expect(out.params.warnings.some((w) => w.includes('hierve'))).toBe(true)
    expect(out.changes.at(-1)?.label).toBe('Tu altitud: tope 90,5 °C')
  })
  it('tueste claro + Cuenca: pide 93 °C y se queda en 91,5 °C', () => {
    expect(gen('v60', 'equilibrado', coffee({ roastLevel: 'claro' }), { grinder: null, brewAltitudeM: 2560 }).params.tempC).toBe(91.5)
  })
})

describe('Molino K-Ultra (P-17): clics base del motor v2, 3 clics por paso', () => {
  it('punto de partida = base de la configuración de referencia; espresso sin dato → descriptor', () => {
    expect(grindFor('v60', 0, KU)).toBe(73)
    expect(grindFor('aeropress', 0, KU)).toBe(70)
    expect(grindFor('espresso', 0, KU)).toBeNull()
  })
  it('un paso = 3 clics; sin molino no hay número', () => {
    expect(grindFor('v60', -1, KU)).toBe(70)
    expect(grindFor('v60', 1, KU)).toBe(76)
    expect(grindFor('v60', 0, EMPTY_SETUP)).toBeNull()
  })
  it('ningún objetivo mueve la molienda (P-14.1)', () => {
    for (const o of Object.keys(OBJECTIVE_RULES) as TechnicalObjective[]) {
      expect(gen('v60', o, null, KU, true).params.grind).toEqual({ descriptor: 'media-fina', clicks: 73 })
    }
  })
})

it('recipeIdFor: identidad café + método + objetivo', () => {
  expect(recipeIdFor('c1', 'v60', 'dulce')).toBe('c1:v60:dulce')
  expect(recipeIdFor(null, 'espresso', 'equilibrado')).toBe('sin-cafe:espresso:equilibrado')
})
