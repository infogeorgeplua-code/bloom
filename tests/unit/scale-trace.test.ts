/** P-19 bloque A, paso 3: lector de trazas y la lógica de la báscula contra las 8 trazas del spike (George, 15 dic). */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { STALE_MS, TARGET_DEFAULTS, detectDripperRemoval, detectPourStart, observedHz, pourStatus } from '@/lib/scale/bookoo'
import { readTrace, stepPourStatus, traceSamples } from '@/lib/scale/trace'

const NAMES = [
  'v60-kasuya-46', 'aeropress-presion', 'tara', 'signo-negativo',
  'autoapagado', 'pantalla-bloqueada', 'frecuencia', 'comandos-y-reconexion',
] as const

const load = (name: (typeof NAMES)[number]) =>
  traceSamples(readTrace(JSON.parse(readFileSync(`tests/fixtures/scale/${name}.json`, 'utf8'))))

describe('readTrace', () => {
  it('rechaza lo que no es bloom-scale-trace/1', () => {
    expect(() => readTrace({ format: 'otra-cosa', name: 'x', packets: [] })).toThrow()
    expect(() => readTrace({ format: 'bloom-scale-trace/1', name: 'x', packets: [['0', '03']] })).toThrow()
    expect(() => readTrace(null)).toThrow()
  })

  it('un paquete dañado se descarta y se cuenta, sin romper la traza', () => {
    const t = readTrace({
      format: 'bloom-scale-trace/1',
      name: 'dañada',
      packets: [
        [0, '03 0b 00 00 00 01 2b 00 00 00 2b 00 05 64 01 2c 02 00 00 47'],
        [100, '03 0b 00 00 00 01 2b 00 00 00 2b 00 05 64 01 2c 02 00 00 48'], // checksum malo
        [200, '03 0b 00'], // truncado
      ],
    })
    const r = traceSamples(t)
    expect(r.samples).toHaveLength(1)
    expect(r.rejected).toBe(2)
  })
})

describe('las 8 trazas del spike', () => {
  it.each(NAMES)('%s: todos los paquetes son de peso, con signo conocido y a ~10,8 Hz', (name) => {
    const r = load(name)
    expect(r.rejected).toBe(0)
    expect(r.unknownSign).toBe(0)
    expect(r.samples.length).toBeGreaterThan(100)
    const hz = observedHz(r.samples)!
    expect(hz).toBeGreaterThan(9)
    expect(hz).toBeLessThan(12)
  })

  it('suman 8 560 paquetes, como en docs/hardware/bookoo-mini-spike.md', () => {
    expect(NAMES.reduce((n, name) => n + load(name).samples.length, 0)).toBe(8560)
  })

  it('ningún hueco entre paquetes llega a STALE_MS (la reconexión de George fue de 2,6 s)', () => {
    for (const name of NAMES) {
      const s = load(name).samples
      const gap = Math.max(...s.slice(1).map((x, i) => x.tMs - s[i].tMs))
      expect(gap, name).toBeLessThan(STALE_MS)
    }
  })
})

describe('v60-kasuya-46: retiro del gotero', () => {
  const { samples } = load('v60-kasuya-46')

  it('se detecta a los 302,9 s buscando después del último vertido', () => {
    expect(detectDripperRemoval(samples, { afterMs: 260_000 })).toBe(302_896)
  })

  it('sin la caída final no hay retiro', () => {
    expect(detectDripperRemoval(samples.filter((x) => x.tMs < 302_000), { afterMs: 260_000 })).toBeNull()
  })

  it('el primer vertido después de la tara + timer de los 90,6 s arranca a los ~94 s', () => {
    const after = samples.filter((x) => x.tMs >= 91_000)
    const start = detectPourStart(after)!
    expect(start).toBeGreaterThan(93_000)
    expect(start).toBeLessThan(95_000)
  })
})

describe('aeropress-presion: el peso no cuenta al presionar', () => {
  const { samples } = load('aeropress-presion')
  const target = { targetG: 240, prevTargetG: 0, windowS: 30 }
  const opts = TARGET_DEFAULTS.immersion

  it('la presión de la mano llega a ~4 kg', () => {
    expect(Math.max(...samples.map((x) => x.g))).toBeCloseTo(4058.4, 1)
  })

  it('en un paso press nunca hay estado (ni "pasado")', () => {
    for (const x of samples) expect(stepPourStatus('press', x.g, x.flow ?? 0, target, opts)).toBeNull()
    for (const x of samples) expect(stepPourStatus('stir', x.g, x.flow ?? 0, target, opts)).toBeNull()
  })

  it('sin esa regla, la misma traza daría "pasado"', () => {
    expect(samples.some((x) => pourStatus(x.g, x.flow ?? 0, target, opts).kind === 'pasado')).toBe(true)
    expect(samples.some((x) => stepPourStatus('pour', x.g, x.flow ?? 0, target, opts)?.kind === 'pasado')).toBe(true)
  })
})

describe('signo-negativo', () => {
  it('lee −270,6 g en todos los paquetes con el signo conocido', () => {
    const r = load('signo-negativo')
    expect(r.unknownSign).toBe(0)
    expect(new Set(r.samples.map((x) => x.g))).toEqual(new Set([-270.6]))
  })
})

describe('frecuencia: báscula quieta', () => {
  it('se queda en 0 g y no detecta vertido', () => {
    const { samples } = load('frecuencia')
    expect(samples.every((x) => x.g === 0)).toBe(true)
    expect(detectPourStart(samples)).toBeNull()
  })
})

describe('pantalla-bloqueada', () => {
  it('las 6 lecturas que llegaron juntas se leen todas, en orden', () => {
    const { samples } = load('pantalla-bloqueada')
    expect(samples.filter((x) => x.tMs === 30_030)).toHaveLength(6)
    expect(samples.every((x, i) => i === 0 || x.tMs >= samples[i - 1].tMs)).toBe(true)
  })
})
