'use client'
/**
 * P-19 bloque B · la única instancia del servicio de la báscula en la app.
 * Con `?scale=fake[&trace=<nombre>]` (solo en desarrollo o con NEXT_PUBLIC_SCALE_FAKE=1) usa la báscula simulada.
 */
import { createFakeTransport, fakeScaleEnabled, FAKE_TRACE_NAMES, type FakeTraceName } from '@/lib/scale/fake'
import { createScaleService, type ScaleService } from '@/lib/scale/scale-service'
import { readTrace } from '@/lib/scale/trace'
import { checkBluetooth, createWebBluetoothTransport, onAvailabilityChange, type ScaleTransport } from '@/lib/scale/web-bluetooth'

let instance: ScaleService | null = null
let liveRegion: HTMLElement | null = null

/** Región aria-live para los avisos de la báscula ("Se perdió la báscula. Reconectando"). */
export function announce(text: string) {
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

export function vibrate(pattern: readonly number[]) {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  try {
    navigator.vibrate([...pattern])
  } catch {
    // Sin vibración: el aviso visual basta
  }
}

/**
 * `?scale=fake` → báscula simulada; `trace` elige la traza del spike (sin traza: un vertido sintético de 300 g);
 * `from=<ms>` la deja quieta en ese punto hasta la tara + timer del brew (bloque C).
 */
export function fakeRequest(search: string): { trace: FakeTraceName | null; holdFromMs: number | undefined } | null {
  if (!fakeScaleEnabled()) return null
  const q = new URLSearchParams(search)
  if (q.get('scale') !== 'fake') return null
  const t = q.get('trace')
  const from = Number(q.get('from'))
  return { trace: t && (FAKE_TRACE_NAMES as readonly string[]).includes(t) ? (t as FakeTraceName) : null, holdFromMs: q.has('from') && Number.isFinite(from) ? from : undefined }
}

export function getScaleService(): ScaleService {
  if (instance) return instance
  const fake = typeof window === 'undefined' ? null : fakeRequest(window.location.search)
  let transport: ScaleTransport
  if (fake) {
    const name = fake.trace
    transport = createFakeTransport(
      name
        ? { loadTrace: async () => readTrace(await (await fetch(`/api/scale-trace/${name}`)).json()), holdFromMs: fake.holdFromMs }
        : { synthetic: { toG: 300, gps: 5, startAfterMs: 3000 }, holdFromMs: fake.holdFromMs },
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
