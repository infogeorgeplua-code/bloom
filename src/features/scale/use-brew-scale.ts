'use client'
/**
 * P-19 bloque C · conecta Brew Mode con la báscula. Brew Mode se vuelve a pintar en cada cuadro mientras
 * corre el tiempo, así que el peso se lee del controlador en cada render (sin pasar por estado de React).
 */
import { useEffect, useRef, useState } from 'react'
import { currentElapsed, type BrewStatus } from '@/features/brew-mode/brew-machine'
import { useBrewStore } from '@/features/brew-mode/brew-store'
import type { BrewScaleRecord } from '@/lib/offline-db'
import type { RecipeVersion } from '@/lib/schemas/recipe-seed'
import { createBrewScaleController, type BrewScaleController, type BrewScaleLive } from './brew-scale-controller'
import { announce, getScaleService, vibrate } from './scale-instance'
import { scaleHapticsEnabled, useScale } from './use-scale'
import { useScaleStore } from './useScaleStore'

let active: BrewScaleController | null = null

/** Lo que midió la báscula en el brew en curso; lo usa el guardado de la BrewSession. */
export function activeBrewScaleRecord(durationMs: number): BrewScaleRecord | null {
  return active?.record(durationMs) ?? null
}

export interface BrewScaleView {
  /** Hay báscula conectada y enviando lecturas: el anillo puede guiar por peso */
  on: boolean
  live: BrewScaleLive
}

export function useBrewScale(recipe: RecipeVersion, nowEpochMs: () => number): BrewScaleView {
  const { setting } = useScale()
  const conn = useScaleStore((s) => s.conn.s)
  const [controller, setController] = useState<BrewScaleController | null>(null)
  const status = useBrewStore((s) => s.state.status)
  const stepIndex = useBrewStore((s) => s.state.lastStepIndex)
  const prevStatus = useRef<BrewStatus>(status)
  const prevStep = useRef<number | null>(stepIndex)

  useEffect(() => {
    const c = createBrewScaleController({ service: getScaleService(), vibrate, announce, haptics: scaleHapticsEnabled })
    c.begin({ method: recipe.method, params: recipe.params })
    c.setElapsedFn((perfMs) => {
      const st = useBrewStore.getState().state
      if (st.t0EpochMs === null) return null
      return currentElapsed(st, nowEpochMs() - (performance.now() - perfMs))
    })
    active = c
    // El controlador vive fuera de React; el estado solo avisa que ya existe
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setController(c)
    return () => {
      c.dispose()
      if (active === c) active = null
    }
  }, [recipe, nowEpochMs])

  useEffect(() => {
    controller?.onStatus(prevStatus.current, status)
    prevStatus.current = status
  }, [controller, status])

  useEffect(() => {
    const prev = prevStep.current
    if (prev !== null && stepIndex !== null && prev !== stepIndex) controller?.onStepChange(prev)
    prevStep.current = stepIndex
  }, [controller, stepIndex])

  // Al terminar, cierra el último vertido con el peso de ese momento
  useEffect(() => {
    if ((status === 'finished' || status === 'post') && prevStep.current !== null) controller?.onStepChange(prevStep.current)
  }, [controller, status])

  const live = controller?.live() ?? { weightG: null, flowGps: null, atMs: null }
  const on = !!setting && setting.model !== 'none' && conn === 'conectada' && live.weightG !== null
  return { on, live }
}
