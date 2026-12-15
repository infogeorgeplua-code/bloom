import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import { SEED, seedRecipe } from '@/lib/recipes'
import { ambientC, servingPlan } from '@/lib/water-and-serving'
import { brewWater, fillTemplate, templateVars } from '@/features/brew-mode/water-view'
import { firstStepText, goalText, stepStartText, stirText, tempText, timedView } from '@/features/brew-mode/step-view'
import { activeStepAt, nominalEndS } from '@/features/brew-mode/brew-machine'
import { BloomDB, ensureSeed } from '@/lib/offline-db'
import { getRecipeVersion, saveBrewSession, saveBaseBlend } from '@/lib/library-db'
import type { Method } from '@/lib/schemas/recipe-seed'

const water = (id: string, preferredBlendId: string | null = null) => {
  const r = seedRecipe(id)!
  return brewWater({
    method: r.method,
    params: r.params,
    blends: SEED.waterBlends,
    sources: SEED.waterSources,
    defaults: SEED.waterPlanDefaults as Record<Method, never[]>,
    preferredBlendId,
    cups: 1,
  })
}

describe('agua total y mezcla (spec P-15 §4.2, D-22)', () => {
  // P-17 bloque C (D-37): las mezclas de Tesalia se retiraron; Simpo usa las activas, la predeterminada primero
  it('Simpo Brew: 490 g = 319 g de Splendor + 171 g de Acqua Panna (predeterminada)', () => {
    const w = water('simpo-brew@1')
    expect(w.plan?.kettleTotalG).toBe(490)
    expect(w.split).toEqual({ baseLabel: 'Splendor', baseG: 319, addLabel: 'Acqua Panna', addG: 171 })
    expect(w.options.map((o) => o.label)).toEqual(['Splendor + Panna', 'Splendor + Epsom'])
  })
  it('Simpo Brew con Epsom: 490 g = 466 g de Splendor + 24 g de concentrado', () => {
    expect(water('simpo-brew@1', 'splendor-epsom').split).toEqual({ baseLabel: 'Splendor', baseG: 466, addLabel: 'Concentrado de Epsom', addG: 24 })
  })
  it('una mezcla retirada o desconocida cae en la predeterminada', () => {
    expect(water('simpo-brew@1', 'simpo-dasani').blendId).toBe('splendor-panna')
    expect(water('simpo-brew@1', 'otra').blendId).toBe('splendor-panna')
  })
  it.each([
    ['video-16-240@1', 490, 0],
    ['kasuya-46@1', 550, 0],
    ['kasuya-multipour@1', 550, 0],
    ['sifon-bluebottle@1', 400, 200],
  ])('%s: hervidor %i g, aparte %i g, con la mezcla predeterminada', (id, kettle, separate) => {
    const w = water(id)
    expect(w.plan?.kettleTotalG).toBe(kettle)
    expect(w.plan?.separateG).toBe(separate)
    expect(w.blendId).toBe('splendor-panna')
    expect((w.split?.baseG ?? 0) + (w.split?.addG ?? 0)).toBe(kettle)
  })
  it('espresso no tiene plan de agua (la caldera no sale del hervidor)', () => {
    expect(water('base-espresso@1').plan).toBeNull()
    expect(water('base-espresso@1').blendId).toBeNull()
  })
  it('la plantilla de agua se llena con la mezcla elegida', () => {
    const tpl = 'Mezcla {blend.base.g} g de {blend.base.label} y {blend.add.g} g de {blend.add.label} ({water.kettleTotalG} g).'
    expect(fillTemplate(tpl, templateVars(water('simpo-brew@1')))).toBe('Mezcla 319 g de Splendor y 171 g de Acqua Panna (490 g).')
    // La plantilla vieja con Tesalia ya no tiene dato: queda tal cual, nunca se inventa
    expect(fillTemplate('{blend.tesalia.g} g de Tesalia', templateVars(water('simpo-brew@1')))).toBe('{blend.tesalia.g} g de Tesalia')
  })
  it('"Prepara" de Simpo Brew: solo acciones; los números van en la tabla (George, 1 dic)', () => {
    const step = seedRecipe('simpo-brew@1')!.params.steps[0]!
    expect(step.instruction!.split('\n')).toEqual([
      'Mezcla las aguas y caliéntalas.',
      'Muele el café.',
      'Enjuaga el filtro y precalienta la jarra y las tazas; descarta el agua.',
      'Tara con el V60 encima.',
    ])
  })
  it('sin dato, el placeholder queda tal cual: nunca se inventa', () => {
    expect(fillTemplate('Usa {blend.base.g} g', {})).toBe('Usa {blend.base.g} g')
  })
})

describe('plan de servicio de Simpo Brew en noviembre en Salinas (spec P-15 §6.3)', () => {
  it('40 + 70 + 70 ml a los min 1, 4 y 7; ideal 70 / 67 / 64 °C; jarra ~80/76/71 y taza ~76/72/67', () => {
    const p = seedRecipe('simpo-brew@1')!.params
    const plan = servingPlan({ method: 'v60', beverageG: null, waterG: p.waterG, doseG: p.doseG, tiempos: 3, firstMl: 40, cupMaxMl: 78, ambientC: ambientC('salinas', 10) })!
    expect(plan.times.map((t) => [t.atMin, t.ml, t.targetC, t.jarraC, t.cupC])).toEqual([
      [1, 40, 70, 80, 76],
      [4, 70, 67, 76, 72],
      [7, 70, 64, 71, 67],
    ])
  })
})

describe('Brew Mode con la spec P-15 (§5.3, D-25)', () => {
  it('un solo tiempo por paso y una sola meta', () => {
    const p = seedRecipe('simpo-brew@1')!.params
    expect(p.steps.map(stepStartText)).toEqual([null, '0:00', '0:45', '1:05', '1:25', '1:40'])
    expect(goalText(p)).toBe('Termina antes de 2:00')
    expect(goalText(seedRecipe('sifon-hario@1')!.params)).toBeNull()
  })

  it('cuenta regresiva con el texto del primer paso con tiempo', () => {
    expect(firstStepText(seedRecipe('simpo-brew@1')!.params, 'v60')).toBe('Primer paso: vierte 45 g de agua a 92 °C')
    expect(firstStepText(seedRecipe('sifon-bluebottle@1')!.params, 'sifon')).toBe('Primer paso: agrega el café')
    expect(firstStepText(seedRecipe('sifon-hario@1')!.params, 'sifon')).toBe('Primer paso: remueve')
  })

  it('temperatura con rango y punto cuando no hay un valor único', () => {
    expect(tempText(seedRecipe('sifon-bluebottle@1')!.params)).toBe('85–90,5 °C en la cámara superior')
    expect(tempText(seedRecipe('sifon-hario@1')!.params)).toBeNull()
    expect(tempText(seedRecipe('simpo-brew@1')!.params)).toBe('92 °C')
  })

  it('stir: "Agita 10 veces" con conteo; sin conteo, la técnica corta', () => {
    const bb = seedRecipe('sifon-bluebottle@1')!.params
    expect(stirText(bb.steps.find((s) => s.id === 'bb-stir')!)).toBe('Agita 10 veces')
    expect(stirText(bb.steps.find((s) => s.id === 'bb-add')!)).toBe('Agrega los 20 g y sumérgelos con la paleta.')
    const v = timedView(bb, 75_000, 'sifon')
    expect(v.ring).toMatchObject({ mode: 'action', primary: 'Agita 10 veces' })
  })

  it('último paso con endS null: tiempo total corriendo y sin "En la ventana objetivo"', () => {
    const ha = seedRecipe('sifon-hario@1')!.params
    const v = timedView(ha, 200_000, 'sifon')
    expect(v.isLast).toBe(true)
    expect(v.ring).toMatchObject({ mode: 'time', primary: '3:20', durationMs: 0 })
    expect(v.status).toBeNull()
    expect(activeStepAt(ha, 200_000).kind).toBe('step') // nunca "hold" ni avanza solo (D-17)
    expect(nominalEndS(ha)).toBe(70)
  })

  it('con tiempo máximo publicado, el último paso cuenta lo que falta para retirar el filtro (George, 13 dic)', () => {
    const p = seedRecipe('simpo-brew@1')!.params
    const max = p.totalMaxS!
    const v = timedView(p, (max - 20) * 1000, 'v60')
    expect(v.status).toBeNull()
    expect(v.ring).toMatchObject({ mode: 'time', primary: '0:20', caption: 'retira el filtro en', durationMs: max * 1000 })
    // Pasado el máximo: 0:00 y "retira el filtro ya", sin "sobre la meta"
    const over = timedView(p, (max + 17) * 1000, 'v60')
    expect(over.ring).toMatchObject({ primary: '0:00', caption: 'retira el filtro ya' })
    expect(over.status).toBeNull()
  })
})

describe('Dexie v3 (spec P-15 §7; choques C y E)', () => {
  let db: BloomDB | null = null
  afterEach(() => db?.close())

  it('una base v2 de la fase 3 con brews migra a v3 sin perder nada y con los ids nuevos', async () => {
    const name = `bloom-v3-${Date.now()}`
    const old = new Dexie(name)
    old.version(2).stores({
      recipes: 'id, recipeId, method, source, coffeeId',
      activeBrew: 'id',
      brewSessions: 'id, versionId, finishedAtEpochMs, syncState, coffeeId, bagId',
      syncQueue: '++seq, createdAtEpochMs',
      meta: 'key',
      coffees: 'id, createdAtEpochMs',
      bags: 'id, coffeeId, status',
      stockAdjustments: 'id, bagId',
    })
    const legacy = { ...seedRecipe('base-v60@1')!, id: 'v60-base-v1', recipeId: 'v60-base', source: 'seed', origin: undefined, retired: undefined, status: 'locked', createdAtEpochMs: 5 }
    const derived = { ...legacy, id: 'ajustada', number: 2, parentVersionId: 'v60-base-v1', source: 'engine', status: 'active' }
    await old.table('recipes').bulkPut([legacy, derived])
    await old.table('brewSessions').bulkPut([
      { id: 'b1', versionId: 'v60-base-v1', method: 'v60', coffeeId: null, bagId: null, startedAtEpochMs: 1, finishedAtEpochMs: 2, gramsUsed: 15, durationS: 170, outcome: 'completed', rating: 3, symptoms: [], notes: null, syncState: 'synced' },
      { id: 'b2', versionId: 'ajustada', method: 'v60', coffeeId: null, bagId: null, startedAtEpochMs: 3, finishedAtEpochMs: 4, gramsUsed: 15, durationS: 170, outcome: 'completed', rating: 4, symptoms: [], notes: null, syncState: 'local' },
    ])
    await old.table('coffees').put({ id: 'c1', name: 'Finca', createdAtEpochMs: 1, archived: false })
    await old.table('syncQueue').add({ op: { table: 'recipe_versions', id: 'v60-base-v1' }, createdAtEpochMs: 1, attempts: 0 })
    await old.table('meta').put({ key: 'seedVersion', value: '2' })
    old.close()

    db = new BloomDB(name)
    expect(await db.recipes.get('v60-base-v1')).toBeUndefined()
    expect(await db.recipes.get('base-v60@1')).toMatchObject({ recipeId: 'base-v60', origin: 'sistema', retired: false, status: 'locked' })
    expect(await db.recipes.get('ajustada')).toMatchObject({ parentVersionId: 'base-v60@1', recipeId: 'base-v60', origin: 'motor' })
    expect((await db.brewSessions.get('b1'))?.versionId).toBe('base-v60@1')
    expect(await db.brewSessions.count()).toBe(2)
    expect(await db.coffees.count()).toBe(1)
    expect((await db.syncQueue.toArray())[0]?.op).toEqual({ table: 'recipe_versions', id: 'base-v60@1' })
    expect((await db.meta.get('defaultRecipeByMethod'))?.value).toEqual(SEED.defaultRecipeByMethod)

    // El seed v2 (versión 3) se carga, conserva el bloqueo y el brew viejo apunta a una versión que existe
    await ensureSeed(db, 99)
    expect(await db.recipes.count()).toBe(SEED.recipes.length + 1) // el seed + la ajustada
    expect((await db.recipes.get('base-v60@1'))?.status).toBe('locked')
    for (const b of await db.brewSessions.toArray()) expect(await getRecipeVersion(db, b.versionId)).not.toBeNull()
    expect((await db.water.toArray()).map((w) => w.id)).toEqual(expect.arrayContaining(['blend:simpo-dasani', 'src:tesalia']))
  })

  it('el brew guarda la mezcla usada ("Mezcla de hoy"; sin elegir, la predeterminada)', async () => {
    db = new BloomDB(`bloom-blend-${Date.now()}`)
    await ensureSeed(db, 1)
    await saveBaseBlend(db, 'splendor-epsom')
    const base = { method: 'v60' as const, coffeeId: null, bagId: null, startedAtEpochMs: 1, finishedAtEpochMs: 2, gramsUsed: 15, durationS: 100, outcome: 'completed' as const, rating: null, symptoms: [], notes: null, syncState: 'local' as const }
    await saveBrewSession(db, { ...base, id: 's1', versionId: 'simpo-brew@1' })
    await saveBrewSession(db, { ...base, id: 's2', versionId: 'kasuya-46@1' })
    expect((await db.brewSessions.get('s1'))?.waterBlendId).toBe('splendor-epsom')
    expect((await db.brewSessions.get('s2'))?.waterBlendId).toBe('splendor-epsom')
    await saveBrewSession(db, { ...base, method: 'espresso', id: 's3', versionId: 'base-espresso@1' })
    expect((await db.brewSessions.get('s3'))?.waterBlendId).toBeNull()
  })
})

describe('R0 y copia por café (spec P-15 §2.2; choque J)', () => {
  let db: BloomDB | null = null
  afterEach(() => db?.close())

  it('el Recomendado preparado con un café usa una copia del café; la plantilla no cambia', async () => {
    const { createCoffee, coffeeHistoryVersion, templateVersionForCoffee } = await import('@/lib/library-db')
    const { evaluateBrew } = await import('@/lib/evaluation-db')
    db = new BloomDB(`bloom-r0-${Date.now()}`)
    await ensureSeed(db, 1)
    const coffeeId = await createCoffee(db, { name: 'Finca', roaster: null, originCountry: null, variety: null, process: null, roastLevel: null, roastDateISO: null, altitudeM: null }, 250, 1)
    const coffee = (await db.coffees.get(coffeeId))!
    expect(await coffeeHistoryVersion(db, coffeeId, 'v60')).toBeNull() // sin historial → Recomendado

    const simpo = seedRecipe('simpo-brew@1')!
    const copyId = await templateVersionForCoffee(db, coffee, simpo, 2)
    expect(await db.recipes.get(copyId)).toMatchObject({ coffeeId, parentVersionId: simpo.id, origin: 'autor', params: simpo.params, equipment: simpo.equipment })
    expect(await templateVersionForCoffee(db, coffee, simpo, 3)).toBe(copyId) // reusa la copia

    const base = { method: 'v60' as const, coffeeId: null, bagId: null, startedAtEpochMs: 4, finishedAtEpochMs: 5, gramsUsed: 15, durationS: 100, outcome: 'completed' as const, rating: null, symptoms: [], notes: null, syncState: 'local' as const }
    await saveBrewSession(db, { ...base, id: 's1', versionId: copyId })
    expect((await db.brewSessions.get('s1'))).toMatchObject({ coffeeId, waterBlendId: 'splendor-panna' }) // el stock descuenta
    await evaluateBrew(db, { sessionId: 's1', rating: 4, symptoms: [], notes: null, todayISO: '2026-11-29' })
    expect((await coffeeHistoryVersion(db, coffeeId, 'v60'))?.id).toBe(copyId) // ahora R0 → tu historial
    expect((await db.recipes.get(simpo.id))?.params).toEqual(simpo.params) // la plantilla no se tocó
  })
})
