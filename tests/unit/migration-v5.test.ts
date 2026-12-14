/**
 * P-18 bloque A, paso 4: una base v4 (antes de P-18) con brews migra completa a v5.
 * Los chips de product §10.1 pasan al vocabulario único con LEGACY_SYMPTOM_MAP; los que no tienen
 * equivalente quedan en legacySymptoms como texto; `symptoms` (entrada de R1–R8) no se toca.
 */
import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import { BloomDB } from '@/lib/offline-db'
import { migrateLegacySymptoms } from '@/features/evaluation/review-flow'

let n = 0
const opened: Dexie[] = []
afterEach(() => opened.splice(0).forEach((d) => d.close()))

function openV4(name: string): Dexie {
  const d = new Dexie(name)
  d.version(1).stores({ recipes: 'id, recipeId, method, source', activeBrew: 'id', brewSessions: 'id, versionId, finishedAtEpochMs, syncState', syncQueue: '++seq, createdAtEpochMs', meta: 'key' })
  d.version(2).stores({ recipes: 'id, recipeId, method, source, coffeeId', brewSessions: 'id, versionId, finishedAtEpochMs, syncState, coffeeId, bagId', coffees: 'id, createdAtEpochMs', bags: 'id, coffeeId, status', stockAdjustments: 'id, bagId' })
  d.version(3).stores({ recipes: 'id, recipeId, method, source, coffeeId, origin', water: 'id' })
  d.version(4).stores({ brewSessions: 'id, versionId, finishedAtEpochMs, syncState, coffeeId, bagId, configId' })
  opened.push(d)
  return d
}

const brew = (id: string, symptoms: string[], extra: Record<string, unknown> = {}) => ({
  id, versionId: 'simpo-brew@2', method: 'v60', coffeeId: 'c1', bagId: null, startedAtEpochMs: 1, finishedAtEpochMs: 2,
  gramsUsed: 15, durationS: 180, outcome: 'completed', rating: 2, symptoms, notes: null, syncState: 'synced',
  coffeeInput: null, configId: null, profile: null, rules: null, confidence: null, tasting: null, waterBlendId: null, ...extra,
})

describe('Síntomas viejos → vocabulario único (P-18 §6)', () => {
  it('mapea solo lo que significa lo mismo', () => {
    expect(migrateLegacySymptoms(['muy_acido', 'seco_final', 'muy_intenso'])).toEqual({ mapped: ['acido_punzante', 'seco', 'demasiado_intenso'], legacy: [] })
    expect(migrateLegacySymptoms(['vacio', 'falta_dulzor', 'falta_cuerpo'])).toEqual({ mapped: [], legacy: ['Vacío', 'Falta dulzor', 'Falta cuerpo'] })
    expect(migrateLegacySymptoms(['subextraido'])).toEqual({ mapped: [], legacy: [] })
  })
})

describe('Dexie v4 → v5 (P-18)', () => {
  it('migra completa una base con brews evaluados', async () => {
    const name = `bloom-mig-v5-${++n}`
    const v4 = openV4(name)
    await v4.open()
    await v4.table('brewSessions').bulkPut([
      brew('b1', ['muy_amargo', 'vacio']),
      brew('b2', []),
      brew('b3', ['astringente'], { tasting: { tibio: { symptoms: ['seco'], tempC: 55, tempEstimated: false } } }),
    ])
    v4.close()

    const db = new BloomDB(name)
    opened.push(db)
    await db.open()
    expect(db.verno).toBe(5)
    const brews = Object.fromEntries((await db.brewSessions.toArray()).map((b) => [b.id, b]))
    expect(Object.keys(brews).sort()).toEqual(['b1', 'b2', 'b3'])
    // `symptoms` sigue igual: lo lee el motor de ajuste
    expect(brews.b1!.symptoms).toEqual(['muy_amargo', 'vacio'])
    expect(brews.b1!.tasting).toEqual({ caliente: { symptoms: ['amargo'], tempC: null, tempEstimated: true } })
    expect(brews.b1!.legacySymptoms).toEqual(['Vacío'])
    expect(brews.b2!.tasting).toBeNull()
    expect(brews.b2!.legacySymptoms).toBeUndefined()
    // Una cata que ya existía no se pisa
    expect(brews.b3!.tasting).toEqual({ tibio: { symptoms: ['seco'], tempC: 55, tempEstimated: false } })
    for (const b of Object.values(brews)) expect(b!.review).toBeNull()
    // El índice de la etapa funciona
    expect(await db.brewSessions.where('review.stage').equals('perfil').count()).toBe(0)
  })
})
