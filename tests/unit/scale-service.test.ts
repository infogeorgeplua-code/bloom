import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ERROR_COPY, RECONNECT_BACKOFF_MS, STALE_MS } from '@/lib/scale/bookoo'
import { createFakeTransport, type FakeTransport } from '@/lib/scale/fake'
import { SCALE_HAPTIC_PATTERN, createScaleService, type ScaleService } from '@/lib/scale/scale-service'
import { readTrace } from '@/lib/scale/trace'

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)

function setup(opts: { available?: boolean; haptics?: boolean; fake?: FakeTransport } = {}) {
  const now = () => Date.now()
  const fake = opts.fake ?? createFakeTransport({ synthetic: { toG: 300, gps: 5, startAfterMs: 1000 }, now })
  let available = opts.available ?? true
  let availabilityCb: (() => void) | null = null
  const vibrate = vi.fn()
  const announce = vi.fn()
  const svc: ScaleService = createScaleService({
    transport: fake,
    check: async () => ({ supported: true, secure: true, available }),
    onAvailabilityChange: (cb) => {
      availabilityCb = cb
      return () => {
        availabilityCb = null
      }
    },
    now,
    vibrate,
    announce,
  })
  svc.configure({ model: 'themis_mini', firmware: null, haptics: opts.haptics ?? true })
  svc.start()
  return {
    svc,
    fake,
    vibrate,
    announce,
    setAvailable: (v: boolean) => {
      available = v
      availabilityCb?.()
    },
  }
}

const state = (svc: ScaleService) => svc.getSnapshot().conn.s

async function connected(t: ReturnType<typeof setup>) {
  await vi.advanceTimersByTimeAsync(0)
  t.svc.connect()
  await vi.advanceTimersByTimeAsync(0)
  expect(state(t.svc)).toBe('conectada')
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('ScaleService (P-19 bloque B)', () => {
  it('conecta con un toque, recibe el peso y calcula su propio caudal', async () => {
    const t = setup()
    await connected(t)
    expect(t.svc.getSnapshot().deviceName).toBe('BOOKOO_SC simulada')
    expect(t.svc.getSnapshot().hasDevice).toBe(true)
    await vi.advanceTimersByTimeAsync(5000)
    const s = t.svc.getSnapshot()
    expect(s.weightG).toBeGreaterThan(15)
    expect(s.flowGps).toBeCloseTo(5, 0)
    expect(s.batteryPct).toBe(100)
    expect(s.standbyMin).toBe(30)
    t.svc.stop()
  })

  it('cerrar el selector no es un error: vuelve a "desconectada" sin texto', async () => {
    const t = setup()
    await vi.advanceTimersByTimeAsync(0)
    t.fake.failNextPick()
    t.svc.connect()
    expect(state(t.svc)).toBe('eligiendo')
    await vi.advanceTimersByTimeAsync(0)
    expect(state(t.svc)).toBe('desconectada')
    expect(t.svc.getSnapshot().errorText).toBeNull()
    t.svc.stop()
  })

  it('pierde la báscula, vibra, lo anuncia y vuelve sola', async () => {
    const t = setup()
    await connected(t)
    await vi.advanceTimersByTimeAsync(2000)
    t.fake.drop()
    expect(state(t.svc)).toBe('reconectando')
    expect(t.svc.getSnapshot().weightG).toBeNull()
    expect(t.vibrate).toHaveBeenCalledWith(SCALE_HAPTIC_PATTERN.scaleLost)
    expect(t.announce).toHaveBeenCalledWith('Se perdió la báscula. Reconectando')
    await vi.advanceTimersByTimeAsync(RECONNECT_BACKOFF_MS[0])
    expect(state(t.svc)).toBe('conectada')
    expect(t.vibrate).toHaveBeenLastCalledWith(SCALE_HAPTIC_PATTERN.scaleBack)
    expect(t.announce).toHaveBeenLastCalledWith('Báscula conectada de nuevo')
    t.svc.stop()
  })

  it('sin vibración en Setup no vibra, pero sí anuncia', async () => {
    const t = setup({ haptics: false })
    await connected(t)
    t.fake.drop()
    expect(t.vibrate).not.toHaveBeenCalled()
    expect(t.announce).toHaveBeenCalled()
    t.svc.stop()
  })

  it('5 reintentos con espera creciente y luego "perdida"; Reconectar no abre el selector', async () => {
    const t = setup()
    await connected(t)
    t.fake.failConnects(5)
    t.fake.drop()
    await vi.advanceTimersByTimeAsync(sum(RECONNECT_BACKOFF_MS) - 1)
    expect(state(t.svc)).toBe('reconectando')
    await vi.advanceTimersByTimeAsync(1)
    expect(state(t.svc)).toBe('perdida')
    expect(t.svc.getSnapshot().errorText).toBe(ERROR_COPY.ocupada_o_fuera_de_alcance)
    const pick = vi.spyOn(t.fake, 'pick')
    t.svc.reconnect()
    await vi.advanceTimersByTimeAsync(0)
    expect(pick).not.toHaveBeenCalled()
    expect(state(t.svc)).toBe('conectada')
    expect(t.svc.getSnapshot().errorText).toBeNull()
    t.svc.stop()
  })

  it('conexión zombi: sin paquetes más de 3 s, desconecta y reconecta', async () => {
    const t = setup()
    await connected(t)
    await vi.advanceTimersByTimeAsync(1000)
    t.fake.stall()
    const disconnect = vi.spyOn(t.fake, 'disconnect')
    await vi.advanceTimersByTimeAsync(STALE_MS + 1000)
    expect(disconnect).toHaveBeenCalled()
    expect(['reconectando', 'conectada']).toContain(state(t.svc))
    await vi.advanceTimersByTimeAsync(RECONNECT_BACKOFF_MS[0])
    expect(state(t.svc)).toBe('conectada')
    t.svc.stop()
  })

  it('al volver a la app con la báscula perdida, reconecta sin esperar', async () => {
    const t = setup()
    await connected(t)
    t.fake.failConnects(5)
    t.fake.drop()
    await vi.advanceTimersByTimeAsync(sum(RECONNECT_BACKOFF_MS))
    expect(state(t.svc)).toBe('perdida')
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(0)
    expect(state(t.svc)).toBe('conectada')
    t.svc.stop()
  })

  it('Bluetooth apagado: lo detecta al empezar y al encenderlo vuelve a "desconectada"', async () => {
    const t = setup({ available: false })
    await vi.advanceTimersByTimeAsync(0)
    expect(state(t.svc)).toBe('bluetooth_apagado')
    t.setAvailable(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(state(t.svc)).toBe('desconectada')
    t.svc.stop()
  })

  it('comandos: tara sí; sin firmware no envía mantener despierta ni apagar; el autoapagado nunca', async () => {
    const t = setup()
    await connected(t)
    expect(await t.svc.send('tare')).toBe(true)
    expect(Array.from(t.fake.written[0])).toEqual([0x03, 0x0a, 0x01, 0x00, 0x00, 0x08])
    expect(await t.svc.send('keepAwake')).toBe(false)
    expect(await t.svc.send('shutdown')).toBe(false)
    expect(await t.svc.send('autoOff', 30)).toBe(false)
    t.svc.configure({ model: 'themis_mini', firmware: 'V1.4.3', haptics: true })
    expect(await t.svc.send('keepAwake')).toBe(true)
    expect(t.fake.written[1][2]).toBe(0x25)
    expect(await t.svc.send('autoOff', 30)).toBe(false)
    t.svc.configure({ model: 'none', firmware: null, haptics: true })
    expect(await t.svc.send('tare')).toBe(false)
    t.svc.stop()
  })

  it('reproduce la traza V60 4:6 del spike completa y guarda solo los últimos 10 s', async () => {
    const trace = readTrace(JSON.parse(readFileSync('tests/fixtures/scale/v60-kasuya-46.json', 'utf8')))
    const now = () => Date.now()
    const t = setup({ fake: createFakeTransport({ trace, now }) })
    await connected(t)
    const last = trace.packets[trace.packets.length - 1][0]
    let maxG = 0
    for (let ms = 0; ms <= last; ms += 5000) {
      await vi.advanceTimersByTimeAsync(5000)
      maxG = Math.max(maxG, t.svc.getSnapshot().weightG ?? 0)
    }
    expect(state(t.svc)).toBe('conectada')
    expect(maxG).toBeGreaterThan(300)
    const buf = t.svc.samples()
    expect(buf[buf.length - 1].tMs - buf[0].tMs).toBeLessThanOrEqual(10_000)
    t.svc.stop()
  })

  it('desconectar a mano limpia la lectura', async () => {
    const t = setup()
    await connected(t)
    await vi.advanceTimersByTimeAsync(3000)
    t.svc.disconnect()
    expect(state(t.svc)).toBe('desconectada')
    expect(t.svc.getSnapshot().weightG).toBeNull()
    expect(t.svc.samples()).toHaveLength(0)
    t.svc.stop()
  })
})
