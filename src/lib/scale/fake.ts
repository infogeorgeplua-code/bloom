'use client'
/**
 * P-19 bloque B · báscula simulada (P-19 §3.2). Misma interfaz que el transporte real.
 * Reproduce una traza del spike con sus tiempos, o un vertido sintético hecho con `encodeWeightPacket`.
 * Al terminar la traza repite el último paquete (~11 por segundo), como una báscula quieta.
 * En la app solo existe en desarrollo o con NEXT_PUBLIC_SCALE_FAKE=1 (pruebas): ver `fakeScaleEnabled()`.
 */
import { encodeWeightPacket, fromHex } from './bookoo'
import type { ScaleTrace } from './trace'
import type { ScaleTransport } from './web-bluetooth'

/** Intervalo mediano medido en el spike (P-111). */
export const FAKE_PERIOD_MS = 93

export interface FakeControls {
  /** El próximo `pick()` falla como si cerraras el selector (o con otro error). */
  failNextPick(name?: string, message?: string): void
  /** Los próximos `n` `connect()` fallan. */
  failConnects(n: number, name?: string, message?: string): void
  /** Simula que la báscula se apaga o se aleja: avisa la desconexión y deja de enviar. */
  drop(): void
  /** Conexión zombi: sigue "conectada" pero no envía nada. */
  stall(): void
  /** Comandos que recibió (bytes en hex). */
  readonly written: Uint8Array[]
}

export type FakeTransport = ScaleTransport & FakeControls

export interface FakeOptions {
  trace?: ScaleTrace
  /** La traza se carga al conectar (en la app viene de un import dinámico). */
  loadTrace?: () => Promise<ScaleTrace>

  /** Vertido sintético si no hay traza: sube de 0 a `toG` a `gps` g/s y se queda ahí. */
  synthetic?: { toG: number; gps: number; startAfterMs?: number }
  now?: () => number
}

const err = (name: string, message = '') => new DOMException(message, name)

function syntheticPackets(s: NonNullable<FakeOptions['synthetic']>): Array<[number, Uint8Array]> {
  const out: Array<[number, Uint8Array]> = []
  const start = s.startAfterMs ?? 1000
  const end = start + (s.toG / s.gps) * 1000
  for (let t = 0; t <= end + 2000; t += FAKE_PERIOD_MS) {
    const g = t < start ? 0 : Math.min(s.toG, ((t - start) / 1000) * s.gps)
    const flowing = t >= start && t <= end
    out.push([t, encodeWeightPacket({ scaleMs: 0, grams: Math.round(g * 10) / 10, flowGps: flowing ? s.gps : 0, batteryPct: 100, standbyRaw: 300 })])
  }
  return out
}

export function createFakeTransport(opts: FakeOptions = {}): FakeTransport {
  const now = opts.now ?? (() => performance.now())
  const fromTrace = (t: ScaleTrace): Array<[number, Uint8Array]> => t.packets.map(([ms, hex]) => [ms, fromHex(hex)])
  let packets: Array<[number, Uint8Array]> = opts.trace ? fromTrace(opts.trace) : syntheticPackets(opts.synthetic ?? { toG: 0, gps: 1 })
  let pendingLoad = opts.loadTrace
  const bytesCbs = new Set<(b: Uint8Array, t: number) => void>()
  const discCbs = new Set<() => void>()
  const written: Uint8Array[] = []
  let picked = false
  let connected = false
  let timer: ReturnType<typeof setTimeout> | null = null
  let index = 0
  let pickError: DOMException | null = null
  let connectFailures = 0
  let connectError: DOMException = err('NetworkError', 'Connection failed for unknown reason.')

  const stop = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }
  const emit = (b: Uint8Array) => {
    const t = now()
    bytesCbs.forEach((cb) => cb(b.slice(), t))
  }
  const schedule = () => {
    if (!connected || packets.length === 0) return
    if (index < packets.length) {
      const [t, b] = packets[index]
      const prev = index === 0 ? t : packets[index - 1][0]
      timer = setTimeout(() => {
        index++
        emit(b)
        schedule()
      }, Math.max(0, t - prev))
    } else {
      timer = setTimeout(() => {
        emit(packets[packets.length - 1][1])
        schedule()
      }, FAKE_PERIOD_MS)
    }
  }

  return {
    get deviceName() {
      return picked ? 'BOOKOO_SC simulada' : null
    },
    get hasDevice() {
      return picked
    },
    async pick() {
      if (pickError) {
        const e = pickError
        pickError = null
        throw e
      }
      picked = true
    },
    async connect() {
      if (!picked) throw err('NotFoundError', 'Sin dispositivo elegido')
      if (connectFailures > 0) {
        connectFailures--
        throw connectError
      }
      if (pendingLoad) {
        const load = pendingLoad
        pendingLoad = undefined
        packets = fromTrace(await load())
        index = 0
      }
      connected = true
      stop()
      schedule()
    },
    disconnect() {
      connected = false
      stop()
    },
    async write(bytes) {
      if (!connected) throw err('NetworkError', 'Sin conexión')
      written.push(Uint8Array.from(bytes))
    },
    onBytes(cb) {
      bytesCbs.add(cb)
      return () => {
        bytesCbs.delete(cb)
      }
    },
    onDisconnect(cb) {
      discCbs.add(cb)
      return () => {
        discCbs.delete(cb)
      }
    },
    failNextPick(name = 'NotFoundError', message = 'User cancelled the requestDevice() chooser.') {
      pickError = err(name, message)
    },
    failConnects(n, name = 'NetworkError', message = 'Connection failed for unknown reason.') {
      connectFailures = n
      connectError = err(name, message)
    },
    drop() {
      connected = false
      stop()
      discCbs.forEach((cb) => cb())
    },
    stall() {
      stop()
    },
    get written() {
      return written
    },
  }
}

/** La simulada solo existe en desarrollo o en el build de pruebas (NEXT_PUBLIC_SCALE_FAKE=1). Nunca en bloomcoffe.com. */
export function fakeScaleEnabled(): boolean {
  return process.env.NODE_ENV === 'development' || process.env.NEXT_PUBLIC_SCALE_FAKE === '1'
}

/** Trazas del spike disponibles para `?scale=fake&trace=<nombre>`. Se cargan solo al pedirlas. */
export const FAKE_TRACES = {
  'v60-kasuya-46': () => import('../../../tests/fixtures/scale/v60-kasuya-46.json'),
  'aeropress-presion': () => import('../../../tests/fixtures/scale/aeropress-presion.json'),
  tara: () => import('../../../tests/fixtures/scale/tara.json'),
  'signo-negativo': () => import('../../../tests/fixtures/scale/signo-negativo.json'),
  frecuencia: () => import('../../../tests/fixtures/scale/frecuencia.json'),
} as const

export type FakeTraceName = keyof typeof FAKE_TRACES
