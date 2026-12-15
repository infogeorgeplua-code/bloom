import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ConnState } from '@/lib/scale/bookoo'
import { INITIAL_SCALE_SNAPSHOT, useScaleStore } from '@/features/scale/useScaleStore'

const service = { connect: vi.fn(), reconnect: vi.fn(), disconnect: vi.fn() }
let model: 'themis_mini' | 'none' = 'themis_mini'
vi.mock('@/features/scale/use-scale', () => ({
  useScale: () => ({ setting: { model, firmware: null }, service }),
  applyScaleSetting: vi.fn(),
}))

const { ScaleChip } = await import('@/features/scale/ScaleChip')

const set = (conn: ConnState, extra: Partial<typeof INITIAL_SCALE_SNAPSHOT> = {}) =>
  act(() => useScaleStore.setState({ ...INITIAL_SCALE_SNAPSHOT, conn, ...extra }, true))

beforeEach(() => {
  model = 'themis_mini'
  vi.clearAllMocks()
  set({ s: 'desconectada' })
})

describe('ScaleChip (P-19 bloque B)', () => {
  const states: Array<[ConnState, string]> = [
    [{ s: 'sin_soporte', why: 'navegador' }, 'Sin Bluetooth'],
    [{ s: 'bluetooth_apagado' }, 'Bluetooth apagado'],
    [{ s: 'desconectada' }, 'Conectar báscula'],
    [{ s: 'eligiendo' }, 'Elige tu báscula'],
    [{ s: 'conectando', attempt: 1 }, 'Conectando…'],
    [{ s: 'conectada', lastPacketMs: 0, batteryPct: 64 }, 'Báscula · 64 %'],
    [{ s: 'reconectando', attempt: 2 }, 'Reconectando…'],
    [{ s: 'perdida', error: null }, 'Reconectar'],
  ]
  it.each(states)('estado %o → "%s"', (conn, label) => {
    render(<ScaleChip />)
    set(conn, conn.s === 'conectada' ? { batteryPct: 64 } : {})
    const chip = screen.getByRole('button', { name: label })
    expect(chip).toHaveAttribute('data-scale-state', conn.s)
    expect(chip).toHaveAttribute('aria-pressed', String(conn.s === 'conectada'))
  })

  it('con batería baja avisa antes del brew', () => {
    render(<ScaleChip />)
    set({ s: 'conectada', lastPacketMs: 0, batteryPct: 12 }, { batteryPct: 12 })
    expect(screen.getByText('Carga la báscula antes de un brew largo.')).toBeInTheDocument()
  })

  it('tocar abre la hoja y "Buscar báscula" llama a connect dentro del toque', () => {
    render(<ScaleChip />)
    fireEvent.click(screen.getByRole('button', { name: 'Conectar báscula' }))
    expect(screen.getByRole('dialog', { name: 'Bookoo Themis Mini' })).toBeInTheDocument()
    expect(screen.getByText('Enciende la báscula y cierra la app Bookoo si está abierta.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Buscar báscula' }))
    expect(service.connect).toHaveBeenCalledTimes(1)
  })

  it('conectada: la hoja muestra peso, batería y autoapagado; un error se muestra con su texto', () => {
    render(<ScaleChip />)
    set({ s: 'conectada', lastPacketMs: 0, batteryPct: 80 }, { batteryPct: 80, weightG: 36.4, standbyMin: 30, deviceName: 'BOOKOO_SC 932994' })
    fireEvent.click(screen.getByRole('button', { name: 'Báscula · 80 %' }))
    expect(screen.getByText('36,4 g')).toBeInTheDocument()
    expect(screen.getByText('30 min')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Desconectar' }))
    expect(service.disconnect).toHaveBeenCalled()
    set({ s: 'perdida', error: 'ocupada_o_fuera_de_alcance' }, { hasDevice: true, errorText: 'No responde.' })
    expect(screen.getByText('No responde.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reconectar' }))
    expect(service.reconnect).toHaveBeenCalled()
  })

  it('compacto (barra del brew): solo ícono con nombre accesible', () => {
    render(<ScaleChip compact />)
    set({ s: 'reconectando', attempt: 1 })
    expect(screen.getByRole('button', { name: 'Reconectando…' })).toHaveAttribute('data-scale-state', 'reconectando')
  })

  it('con "Sin báscula" no aparece', () => {
    model = 'none'
    const { container } = render(<ScaleChip />)
    expect(container).toBeEmptyDOMElement()
  })
})
