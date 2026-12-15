'use client'
/**
 * P-19 bloque B · estado de la báscula para las pantallas (Zustand). Llegan ~11 lecturas por segundo;
 * el store se actualiza como máximo una vez por cuadro (requestAnimationFrame) y cada componente
 * se suscribe solo a lo que muestra.
 */
import { create } from 'zustand'
import type { ScaleService, ScaleSnapshot } from '@/lib/scale/scale-service'

export const INITIAL_SCALE_SNAPSHOT: ScaleSnapshot = {
  conn: { s: 'desconectada' },
  error: null,
  errorText: null,
  weightG: null,
  flowGps: null,
  signKnown: true,
  batteryPct: null,
  standbyMin: null,
  deviceName: null,
  hasDevice: false,
}

export const useScaleStore = create<ScaleSnapshot>(() => INITIAL_SCALE_SNAPSHOT)

export interface FrameScheduler {
  request: (cb: () => void) => number
  cancel: (id: number) => void
}

const browserFrames: FrameScheduler = {
  request: (cb) => requestAnimationFrame(cb),
  cancel: (id) => cancelAnimationFrame(id),
}

/** Conecta el servicio con el store. Devuelve la función para soltarlo. */
export function bindScaleStore(service: ScaleService, frames: FrameScheduler = browserFrames): () => void {
  let frame: number | null = null
  const flush = () => {
    frame = null
    useScaleStore.setState(service.getSnapshot(), true)
  }
  const unsubscribe = service.subscribe(() => {
    if (frame === null) frame = frames.request(flush)
  })
  flush()
  return () => {
    unsubscribe()
    if (frame !== null) frames.cancel(frame)
    frame = null
  }
}
