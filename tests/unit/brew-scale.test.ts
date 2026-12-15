/**
 * P-19 bloque C · Brew Mode con báscula: anillo de tres zonas (George, 15 dic), tara automática,
 * vertidos, retiro del gotero, Dexie v6 y la traza que no sube a Supabase.
 */
import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TARGET_DEFAULTS } from '@/lib/scale/bookoo'
import { createFakeTransport } from '@/lib/scale/fake'
import { createScaleService } from '@/lib/scale/scale-service'
import { readTrace } from '@/lib/scale/trace'
import { BloomDB, type BrewSessionRecord } from '@/lib/offline-db'
import { brewToRow } from '@/lib/sync/rows'
import { SEED } from '@/lib/recipes'
import type { RecipeParams } from '@/lib/schemas/recipe-seed'
import {
  TARE_SETTLE_MS, applyTare, coverage, dripperSummary, isWeighedStep, maxWater, paceAllowed, pourTargetFor,
  poursSummary, ringScaleFor, scaleRingView, scaleStatus, startTare,
} from '@/features/scale/brew-scale'
import { PARA_HAPTIC, createBrewScaleController } from '@/features/scale/brew-scale-controller'

const kasuya = SEED.recipes.find((r) => r.id === 'kasuya-46@2')!.params as RecipeParams
const idx = (id: string) => kasuya.steps.findIndex((s) => s.id === id)
const PO = TARGET_DEFAULTS.pour_over

describe('metas por vertido', () => {
  it('acumuladas, con la meta del vertido anterior', () => {
    expect(pourTargetFor(kasuya, idx('k46-p1'), 'v60')).toEqual({ targetG: 50, prevTargetG: 0, windowS: null })
    expect(pourTargetFor(kasuya, idx('k46-p2'), 'v60')).toEqual({ targetG: 120, prevTargetG: 50, windowS: null })
    expect(pourTargetFor(kasuya, idx('k46-drawdown'), 'v60')).toBeNull()
    expect(pourTargetFor(kasuya, idx('k46-prep'), 'v60')).toBeNull()
  })
  it('press y stir nunca guían por peso (D-56)', () => {
    const base = kasuya.steps[idx('k46-p1')]
    expect(isWeighedStep({ ...base, type: 'press' })).toBe(false)
    expect(isWeighedStep({ ...base, type: 'extract' })).toBe(true)
  })
  it('"Más lento" solo en espresso con ventana real; nunca con tiempos ~ (P-120)', () => {
    const p1 = kasuya.steps[idx('k46-p1')]
    expect(paceAllowed(p1, 'v60')).toBe(false)
    expect(paceAllowed(p1, 'switch')).toBe(false)
    expect(paceAllowed({ ...p1, type: 'extract' }, 'espresso')).toBe(true)
    expect(paceAllowed({ ...p1, type: 'extract', refLabel: '~0:30' }, 'espresso')).toBe(false)
  })
})

describe('tara automática', () => {
  it('ya en cero: la báscula manda', () => {
    const t = startTare(0, 0.2)
    expect(t.mode).toBe('bascula')
    expect(applyTare(t, 100, 12).g).toBe(12)
  })
  it('la báscula se pone en cero: Bloom muestra 0 desde el inicio y luego deja de restar', () => {
    let t = startTare(0, 3)
    let r = applyTare(t, 30, 3)
    expect(r.g).toBe(0)
    t = r.tare!
    r = applyTare(t, 80, 0) // la báscula tara a los 80 ms
    expect(r.tare!.mode).toBe('bascula')
    expect(applyTare(r.tare, 500, 5).g).toBe(5)
  })
  it('si ya estabas vertiendo cuando la báscula tara, la caída del tamaño de la base la delata', () => {
    let r = applyTare(startTare(0, 4), 50, 5) // 1 g vertido
    expect(r.g).toBe(1)
    r = applyTare(r.tare, 120, 1.4) // tara: 5 → 1,4 (cayó 3,6 ≈ 4)
    expect(r.tare!.mode).toBe('bascula')
  })
  it(`sin respuesta en ${TARE_SETTLE_MS / 1000} s: tara de software`, () => {
    let r = applyTare(startTare(0, 3), 1000, 3)
    expect(r.tare!.mode).toBe('pendiente')
    r = applyTare(r.tare, TARE_SETTLE_MS + 1, 13)
    expect(r.tare!.mode).toBe('software')
    expect(r.g).toBe(10)
  })
  it('sin tara (brew retomado): el peso tal cual', () => {
    expect(applyTare(null, 0, 42)).toEqual({ tare: null, g: 42 })
  })
})

describe('anillo de tres zonas (George, 15 dic)', () => {
  const t = { targetG: 50, prevTargetG: 0, windowS: null }
  it('Vierte → Para (antes de la meta) → En la meta → +x g', () => {
    expect(scaleRingView(0, 0, t, PO, 0)).toMatchObject({ kind: 'vierte', instruction: 'Vierte', primary: '0', reference: 'de 50', referenceTone: 'muted' })
    expect(scaleRingView(30, 8, t, PO, 0)).toMatchObject({ kind: 'vierte', primary: '30', progress: 0.6 })
    const para = scaleRingView(43, 8, t, PO, 0) // 43 + 8 × 0,8 = 49,4 ≥ 48
    expect(para).toMatchObject({ kind: 'para', instruction: 'Para', reference: 'de 50' })
    expect(scaleRingView(49, 0, t, PO, 0)).toMatchObject({ kind: 'meta', instruction: 'En la meta', reference: 'de 50' })
    expect(scaleRingView(53, 0, t, PO, 0)).toMatchObject({ kind: 'meta', instruction: 'En la meta', reference: '+3 g', referenceTone: 'warning', progress: 1 })
  })
  it('el anillo es el progreso de ESTE vertido', () => {
    expect(scaleRingView(85, 0, { targetG: 120, prevTargetG: 50, windowS: null }, PO, 0).progress).toBeCloseTo(0.5)
  })
  it('espresso con un decimal y "Más lento" si va muy rápido', () => {
    const e = { targetG: 36, prevTargetG: 0, windowS: 30 }
    expect(scaleRingView(10.44, 1.2, e, TARGET_DEFAULTS.espresso, 1)).toMatchObject({ primary: '10,4', reference: 'de 36,0' })
    expect(scaleRingView(10, 3, e, TARGET_DEFAULTS.espresso, 1).kind).toBe('lento')
  })
  it('sin báscula, sin lectura o en un paso sin meta: el anillo vuelve al tiempo', () => {
    const live = { weightG: 20, flowGps: 5 }
    expect(ringScaleFor(kasuya, idx('k46-p1'), 'v60', live, true)?.primary).toBe('20')
    expect(ringScaleFor(kasuya, idx('k46-p1'), 'v60', live, false)).toBeNull()
    expect(ringScaleFor(kasuya, idx('k46-p1'), 'v60', { weightG: null, flowGps: null }, true)).toBeNull()
    expect(ringScaleFor(kasuya, idx('k46-drawdown'), 'v60', live, true)).toBeNull()
  })
  it('debajo del anillo, solo el tiempo', () => {
    expect(scaleStatus({ kind: 'remaining', seconds: 33 })).toEqual({ kind: 'seconds', seconds: 33 })
    expect(scaleStatus({ kind: 'changing', seconds: 2 })).toEqual({ kind: 'seconds', seconds: 2 })
    expect(scaleStatus(null)).toBeNull()
  })
})

describe('resumen y datos guardados', () => {
  it('textos del resumen', () => {
    const pours = [
      { stepId: 'a', targetG: 50, finalG: 51, deltaG: 1, withinTol: true },
      { stepId: 'b', targetG: 120, finalG: 125, deltaG: 5, withinTol: false },
    ]
    expect(poursSummary(pours, 2)).toBe('Vertidos: 1 de 2 en la meta (±2 g)')
    expect(poursSummary([], 2)).toBeNull()
    expect(dripperSummary(192)).toBe('Retiraste el gotero a las 3:12')
    expect(dripperSummary(null)).toBeNull()
  })
  it('cobertura y agua máxima', () => {
    const s = [0, 400, 1200, 3500].map((tMs, i) => ({ tMs, g: i * 10 }))
    expect(coverage(s, 4000)).toBe(0.75)
    expect(maxWater(s, 3000)).toBe(20)
    expect(maxWater(s, null)).toBe(30)
  })
})

describe('controlador con la traza V60 4:6 del spike', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('tara al empezar, vibra una vez por vertido, cierra cada vertido y detecta el retiro del gotero', async () => {
    const trace = readTrace(JSON.parse(readFileSync('tests/fixtures/scale/v60-kasuya-46.json', 'utf8')))
    const now = () => Date.now()
    const fake = createFakeTransport({ trace, now, holdFromMs: 91_000 })
    const service = createScaleService({ transport: fake, check: async () => ({ supported: true, secure: true, available: true }), now })
    service.configure({ model: 'themis_mini', firmware: null, haptics: true })
    service.start()
    await vi.advanceTimersByTimeAsync(0)
    service.connect()
    await vi.advanceTimersByTimeAsync(500)
    expect(service.getSnapshot().conn.s).toBe('conectada')

    const vibrate = vi.fn()
    const announce = vi.fn()
    const c = createBrewScaleController({ service, now, vibrate, announce })
    c.begin({ method: 'v60', params: kasuya })
    let t0: number | null = null
    c.setElapsedFn((perf) => (t0 === null ? null : perf - t0))

    c.onStatus('preview', 'prep')
    c.onStatus('prep', 'countdown')
    expect(fake.written.map((b) => b[2])).toEqual([0x01])
    await vi.advanceTimersByTimeAsync(3000)
    t0 = now()
    c.onStatus('countdown', 'running')
    // tara + timer; sin firmware no se envía mantener despierta
    expect(fake.written.map((b) => b[2])).toEqual([0x01, 0x07])

    // Recorre el brew paso a paso, cerrando cada vertido al cambiar de paso
    const timed = kasuya.steps.map((s, i) => ({ s, i })).filter(({ s }) => s.type !== 'prep')
    for (const { s, i } of timed) {
      const endMs = (s.endS ?? 210) * 1000
      await vi.advanceTimersByTimeAsync(t0 + endMs - now())
      if (s.id !== 'k46-drawdown') c.onStepChange(i)
    }
    await vi.advanceTimersByTimeAsync(5000)

    expect(vibrate).toHaveBeenCalledWith(PARA_HAPTIC)
    expect(vibrate.mock.calls.length).toBeLessThanOrEqual(5)
    const rec = c.record(215_000)!
    expect(rec.model).toBe('themis_mini')
    expect(rec.tare).toBe('bascula')
    expect(rec.pours.map((p) => p.stepId)).toEqual(['k46-p1', 'k46-p2', 'k46-p3', 'k46-p4', 'k46-p5'])
    expect(rec.pours[0].finalG).toBeCloseTo(51.8, 0)
    expect(rec.dripperRemovedAtS).not.toBeNull()
    expect(rec.dripperRemovedAtS!).toBeGreaterThan(180)
    expect(announce).toHaveBeenCalledWith('Retiraste el gotero')
    expect(rec.maxWaterG).toBeGreaterThan(300)
    expect(rec.trace[0][0]).toBeLessThan(200)
    expect(rec.coverage).toBeGreaterThan(0.95)
    expect(rec.disconnects).toBe(0)
    c.dispose()
    service.stop()
  })

  it('con firmware V1.4.3 mantiene la báscula despierta cada 60 s y para al terminar', async () => {
    const now = () => Date.now()
    const fake = createFakeTransport({ synthetic: { toG: 100, gps: 5 }, now })
    const service = createScaleService({ transport: fake, check: async () => ({ supported: true, secure: true, available: true }), now })
    service.configure({ model: 'themis_mini', firmware: 'V1.4.3', haptics: true })
    service.start()
    await vi.advanceTimersByTimeAsync(0)
    service.connect()
    await vi.advanceTimersByTimeAsync(500)
    const c = createBrewScaleController({ service, now })
    c.begin({ method: 'v60', params: kasuya })
    c.onStatus('countdown', 'running')
    await vi.advanceTimersByTimeAsync(125_000)
    const awake = () => fake.written.filter((b) => b[2] === 0x25).length
    expect(awake()).toBe(3)
    c.onStatus('running', 'finished')
    await vi.advanceTimersByTimeAsync(120_000)
    expect(awake()).toBe(3)
    c.dispose()
    service.stop()
  })
})

describe('Dexie v6 y sync (P-19 §4.2, D-59)', () => {
  const opened: Dexie[] = []
  afterEach(() => opened.splice(0).forEach((d) => d.close()))

  it('una base v5 abre en v6 sin tocar los brews', async () => {
    const name = 'bloom-mig-v6'
    const v5 = new Dexie(name)
    v5.version(1).stores({ recipes: 'id, recipeId, method, source', activeBrew: 'id', brewSessions: 'id, versionId, finishedAtEpochMs, syncState', syncQueue: '++seq, createdAtEpochMs', meta: 'key' })
    v5.version(2).stores({ recipes: 'id, recipeId, method, source, coffeeId', brewSessions: 'id, versionId, finishedAtEpochMs, syncState, coffeeId, bagId', coffees: 'id, createdAtEpochMs', bags: 'id, coffeeId, status', stockAdjustments: 'id, bagId' })
    v5.version(3).stores({ recipes: 'id, recipeId, method, source, coffeeId, origin', water: 'id' })
    v5.version(4).stores({ brewSessions: 'id, versionId, finishedAtEpochMs, syncState, coffeeId, bagId, configId' })
    v5.version(5).stores({ brewSessions: 'id, versionId, finishedAtEpochMs, syncState, coffeeId, bagId, configId, review.stage' })
    opened.push(v5)
    await v5.open()
    const old = { id: 'b1', versionId: 'kasuya-46@2', method: 'v60', coffeeId: null, bagId: null, startedAtEpochMs: 1, finishedAtEpochMs: 2, gramsUsed: 20, durationS: 210, outcome: 'completed', rating: null, symptoms: [], notes: null, syncState: 'synced', review: null }
    await v5.table('brewSessions').put(old)
    v5.close()

    const db = new BloomDB(name)
    opened.push(db)
    await db.open()
    expect(db.verno).toBe(6)
    const b = await db.brewSessions.get('b1')
    expect(b).toEqual(old)
    expect(b!.scale).toBeUndefined()
  })

  it('la traza y los vertidos no suben a Supabase', () => {
    const b: BrewSessionRecord = {
      id: 'b2', versionId: 'kasuya-46@2', method: 'v60', coffeeId: null, bagId: null, startedAtEpochMs: 0, finishedAtEpochMs: 1,
      gramsUsed: 20, durationS: 210, outcome: 'completed', rating: null, symptoms: [], notes: null, syncState: 'local',
      totalTimeSource: 'manual',
      scale: { model: 'themis_mini', deviceName: 'BOOKOO_SC 1', firmware: null, coverage: 1, disconnects: 0, trace: [[0, 0]], pours: [], dripperRemovedAtS: 192, maxWaterG: 300, tare: 'bascula' },
    }
    const row = brewToRow(b, 1) as Record<string, unknown>
    for (const k of ['scale', 'trace', 'pours', 'dripper_removed_at_s', 'total_time_source', 'totalTimeSource']) expect(k in row).toBe(false)
  })
})

describe('/api/scale-trace', () => {
  it('sirve las mismas trazas que la báscula simulada', async () => {
    const { FAKE_TRACE_NAMES } = await import('@/lib/scale/fake')
    const src = readFileSync('src/app/api/scale-trace/[name]/route.ts', 'utf8')
    expect(src).toContain(`const NAMES = [${FAKE_TRACE_NAMES.map((n) => `'${n}'`).join(', ')}]`)
    for (const n of FAKE_TRACE_NAMES) expect(() => readFileSync(`tests/fixtures/scale/${n}.json`)).not.toThrow()
  })
})
