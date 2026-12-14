/**
 * P-17 bloque A, paso 4: una base v3 (antes de P-17) con brews migra completa a v4.
 * No se pierde ningún brew ni café; los campos nuevos quedan en null; "otro" → null; la variedad se
 * lee del texto solo si es inequívoca; el molino pasa a K-Ultra sin tocar el resto del Setup.
 */
import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import { BloomDB } from '@/lib/offline-db'
import { getSavedUserGear, getSetup } from '@/lib/library-db'
import { kUltraSetup } from '@/features/recipes/grinders'
import { USER_GEAR_DEFAULTS } from '@/lib/recipes'

let n = 0
const opened: Dexie[] = []
afterEach(() => opened.splice(0).forEach((d) => d.close()))

/** Esquema v3 tal como estaba en producción antes de P-17 */
function openV3(name: string): Dexie {
  const d = new Dexie(name)
  d.version(1).stores({ recipes: 'id, recipeId, method, source', activeBrew: 'id', brewSessions: 'id, versionId, finishedAtEpochMs, syncState', syncQueue: '++seq, createdAtEpochMs', meta: 'key' })
  d.version(2).stores({ recipes: 'id, recipeId, method, source, coffeeId', brewSessions: 'id, versionId, finishedAtEpochMs, syncState, coffeeId, bagId', coffees: 'id, createdAtEpochMs', bags: 'id, coffeeId, status', stockAdjustments: 'id, bagId' })
  d.version(3).stores({ recipes: 'id, recipeId, method, source, coffeeId, origin', water: 'id' })
  opened.push(d)
  return d
}

const brew = (id: string, extra: Record<string, unknown> = {}) => ({
  id, versionId: 'simpo-brew@2', method: 'v60', coffeeId: 'c1', bagId: null, startedAtEpochMs: 1, finishedAtEpochMs: 2,
  gramsUsed: 15, durationS: 180, outcome: 'completed', rating: 4, symptoms: [], notes: null, syncState: 'synced', ...extra,
})
const coffee = (id: string, variety: string | null, process: string | null) => ({
  id, name: id, roaster: null, originCountry: null, variety, process, roastLevel: 'claro', roastDateISO: null, altitudeM: null, createdAtEpochMs: 1, archived: false,
})

describe('Dexie v3 → v4 (P-17)', () => {
  it('migra completa una base con brews, cafés, Setup con el molino anterior y Mi equipo', async () => {
    const name = `bloom-mig-v4-${++n}`
    const v3 = openV3(name)
    await v3.open()
    await v3.table('brewSessions').bulkPut([
      brew('b1', { waterBlendId: 'splendor-tesalia', serving: null }),
      brew('b2'),
      brew('b3', { coffeeId: 'c2', rating: null, outcome: 'abandoned' }),
    ])
    await v3.table('coffees').bulkPut([
      coffee('c1', 'Geisha', 'natural'),
      coffee('c2', 'Bourbon y Caturra', 'otro'),
      coffee('c3', 'Geisha / Pacamara', null),
      coffee('c4', null, 'lavado'),
    ])
    await v3.table('meta').bulkPut([
      { key: 'setup', value: { grinder: { presetId: 'leburry-38', name: 'LEBURRY · 38 posiciones', minClicks: 1, maxClicks: 38, clicksPerStep: 2, base: { v60: 15, aeropress: 11, espresso: 3 } }, brewAltitudeM: 2850, thermometer: true, cupMaxMl: 78 } },
      { key: 'userGear', value: { has: ['v60', 'melodrip'], hasNot: ['tamiz'], grinder: { label: 'Leburry', model: 'Leburry (38 niveles)', levels: 38 } } },
    ])
    v3.close()

    const db = new BloomDB(name)
    opened.push(db)
    await db.open()
    expect(db.verno).toBe(5)

    // Brews: los 3, con sus datos y los 6 campos P-17 en null
    const brews = await db.brewSessions.orderBy('id').toArray()
    expect(brews.map((b) => b.id)).toEqual(['b1', 'b2', 'b3'])
    expect(brews[0]).toMatchObject({ waterBlendId: 'splendor-tesalia', rating: 4, gramsUsed: 15, durationS: 180 })
    expect(brews[2]).toMatchObject({ coffeeId: 'c2', outcome: 'abandoned', rating: null })
    for (const b of brews) {
      expect(b).toMatchObject({ coffeeInput: null, configId: null, profile: null, rules: null, confidence: null, tasting: null })
      expect(b.waterBlendId === undefined).toBe(false)
    }
    // El índice nuevo funciona
    expect(await db.brewSessions.where('configId').equals('v60-papel').count()).toBe(0)

    // Cafés: los 4; "otro" → null; variedad solo si es inequívoca; el texto libre se queda
    const coffees = Object.fromEntries((await db.coffees.toArray()).map((c) => [c.id, c]))
    expect(Object.keys(coffees).sort()).toEqual(['c1', 'c2', 'c3', 'c4'])
    expect(coffees.c1).toMatchObject({ process: 'natural', variety: 'Geisha', varietyId: 'geisha' })
    expect(coffees.c2).toMatchObject({ process: null, variety: 'Bourbon y Caturra', varietyId: 'bourbon_typica_caturra' })
    expect(coffees.c3).toMatchObject({ variety: 'Geisha / Pacamara', varietyId: null })
    expect(coffees.c4).toMatchObject({ process: 'lavado', varietyId: null })

    // Setup: K-Ultra, el resto intacto
    expect(await getSetup(db)).toEqual({ grinder: kUltraSetup(), brewAltitudeM: 2850, thermometer: true, cupMaxMl: 78 })
    // Mi equipo: lo que marcaste se queda; el molino es el K-Ultra
    const gear = await getSavedUserGear(db)
    expect(gear).toMatchObject({ has: ['v60', 'melodrip'], hasNot: ['tamiz'] })
    expect(gear.grinder).toEqual(USER_GEAR_DEFAULTS.grinder)

    // Lo que cambió en cafés y Setup queda en la cola del sync
    const ops = (await db.syncQueue.toArray()).map((q) => q.op)
    expect(ops).toEqual(expect.arrayContaining([{ table: 'coffees', id: 'c1' }, { table: 'coffees', id: 'c2' }, { table: 'profiles', id: 'me' }]))
  })

  it('una base vacía también abre en v4', async () => {
    const name = `bloom-mig-v4-${++n}`
    const v3 = openV3(name)
    await v3.open()
    v3.close()
    const db = new BloomDB(name)
    opened.push(db)
    await db.open()
    expect(db.verno).toBe(5)
    expect(await db.brewSessions.count()).toBe(0)
  })
})
