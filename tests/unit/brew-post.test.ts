/**
 * P-16 · Pasos `post` (dilución final de las recetas de campeones AeroPress; choque K → P-61).
 * El último paso con tiempo dice "Listo" y detiene el reloj; los post avanzan con "Listo" y el
 * último dice "Terminar brew". Las recetas sin post no cambian (D-17).
 */
import { describe, expect, it } from 'vitest'
import {
  activeStepAt,
  currentElapsed,
  initialState,
  isLastStep,
  lastTimedIndex,
  msUntilChange,
  nominalEndS,
  postSteps,
  prepSteps,
  restore,
  toRecord,
  transition,
  type BrewContext,
  type BrewEffect,
  type BrewEvent,
  type BrewState,
} from '@/features/brew-mode/brew-machine'
import { timedView } from '@/features/brew-mode/step-view'
import { seedRecipe } from '@/lib/recipes'
import type { ActiveBrewRecord } from '@/lib/offline-db'

const st = seedRecipe('wac-2024-stanica@1')!
const vb = seedRecipe('wac-2019-van-bunnik@1')!
const ctx: BrewContext = { params: st.params, method: 'aeropress' }
const T = 1_700_000_000_000
const at = (s: number) => T + 3000 + s * 1000

function run(c: BrewContext, events: BrewEvent[], from: BrewState = initialState()) {
  let state = from
  const effects: BrewEffect[] = []
  for (const e of events) {
    const r = transition(state, e, c)
    state = r.state
    effects.push(...r.effects)
  }
  return { state, effects }
}
function toRunning(c: BrewContext, versionId: string) {
  const events: BrewEvent[] = [{ type: 'LOAD', versionId }, { type: 'START', nowEpochMs: T }]
  for (let i = 0; i < prepSteps(c.params).length; i++) events.push({ type: 'PREP_DONE', nowEpochMs: T })
  events.push({ type: 'TICK', nowEpochMs: T + 3000 })
  return run(c, events)
}

describe('pasos post (P-16)', () => {
  it('Stanica: 1 prep antes, 7 con tiempo y la dilución como post al final', () => {
    expect(prepSteps(st.params).map((s) => s.id)).toEqual(['st-prep'])
    expect(postSteps(st.params).map((s) => s.id)).toEqual(['st-dilute'])
    expect(st.params.steps[lastTimedIndex(st.params)]!.id).toBe('st-press')
    expect(nominalEndS(st.params)).toBe(135) // el fin del prensado, no el paso post
  })

  it('el anillo termina en el último paso con tiempo: nunca salta al post', () => {
    const last = activeStepAt(st.params, 10 * 60_000)
    expect(last.step.id).toBe('st-press')
    expect(isLastStep(st.params, last.index)).toBe(true)
    expect(msUntilChange(st.params, 100_000)).toBeNull()
    // "Después": la dilución
    expect(timedView(st.params, 100_000, 'aeropress')).toMatchObject({ isLast: true, after: postSteps(st.params)[0]!.name })
  })

  it('"Listo" en el último paso con tiempo detiene el reloj; los post avanzan y "Terminar brew" guarda ese tiempo', () => {
    let { state } = toRunning(ctx, st.id)
    // "Terminar brew" no aplica mientras siguen pasos post
    expect(transition(state, { type: 'FINISH', nowEpochMs: at(120), sessionId: 's' }, ctx).state.status).toBe('running')
    // antes del último paso, "Listo" no hace nada
    expect(transition(state, { type: 'TIMED_DONE', nowEpochMs: at(50) }, ctx).state.status).toBe('running')
    const r = transition(state, { type: 'TIMED_DONE', nowEpochMs: at(128) }, ctx)
    state = r.state
    expect(state).toMatchObject({ status: 'post', postIndex: 0, finishedElapsedMs: 128_000 })
    expect(r.effects).toContainEqual({ type: 'announce', text: postSteps(st.params)[0]!.name })
    // el reloj quedó fijo aunque pase el tiempo
    expect(currentElapsed(state, at(400))).toBe(128_000)
    // un solo post: POST_DONE no avanza más allá; FINISH termina con el tiempo fijado
    expect(transition(state, { type: 'POST_DONE' }, ctx).state.postIndex).toBe(0)
    const done = transition(state, { type: 'FINISH', nowEpochMs: at(200), sessionId: 's1' }, ctx)
    expect(done.state).toMatchObject({ status: 'finished', finishedElapsedMs: 128_000, sessionId: 's1' })
    const save = done.effects.find((e) => e.type === 'saveSession')
    expect(save && save.type === 'saveSession' && save.session.durationS).toBe(128)
  })

  it('"Siguiente paso" en pausa sobre el último paso con tiempo pasa a los post con el tiempo de la pausa', () => {
    let { state } = toRunning(ctx, st.id)
    state = transition(state, { type: 'PAUSE', nowEpochMs: at(110) }, ctx).state
    state = transition(state, { type: 'NEXT_STEP', nowEpochMs: at(300), sessionId: 's' }, ctx).state
    expect(state).toMatchObject({ status: 'post', finishedElapsedMs: 110_000, pausedAtEpochMs: null })
  })

  it('se persiste y se retoma en el mismo paso post, con el tiempo fijado', () => {
    let { state } = toRunning(ctx, st.id)
    state = transition(state, { type: 'TIMED_DONE', nowEpochMs: at(130) }, ctx).state
    const rec = toRecord(state, at(140))!
    expect(rec).toMatchObject({ status: 'post', postIndex: 0, finishedElapsedMs: 130_000 })
    const r = restore(rec as ActiveBrewRecord, st.params, at(200))
    expect(r.kind).toBe('offer')
    if (r.kind === 'offer') {
      expect(r.resumeAtElapsedMs).toBe(130_000)
      expect(r.state).toMatchObject({ status: 'post', postIndex: 0, finishedElapsedMs: 130_000 })
    }
    // después de 30 min sin tocarlo, se descarta como un prep
    expect(restore(rec as ActiveBrewRecord, st.params, at(140) + 31 * 60_000).kind).toBe('discard')
  })

  it('van Bunnik: el prensado con endS null funciona como en P-15 y luego viene la dilución', () => {
    const c: BrewContext = { params: vb.params, method: 'aeropress' }
    const last = vb.params.steps[lastTimedIndex(vb.params)]!
    expect(last).toMatchObject({ id: 'vb-press', endS: null })
    let { state } = toRunning(c, vb.id)
    state = transition(state, { type: 'TICK', nowEpochMs: at(90) }, c).state
    expect(activeStepAt(vb.params, 90_000).step.id).toBe('vb-press')
    state = transition(state, { type: 'TIMED_DONE', nowEpochMs: at(90) }, c).state
    expect(state).toMatchObject({ status: 'post', finishedElapsedMs: 90_000 })
  })

  it('una receta sin post queda igual: "Terminar brew" en el último paso, TIMED_DONE no aplica', () => {
    const simpo = seedRecipe('simpo-brew@1')!
    const c: BrewContext = { params: simpo.params, method: 'v60' }
    expect(postSteps(simpo.params)).toEqual([])
    const { state } = toRunning(c, simpo.id)
    expect(transition(state, { type: 'TIMED_DONE', nowEpochMs: at(110) }, c).state.status).toBe('running')
    expect(transition(state, { type: 'FINISH', nowEpochMs: at(110), sessionId: 's' }, c).state.status).toBe('finished')
  })
})
