/**
 * P-19 bloque B · textos y estados de la báscula para las pantallas (lógica pura).
 */
import { BluetoothConnected, BluetoothOff, BluetoothSearching, Bluetooth, type LucideIcon } from 'lucide-react'
import { CONN_LABEL, ERROR_COPY } from '@/lib/scale/bookoo'
import type { ScaleSnapshot } from '@/lib/scale/scale-service'

/** P-19 §5: con menos de 20 % se avisa antes de un brew largo. */
export const LOW_BATTERY_PCT = 20

export interface ChipView {
  label: string
  /** Batería en % (solo conectada); se muestra en `.num`. */
  pct: number | null
  icon: LucideIcon
  /** Estado activo (conectada) para el chip seleccionado. */
  on: boolean
}

export function chipView(snap: Pick<ScaleSnapshot, 'conn' | 'batteryPct'>): ChipView {
  const s = snap.conn.s
  if (s === 'conectada') return { label: CONN_LABEL.conectada, pct: snap.batteryPct, icon: BluetoothConnected, on: true }
  const icon = s === 'conectando' || s === 'reconectando' || s === 'eligiendo' ? BluetoothSearching : s === 'desconectada' ? Bluetooth : BluetoothOff
  return { label: CONN_LABEL[s], pct: null, icon, on: false }
}

export function lowBattery(snap: Pick<ScaleSnapshot, 'conn' | 'batteryPct'>): boolean {
  return snap.conn.s === 'conectada' && snap.batteryPct !== null && snap.batteryPct < LOW_BATTERY_PCT
}

/** Por qué no se puede usar la báscula en este teléfono o navegador; null si sí se puede. */
export function blockedText(snap: Pick<ScaleSnapshot, 'conn'>): string | null {
  const c = snap.conn
  if (c.s === 'bluetooth_apagado') return 'Enciende el Bluetooth del teléfono.'
  if (c.s === 'sin_soporte') return c.why === 'https' ? ERROR_COPY.sin_gesto_o_https : ERROR_COPY.no_soportado
  return null
}

/** Qué botón principal ofrece la hoja de conexión. */
export type SheetAction = 'buscar' | 'reconectar' | 'desconectar' | 'esperar' | null

export function sheetAction(snap: Pick<ScaleSnapshot, 'conn' | 'hasDevice'>): SheetAction {
  switch (snap.conn.s) {
    case 'desconectada':
      return 'buscar'
    case 'perdida':
      return snap.hasDevice ? 'reconectar' : 'buscar'
    case 'conectada':
      return 'desconectar'
    case 'eligiendo':
    case 'conectando':
    case 'reconectando':
      return 'esperar'
    default:
      return null
  }
}

/** "Se apaga sola a los 30 min" (lo que informa la báscula: P-112). Bloom no lo cambia. */
export function standbyText(min: number | null): string | null {
  if (min === null || !Number.isFinite(min) || min <= 0) return null
  return `${Math.round(min)} min`
}
