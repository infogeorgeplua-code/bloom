'use client'
/**
 * P-19 bloque B · servicio de la báscula (P-19 §3). Fuera de React: la conexión sobrevive a la navegación
 * (Setup → Hacer café → Brew Mode) y los 11 paquetes por segundo no pasan por el estado de React.
 * Une transporte + `connReducer` + `parsePacket` + un buffer de muestras, y ejecuta los efectos.
 * La báscula nunca bloquea un brew (D-51): si algo falla, el brew sigue por tiempo.
 */
import {
  ERROR_COPY, buildCommand, classifyError, commandSupport, connReducer, parseFirmware, parsePacket, slopeGps,
  type CommandId, type ConnError, type ConnEffect, type ConnEvent, type ConnState, type Sample, type ScaleModel,
} from './bookoo'
import type { BluetoothSupport, ScaleTransport } from './web-bluetooth'

/** Lo que se guarda de las lecturas: los últimos 10 s (P-19 §3). */
export const LIVE_BUFFER_MS = 10_000
export const TICK_MS = 1000
/** Spike (P-112, 15 dic): el autoapagado no tuvo efecto y la báscula ya viene en 30 min. Bloom no lo envía. */
export const NEVER_SENT: readonly CommandId[] = ['autoOff']

/** TODO(ds-pendiente): P-117 — DS §2.7 no tiene patrones para la báscula; estos son provisionales. */
export const SCALE_HAPTIC_PATTERN = { scaleLost: [200, 100, 200], scaleBack: [40] } as const

export interface ScaleSettings {
  model: ScaleModel | 'none'
  firmware: string | null
  haptics: boolean
}

export interface ScaleSnapshot {
  conn: ConnState
  /** Último error que se muestra (nunca "cancelado"). */
  error: ConnError | null
  errorText: string | null
  weightG: number | null
  /** g/s calculado por Bloom con su propio reloj; el caudal de la báscula no se usa (spike, P-113). */
  flowGps: number | null
  signKnown: boolean
  batteryPct: number | null
  /** Minutos de autoapagado que informa la báscula (bytes 15–16 / 10, P-112). */
  standbyMin: number | null
  deviceName: string | null
  /** Hay báscula elegida en esta sesión: "Reconectar" no abre el selector. */
  hasDevice: boolean
}

export interface ScaleServiceDeps {
  transport: ScaleTransport
  check: () => Promise<BluetoothSupport>
  onAvailabilityChange?: (cb: () => void) => () => void
  now?: () => number
  vibrate?: (pattern: readonly number[]) => void
  announce?: (text: string) => void
}

export interface ScaleService {
  start(): void
  stop(): void
  configure(settings: ScaleSettings): void
  /** Toque en "Conectar": abre el selector si no hay báscula elegida en esta sesión. Llamar dentro del toque. */
  connect(): void
  /** Toque en "Reconectar": sin selector si ya hay báscula elegida. */
  reconnect(): void
  disconnect(): void
  /** Envía un comando si el modelo y el firmware lo admiten (D-54). Devuelve false si no se envió. */
  send(cmd: CommandId, value?: number): Promise<boolean>
  samples(): readonly Sample[]
  /** Cada lectura de peso, cruda (sin tara de Bloom), con el reloj del teléfono (performance.now). */
  onSample(cb: (s: Sample) => void): () => void
  /** Configuración actual (Brew Mode la guarda con el brew). */
  getSettings(): ScaleSettings
  getSnapshot(): ScaleSnapshot
  subscribe(listener: () => void): () => void
}

const EMPTY_READING = { weightG: null, flowGps: null, signKnown: true, batteryPct: null, standbyMin: null } as const

export function createScaleService(deps: ScaleServiceDeps): ScaleService {
  const now = deps.now ?? (() => performance.now())
  const { transport } = deps
  let settings: ScaleSettings = { model: 'themis_mini', firmware: null, haptics: true }
  let started = false
  let tick: ReturnType<typeof setInterval> | null = null
  let connectTimer: ReturnType<typeof setTimeout> | null = null
  const cleanups: Array<() => void> = []
  const listeners = new Set<() => void>()
  const sampleListeners = new Set<(s: Sample) => void>()
  let buffer: Sample[] = []
  let snap: ScaleSnapshot = { conn: { s: 'desconectada' }, error: null, errorText: null, ...EMPTY_READING, deviceName: null, hasDevice: false }

  const publish = (patch: Partial<ScaleSnapshot>) => {
    snap = { ...snap, ...patch, deviceName: transport.deviceName, hasDevice: transport.hasDevice }
    listeners.forEach((l) => l())
  }

  const setError = (error: ConnError | null) => {
    const text = error ? ERROR_COPY[error] : null
    return { error: text ? error : null, errorText: text }
  }

  const run = (effects: ConnEffect[]) => {
    for (const ef of effects) {
      switch (ef.do) {
        case 'requestDevice':
          // Síncrono dentro del toque: Chrome exige el gesto para requestDevice()
          transport.pick().then(
            () => dispatch({ type: 'PICKED' }),
            (e: unknown) => dispatch({ type: 'PICK_FAILED', error: classifyError(e as { name?: string; message?: string }) }),
          )
          break
        case 'connect':
          if (connectTimer !== null) clearTimeout(connectTimer)
          connectTimer = setTimeout(() => {
            connectTimer = null
            transport.connect().then(
              () => dispatch({ type: 'CONNECTED', nowMs: now() }),
              (e: unknown) => dispatch({ type: 'CONNECT_FAILED', error: classifyError(e as { name?: string; message?: string }) }),
            )
          }, ef.delayMs)
          break
        case 'disconnect':
          if (connectTimer !== null) clearTimeout(connectTimer)
          connectTimer = null
          transport.disconnect()
          break
        case 'haptic':
          if (settings.haptics) deps.vibrate?.(SCALE_HAPTIC_PATTERN[ef.kind])
          break
        case 'announce':
          deps.announce?.(ef.text)
          break
      }
    }
  }

  function dispatch(ev: ConnEvent) {
    const prev = snap.conn
    const r = connReducer(prev, ev)
    const patch: Partial<ScaleSnapshot> = { conn: r.state }
    if (ev.type === 'PICK_FAILED' || ev.type === 'CONNECT_FAILED') Object.assign(patch, setError(ev.error))
    if (r.state.s === 'conectada' && prev.s !== 'conectada') Object.assign(patch, setError(null))
    if (r.state.s !== 'conectada') {
      if (prev.s === 'conectada') buffer = []
      Object.assign(patch, { weightG: null, flowGps: null })
    }
    if (ev.type === 'PACKET') snap = { ...snap, conn: r.state } // onBytes publica la lectura
    else if (r.state !== prev || 'error' in patch) publish(patch)
    run(r.effects)
  }

  const onBytes = (b: Uint8Array, tMs: number) => {
    const r = parsePacket(b)
    if (!r.ok || r.packet.kind !== 'weight') return
    const p = r.packet
    dispatch({ type: 'PACKET', nowMs: tMs, batteryPct: p.batteryPct })
    if (snap.conn.s !== 'conectada') return
    const sample = { tMs, g: p.signKnown ? p.grams : Math.abs(p.grams) }
    buffer.push(sample)
    sampleListeners.forEach((l) => l(sample))
    const from = tMs - LIVE_BUFFER_MS
    if (buffer[0].tMs < from) buffer = buffer.filter((s) => s.tMs >= from)
    publish({
      weightG: p.signKnown ? p.grams : Math.abs(p.grams),
      flowGps: slopeGps(buffer),
      signKnown: p.signKnown,
      batteryPct: p.batteryPct,
      standbyMin: p.standbyRaw / 10,
    })
  }

  const recheck = () => {
    void deps.check().then((c) => dispatch({ type: 'CHECK', supported: c.supported, secure: c.secure, available: c.available }))
  }

  const onVisibility = () => {
    if (typeof document === 'undefined' || document.visibilityState !== 'visible') return
    if (snap.conn.s === 'conectada') dispatch({ type: 'TICK', nowMs: now() })
    else if ((snap.conn.s === 'reconectando' || snap.conn.s === 'perdida') && transport.hasDevice) dispatch({ type: 'RECONNECT_NOW' })
  }

  return {
    start() {
      if (started) return
      started = true
      cleanups.push(transport.onBytes(onBytes))
      cleanups.push(transport.onDisconnect(() => dispatch({ type: 'GATT_DISCONNECTED' })))
      if (deps.onAvailabilityChange) cleanups.push(deps.onAvailabilityChange(recheck))
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisibility)
        cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility))
      }
      tick = setInterval(() => dispatch({ type: 'TICK', nowMs: now() }), TICK_MS)
      recheck()
    },
    stop() {
      if (!started) return
      started = false
      if (tick !== null) clearInterval(tick)
      tick = null
      if (connectTimer !== null) clearTimeout(connectTimer)
      connectTimer = null
      cleanups.splice(0).forEach((c) => c())
    },
    configure(next) {
      settings = next
    },
    connect() {
      if (snap.conn.s === 'perdida' && transport.hasDevice) dispatch({ type: 'RECONNECT_NOW' })
      else dispatch({ type: 'PICK' })
    },
    reconnect() {
      if (transport.hasDevice) dispatch({ type: 'RECONNECT_NOW' })
      else dispatch({ type: 'PICK' })
    },
    disconnect() {
      dispatch({ type: 'USER_DISCONNECT' })
      buffer = []
      publish({ ...EMPTY_READING })
    },
    async send(cmd, value) {
      if (settings.model === 'none' || snap.conn.s !== 'conectada' || NEVER_SENT.includes(cmd)) return false
      const fw = parseFirmware(settings.firmware)
      if (!commandSupport(settings.model, fw, cmd).ok) return false
      try {
        await transport.write(buildCommand(settings.model, fw, cmd, value))
        return true
      } catch {
        return false
      }
    },
    samples() {
      return buffer
    },
    onSample(cb) {
      sampleListeners.add(cb)
      return () => {
        sampleListeners.delete(cb)
      }
    },
    getSettings() {
      return settings
    },
    getSnapshot() {
      return snap
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
