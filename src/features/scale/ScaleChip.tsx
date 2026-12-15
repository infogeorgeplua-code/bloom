'use client'
/**
 * P-19 bloque B · chip de la báscula ("Conectar báscula", "Báscula · 64 %", "Reconectando…").
 * Toca para abrir la hoja de conexión. Con "Sin báscula" en Mi equipo no aparece.
 * `compact` = indicador de la barra del brew (solo ícono y estado accesible).
 * TODO(ds-pendiente): P-117 — sin frame de Figma para el chip ni su lugar en la barra del brew; compuesto con Chip e IconButton.
 */
import { useState } from 'react'
import { Chip, IconButton } from '@/components'
import { ScaleSheet } from './ScaleSheet'
import { chipView, lowBattery } from './scale-view'
import { useScale } from './use-scale'
import { useScaleStore } from './useScaleStore'

export function ScaleChip({ compact = false }: { compact?: boolean }) {
  const { setting, service } = useScale()
  const conn = useScaleStore((s) => s.conn)
  const batteryPct = useScaleStore((s) => s.batteryPct)
  const [open, setOpen] = useState(false)
  if (!setting || setting.model === 'none') return null
  const view = chipView({ conn, batteryPct })
  const low = lowBattery({ conn, batteryPct })
  const name = view.pct !== null ? `${view.label} · ${view.pct} %` : view.label

  return (
    <>
      {compact ? (
        <IconButton icon={view.icon} label={name} variant="ghost" onClick={() => setOpen(true)} data-scale-state={conn.s} />
      ) : (
        <div className="flex flex-col items-start gap-1">
          <Chip icon={view.icon} selected={view.on} onClick={() => setOpen(true)} aria-label={name} data-scale-state={conn.s}>
            {view.label}
            {view.pct !== null ? (
              <>
                {' · '}
                <span className="num">{view.pct} %</span>
              </>
            ) : null}
          </Chip>
          {low ? <p className="t-caption text-warning">Carga la báscula antes de un brew largo.</p> : null}
        </div>
      )}
      <ScaleSheet open={open} onOpenChange={setOpen} service={service} model={setting.model} />
    </>
  )
}
