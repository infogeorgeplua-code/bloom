import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { BloomDB, ensureSeed } from '@/lib/offline-db'
import { seedRecipe } from '@/lib/recipes'
import { applySeedCopy } from '@/lib/seed-copy'
import { RecipeVersion } from '@/lib/schemas/recipe-seed'
import { loadTemplates, nextNumber, recommendedRecipeId, saveAuthorVersion } from '@/lib/author-db'
import { buildVersion, draftFromVersion, emptyDraft, emptyStep, parseClock, type RecipeDraft } from '@/features/author-recipes/recipe-draft'

const ctx = { id: 'v-1', recipeId: 'mia:1', number: 1, parentVersionId: null }

function filled(): RecipeDraft {
  const d = emptyDraft('v60', 'George')
  return {
    ...d,
    name: 'Mi V60',
    doseG: '15',
    waterG: '250',
    tempC: '93',
    grindDescriptor: 'media',
    totalMax: '2:30',
    steps: [
      { ...emptyStep('prep'), name: 'Prepara', instruction: 'Enjuaga el filtro.' },
      { ...emptyStep('pour'), name: 'Bloom', start: '0:00', targetG: '45' },
      { ...emptyStep('pour'), name: 'Vertido', start: '0:40', targetG: '250' },
      { ...emptyStep('wait'), name: 'Decantación', start: '1:20' },
    ],
  }
}

describe('formulario de recetas (spec P-15 §2.4, P-15c)', () => {
  it('m:ss y segundos', () => {
    expect(parseClock('1:05')).toBe(65)
    expect(parseClock('45')).toBe(45)
    expect(parseClock('1:5')).toBeNull()
    expect(parseClock('')).toBeNull()
  })

  it('una receta de autor completa valida con el esquema del seed', () => {
    const r = buildVersion(filled(), ctx)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const v = r.version
    expect(() => RecipeVersion.parse(v)).not.toThrow()
    expect(v).toMatchObject({ origin: 'autor', source: 'user', coffeeId: null, author: { name: 'George' }, serving: { tiempos: 3, firstMl: 40 } })
    expect(v.traceability).toMatchObject({ kind: 'autor', status: 'observado', label: 'Receta de autor · Mi V60 · George' })
    // Cada paso termina cuando empieza el siguiente; el último, en "Termina antes de"
    expect(v.params.steps.map((s) => [s.startS, s.endS])).toEqual([
      [null, null],
      [0, 40],
      [40, 80],
      [80, 150],
    ])
    expect(v.params.ratio).toBe(16.7)
    expect(v.params.totalMinS).toBe(150)
  })

  it('sin tiempo total el último paso queda abierto y los totales null', () => {
    const r = buildVersion({ ...filled(), totalMax: '' }, ctx)
    expect(r.ok && [r.version.params.steps.at(-1)!.endS, r.version.params.totalMaxS, r.version.params.totalMinS]).toEqual([null, null, null])
  })

  it('errores en español, sin guardar nada a medias', () => {
    const r = buildVersion({ ...filled(), name: '', author: '', doseG: '', steps: [filled().steps[0]!, { ...emptyStep('pour'), name: 'X', start: '0:00', targetG: '' }] }, ctx)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.errors).toEqual(
      expect.arrayContaining(['Ponle nombre a la receta.', 'Una receta de autor necesita autor.', 'Escribe los gramos de café.', 'Paso 2: escribe hasta cuántos gramos viertes.']),
    )
  })

  it('metas que no crecen o pasos que se solapan se explican sin ids', () => {
    const d = filled()
    d.steps[2] = { ...d.steps[2]!, targetG: '30' }
    const r = buildVersion(d, ctx)
    expect(!r.ok && r.errors).toEqual(['Las metas de gramos tienen que ir creciendo, paso a paso.'])
  })

  it('sifón: agitar con veces y sin temperatura (agua recién hervida en la esfera)', () => {
    const d = { ...filled(), method: 'sifon' as const, tempC: '', steps: [filled().steps[0]!, { ...emptyStep('stir'), name: 'Agita', start: '0:00', count: '10' }, { ...emptyStep('wait'), name: 'Baja', start: '1:00' }] }
    const r = buildVersion(d, ctx)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.version.params.tempPoint).toBe('esfera_inferior')
    expect(r.version.params.steps[1]).toMatchObject({ type: 'stir', count: 10, targetG: null, icon: 'rotate-cw' })
  })

  it('editar Simpo Brew parte de la receta tal como se ve (preparación unida) y conserva los ids de los pasos', () => {
    const simpo = seedRecipe('simpo-brew@1')!
    const d = draftFromVersion(simpo, true)
    expect(d.steps.filter((s) => s.type === 'prep')).toHaveLength(1)
    const r = buildVersion({ ...d, name: 'Simpo Brew' }, { id: 'v2', recipeId: 'simpo-brew', number: 2, parentVersionId: 'simpo-brew@1' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.version.params.steps.map((s) => s.id)).toEqual(simpo.params.steps.map((s) => s.id))
    expect(r.version.params.steps.map((s) => [s.targetG, s.startS])).toEqual(simpo.params.steps.map((s) => [s.targetG, s.startS]))
    expect(r.version.params.waterBlendIds).toEqual(['simpo-dasani', 'simpo-splendor'])
  })
})

describe('recetas de autor en el teléfono (author-db)', () => {
  let db: BloomDB
  afterEach(async () => {
    db.close()
    await db.delete()
  })

  it('editar crea la versión siguiente; la tuya reemplaza a la del seed y puede ser el Recomendado', async () => {
    db = new BloomDB('author-' + Math.random())
    await ensureSeed(db, 1)
    expect(await recommendedRecipeId(db, 'v60')).toBe('simpo-brew')
    const simpo = seedRecipe('simpo-brew@1')!
    const n = await nextNumber(db, 'simpo-brew', simpo)
    expect(n).toBe(3) // P-16: el seed trae simpo-brew@1 y @2
    const r = buildVersion({ ...draftFromVersion(simpo, true), doseG: '16' }, { id: 'simpo-v2', recipeId: 'simpo-brew', number: n, parentVersionId: simpo.id })
    if (!r.ok) throw new Error(r.errors.join(' '))
    await saveAuthorVersion(db, r.version, 2, false)
    const t = await loadTemplates(db, 'v60')
    expect(t.recommended?.id).toBe('simpo-v2')
    expect(t.templates.filter((x) => x.recipeId === 'simpo-brew')).toHaveLength(1)
    // la v1 sigue guardada para los brews que la usan
    expect(await db.recipes.get('simpo-brew@1')).toBeTruthy()
    expect(applySeedCopy(t.recommended!)).toBe(t.recommended)
  })

  it('"Usar como Recomendado" cambia el Recomendado del método', async () => {
    db = new BloomDB('author-' + Math.random())
    await ensureSeed(db, 1)
    const r = buildVersion(filled(), ctx)
    if (!r.ok) throw new Error()
    await saveAuthorVersion(db, r.version, 2, true)
    expect(await recommendedRecipeId(db, 'v60')).toBe('mia:1')
    const t = await loadTemplates(db, 'v60')
    expect(t.recommended?.name).toBe('Mi V60')
    expect(t.templates.map((x) => x.name)).toContain('Simpo Brew')
  })
})
