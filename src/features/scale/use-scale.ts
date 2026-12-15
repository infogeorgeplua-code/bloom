'use client'
/**
 * P-19 bloque B · lo que usan las pantallas: arranca el servicio una vez, lo conecta al store
 * mientras haya alguna pantalla que lo muestre y le pasa tu báscula de Mi equipo (modelo y firmware).
 * La conexión no se corta al cambiar de pantalla: el servicio vive mientras la app está abierta.
 */
import { useEffect, useState } from 'react'
import type { ScaleSetting } from '@/features/setup/brew-kit'
import { getBrewKit } from '@/lib/library-db'
import { getDb, getHapticsEnabled } from '@/lib/offline-db'
import type { ScaleService } from '@/lib/scale/scale-service'
import { getScaleService } from './scale-instance'
import { bindScaleStore } from './useScaleStore'

let users = 0
let unbind: (() => void) | null = null
let haptics = true

/** Vibración de Setup (Brew Mode la respeta también para "Para"). */
export const scaleHapticsEnabled = () => haptics

/** Pasa al servicio tu báscula de Mi equipo (lo llama Setup al guardar). */
export function applyScaleSetting(setting: ScaleSetting): void {
  getScaleService().configure({ model: setting.model, firmware: setting.firmware, haptics })
}

export function useScale(): { setting: ScaleSetting | null; service: ScaleService | null } {
  const [setting, setSetting] = useState<ScaleSetting | null>(null)
  const [service, setService] = useState<ScaleService | null>(null)

  useEffect(() => {
    const svc = getScaleService()
    svc.start()
    users++
    if (users === 1) unbind = bindScaleStore(svc)
    let alive = true
    const db = getDb()
    void Promise.all([getBrewKit(db), getHapticsEnabled(db)]).then(([kit, h]) => {
      haptics = h
      applyScaleSetting(kit.scale)
      if (!alive) return
      setSetting(kit.scale)
      setService(svc)
    })
    return () => {
      alive = false
      users--
      if (users === 0) {
        unbind?.()
        unbind = null
      }
    }
  }, [])

  return { setting, service }
}
