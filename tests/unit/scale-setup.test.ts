import { describe, expect, it, vi } from 'vitest'
import { BREW_KIT_DEFAULTS, normalizeBrewKit, setScaleFirmware } from '@/features/setup/brew-kit'
import { INITIAL_SCALE_SNAPSHOT, bindScaleStore, useScaleStore } from '@/features/scale/useScaleStore'
import { blockedText, chipView, lowBattery, sheetAction, standbyText } from '@/features/scale/scale-view'
import type { ScaleService, ScaleSnapshot } from '@/lib/scale/scale-service'

describe('Mi equipo → Báscula (P-19 §5)', () => {
  it('por defecto Themis Mini sin firmware', () => {
    expect(BREW_KIT_DEFAULTS.scale).toEqual({ model: 'themis_mini', firmware: null })
  })
  it('traduce el interruptor viejo de la Bookoo sin perder las configuraciones', () => {
    expect(normalizeBrewKit({ configs: ['sifon-tela', 'v60-papel'], bookoo: true })).toEqual({
      configs: ['v60-papel', 'sifon-tela'],
      scale: { model: 'themis_mini', firmware: null },
    })
    expect(normalizeBrewKit({ configs: ['v60-papel'], bookoo: false }).scale).toEqual({ model: 'none', firmware: null })
  })
  it('conserva el modelo y el firmware guardados', () => {
    const kit = normalizeBrewKit({ configs: ['v60-papel'], scale: { model: 'themis_ultra', firmware: '4.0.3' } })
    expect(kit.scale).toEqual({ model: 'themis_ultra', firmware: '4.0.3' })
  })
  it('firmware: guarda lo que reconoce, vacío lo borra y lo demás no se guarda', () => {
    const a = setScaleFirmware(BREW_KIT_DEFAULTS, ' V1.4.3 ')
    expect(a).toEqual({ ok: true, kit: { ...BREW_KIT_DEFAULTS, scale: { model: 'themis_mini', firmware: 'V1.4.3' } } })
    expect(setScaleFirmware(a.kit, '').kit.scale.firmware).toBeNull()
    const bad = setScaleFirmware(a.kit, 'la última')
    expect(bad.ok).toBe(false)
    expect(bad.kit).toBe(a.kit)
  })
})

describe('useScaleStore: una publicación por cuadro', () => {
  it('11 lecturas antes del cuadro = 1 actualización con la última', () => {
    let snap: ScaleSnapshot = INITIAL_SCALE_SNAPSHOT
    const listeners = new Set<() => void>()
    const service = {
      getSnapshot: () => snap,
      subscribe: (l: () => void) => {
        listeners.add(l)
        return () => listeners.delete(l)
      },
    } as unknown as ScaleService
    const queued: Array<() => void> = []
    const frames = { request: vi.fn((cb: () => void) => queued.push(cb)), cancel: vi.fn() }
    const unbind = bindScaleStore(service, frames)
    for (let i = 1; i <= 11; i++) {
      snap = { ...snap, conn: { s: 'conectada', lastPacketMs: i, batteryPct: 80 }, weightG: i }
      listeners.forEach((l) => l())
    }
    expect(frames.request).toHaveBeenCalledTimes(1)
    expect(useScaleStore.getState().weightG).toBeNull()
    queued.shift()!()
    expect(useScaleStore.getState().weightG).toBe(11)
    snap = { ...snap, weightG: 12 }
    listeners.forEach((l) => l())
    expect(frames.request).toHaveBeenCalledTimes(2)
    unbind()
    expect(frames.cancel).toHaveBeenCalledTimes(1)
    expect(listeners.size).toBe(0)
  })
})

describe('scale-view', () => {
  const conn = (s: ScaleSnapshot['conn']) => ({ conn: s, batteryPct: null, hasDevice: false })
  it('chip conectado con batería y aviso bajo 20 %', () => {
    const c = { conn: { s: 'conectada' as const, lastPacketMs: 0, batteryPct: 15 }, batteryPct: 15 }
    expect(chipView(c)).toMatchObject({ label: 'Báscula', pct: 15, on: true })
    expect(lowBattery(c)).toBe(true)
    expect(lowBattery({ ...c, batteryPct: 20 })).toBe(false)
  })
  it('textos de bloqueo y acción de la hoja', () => {
    expect(blockedText(conn({ s: 'bluetooth_apagado' }))).toBe('Enciende el Bluetooth del teléfono.')
    expect(blockedText(conn({ s: 'sin_soporte', why: 'navegador' }))).toMatch(/Chrome en Android/)
    expect(sheetAction(conn({ s: 'perdida', error: null }))).toBe('buscar')
    expect(sheetAction({ ...conn({ s: 'perdida', error: null }), hasDevice: true })).toBe('reconectar')
    expect(sheetAction(conn({ s: 'reconectando', attempt: 2 }))).toBe('esperar')
    expect(sheetAction(conn({ s: 'sin_soporte', why: 'https' }))).toBeNull()
  })
  it('autoapagado informado por la báscula', () => {
    expect(standbyText(30)).toBe('30 min')
    expect(standbyText(null)).toBeNull()
  })
})
