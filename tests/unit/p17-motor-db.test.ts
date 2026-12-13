import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { BloomDB, ensureSeed, type BrewSessionRecord } from '@/lib/offline-db'
import { createCoffee, saveBrewSession } from '@/lib/library-db'
import { evaluateBrew, lockVersion } from '@/lib/evaluation-db'
import { lastMotorBrew, motorStart, saveMotorVersion, starredConfigs } from '@/lib/motor-db'
import { computeRecipe, type CoffeeInput } from '@/lib/recipe-engine'

let n = 0
let db: BloomDB
const fresh = async () => {
  db = new BloomDB(`bloom-motor-${++n}`)
  await ensureSeed(db, 1)
  return db
}
afterEach(() => db?.close())

const COFFEE = {
  name: 'Geisha', roaster: null, originCountry: null, variety: null, varietyId: 'geisha' as const,
  process: 'natural' as const, roastLevel: 'claro' as const, roastDateISO: null, altitudeM: null,
}
const INPUT: CoffeeInput = { source: 'stock', name: 'Geisha', roast: 'claro', process: 'natural', variety: 'geisha', altitudeM: null, daysSinceRoast: 9, tags: [] }
const OUT = computeRecipe(INPUT, { brewer: 'v60', filter: 'papel' }, 'floral_frutal')

let t = 1000
const session = (versionId: string): BrewSessionRecord => ({
  id: `s${++t}`, versionId, method: 'v60', coffeeId: null, bagId: null, startedAtEpochMs: t, finishedAtEpochMs: ++t,
  gramsUsed: 19.4, durationS: 200, outcome: 'completed', rating: null, symptoms: [], notes: null, syncState: 'local',
})

describe('P-17 bloque B · recetas del motor en IndexedDB', () => {
  it('guarda la V1 del motor con su método, perfil y datos P-17, y el brew los copia', async () => {
    await fresh()
    const coffeeId = await createCoffee(db, COFFEE, 250)
    const id = await saveMotorVersion(db, { coffeeId, coffeeInput: INPUT, profile: 'floral_frutal', output: OUT })
    const v = (await db.recipes.get(id))!
    expect(v).toMatchObject({ number: 1, method: 'v60', origin: 'motor', objective: 'floral_frutal', coffeeId, name: OUT.title, engineVersion: 'P-17' })
    expect(v.recipeId).toBe(`motor:${coffeeId}:v60-papel:floral_frutal`)

    const s = session(id)
    await saveBrewSession(db, s)
    const saved = (await db.brewSessions.get(s.id))!
    expect(saved).toMatchObject({ coffeeId, configId: 'v60-papel', profile: 'floral_frutal', confidence: { level: 'base_media' } })
    expect(saved.coffeeInput).toEqual(INPUT)
    expect(saved.rules?.length).toBe(OUT.rules.length)
    expect((await lastMotorBrew(db))?.id).toBe(s.id)
  })

  it('R0: sin evaluar no hay punto de partida; evaluada, esa versión; bloqueada, cuenta como ⭐', async () => {
    await fresh()
    const coffeeId = await createCoffee(db, COFFEE, 250)
    const id = await saveMotorVersion(db, { coffeeId, coffeeInput: INPUT, profile: 'floral_frutal', output: OUT })
    expect(await motorStart(db, coffeeId, 'v60-papel', 'floral_frutal')).toBeNull()

    const s = session(id)
    await saveBrewSession(db, s)
    await evaluateBrew(db, { sessionId: s.id, rating: 5, symptoms: [], notes: null, todayISO: '2026-12-13' })
    expect((await motorStart(db, coffeeId, 'v60-papel', 'floral_frutal'))?.id).toBe(id)
    // Otro perfil u otra configuración no heredan
    expect(await motorStart(db, coffeeId, 'v60-papel', 'dulzor')).toBeNull()

    expect(await starredConfigs(db, coffeeId)).toEqual([])
    await lockVersion(db, id)
    expect(await starredConfigs(db, coffeeId)).toEqual(['v60-papel'])
  })

  it('un café sin registrar no comparte historial y la siguiente versión de un café sigue la numeración', async () => {
    await fresh()
    const a = await saveMotorVersion(db, { coffeeId: null, coffeeInput: { ...INPUT, source: 'sin_registrar' }, profile: 'floral_frutal', output: OUT })
    const b = await saveMotorVersion(db, { coffeeId: null, coffeeInput: { ...INPUT, source: 'sin_registrar' }, profile: 'floral_frutal', output: OUT })
    expect((await db.recipes.get(a))!.recipeId).not.toBe((await db.recipes.get(b))!.recipeId)
    expect(await motorStart(db, null, 'v60-papel', 'floral_frutal')).toBeNull()

    const coffeeId = await createCoffee(db, COFFEE, 250)
    await saveMotorVersion(db, { coffeeId, coffeeInput: INPUT, profile: 'floral_frutal', output: OUT })
    const second = await saveMotorVersion(db, { coffeeId, coffeeInput: INPUT, profile: 'floral_frutal', output: OUT })
    expect((await db.recipes.get(second))!.number).toBe(2)
  })
})
