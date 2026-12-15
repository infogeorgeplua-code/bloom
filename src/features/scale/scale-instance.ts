'use client'
/**
 * P-19 bloque B · la única instancia del servicio de la báscula en la app.
 * Con `?scale=fake[&trace=<nombre>]` (solo en desarrollo o con NEXT_PUBLIC_SCALE_FAKE=1) usa la báscula simulada.
 */
import { createFakeTransport, fakeScaleEnabled, FAKE_TRACES, type FakeTraceName } from '@/lib/scale/fake'
import { createScaleService, type ScaleService } from '@/lib/scale/scale-service'
import { readTrace } from '@/lib/scale/trace'
import { checkBluetooth, createWebBluetoothTransport, onAvailabilityChange, type ScaleTransport } from '@/lib/scale/web-bluetooth'

let instance: ScaleService | null = null
let liveRegion: HTMLElement | null = null

/** Región aria-live para los avisos de la báscula ("Se perdió la báscula. Reconectando"). */
function announce(text: string) {
  if (typeof document === 'undefined') return
  if (!liveRegion) {
    liveRegion = document.createElement('div')
    liveRegion.setAttribute('role', 'status')
    liveRegion.setAttribute('aria-live', 'polite')
    liveRegion.className = 'sr-only-text'
    document.body.appendChild(liveRegion)
  }
  liveRegion.textContent = ''
  liveRegion.textContent = text
}

function vibrate(pattern: readonly number[]) {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  try {
    navigator.vibrate([...pattern])
  } catch {
    // Sin vibración: el aviso visual basta
  }
}

/** `?scale=fake` → báscula simulada; `trace` elige la traza del spike (sin traza: un vertido sintético de 300 g). */
export function fakeRequest(search: string): { trace: FakeTraceName | null } | null {
  if (!fakeScaleEnabled()) return null
  const q = new URLSearchParams(search)
  if (q.get('scale') !== 'fake') return null
  const t = q.get('trace')
  return { trace: t && t in FAKE_TRACES ? (t as FakeTraceName) : null }
}

export function getScaleService(): ScaleService {
  if (instance) return instance
  const fake = typeof window === 'undefined' ? null : fakeRequest(window.location.search)
  let transport: ScaleTransport
  if (fake) {
    const name = fake.trace
    transport = createFakeTransport(
      name
        ? { loadTrace: async () => readTrace((await FAKE_TRACES[name]()).default) }
        : { synthetic: { toG: 300, gps: 5, startAfterMs: 3000 } },
    )
  } else {
    transport = createWebBluetoothTransport()
  }
  instance = createScaleService({
    transport,
    check: fake ? async () => ({ supported: true, secure: true, available: true }) : checkBluetooth,
    onAvailabilityChange: fake ? undefined : onAvailabilityChange,
    vibrate,
    announce,
  })
  return instance
}
