/** P-17 bloque D, punto 14 · Able Kone: la molienda se ajusta por el drenaje y manda sobre la cata (P-107) */
import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { drainOutcome, formatClock, isAbleKone, parseClock, tasteOf } from '@/features/evaluation/able-kone'
import type { AdjustOutcome, AdjustVersion, EvaluatedBrew } from '@/features/evaluation/brew-adjust'
import { K_ULTRA_GRIND_STEP, kUltraSetup } from '@/features/recipes/grinders'
import { BloomDB, ensureSeed, type BrewSessionRecord } from '@/lib/offline-db'
import { saveBrewSession, saveSetup } from '@/lib/library-db'
import { evaluateBrew } from '@/lib/evaluation-db'
import { addLegacyVersion, LEGACY_V1_PARAMS } from './helpers/legacy-version'

describe('tiempo m:ss', () => {
  it('lee y escribe el tiempo total', () => {
    expect(parseClock('3:45')).toBe(225)
    expect(parseClock(' 3:05 ')).toBe(185)
    expect(parseClock('225')).toBe(225)
    expect(parseClock('3:75')).toBeNull()
    expect(parseClock('tres')).toBeNull()
    expect(formatClock(225)).toBe('3:45')
    expect(formatClock(65)).toBe('1:05')
  })
  it('solo la configuración V60 · Able Kone', () => {
    expect(isAbleKone('v60-able')).toBe(true)
    expect(isAbleKone('v60-papel')).toBe(false)
    expect(isAbleKone(null)).toBe(false)
  })
  it('el sabor de la pista sale del diagnóstico de la cata', () => {
    expect(tasteOf('subextraido')).toBe('debil_acido')
    expect(tasteOf('sobreextraido')).toBe('amargo_seco')
    expect(tasteOf('falta_fuerza')).toBeUndefined()
    expect(tasteOf(null)).toBeUndefined()
  })
})

describe('drainOutcome: manda el drenaje', () => {
  const current: AdjustVersion = {
    id: 'v1', recipeId: 'motor:c:v60-able:cuerpo', number: 1, parentVersionId: null, status: 'active', method: 'v60',
    objective: 'cuerpo', coffeeId: null, source: 'engine', name: 'Able', params: LEGACY_V1_PARAMS, createdAtEpochMs: 1,
  } as AdjustVersion
  const latest: EvaluatedBrew = { sessionId: 's1', versionId: 'v1', rating: 3, symptoms: ['muy_acido'], finishedAtEpochMs: 2 }
  const ctx = { method: 'v60' as const, grinder: K_ULTRA_GRIND_STEP, prepAltitudeM: null }
  const fromTasting: AdjustOutcome = { kind: 'no_symptom' }
  const run = (totalS: number, overflow = false, diagnosis: 'subextraido' | null = null, outcome: AdjustOutcome = fromTasting, v: AdjustVersion = current) =>
    drainOutcome({ outcome, current: v, latest, drain: { totalS, overflow }, diagnosis, ctx })

  it('rebalsó → +3 clics (más grueso), aunque el tiempo esté en la meta', () => {
    const r = run(195, true)
    expect(r.drain).toMatchObject({ change: 3, why: 'Rebalsó: muele más grueso.' })
    expect(r.outcome).toMatchObject({ kind: 'propose', changes: [{ variable: 'grindClicks', before: 73, after: 76 }], meta: { rule: 'R5', tried: ['grindClicks'] } })
  })
  it('después de 3:30 → +3 clics', () => {
    expect(run(225).outcome).toMatchObject({ kind: 'propose', changes: [{ before: 73, after: 76 }] })
  })
  it('antes de 3:00 y débil → −3 clics', () => {
    const r = run(170, false, 'subextraido')
    expect(r.drain.change).toBe(-3)
    expect(r.outcome).toMatchObject({ kind: 'propose', changes: [{ before: 73, after: 70 }] })
  })
  it('en la meta → no propone otro cambio, aunque la cata lo pida', () => {
    const tastingProposal: AdjustOutcome = { kind: 'propose', base: current, changes: [{ variable: 'tempC', before: 92, after: 93, stepId: null }], meta: { rule: 'R4', symptoms: ['muy_acido'], ratingLevel: 3, changes: [], tried: ['tempC'], fromSessionId: 's1' } }
    const r = run(195, false, 'subextraido', tastingProposal)
    expect(r.drain).toMatchObject({ change: 0, why: 'Drenaje dentro de la meta: deja la molienda.' })
    expect(r.outcome).toEqual({ kind: 'keep', hint: null })
  })
  it('no toca una receta bloqueada ni la propuesta de bloquear', () => {
    expect(run(225, false, null, { kind: 'lock_proposal', versionId: 'v1' }).outcome).toEqual({ kind: 'lock_proposal', versionId: 'v1' })
    expect(run(225, false, null, { kind: 'keep', hint: null }, { ...current, status: 'locked' }).outcome).toEqual({ kind: 'keep', hint: null })
  })
  it('sin clics en la receta → sin opción', () => {
    const noClicks = { ...current, params: { ...current.params, grind: { ...current.params.grind, clicks: null } } }
    expect(run(225, false, null, fromTasting, noClicks).outcome.kind).toBe('no_option')
  })
})

describe('evaluateBrew con drenaje', () => {
  let db: BloomDB
  afterEach(() => db?.close())

  it('propone +3 clics con 3:45 y devuelve lo que respondiste', async () => {
    db = new BloomDB(`bloom-able-${Date.now()}`)
    await ensureSeed(db, 1)
    await saveSetup(db, { grinder: kUltraSetup(), brewAltitudeM: null })
    const v1 = await addLegacyVersion(db, { coffee: null, objective: 'equilibrado' })
    const s: BrewSessionRecord = {
      id: 'able-1', versionId: v1, method: 'v60', coffeeId: null, bagId: null, startedAtEpochMs: 1, finishedAtEpochMs: 2,
      gramsUsed: 20, durationS: 225, outcome: 'completed', rating: null, symptoms: [], notes: null, syncState: 'local', configId: 'v60-able',
    }
    await saveBrewSession(db, s)
    const r = await evaluateBrew(db, { sessionId: s.id, rating: 3, symptoms: [], notes: null, todayISO: '2026-12-14', drain: { totalS: 225, overflow: false }, diagnosis: null })
    expect(r?.drain).toMatchObject({ totalS: 225, change: 3 })
    expect(r?.outcome).toMatchObject({ kind: 'propose', changes: [{ variable: 'grindClicks', before: 73, after: 76 }] })
    // Sin drenaje (otra configuración) la cata decide como siempre: nota 3 sin síntomas → R8
    const s2 = { ...s, id: 'able-2', startedAtEpochMs: 3, finishedAtEpochMs: 4 }
    await saveBrewSession(db, s2)
    const r2 = await evaluateBrew(db, { sessionId: s2.id, rating: 3, symptoms: [], notes: null, todayISO: '2026-12-14' })
    expect(r2?.drain).toBeNull()
    expect(r2?.outcome).toEqual({ kind: 'no_symptom' })
  })
})
