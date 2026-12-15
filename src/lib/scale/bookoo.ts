/**
 * P-19 · Bookoo Themis Mini × Bloom — lógica pura de la báscula (sin Web Bluetooth, sin React, sin Dexie).
 *
 * Fuente primaria del protocolo: github.com/BooKooCode/OpenSource (MIT)
 *   · bookoo_mini_scale/protocols.md  (actualizado 17-nov-2026)  ← modelo por defecto
 *   · bookoo_ultra_scale/protocols.md (actualizado 17-nov-2026)  ← segundo perfil
 *
 * Qué es dato del fabricante (✓) y qué es hipótesis de Bloom (INF):
 *   ✓ UUIDs, formato de comando, checksum XOR, layout del paquete 0x0B, códigos y firmware de cada comando.
 *   INF Valores del byte de signo (el doc no los lista) → SIGN_MAP, se confirma en el spike (P-110).
 *   INF Semántica de "standby" (bytes 15–16): ¿duración configurada o cuenta regresiva? → spike (P-112).
 *   INF Umbrales de UX (tolerancia, anticipación, caída al retirar el gotero) → se calibran con trazas (P-113).
 *
 * Copia este archivo a src/lib/scale/bookoo.ts y ajusta solo los imports. Fuente de verdad: check.P-19.ts.
 */

// ───────────────────────────── Identificadores (✓) ─────────────────────────────

const uuid16 = (n: number) => `0000${n.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`

export const BOOKOO = {
  service: 0x0ffe,
  weightChar: 0xff11, // notify · paquetes de peso
  commandChar: 0xff12, // write · comandos (la comunidad reporta que también notifica eventos 0x0D: ver parsePacket)
  serviceUuid: uuid16(0x0ffe),
  weightCharUuid: uuid16(0xff11),
  commandCharUuid: uuid16(0xff12),
  product: 0x03,
  typeCommand: 0x0a,
  typeWeight: 0x0b,
  typeAutoEvent: 0x0d, // Ultra ✓ (doc) · Mini: observado por pybookoo, no documentado
  typePowder: 0x0f, // solo Ultra
  packetLength: 20,
  commandLength: 6,
} as const

export type ScaleModel = 'themis_mini' | 'themis_ultra'
export const MODEL_LABEL: Record<ScaleModel, string> = { themis_mini: 'Bookoo Themis Mini', themis_ultra: 'Bookoo Themis Ultra' }

// ───────────────────────────── Checksum (✓) ─────────────────────────────

/** XOR de bytes[0 .. end-1]. El último byte de cada paquete/comando debe ser igual a esto. */
export function xorChecksum(bytes: ArrayLike<number>, end = bytes.length): number {
  let x = 0
  for (let i = 0; i < end; i++) x ^= bytes[i] & 0xff
  return x
}

export const toHex = (b: ArrayLike<number>) => Array.from(b, (x) => (x & 0xff).toString(16).padStart(2, '0')).join(' ')
export function fromHex(s: string): Uint8Array {
  const parts = s.trim().split(/[\s:,-]+/).filter(Boolean)
  return Uint8Array.from(parts.map((p) => parseInt(p, 16)))
}

// ───────────────────────────── Firmware ─────────────────────────────

/** Mini: "V1.4.3", "1.4.3" · beta "V1.5.0.0806" (4 componentes) · Ultra: "4.0.3". */
export interface Firmware { major: number; minor: number; patch: number; beta: boolean; raw: string }

export function parseFirmware(s: string | null | undefined): Firmware | null {
  if (!s) return null
  const m = s.trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?$/i)
  if (!m) return null
  return { major: +m[1], minor: +m[2], patch: +m[3], beta: m[4] !== undefined, raw: s.trim() }
}

export function fwCompare(a: Firmware, b: [number, number, number]): number {
  return a.major - b[0] || a.minor - b[1] || a.patch - b[2]
}
const gte = (fw: Firmware, v: [number, number, number]) => fwCompare(fw, v) >= 0
const eqv = (fw: Firmware, v: [number, number, number]) => fwCompare(fw, v) === 0

// ───────────────────────────── Comandos (✓) ─────────────────────────────

export type CommandId =
  | 'tare' | 'tareAndStart' | 'startTimer' | 'stopTimer' | 'resetTimer'
  | 'beep' | 'autoOff' | 'flowSmoothing' | 'keepAwake' | 'shutdown'

export type Support =
  | { ok: true; code: number; valueSlot: 2 | 3 | null; range: [number, number] | null; note?: string }
  | { ok: false; reason: string }

const yes = (code: number, valueSlot: 2 | 3 | null = null, range: [number, number] | null = null, note?: string): Support =>
  ({ ok: true, code, valueSlot, range, note })
const no = (reason: string): Support => ({ ok: false, reason })

/**
 * Qué byte usar para cada comando según modelo y firmware.
 * Regla de Bloom (D-54): si el firmware es desconocido, solo se envían comandos que existen en TODAS las versiones.
 */
export function commandSupport(model: ScaleModel, fw: Firmware | null, cmd: CommandId): Support {
  if (model === 'themis_mini') {
    switch (cmd) {
      case 'tare': return yes(0x01, null, null, 'V1.0.0–1.0.1: solo modo peso o tiempo. Se ignora en auto running/done y calibración.')
      case 'tareAndStart': return yes(0x07, null, null, 'Modo peso: solo tara. Modo tiempo: tara + reinicia + arranca.')
      case 'startTimer': return yes(0x04, null, null, 'Solo modo tiempo con el timer en cero.')
      case 'stopTimer': return yes(0x05, null, null, 'Solo modo tiempo, corriendo.')
      case 'resetTimer': return yes(0x06, null, null, 'Solo modo tiempo, detenido.')
      case 'beep': return yes(0x02, 2, [0, 5])
      case 'autoOff': return yes(0x03, 2, [5, 30])
      case 'flowSmoothing': return yes(0x08, 2, [0, 1])
      case 'keepAwake':
        if (!fw) return no('Firmware desconocido: no se envía (el código cambia entre versiones).')
        if (fw.beta) return no('No existe en firmware beta.')
        if (gte(fw, [1, 4, 3])) return yes(0x25)
        if (eqv(fw, [1, 4, 2])) return yes(0x12)
        return no('No existe antes de V1.4.2.')
      case 'shutdown':
        if (!fw) return no('Firmware desconocido: no se envía (el código cambia entre versiones).')
        if (fw.beta) return no('No existe en firmware beta.')
        if (gte(fw, [1, 4, 3])) return yes(0x15)
        if (eqv(fw, [1, 4, 2])) return yes(0x11)
        return no('No existe antes de V1.4.2.')
    }
  }
  // Themis Ultra
  switch (cmd) {
    case 'tare': return yes(0x01, null, null, 'Bloqueada en auto running/done y mientras carga.')
    case 'tareAndStart': return yes(0x07)
    case 'startTimer': return yes(0x04, null, null, 'Solo modo tiempo o ratio.')
    case 'stopTimer': return yes(0x05, null, null, 'Solo modo tiempo o ratio.')
    case 'resetTimer': return yes(0x06, null, null, 'Solo modo tiempo o ratio.')
    case 'beep': return yes(0x02, 3, [0, 3])
    case 'autoOff': return yes(0x03, 3, [5, 30])
    case 'flowSmoothing': return yes(0x08, 2, [0, 1])
    case 'keepAwake':
      if (!fw) return no('Firmware desconocido: no se envía.')
      return gte(fw, [4, 0, 1]) ? yes(0x25) : no('Requiere firmware 4.0.1 o superior.')
    case 'shutdown':
      if (!fw) return no('Firmware desconocido: no se envía.')
      return gte(fw, [4, 0, 0]) ? yes(0x15) : no('Requiere firmware 4.0.0 o superior.')
  }
}

/** 6 bytes: 03 0A CMD D2 D3 XOR. Lanza error si el comando no existe para ese firmware o el valor está fuera de rango. */
export function buildCommand(model: ScaleModel, fw: Firmware | null, cmd: CommandId, value?: number): Uint8Array {
  const s = commandSupport(model, fw, cmd)
  if (!s.ok) throw new Error(`${cmd}: ${s.reason}`)
  const out = new Uint8Array([BOOKOO.product, BOOKOO.typeCommand, s.code, 0x00, 0x00, 0x00])
  if (s.valueSlot !== null) {
    if (value === undefined || !Number.isInteger(value) || value < s.range![0] || value > s.range![1])
      throw new Error(`${cmd}: valor ${value} fuera de rango ${s.range![0]}–${s.range![1]}`)
    out[s.valueSlot + 1] = value // DATA2 = byte 4 (índice 3) · DATA3 = byte 5 (índice 4)
  } else if (value !== undefined) throw new Error(`${cmd}: no recibe valor`)
  out[5] = xorChecksum(out, 5)
  return out
}

// ───────────────────────────── Paquetes entrantes ─────────────────────────────

/** INF (P-110): el doc dice "+/- flag" sin valores. Se confirma en el spike poniendo peso negativo (tara y luego retirar algo). */
export const SIGN_MAP: Readonly<Record<number, 1 | -1>> = { 0x2b: 1, 0x2d: -1 }

export interface WeightPacket {
  kind: 'weight'
  scaleMs: number // timestamp del timer de la báscula (ms). No es el reloj de Bloom.
  unit: 'g' | 'oz' | 'desconocida'
  grams: number // con signo si el signo es conocido; si no, magnitud
  flowGps: number // g/s según la báscula
  signKnown: boolean
  batteryPct: number
  standbyRaw: number // bytes 15–16 tal cual (doc: "minutos × 10"); semántica en P-112
  beep: number
  smoothing: boolean
  rawSign: number
}
export interface OtherPacket { kind: 'other'; type: number; bytes: Uint8Array }
export type ParseResult =
  | { ok: true; packet: WeightPacket | OtherPacket }
  | { ok: false; reason: 'longitud' | 'cabecera' | 'checksum' }

const u24 = (b: Uint8Array, i: number) => (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]
const u16 = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1]

export function parsePacket(input: Uint8Array | DataView): ParseResult {
  const b = input instanceof DataView ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength) : input
  if (b.length < 3) return { ok: false, reason: 'longitud' }
  if (b[0] !== BOOKOO.product) return { ok: false, reason: 'cabecera' }
  if (xorChecksum(b, b.length - 1) !== b[b.length - 1]) return { ok: false, reason: 'checksum' }
  if (b[1] !== BOOKOO.typeWeight) return { ok: true, packet: { kind: 'other', type: b[1], bytes: b.slice() } }
  if (b.length !== BOOKOO.packetLength) return { ok: false, reason: 'longitud' }
  const ws = SIGN_MAP[b[6]]
  const fs = SIGN_MAP[b[10]]
  const mag = u24(b, 7) / 100
  return {
    ok: true,
    packet: {
      kind: 'weight',
      scaleMs: u24(b, 2),
      unit: b[5] === 0x01 ? 'g' : b[5] === 0x02 ? 'oz' : 'desconocida',
      grams: ws === undefined ? mag : ws * mag,
      flowGps: (fs ?? 1) * (u16(b, 11) / 100),
      signKnown: ws !== undefined,
      batteryPct: b[13],
      standbyRaw: u16(b, 14),
      beep: b[16],
      smoothing: b[17] === 0x01,
      rawSign: b[6],
    },
  }
}

/** Solo para tests y para el modo "báscula simulada": arma un paquete 0x0B válido. */
export function encodeWeightPacket(p: { scaleMs?: number; grams: number; flowGps?: number; batteryPct?: number; standbyRaw?: number; signBytes?: [number, number] }): Uint8Array {
  const b = new Uint8Array(20)
  const g = Math.round(Math.abs(p.grams) * 100)
  const f = Math.round(Math.abs(p.flowGps ?? 0) * 100)
  const ms = p.scaleMs ?? 0
  const [pos, neg] = p.signBytes ?? [0x2b, 0x2d]
  b[0] = 0x03; b[1] = 0x0b
  b[2] = (ms >> 16) & 0xff; b[3] = (ms >> 8) & 0xff; b[4] = ms & 0xff
  b[5] = 0x01
  b[6] = p.grams < 0 ? neg : pos
  b[7] = (g >> 16) & 0xff; b[8] = (g >> 8) & 0xff; b[9] = g & 0xff
  b[10] = (p.flowGps ?? 0) < 0 ? neg : pos
  b[11] = (f >> 8) & 0xff; b[12] = f & 0xff
  b[13] = p.batteryPct ?? 80
  const sb = p.standbyRaw ?? 50
  b[14] = (sb >> 8) & 0xff; b[15] = sb & 0xff
  b[16] = 0x02; b[17] = 0x01; b[18] = 0x00
  b[19] = xorChecksum(b, 19)
  return b
}

// ───────────────────────────── Muestras y señales ─────────────────────────────

/** tMs = performance.now() del teléfono al recibir el paquete. El reloj de Bloom manda, no el de la báscula (D-52). */
export interface Sample { tMs: number; g: number; flow?: number }

export function window_(samples: readonly Sample[], ms: number, nowMs = samples.at(-1)?.tMs ?? 0): Sample[] {
  return samples.filter((s) => s.tMs >= nowMs - ms && s.tMs <= nowMs)
}

/** Frecuencia observada (Hz) con la mediana de los intervalos: robusta a huecos. */
export function observedHz(samples: readonly Sample[]): number | null {
  if (samples.length < 3) return null
  const d = samples.slice(1).map((s, i) => s.tMs - samples[i].tMs).filter((x) => x > 0).sort((a, b) => a - b)
  if (!d.length) return null
  const med = d[Math.floor(d.length / 2)]
  return Math.round((1000 / med) * 10) / 10
}

/** Pendiente por mínimos cuadrados en la ventana (g/s). Respaldo si la báscula no reporta caudal. */
export function slopeGps(samples: readonly Sample[], windowMs = 1000): number | null {
  const w = window_(samples, windowMs)
  if (w.length < 3) return null
  const t0 = w[0].tMs
  const xs = w.map((s) => (s.tMs - t0) / 1000), ys = w.map((s) => s.g)
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length
  let num = 0, den = 0
  for (let i = 0; i < xs.length; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2 }
  return den === 0 ? null : num / den
}

/** Caudal a usar: el de la báscula si llega; si no, la pendiente. */
export function flowOf(samples: readonly Sample[]): number {
  const last = samples.at(-1)
  if (last?.flow !== undefined) return last.flow
  return slopeGps(samples) ?? 0
}

export function isStable(samples: readonly Sample[], windowMs = 800, tolG = 0.3): boolean {
  const w = window_(samples, windowMs)
  if (w.length < 3) return false
  const gs = w.map((s) => s.g)
  return Math.max(...gs) - Math.min(...gs) <= tolG
}

// ───────────────────────────── Umbrales de UX (INF, P-113) ─────────────────────────────

export type ScaleUse = 'pour_over' | 'espresso' | 'immersion'
export interface TargetOpts { tolG: number; leadS: number; minFlowGps: number }

/** Punto de partida. Se calibran con las trazas reales de George; no son datos de café, son parámetros de interfaz. */
export const TARGET_DEFAULTS: Record<ScaleUse, TargetOpts> = {
  pour_over: { tolG: 2, leadS: 0.8, minFlowGps: 0.5 },
  espresso: { tolG: 0.5, leadS: 1.5, minFlowGps: 0.2 },
  immersion: { tolG: 3, leadS: 0.8, minFlowGps: 0.5 },
}

/** Pasos donde el peso NO significa agua vertida (D-56). AeroPress: presionar suma la fuerza de tu mano. */
export const WEIGHT_IGNORED_STEP_TYPES = ['press', 'stir'] as const

// ───────────────────────────── Meta de un vertido ─────────────────────────────

export interface PourTarget { targetG: number; prevTargetG: number; windowS: number | null }
export type PourKind = 'pendiente' | 'vertiendo' | 'para_ya' | 'en_meta' | 'pasado'
export interface PourStatus { kind: PourKind; progress: number; remainingG: number; overG: number; predictedG: number }

/**
 * Estado del vertido en curso. Metas ACUMULADAS (como en el seed: 45 → 140 → 240).
 * "para_ya" se adelanta al peso con el caudal: lo que sigue cayendo mientras reaccionas y cortas el chorro.
 */
export function pourStatus(weightG: number, flowGps: number, t: PourTarget, o: TargetOpts): PourStatus {
  const span = Math.max(t.targetG - t.prevTargetG, 0.001)
  const progress = Math.min(Math.max((weightG - t.prevTargetG) / span, 0), 1)
  const predictedG = weightG + Math.max(flowGps, 0) * o.leadS
  const remainingG = Math.max(t.targetG - weightG, 0)
  const overG = Math.max(weightG - t.targetG, 0)
  let kind: PourKind
  if (weightG > t.targetG + o.tolG) kind = 'pasado'
  else if (weightG >= t.targetG - o.tolG) kind = 'en_meta'
  else if (flowGps >= o.minFlowGps && predictedG >= t.targetG - o.tolG) kind = 'para_ya'
  else if (weightG <= t.prevTargetG + 1) kind = 'pendiente'
  else kind = 'vertiendo'
  return { kind, progress, remainingG: r1(remainingG), overG: r1(overG), predictedG: r1(predictedG) }
}

/**
 * Ritmo: el caudal esperado sale de la receta (gramos del vertido ÷ ventana del paso), no de un número inventado.
 * Solo avisa "rápido" (D-57): avisar "lento" a mitad de un vertido distrae más de lo que ayuda.
 */
export function pourPace(flowGps: number, t: PourTarget, progress: number, factor = 1.5): 'rapido' | null {
  if (t.windowS === null || t.windowS <= 0 || progress >= 0.9) return null
  const expected = (t.targetG - t.prevTargetG) / t.windowS
  return flowGps > expected * factor ? 'rapido' : null
}

/** Precisión del vertido al cerrar el paso. */
export function pourAccuracy(targetG: number, finalG: number, tolG: number): { deltaG: number; withinTol: boolean } {
  const deltaG = r1(finalG - targetG)
  return { deltaG, withinTol: Math.abs(deltaG) <= tolG }
}

// ───────────────────────────── Eventos detectados ─────────────────────────────

/** Tara confirmada: tras enviar 07/01, el peso vuelve a |g| ≤ tol y se queda quieto. */
export function tareSettled(samples: readonly Sample[], sinceMs: number, tolG = 0.5): boolean {
  const after = samples.filter((s) => s.tMs >= sinceMs)
  if (after.length < 3) return false
  return Math.abs(after.at(-1)!.g) <= tolG && isStable(after, 600, 0.3)
}

/** Primer vertido (opción "Empezar al verter", E-18): sube ≥ minRiseG sobre la base y sigue subiendo. */
export function detectPourStart(samples: readonly Sample[], baseG = 0, minRiseG = 2): number | null {
  for (let i = 1; i < samples.length; i++) {
    if (samples[i].g - baseG >= minRiseG && samples[i].g > samples[i - 1].g) return samples[i].tMs
  }
  return null
}

/**
 * Fin del drenaje (D-55). Con gotero y jarra sobre la báscula el peso NO cambia al drenar:
 * el agua solo pasa de arriba a abajo. Lo que sí se ve es cuando retiras el gotero: una caída grande y rápida.
 * Devuelve el instante en que empezó la caída, o null.
 */
export function detectDripperRemoval(samples: readonly Sample[], opts: { afterMs: number; minDropG?: number; maxDropMs?: number } ): number | null {
  const minDrop = opts.minDropG ?? 40
  const maxMs = opts.maxDropMs ?? 1500
  const s = samples.filter((x) => x.tMs >= opts.afterMs)
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length && s[j].tMs - s[i].tMs <= maxMs; j++) {
      if (s[i].g - s[j].g >= minDrop) {
        // Confirmación: durante 1 s después de la caída el peso se queda abajo y quieto.
        // Evita confundir un golpe o un apoyo de la mano con el retiro.
        const tail = s.filter((x) => x.tMs >= s[j].tMs && x.tMs <= s[j].tMs + 1000)
        if (tail.length < 3 || tail.at(-1)!.tMs - s[j].tMs < 900) continue
        const gs = tail.map((x) => x.g)
        if (Math.max(...gs) > s[i].g - minDrop * 0.8 || Math.max(...gs) - Math.min(...gs) > 2) continue
        let k = i // inicio real de la caída: última muestra que aún está en el nivel de antes
        while (k + 1 < j && s[k + 1].g >= s[i].g - 1) k++
        return s[k].tMs
      }
    }
  }
  return null
}

/** Para guardar en BrewSession sin inflar IndexedDB: una muestra cada 1000/hz ms (la última siempre entra). */
export function downsample(samples: readonly Sample[], hz = 5): Array<[number, number]> {
  if (!samples.length) return []
  const step = 1000 / hz
  const t0 = samples[0].tMs
  const out: Array<[number, number]> = []
  let next = t0
  for (const s of samples) if (s.tMs >= next) { out.push([Math.round(s.tMs - t0), r1(s.g)]); next = s.tMs + step }
  const last = samples.at(-1)!
  if (out.at(-1)![0] !== Math.round(last.tMs - t0)) out.push([Math.round(last.tMs - t0), r1(last.g)])
  return out
}

// ───────────────────────────── Conexión: máquina de estados ─────────────────────────────

export type ConnState =
  | { s: 'sin_soporte'; why: 'navegador' | 'https' }
  | { s: 'bluetooth_apagado' }
  | { s: 'desconectada' }
  | { s: 'eligiendo' }
  | { s: 'conectando'; attempt: number }
  | { s: 'conectada'; lastPacketMs: number; batteryPct: number | null }
  | { s: 'reconectando'; attempt: number }
  | { s: 'perdida'; error: ConnError | null }

export type ConnEvent =
  | { type: 'CHECK'; supported: boolean; secure: boolean; available: boolean }
  | { type: 'PICK' } // toque del usuario → requestDevice (requiere gesto)
  | { type: 'PICKED' }
  | { type: 'PICK_FAILED'; error: ConnError }
  | { type: 'CONNECTED'; nowMs: number }
  | { type: 'CONNECT_FAILED'; error: ConnError }
  | { type: 'GATT_DISCONNECTED' }
  | { type: 'PACKET'; nowMs: number; batteryPct: number }
  | { type: 'TICK'; nowMs: number }
  | { type: 'RECONNECT_NOW' } // toque en "Reconectar" o vuelta a primer plano
  | { type: 'USER_DISCONNECT' }

export type ConnEffect =
  | { do: 'requestDevice' }
  | { do: 'connect'; delayMs: number }
  | { do: 'disconnect' }
  | { do: 'haptic'; kind: 'scaleLost' | 'scaleBack' }
  | { do: 'announce'; text: string }

export const RECONNECT_BACKOFF_MS = [500, 1000, 2000, 4000, 8000] as const
/** Sin paquetes durante este tiempo = conexión zombi (INF, P-111: se ajusta a 10× el periodo medido). */
export const STALE_MS = 3000

export type ConnError = 'cancelado' | 'sin_gesto_o_https' | 'ocupada_o_fuera_de_alcance' | 'no_soportado' | 'gatt_ocupado' | 'desconocido'

/** Traduce DOMException.name de Web Bluetooth. */
export function classifyError(e: { name?: string; message?: string } | null | undefined): ConnError {
  const name = e?.name ?? ''
  const msg = (e?.message ?? '').toLowerCase()
  if (name === 'NotFoundError') return 'cancelado' // el usuario cerró el selector (o no hubo dispositivos)
  if (name === 'SecurityError') return 'sin_gesto_o_https'
  if (name === 'NotSupportedError') return 'no_soportado'
  if (name === 'NetworkError' && msg.includes('in progress')) return 'gatt_ocupado'
  if (name === 'InvalidStateError' || msg.includes('already in progress')) return 'gatt_ocupado'
  if (name === 'NetworkError') return 'ocupada_o_fuera_de_alcance'
  return 'desconocido'
}

export const ERROR_COPY: Record<ConnError, string | null> = {
  cancelado: null, // no es un error: el usuario cerró el selector
  sin_gesto_o_https: 'No se pudo abrir Bluetooth. Abre Bloom desde la app instalada e inténtalo de nuevo.',
  ocupada_o_fuera_de_alcance: 'No responde. ¿Está encendida, cerca y sin otra app conectada (Bookoo, Beanconqueror)?',
  no_soportado: 'Este navegador no puede usar Bluetooth. Usa Chrome en Android.',
  gatt_ocupado: 'La báscula está ocupada. Reintentando…',
  desconocido: 'No se pudo conectar. Apaga y enciende la báscula e inténtalo de nuevo.',
}

export function connReducer(st: ConnState, ev: ConnEvent): { state: ConnState; effects: ConnEffect[] } {
  const same = { state: st, effects: [] as ConnEffect[] }
  switch (ev.type) {
    case 'CHECK':
      if (!ev.secure) return { state: { s: 'sin_soporte', why: 'https' }, effects: [] }
      if (!ev.supported) return { state: { s: 'sin_soporte', why: 'navegador' }, effects: [] }
      if (!ev.available) return { state: { s: 'bluetooth_apagado' }, effects: [] }
      return st.s === 'sin_soporte' || st.s === 'bluetooth_apagado' ? { state: { s: 'desconectada' }, effects: [] } : same
    case 'PICK':
      if (st.s !== 'desconectada' && st.s !== 'perdida') return same
      return { state: { s: 'eligiendo' }, effects: [{ do: 'requestDevice' }] }
    case 'PICKED':
      if (st.s !== 'eligiendo') return same
      return { state: { s: 'conectando', attempt: 1 }, effects: [{ do: 'connect', delayMs: 0 }] }
    case 'PICK_FAILED':
      if (st.s !== 'eligiendo') return same
      return ev.error === 'cancelado'
        ? { state: { s: 'desconectada' }, effects: [] }
        : { state: { s: 'perdida', error: ev.error }, effects: [] }
    case 'CONNECTED':
      if (st.s !== 'conectando' && st.s !== 'reconectando') return same
      return {
        state: { s: 'conectada', lastPacketMs: ev.nowMs, batteryPct: null },
        effects: st.s === 'reconectando' ? [{ do: 'haptic', kind: 'scaleBack' }, { do: 'announce', text: 'Báscula conectada de nuevo' }] : [],
      }
    case 'CONNECT_FAILED': {
      if (st.s !== 'conectando' && st.s !== 'reconectando') return same
      const attempt = st.attempt + 1
      if (ev.error === 'no_soportado' || attempt > RECONNECT_BACKOFF_MS.length)
        return { state: { s: 'perdida', error: ev.error }, effects: [] }
      return { state: { s: 'reconectando', attempt }, effects: [{ do: 'connect', delayMs: RECONNECT_BACKOFF_MS[attempt - 1] }] }
    }
    case 'GATT_DISCONNECTED':
      if (st.s !== 'conectada') return same
      return {
        state: { s: 'reconectando', attempt: 1 },
        effects: [{ do: 'haptic', kind: 'scaleLost' }, { do: 'announce', text: 'Se perdió la báscula. Reconectando' }, { do: 'connect', delayMs: RECONNECT_BACKOFF_MS[0] }],
      }
    case 'PACKET':
      if (st.s !== 'conectada') return same
      return { state: { ...st, lastPacketMs: ev.nowMs, batteryPct: ev.batteryPct }, effects: [] }
    case 'TICK':
      if (st.s === 'conectada' && ev.nowMs - st.lastPacketMs > STALE_MS)
        return { state: { s: 'reconectando', attempt: 1 }, effects: [{ do: 'disconnect' }, { do: 'connect', delayMs: RECONNECT_BACKOFF_MS[0] }] }
      return same
    case 'RECONNECT_NOW':
      if (st.s !== 'perdida' && st.s !== 'reconectando') return same
      return { state: { s: 'conectando', attempt: 1 }, effects: [{ do: 'connect', delayMs: 0 }] }
    case 'USER_DISCONNECT':
      return { state: { s: 'desconectada' }, effects: st.s === 'desconectada' ? [] : [{ do: 'disconnect' }] }
  }
}

// ───────────────────────────── Textos ─────────────────────────────

/** "38 g" en vertidos; "36,4 g" en espresso y dosis. Coma decimal, siempre "g" (nunca "gr"). */
export function formatG(g: number, decimals: 0 | 1 = 0): string {
  const v = decimals === 0 ? Math.round(g) : Math.round(g * 10) / 10
  const s = decimals === 0 ? String(v === 0 ? 0 : v) : v.toFixed(1).replace('.', ',')
  return `${s} g`
}

export function pourLine(st: PourStatus, decimals: 0 | 1 = 0): string {
  switch (st.kind) {
    case 'pendiente': return 'Empieza a verter'
    case 'vertiendo': return `Faltan ${formatG(st.remainingG, decimals)}`
    case 'para_ya': return 'Corta ya'
    case 'en_meta': return 'En la meta'
    case 'pasado': return `+${formatG(st.overG, decimals)} sobre la meta`
  }
}

export const CONN_LABEL: Record<ConnState['s'], string> = {
  sin_soporte: 'Sin Bluetooth',
  bluetooth_apagado: 'Bluetooth apagado',
  desconectada: 'Conectar báscula',
  eligiendo: 'Elige tu báscula',
  conectando: 'Conectando…',
  conectada: 'Báscula',
  reconectando: 'Reconectando…',
  perdida: 'Reconectar',
}

const r1 = (x: number) => Math.round(x * 10) / 10
