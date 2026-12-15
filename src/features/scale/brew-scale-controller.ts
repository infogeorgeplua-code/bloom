/**
 * P-19 bloque C · la báscula durante un brew. Fuera de React: recibe ~11 lecturas por segundo,
 * aplica la tara automática, guarda la traza en tiempo del brew, cierra cada vertido, detecta el retiro
 * del gotero y vibra una vez en "Para". La báscula nunca bloquea el brew (D-51): si no hay lecturas,
 * Brew Mode sigue por tiempo.
 */
import { activeStepAt, lastTimedIndex, type BrewStatus } from '@/features/brew-mode/brew-machine'
import { detectDripperRemoval, downsample, slopeGps, type Sample } from '@/lib/scale/bookoo'
import type { ScaleService } from '@/lib/scale/scale-service'
import type { BrewScaleRecord } from '@/lib/offline-db'
import type { Method, RecipeParams } from '@/lib/schemas/recipe-seed'
import {
  applyTare, closePour, coverage, maxWater, pourTargetFor, scaleRingView, startTare, targetOptsFor,
  type PourLog, type TareState,
} from './brew-scale'

/** TODO(ds-pendiente): P-117 — patrón corto de "Para" (E-19); DS §2.7 no lo tiene. */
export const PARA_HAPTIC = [60] as const
export const KEEP_AWAKE_EVERY_MS = 60_000
/** Una lectura vieja no guía: más de 1,5 s sin paquetes y el anillo vuelve al tiempo. */
export const LIVE_STALE_MS = 1500
const DRIP_METHODS: Method[] = ['v60', 'switch']

export interface BrewScaleLive {
  weightG: number | null
  flowGps: number | null
  /** performance.now() de la última lectura */
  atMs: number | null
}

export interface BrewScaleDeps {
  service: ScaleService
  now?: () => number
  vibrate?: (pattern: readonly number[]) => void
  announce?: (text: string) => void
  haptics?: () => boolean
  setInterval?: (fn: () => void, ms: number) => unknown
  clearInterval?: (id: unknown) => void
}

export interface BrewScaleController {
  begin(ctx: { method: Method; params: RecipeParams }): void
  /** Convierte el reloj del teléfono (performance.now) en ms del brew; null antes de t0. */
  setElapsedFn(fn: (perfMs: number) => number | null): void
  onStatus(prev: BrewStatus, next: BrewStatus): void
  /** Al pasar al paso siguiente: cierra el vertido anterior con el peso de ese instante. */
  onStepChange(prevIndex: number): void
  live(): BrewScaleLive
  /** Lo que se guarda con el brew; null si no hubo báscula. */
  record(durationMs: number): BrewScaleRecord | null
  dispose(): void
}

export function createBrewScaleController(deps: BrewScaleDeps): BrewScaleController {
  const now = deps.now ?? (() => performance.now())
  const every = deps.setInterval ?? ((fn: () => void, ms: number) => setInterval(fn, ms))
  const stopEvery = deps.clearInterval ?? ((id: unknown) => clearInterval(id as ReturnType<typeof setInterval>))
  const { service } = deps

  let ctx: { method: Method; params: RecipeParams } | null = null
  let elapsedAt: (perfMs: number) => number | null = () => null
  let tare: TareState | null = null
  let brewSamples: Sample[] = [] // tiempo del brew (ms desde t0), peso con tara
  let liveSamples: Sample[] = [] // reloj del teléfono, peso con tara (para el caudal)
  let live: BrewScaleLive = { weightG: null, flowGps: null, atMs: null }
  let pours: PourLog[] = []
  let paraStepIds = new Set<string>()
  let dripperAtMs: number | null = null
  let lastDripCheck = 0
  let disconnects = 0
  let wasConnected = service.getSnapshot().conn.s === 'conectada'
  let keepAwake: unknown = null
  let running = false

  const resetBrew = () => {
    tare = null
    brewSamples = []
    liveSamples = []
    live = { weightG: null, flowGps: null, atMs: null }
    pours = []
    paraStepIds = new Set()
    dripperAtMs = null
    lastDripCheck = 0
    disconnects = 0
  }

  const stopKeepAwake = () => {
    if (keepAwake !== null) stopEvery(keepAwake)
    keepAwake = null
  }

  const onSample = (s: Sample) => {
    const r = applyTare(tare, s.tMs, s.g)
    tare = r.tare
    const g = r.g
    liveSamples.push({ tMs: s.tMs, g })
    if (liveSamples.length > 40) liveSamples = liveSamples.slice(-30)
    live = { weightG: g, flowGps: slopeGps(liveSamples), atMs: s.tMs }
    if (!ctx || !running) return
    const elapsed = elapsedAt(s.tMs)
    if (elapsed === null) return
    brewSamples.push({ tMs: elapsed, g })
    const { params, method } = ctx
    const a = activeStepAt(params, elapsed)
    // "Para": vibra una sola vez por vertido (E-19)
    const target = pourTargetFor(params, a.index, method)
    if (target && !paraStepIds.has(a.step.id) && live.flowGps !== null) {
      const v = scaleRingView(g, live.flowGps, target, targetOptsFor(method), 0)
      if (v.kind === 'para') {
        paraStepIds.add(a.step.id)
        if (deps.haptics?.() ?? true) deps.vibrate?.(PARA_HAPTIC)
      }
    }
    // Retiro del gotero (D-55): desde el último paso con tiempo, una vez por segundo
    if (dripperAtMs === null && DRIP_METHODS.includes(method) && elapsed - lastDripCheck >= 1000) {
      lastDripCheck = elapsed
      const last = params.steps[lastTimedIndex(params)]
      const afterMs = (last?.startS ?? 0) * 1000
      if (elapsed >= afterMs) {
        const at = detectDripperRemoval(brewSamples, { afterMs })
        if (at !== null) {
          dripperAtMs = at
          deps.announce?.('Retiraste el gotero')
        }
      }
    }
  }

  const unSample = service.onSample(onSample)
  const unConn = service.subscribe(() => {
    const connected = service.getSnapshot().conn.s === 'conectada'
    if (wasConnected && !connected && running) disconnects++
    if (!connected) live = { weightG: null, flowGps: null, atMs: null }
    wasConnected = connected
  })

  return {
    begin(next) {
      ctx = next
      running = false
      stopKeepAwake()
      resetBrew()
    },
    setElapsedFn(fn) {
      elapsedAt = fn
    },
    onStatus(prev, next) {
      if (prev === next) return
      // Listo en el último paso de preparación: tara, así la cuenta 3-2-1 ya muestra 0
      if (prev === 'prep' && next === 'countdown') void service.send('tare')
      // Empieza el tiempo: tara + timer de la báscula, sincronizados con Bloom
      if (prev === 'countdown' && next === 'running') {
        const raw = service.samples().at(-1)
        tare = raw ? startTare(now(), raw.g) : null
        brewSamples = []
        liveSamples = []
        void service.send('tareAndStart')
      }
      running = next === 'running' || next === 'paused' || next === 'post'
      if (running && keepAwake === null) {
        // §4.3: solo si el firmware declarado lo admite; send() devuelve false si no
        const ping = () => {
          void service.send('keepAwake').then((ok) => {
            if (!ok) stopKeepAwake()
          })
        }
        ping()
        keepAwake = every(ping, KEEP_AWAKE_EVERY_MS)
      }
      if (!running) stopKeepAwake()
    },
    onStepChange(prevIndex) {
      if (!ctx || live.weightG === null) return
      const target = pourTargetFor(ctx.params, prevIndex, ctx.method)
      if (!target) return
      const stepId = ctx.params.steps[prevIndex].id
      if (pours.some((p) => p.stepId === stepId)) return
      pours.push(closePour(stepId, target, live.weightG, targetOptsFor(ctx.method)))
    },
    live() {
      if (live.atMs !== null && now() - live.atMs > LIVE_STALE_MS) return { weightG: null, flowGps: null, atMs: live.atMs }
      return live
    },
    record(durationMs) {
      const settings = service.getSettings()
      if (settings.model === 'none' || brewSamples.length === 0) return null
      // El último vertido se cierra con el peso final si el brew terminó en él (Switch de un solo paso)
      if (ctx) {
        const last = brewSamples[brewSamples.length - 1]
        const a = activeStepAt(ctx.params, last.tMs)
        const target = pourTargetFor(ctx.params, a.index, ctx.method)
        if (target && !pours.some((p) => p.stepId === a.step.id)) pours.push(closePour(a.step.id, target, last.g, targetOptsFor(ctx.method)))
      }
      return {
        model: settings.model,
        deviceName: service.getSnapshot().deviceName,
        firmware: settings.firmware,
        coverage: coverage(brewSamples, durationMs),
        disconnects,
        // downsample() cuenta desde la primera lectura; la traza se guarda en ms desde t0
        trace: downsample(brewSamples).map(([t, g]) => [t + Math.round(brewSamples[0].tMs), g] as [number, number]),
        pours: [...pours],
        dripperRemovedAtS: dripperAtMs === null ? null : Math.round(dripperAtMs / 1000),
        maxWaterG: maxWater(brewSamples, dripperAtMs),
        tare: tare === null ? null : tare.mode === 'bascula' ? 'bascula' : 'software',
      }
    },
    dispose() {
      stopKeepAwake()
      unSample()
      unConn()
    },
  }
}
