/// <reference types="web-bluetooth" />
'use client'
/**
 * P-19 bloque B · transporte real con Web Bluetooth (referencia: P-19 §3.1). Todo lo de `navigator.bluetooth` vive aquí.
 * - `pick()` abre el selector: solo desde un toque del usuario (Chrome lo exige).
 * - Cada `connect()` vuelve a pedir servicio y características: tras desconectar quedan inválidas.
 * - Cada notificación se copia: Chrome reutiliza el buffer del DataView.
 * - Los comandos van en cola, uno a la vez (GATT no admite operaciones en paralelo).
 */
import { BOOKOO } from './bookoo'

export interface ScaleTransport {
  /** Abre el selector de Chrome. Requiere gesto del usuario. */
  pick(): Promise<void>
  /** Conecta al dispositivo ya elegido, sin selector. */
  connect(): Promise<void>
  disconnect(): void
  /** Serializado: un comando a la vez. */
  write(bytes: Uint8Array): Promise<void>
  onBytes(cb: (b: Uint8Array, tMs: number) => void): () => void
  onDisconnect(cb: () => void): () => void
  readonly deviceName: string | null
  /** Hay un dispositivo elegido en esta sesión (tras recargar la app hay que elegir otra vez). */
  readonly hasDevice: boolean
}

export interface BluetoothSupport {
  supported: boolean
  secure: boolean
  /** Si el navegador no sabe decir si el Bluetooth está encendido, se asume que sí. */
  available: boolean
}

export async function checkBluetooth(): Promise<BluetoothSupport> {
  if (typeof window === 'undefined') return { supported: false, secure: false, available: false }
  const secure = window.isSecureContext
  const bt = typeof navigator !== 'undefined' ? navigator.bluetooth : undefined
  if (!bt) return { supported: false, secure, available: false }
  let available = true
  try {
    if (typeof bt.getAvailability === 'function') available = await bt.getAvailability()
  } catch {
    available = true
  }
  return { supported: true, secure, available }
}

/** Avisa cuando el Bluetooth del teléfono se enciende o se apaga (si el navegador lo soporta). */
export function onAvailabilityChange(cb: () => void): () => void {
  const bt = typeof navigator !== 'undefined' ? navigator.bluetooth : undefined
  if (!bt || typeof bt.addEventListener !== 'function') return () => undefined
  bt.addEventListener('availabilitychanged', cb)
  return () => bt.removeEventListener('availabilitychanged', cb)
}

export function createWebBluetoothTransport(): ScaleTransport {
  let device: BluetoothDevice | null = null
  let cmd: BluetoothRemoteGATTCharacteristic | null = null
  let queue: Promise<unknown> = Promise.resolve()
  const bytesCbs = new Set<(b: Uint8Array, t: number) => void>()
  const discCbs = new Set<() => void>()

  const onValue = (e: Event) => {
    const dv = (e.target as BluetoothRemoteGATTCharacteristic).value
    if (!dv) return
    const b = new Uint8Array(dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength))
    const t = performance.now()
    bytesCbs.forEach((cb) => cb(b, t))
  }
  const onGattDisconnected = () => discCbs.forEach((cb) => cb())

  return {
    get deviceName() {
      return device?.name ?? null
    },
    get hasDevice() {
      return device !== null
    },
    async pick() {
      const picked = await navigator.bluetooth.requestDevice({
        filters: [{ services: [BOOKOO.serviceUuid] }, { namePrefix: 'BOOKOO' }], // P-116: se anuncia como BOOKOO_SC …
        optionalServices: [BOOKOO.serviceUuid, 'device_information'],
      })
      device?.removeEventListener('gattserverdisconnected', onGattDisconnected)
      device = picked
      device.addEventListener('gattserverdisconnected', onGattDisconnected)
    },
    async connect() {
      if (!device?.gatt) throw new DOMException('Sin dispositivo elegido', 'NotFoundError')
      const server = await device.gatt.connect()
      const svc = await server.getPrimaryService(BOOKOO.serviceUuid)
      const weight = await svc.getCharacteristic(BOOKOO.weightCharUuid)
      const command = await svc.getCharacteristic(BOOKOO.commandCharUuid)
      weight.addEventListener('characteristicvaluechanged', onValue)
      await weight.startNotifications()
      if (command.properties.notify) {
        // P-115: en el spike no llegó ninguno; se registran y la lógica los ignora
        command.addEventListener('characteristicvaluechanged', onValue)
        await command.startNotifications()
      }
      cmd = command
    },
    disconnect() {
      cmd = null
      if (device?.gatt?.connected) device.gatt.disconnect()
    },
    write(bytes) {
      const run = async () => {
        if (!cmd) throw new DOMException('Sin conexión', 'NetworkError')
        const data = Uint8Array.from(bytes)
        if (cmd.properties.write) await cmd.writeValueWithResponse(data)
        else await cmd.writeValueWithoutResponse(data)
      }
      const p = queue.then(run, run)
      queue = p.catch(() => undefined)
      return p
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
  }
}
