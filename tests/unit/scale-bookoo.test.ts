/** Port de docs/check.P-19.ts (P-19 bloque A, paso 2): los mismos 165 chequeos, sin cambiar ningún valor esperado. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  BOOKOO, xorChecksum, toHex, fromHex, parseFirmware, commandSupport, buildCommand, parsePacket, encodeWeightPacket,
  observedHz, slopeGps, flowOf, isStable, pourStatus, pourPace, pourAccuracy, tareSettled, detectPourStart,
  detectDripperRemoval, downsample, connReducer, classifyError, formatG, pourLine, TARGET_DEFAULTS, RECONNECT_BACKOFF_MS,
  STALE_MS, ERROR_COPY, CONN_LABEL, type Sample, type ConnState,
} from '@/lib/scale/bookoo'

let pass = 0, fail = 0
const failures: string[] = []
const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; failures.push(m) } }
const eq = (a: unknown, b: unknown, m: string) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} → ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`)
const throws = (f: () => unknown, m: string) => { let t = false; try { f() } catch { t = true }; ok(t, m) }

// 1) Identificadores y checksum (doc Mini: ejemplo de tara = 03 0A 01 00 00 08)
eq(BOOKOO.serviceUuid, '00000ffe-0000-1000-8000-00805f9b34fb', 'UUID servicio')
eq(BOOKOO.weightCharUuid, '0000ff11-0000-1000-8000-00805f9b34fb', 'UUID peso')
eq(BOOKOO.commandCharUuid, '0000ff12-0000-1000-8000-00805f9b34fb', 'UUID comando')
eq(xorChecksum([0x03, 0x0a, 0x01, 0x00, 0x00]), 0x08, 'XOR del ejemplo oficial')
eq(toHex(fromHex('03 0A 01 00 00 08')), '03 0a 01 00 00 08', 'hex ida y vuelta')

// 2) Firmware
eq(parseFirmware('V1.4.3'), { major: 1, minor: 4, patch: 3, beta: false, raw: 'V1.4.3' }, 'V1.4.3')
eq(parseFirmware('1.5.0.0806')!.beta, true, 'beta de 4 componentes')
eq(parseFirmware('4.0.3')!.major, 4, 'Ultra 4.0.3')
eq(parseFirmware('abc'), null, 'basura')
eq(parseFirmware(null), null, 'nulo')

// 3) Comandos Mini
const mini = 'themis_mini' as const
const v143 = parseFirmware('V1.4.3'), v142 = parseFirmware('V1.4.2'), v141 = parseFirmware('V1.4.1'), beta = parseFirmware('V1.5.0.0806')
eq(toHex(buildCommand(mini, null, 'tare')), '03 0a 01 00 00 08', 'tara = ejemplo del fabricante')
eq(toHex(buildCommand(mini, null, 'tareAndStart')), '03 0a 07 00 00 0e', 'tara + start')
eq(toHex(buildCommand(mini, null, 'startTimer')), '03 0a 04 00 00 0d', 'start')
eq(toHex(buildCommand(mini, null, 'stopTimer')), '03 0a 05 00 00 0c', 'stop')
eq(toHex(buildCommand(mini, null, 'resetTimer')), '03 0a 06 00 00 0f', 'reset')
eq(toHex(buildCommand(mini, null, 'autoOff', 30)), '03 0a 03 1e 00 14', 'autoapagado 30 min en DATA2')
eq(toHex(buildCommand(mini, null, 'beep', 0)), '03 0a 02 00 00 0b', 'silencio')
eq(toHex(buildCommand(mini, null, 'flowSmoothing', 1)), '03 0a 08 01 00 00', 'suavizado on')
throws(() => buildCommand(mini, null, 'autoOff', 4), 'autoapagado < 5 falla')
throws(() => buildCommand(mini, null, 'autoOff', 31), 'autoapagado > 30 falla')
throws(() => buildCommand(mini, null, 'beep', 6), 'beep > 5 falla')
throws(() => buildCommand(mini, null, 'autoOff'), 'autoapagado sin valor falla')
throws(() => buildCommand(mini, null, 'tare', 1), 'tara con valor falla')
eq(commandSupport(mini, null, 'keepAwake').ok, false, 'firmware desconocido: no mantiene despierta')
eq(toHex(buildCommand(mini, v143, 'keepAwake')), '03 0a 25 00 00 2c', 'keepAwake 0x25 en V1.4.3')
eq(toHex(buildCommand(mini, v142, 'keepAwake')), '03 0a 12 00 00 1b', 'keepAwake 0x12 en V1.4.2')
eq(commandSupport(mini, v141, 'keepAwake').ok, false, 'V1.4.1 no tiene keepAwake')
eq(commandSupport(mini, beta, 'keepAwake').ok, false, 'beta no tiene keepAwake')
eq(toHex(buildCommand(mini, v143, 'shutdown')), '03 0a 15 00 00 1c', 'apagar 0x15')
eq(toHex(buildCommand(mini, v142, 'shutdown')), '03 0a 11 00 00 18', 'apagar 0x11 en V1.4.2')
throws(() => buildCommand(mini, null, 'shutdown'), 'apagar sin firmware falla')
for (const c of [buildCommand(mini, null, 'tare'), buildCommand(mini, v143, 'keepAwake'), buildCommand(mini, null, 'autoOff', 12)]) {
  eq(c.length, 6, 'comando de 6 bytes'); eq(c[5], xorChecksum(c, 5), 'checksum del comando')
}

// 4) Comandos Ultra (para no romper si la báscula es la Ultra)
const ultra = 'themis_ultra' as const
eq(toHex(buildCommand(ultra, null, 'autoOff', 30)), '03 0a 03 00 1e 14', 'Ultra: autoapagado en DATA3')
throws(() => buildCommand(ultra, null, 'beep', 4), 'Ultra: beep máx 3')
eq(commandSupport(ultra, parseFirmware('4.0.0'), 'keepAwake').ok, false, 'Ultra 4.0.0 sin keepAwake')
eq(toHex(buildCommand(ultra, parseFirmware('4.0.3'), 'keepAwake')), '03 0a 25 00 00 2c', 'Ultra 4.0.3 keepAwake')

// 5) Paquete de peso
const p1 = encodeWeightPacket({ scaleMs: 12345, grams: 45.27, flowGps: 3.5, batteryPct: 76, standbyRaw: 50 })
eq(p1.length, 20, '20 bytes')
const r1 = parsePacket(p1)
ok(r1.ok && r1.packet.kind === 'weight', 'parsea')
if (r1.ok && r1.packet.kind === 'weight') {
  eq(r1.packet.grams, 45.27, 'gramos'); eq(r1.packet.flowGps, 3.5, 'caudal'); eq(r1.packet.scaleMs, 12345, 'ms')
  eq(r1.packet.batteryPct, 76, 'batería'); eq(r1.packet.unit, 'g', 'unidad'); eq(r1.packet.signKnown, true, 'signo conocido')
  eq(r1.packet.standbyRaw, 50, 'standby crudo'); eq(r1.packet.smoothing, true, 'suavizado')
}
const neg = parsePacket(encodeWeightPacket({ grams: -120.5 }))
ok(neg.ok && neg.packet.kind === 'weight' && neg.packet.grams === -120.5, 'negativo')
const big = parsePacket(encodeWeightPacket({ grams: 2999.99 }))
ok(big.ok && big.packet.kind === 'weight' && big.packet.grams === 2999.99, '24 bits: 2999,99 g')
const unk = parsePacket(encodeWeightPacket({ grams: -10, signBytes: [0x00, 0x01] }))
ok(unk.ok && unk.packet.kind === 'weight' && unk.packet.signKnown === false && unk.packet.grams === 10, 'signo desconocido → magnitud + bandera')
const broken = p1.slice(); broken[9] ^= 0xff
eq(parsePacket(broken), { ok: false, reason: 'checksum' }, 'checksum malo')
eq(parsePacket(p1.slice(0, 19)), { ok: false, reason: 'checksum' }, 'truncado')
const hdr = p1.slice(); hdr[0] = 0x04
eq(parsePacket(hdr), { ok: false, reason: 'cabecera' }, 'cabecera mala')
const evt = Uint8Array.from([0x03, 0x0d, 0x01, 0, 0, 0]); evt[5] = xorChecksum(evt, 5)
const re = parsePacket(evt)
ok(re.ok && re.packet.kind === 'other' && re.packet.type === 0x0d, 'evento 0x0D se reconoce y no rompe')
const dv = new DataView(p1.buffer)
ok(parsePacket(dv).ok, 'acepta DataView (event.target.value)')

// 6) Señales: un vertido V60 sintético a 10 Hz
const S = (pts: Array<[number, number]>): Sample[] => pts.map(([tMs, g]) => ({ tMs, g }))
const ramp: Sample[] = []
for (let i = 0; i <= 50; i++) ramp.push({ tMs: i * 100, g: i < 10 ? 0 : Math.min((i - 10) * 0.5, 15) }) // 5 g/s desde t=1 s
eq(observedHz(ramp), 10, '10 Hz')
ok(Math.abs(slopeGps(ramp.slice(0, 25))! - 5) < 0.01, 'pendiente 5 g/s')
eq(flowOf([{ tMs: 0, g: 1, flow: 4.2 }]), 4.2, 'usa el caudal de la báscula si llega')
ok(isStable(S([[0, 10], [200, 10.1], [400, 10.2], [600, 10.1], [800, 10]])), 'estable ±0,2')
ok(!isStable(S([[0, 10], [200, 11], [400, 12], [600, 13], [800, 14]])), 'subiendo no es estable')
eq(observedHz([]), null, 'sin muestras')
eq(detectPourStart(ramp), 1400, 'arranque al verter: primera muestra ≥ 2 g')
eq(detectPourStart(S([[0, 0], [100, 0.4], [200, 0.2]])), null, 'ruido no arranca')

// 7) Meta de vertido (metas acumuladas: bloom 45 → 140)
const po = TARGET_DEFAULTS.pour_over
const t1 = { targetG: 140, prevTargetG: 45, windowS: 25 }
eq(pourStatus(45, 0, t1, po).kind, 'pendiente', 'aún no empieza')
eq(pourStatus(100, 4, t1, po).kind, 'vertiendo', 'vertiendo')
eq(pourStatus(100, 4, t1, po).remainingG, 40, 'faltan 40')
eq(pourStatus(136, 4, t1, po).kind, 'para_ya', 'corta ya: 136 + 4×0,8 ≥ 138')
eq(pourStatus(132, 4, t1, po).kind, 'vertiendo', '132 + 3,2 < 138: sigue')
eq(pourStatus(136, 0.2, t1, po).kind, 'vertiendo', 'sin caudal no se adelanta')
eq(pourStatus(139, 0, t1, po).kind, 'en_meta', 'en meta ±2')
eq(pourStatus(142, 0, t1, po).kind, 'en_meta', '142 aún en meta')
eq(pourStatus(145, 0, t1, po).kind, 'pasado', 'pasado')
eq(pourStatus(145, 0, t1, po).overG, 5, '+5 g')
eq(pourStatus(92.5, 3, t1, po).progress, 0.5, 'progreso 50 %')
eq(pourStatus(300, 0, t1, po).progress, 1, 'progreso tope 1')
const esp = { targetG: 36, prevTargetG: 0, windowS: 24 }
eq(pourStatus(33.5, 1.8, esp, TARGET_DEFAULTS.espresso).kind, 'para_ya', 'espresso: 33,5 + 1,8×1,5 ≥ 35,5')
eq(pourStatus(32, 1.8, esp, TARGET_DEFAULTS.espresso).kind, 'vertiendo', 'espresso: aún no')
eq(pourPace(8, t1, 0.4), 'rapido', 'esperado 95/25 = 3,8 g/s; 8 > 5,7')
eq(pourPace(5, t1, 0.4), null, '5 g/s está bien')
eq(pourPace(8, t1, 0.95), null, 'al final no molesta')
eq(pourPace(8, { ...t1, windowS: null }, 0.4), null, 'sin ventana no hay ritmo')
eq(pourAccuracy(140, 141.3, 2), { deltaG: 1.3, withinTol: true }, 'precisión dentro')
eq(pourAccuracy(140, 136.9, 2), { deltaG: -3.1, withinTol: false }, 'precisión fuera')

// 8) Tara y retiro del gotero
const tare = S([[0, 312], [100, 312], [200, 0.1], [300, 0], [400, 0.1], [500, 0], [600, 0.1], [700, 0], [800, 0]])
ok(tareSettled(tare, 150), 'tara confirmada')
ok(!tareSettled(S([[0, 312], [100, 312], [200, 312], [300, 312], [400, 312]]), 50), 'tara no aplicada')
const brew: Sample[] = []
for (let t = 0; t <= 200000; t += 100) brew.push({ tMs: t, g: t < 150000 ? 240 : t < 150600 ? 240 - ((t - 150000) / 600) * 180 : 60 }) // retiro a 150 s
const rem = detectDripperRemoval(brew, { afterMs: 120000 })
ok(rem !== null && rem >= 149000 && rem <= 150100, `retiro detectado ≈150 s (${rem})`)
eq(detectDripperRemoval(brew.filter((s) => s.tMs < 149000), { afterMs: 120000 }), null, 'sin retiro')
const bump = brew.map((s) => ({ ...s, g: s.tMs >= 150000 && s.tMs < 150300 ? 180 : s.tMs >= 150300 ? 240 : s.g }))
eq(detectDripperRemoval(bump, { afterMs: 120000 }), null, 'un golpe que vuelve no es retiro')
const ds = downsample(brew.slice(0, 51), 5)
eq(ds.length, 26, '5 s a 5 Hz = 26 puntos')
eq(ds[0], [0, 240], 'primer punto')
eq(ds.at(-1), [5000, 240], 'el último siempre entra')

// 9) Conexión
let st: ConnState = { s: 'desconectada' }
const step = (e: Parameters<typeof connReducer>[1]) => { const r = connReducer(st, e); st = r.state; return r.effects }
eq(connReducer(st, { type: 'CHECK', supported: true, secure: false, available: true }).state, { s: 'sin_soporte', why: 'https' }, 'sin HTTPS')
eq(connReducer(st, { type: 'CHECK', supported: false, secure: true, available: false }).state, { s: 'sin_soporte', why: 'navegador' }, 'sin Web Bluetooth')
eq(connReducer(st, { type: 'CHECK', supported: true, secure: true, available: false }).state, { s: 'bluetooth_apagado' }, 'Bluetooth apagado')
eq(step({ type: 'PICK' }), [{ do: 'requestDevice' }], 'tocar Conectar abre el selector')
eq(step({ type: 'PICK_FAILED', error: 'cancelado' }), [], 'cerrar el selector no es error')
eq(st, { s: 'desconectada' }, 'vuelve a desconectada')
step({ type: 'PICK' }); eq(step({ type: 'PICKED' }), [{ do: 'connect', delayMs: 0 }], 'elegida → conecta')
step({ type: 'CONNECTED', nowMs: 1000 }); eq(st.s, 'conectada', 'conectada')
step({ type: 'PACKET', nowMs: 1100, batteryPct: 64 }); eq(st, { s: 'conectada', lastPacketMs: 1100, batteryPct: 64 }, 'batería')
eq(step({ type: 'TICK', nowMs: 1100 + STALE_MS - 1 }), [], 'aún no es zombi')
eq(step({ type: 'TICK', nowMs: 1100 + STALE_MS + 1 }).map((e) => e.do), ['disconnect', 'connect'], 'zombi → reconecta')
step({ type: 'CONNECTED', nowMs: 5000 })
const lost = step({ type: 'GATT_DISCONNECTED' })
eq(lost.map((e) => e.do), ['haptic', 'announce', 'connect'], 'se pierde → vibra, anuncia, reconecta')
eq(st, { s: 'reconectando', attempt: 1 }, 'reconectando 1')
for (let i = 2; i <= RECONNECT_BACKOFF_MS.length; i++) {
  const ef = step({ type: 'CONNECT_FAILED', error: 'ocupada_o_fuera_de_alcance' })
  eq(ef, [{ do: 'connect', delayMs: RECONNECT_BACKOFF_MS[i - 1] }], `backoff ${i}`)
}
step({ type: 'CONNECT_FAILED', error: 'ocupada_o_fuera_de_alcance' })
eq(st, { s: 'perdida', error: 'ocupada_o_fuera_de_alcance' }, 'tras 5 intentos: perdida')
eq(step({ type: 'RECONNECT_NOW' }), [{ do: 'connect', delayMs: 0 }], 'Reconectar no reabre el selector')
eq(step({ type: 'CONNECTED', nowMs: 9000 }).map((e) => e.do), [], 'desde conectando no vibra')
eq(step({ type: 'USER_DISCONNECT' }), [{ do: 'disconnect' }], 'desconectar a mano')
eq(step({ type: 'GATT_DISCONNECTED' }), [], 'desconexión pedida no reconecta')
eq(classifyError({ name: 'NotFoundError' }), 'cancelado', 'NotFoundError')
eq(classifyError({ name: 'SecurityError' }), 'sin_gesto_o_https', 'SecurityError')
eq(classifyError({ name: 'NetworkError', message: 'Connection failed for unknown reason.' }), 'ocupada_o_fuera_de_alcance', 'NetworkError')
eq(classifyError({ name: 'NetworkError', message: 'GATT operation already in progress.' }), 'gatt_ocupado', 'GATT ocupado')
eq(classifyError({ name: 'NotSupportedError' }), 'no_soportado', 'NotSupportedError')
eq(classifyError(null), 'desconocido', 'nulo')
eq(ERROR_COPY.cancelado, null, 'cancelar no muestra error')

// 10) Textos
eq(formatG(38.4), '38 g', 'entero')
eq(formatG(36.45, 1), '36,5 g', 'coma decimal')
eq(formatG(-0.2), '0 g', 'sin "-0"')
eq(pourLine(pourStatus(100, 4, t1, po)), 'Faltan 40 g', 'línea faltan')
eq(pourLine(pourStatus(145, 0, t1, po)), '+5 g sobre la meta', 'línea pasado')
const ALL = [...Object.values(ERROR_COPY), ...Object.values(CONN_LABEL), ...(['pendiente', 'vertiendo', 'para_ya', 'en_meta', 'pasado'] as const).map((k) => pourLine({ kind: k, progress: 0, remainingG: 3, overG: 3, predictedG: 0 }))].filter(Boolean) as string[]
for (const s of ALL) { ok(!/\bgr\b/.test(s), `sin "gr": ${s}`); ok(!/mejora|garantiza|asegura/i.test(s), `sin promesas: ${s}`) }

describe('P-19 · lógica de la Bookoo', () => {
  it('src/lib/scale/bookoo.ts es copia exacta de docs/scale-bookoo.P-19.ts', () => {
    expect(readFileSync('src/lib/scale/bookoo.ts', 'utf8')).toBe(readFileSync('docs/scale-bookoo.P-19.ts', 'utf8'))
  })

  it('los 165 chequeos pasan', () => {
    expect(failures).toEqual([])
    expect(fail).toBe(0)
    expect(pass).toBe(165)
  })
})
