import { describe, expect, it } from 'vitest'
import seedJson from '@/data/recipes.seed.json'
import seedV2Original from '../../docs/recipes.seed.v2.json'
import delta from '../../docs/recipes.seed.v2.2.delta.json'
import { applyDelta, type Delta, type SeedLike } from '@/lib/recipe-equipment'
import { RecipeSeedFile, RecipeVersion, METHODS } from '@/lib/schemas/recipe-seed'
import {
  LEGACY_SEED_IDS,
  PRERENDER_IDS,
  SEED,
  SEED_VERSION,
  brewHref,
  currentSeedRecipes,
  exactSeedRecipe,
  recommendedRecipe,
  seedRecipe,
  seedRecipes,
  systemRecipe,
} from '@/lib/recipes'
import { PREP_MERGES, STEP_COPY, applySeedCopy } from '@/lib/seed-copy'

const strip = <T extends { _meta?: unknown }>(j: T) => {
  const { _meta, ...rest } = j
  void _meta
  return rest
}

describe('seed de recetas v2 (spec P-15, D-24)', () => {
  it('valida con el esquema Zod: 9 recetas P-15 con su @2 (P-16), 5 de campeones AeroPress y el Switch híbrido (P-68)', () => {
    expect(() => RecipeSeedFile.parse(seedJson)).not.toThrow()
    expect(SEED.recipes).toHaveLength(24)
    expect(currentSeedRecipes()).toHaveLength(15)
  })

  it('P-16: es el seed de George + el delta, sin un solo número cambiado (el agua es la v3 del bloque C)', () => {
    expect(SEED_VERSION).toBe('3')
    const p16 = applyDelta(seedV2Original as unknown as SeedLike, delta as unknown as Delta) as unknown as Record<string, unknown>
    const noWater = (x: Record<string, unknown>) => Object.fromEntries(Object.entries(x).filter(([k]) => !['waterSources', 'waterBlends', '_meta'].includes(k)))
    const json = seedJson as unknown as Record<string, unknown>
    expect(noWater(json)).toEqual(noWater(p16))
    expect(json._meta).toEqual({ ...(p16._meta as object), version: '3' })
    const original = (seedV2Original as unknown as { recipes: unknown[] }).recipes
    expect(SEED.recipes.slice(0, original.length).map((r) => strip(r as never))).toEqual(original.map((r) => strip(RecipeVersion.parse(r) as never)))
    // la @2 trae implementos y café del autor; los params son los de la @1
    for (const u of delta.recipeUpdates) {
      expect(SEED.recipes.find((r) => r.id === u.newVersionId)!.params).toEqual(SEED.recipes.find((r) => r.id === u.fromVersionId)!.params)
    }
  })

  it('ids únicos, ventanas en orden, metas acumuladas monótonas y la última meta = agua', () => {
    const ids = new Set<string>()
    for (const r of SEED.recipes) {
      expect(ids.has(r.id)).toBe(false)
      ids.add(r.id)
      const timed = r.params.steps.filter((s) => s.type !== 'prep')
      let lastEnd = 0
      let lastTarget = 0
      timed.forEach((s, i) => {
        expect(s.startS!).toBeGreaterThanOrEqual(lastEnd)
        if (s.endS === null) expect(i).toBe(timed.length - 1) // endS null solo en el último (P-15 §5.1)
        lastEnd = s.endS ?? s.startS!
        if (s.targetG !== null) {
          expect(s.targetG).toBeGreaterThan(lastTarget)
          lastTarget = s.targetG
        }
        if (s.type === 'stir') expect(s.targetG).toBeNull()
      })
      if (r.method !== 'espresso' && lastTarget) expect(lastTarget).toBe(r.params.waterG)
      expect((r.params.totalMinS === null) === (r.params.totalMaxS === null)).toBe(true)
    }
  })

  it('cada método tiene su Recomendado y existe (D-19)', () => {
    // P-16: la vigente de cada recipeId (latestVersion); el Recomendado sigue siendo la misma receta
    expect(recommendedRecipe('v60')?.id).toBe('simpo-brew@2')
    expect(recommendedRecipe('aeropress')?.id).toBe('base-aeropress@2')
    expect(recommendedRecipe('espresso')?.id).toBe('base-espresso@2')
    expect(recommendedRecipe('sifon')?.id).toBe('sifon-bluebottle@2')
    // Switch (P-17): sin plantilla con fuente en el seed todavía (P-68)
    for (const m of METHODS.filter((x) => x !== 'switch')) expect(systemRecipe(m)).not.toBeNull()
    expect(systemRecipe('switch')).toBeNull()
    expect(systemRecipe('v60')?.id).toBe('base-v60@2') // la base V60 sigue como una receta más
    expect(systemRecipe('sifon')?.id).toBe('sifon-bluebottle@2') // sifón no tiene base del sistema
  })

  it('Simpo Brew: 15 g / 240 g / 92 °C, termina antes de 2:00, dos mezclas (D-19)', () => {
    const s = seedRecipe('simpo-brew@1')!
    expect(s).toMatchObject({ origin: 'autor', author: { name: 'George' }, name: 'Simpo Brew' })
    expect(s.params).toMatchObject({ doseG: 15, waterG: 240, tempC: 92, totalMaxS: 120, waterBlendIds: ['simpo-dasani', 'simpo-splendor'] })
    expect(s.params.steps.filter((x) => x.targetG).map((x) => [x.startS, x.targetG])).toEqual([[0, 45], [45, 150], [85, 240]])
  })

  it('Hario: sin temperatura ni tiempo total publicados y último paso abierto', () => {
    const h = seedRecipe('sifon-hario@1')!
    expect(h.params).toMatchObject({ tempC: null, totalMinS: null, totalMaxS: null, tempPoint: 'esfera_inferior' })
    expect(h.params.steps.at(-1)?.endS).toBeNull()
  })

  it('las recetas de autor tienen nombre y autor', () => {
    for (const r of SEED.recipes.filter((x) => x.origin === 'autor')) expect(r.author?.name).toBeTruthy()
  })
})

describe('ids del seed v1 (choque E)', () => {
  it('los ids viejos resuelven a la receta nueva y sus URLs siguen prerenderizadas', () => {
    expect(seedRecipe('v60-base-v1')?.id).toBe('base-v60@2')
    expect(seedRecipe('aeropress-base-v1')?.id).toBe('base-aeropress@2')
    expect(seedRecipe('espresso-base-v1')?.id).toBe('base-espresso@2')
    for (const old of Object.keys(LEGACY_SEED_IDS)) expect(PRERENDER_IDS).toContain(old)
    expect(brewHref('v60-base-v1')).toBe('/brew-mode/base-v60%402')
    // P-16 (P-53): una URL @1 abre la vigente; la @1 sigue existiendo para los brews que la usan
    expect(brewHref('simpo-brew@1')).toBe('/brew-mode/simpo-brew%402')
    expect(exactSeedRecipe('simpo-brew@1')?.id).toBe('simpo-brew@1')
    for (const r of SEED.recipes) expect(PRERENDER_IDS).toContain(r.id)
    expect(brewHref('uuid-de-motor')).toBe('/brew?v=uuid-de-motor')
  })
})

describe('capa de textos del seed (choque F)', () => {
  const texts = seedRecipes().flatMap((r) => r.params.steps.flatMap((s) => [s.purpose, s.technique, s.instruction, s.name])).filter(Boolean) as string[]

  it('solo cambia texto: los números de cada paso son los del seed de George', () => {
    const merged = new Set(PREP_MERGES.flatMap((m) => m.ids.filter((id) => id !== m.into.id)))
    for (const r of seedRecipes()) {
      const original = SEED.recipes.find((x) => x.id === r.id)!
      expect(r.params.steps.map((s) => [s.id, s.type, s.targetG, s.startS, s.endS, s.count])).toEqual(
        original.params.steps.filter((s) => !merged.has(s.id)).map((s) => [s.id, s.type, s.targetG, s.startS, s.endS, s.count]),
      )
      expect(() => RecipeVersion.parse(r)).not.toThrow()
    }
    const allIds = new Set(SEED.recipes.flatMap((r) => r.params.steps.map((s) => s.id)))
    for (const sid of Object.keys(STEP_COPY)) expect(allIds.has(sid)).toBe(true)
  })

  it('George (30 nov): en V60 la preparación es un solo paso, con los mismos textos y números', () => {
    for (const r of seedRecipes().filter((x) => x.method === 'v60')) {
      expect(r.params.steps.filter((s) => s.type === 'prep')).toHaveLength(1)
    }
    const prep = seedRecipe('simpo-brew@1')!.params.steps[0]!
    expect(prep.name).toBe('Prepara')
    // George (1 dic): los números de los dos pasos del seed van en la tabla del paso y salen de
    // params (92 °C, 15 g; el agua del plan); el texto queda solo con acciones
    const r = seedRecipe('simpo-brew@1')!
    expect(prep.instruction).not.toMatch(/\d+\s*(g|°C|clicks)\b|\{/)
    // P-17 (George, 12 dic): los 15 clicks eran del molino anterior; la molienda media se sugiere en K-Ultra
    // con los clics base del motor para V60 con papel (73 = 0.7.3, provisional)
    expect([r.params.tempC, r.params.doseG, r.params.grind.clicks, r.params.grind.descriptor]).toEqual([92, 15, 73, 'media'])
    expect(r.params.grind.reference).toBe('Sugerido en K-Ultra: 0.7.3 (73 clicks), provisional; ajusta con tu primera taza.')
    expect(seedRecipe('base-v60@2')!.params.grind.clicks).toBeNull()
    const original = SEED.recipes.find((x) => x.id === 'simpo-brew@1')!.params.steps
    expect(original[0]!.instruction).toMatch(/92 °C/)
    expect(original[1]!.instruction).toMatch(/15 g · 15 clicks/)
  })

  it('cada paso con tiempo de las recetas P-15 tiene un propósito que explica el porqué', () => {
    // Las de campeones AeroPress (P-16) y el Switch híbrido (P-68) traen propósito solo si la fuente lo publica: null no se inventa
    for (const r of seedRecipes().filter((x) => !x.recipeId.startsWith('wac-') && x.recipeId !== 'kasuya-switch-hibrido')) {
      for (const s of r.params.steps.filter((x) => x.type !== 'prep')) expect(s.purpose, `${r.id} · ${s.id}`).toBeTruthy()
    }
  })

  it('la capa es idempotente, llega a las copias por café y no toca tus recetas', () => {
    const simpo = seedRecipe('simpo-brew@1')!
    expect(applySeedCopy(simpo)).toEqual(simpo)
    const rawCopy = { ...SEED.recipes.find((x) => x.id === 'simpo-brew@1')!, id: 'copia', source: 'engine' as const } as unknown as RecipeVersion
    expect(applySeedCopy(rawCopy).params.steps).toEqual(simpo.params.steps)
    const mine = { ...rawCopy, source: 'user' as const }
    expect(applySeedCopy(mine)).toBe(mine)
  })

  it('P-27: la técnica de las recetas base dice qué se mueve', () => {
    const base = seedRecipe('base-v60@1')!.params.steps
    expect(base.find((s) => s.id === 'v60-bloom')?.technique).toBe('Vierte en espiral rápida y gira suavemente el dripper 3 veces.')
    const aero = seedRecipe('base-aeropress@1')!.params.steps
    expect(aero.find((s) => s.id === 'aero-bloom')?.technique).toBe('Remueve el café con la paleta 5 veces.')
  })

  it('P-13: los pasos con tiempo de AeroPress tienen propósito', () => {
    for (const s of seedRecipe('base-aeropress@1')!.params.steps.filter((x) => x.type !== 'prep')) expect(s.purpose).toBeTruthy()
  })

  it('sin promesas sensoriales en las recetas base, nunca "gr" ni "vertir"', () => {
    for (const r of seedRecipes()) {
      for (const s of r.params.steps) {
        expect(s.purpose ?? '').not.toMatch(/mejora el dulzor|profundidad|mayor claridad|más claridad|retrogusto|cuerpo y dulzor/i)
      }
    }
    for (const t of texts) {
      expect(t).not.toMatch(/\bgr\b/)
      expect(t).not.toMatch(/vertir/i)
    }
  })
})
