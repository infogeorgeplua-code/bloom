'use client'
/**
 * P-19 bloque B · hoja de conexión de la báscula (P-19 §5). La usan Setup ("Probar conexión"),
 * "Preparando la magia" y la barra del brew.
 * TODO(ds-pendiente): P-117 — Figma no tiene la hoja de conexión; compuesta con BottomSheet, Banner y Button.
 */
import { BottomSheet, Banner, Button } from '@/components'
import { MODEL_LABEL, formatG } from '@/lib/scale/bookoo'
import type { ScaleService } from '@/lib/scale/scale-service'
import type { ScaleChoice } from '@/features/setup/brew-kit'
import { blockedText, chipView, lowBattery, sheetAction, standbyText } from './scale-view'
import { useScaleStore } from './useScaleStore'

export function ScaleSheet({
  open,
  onOpenChange,
  service,
  model,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  service: ScaleService | null
  model: ScaleChoice
}) {
  const snap = useScaleStore()
  const action = sheetAction(snap)
  const blocked = blockedText(snap)
  const view = chipView(snap)
  const standby = standbyText(snap.standbyMin)
  const title = model === 'none' ? 'Báscula' : MODEL_LABEL[model]

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={title} onClose={() => onOpenChange(false)} closeLabel="Cerrar">
      <div className="flex flex-col gap-4 pb-2">
        {snap.conn.s === 'conectada' ? (
          <div className="flex flex-col items-center gap-1 py-2" aria-live="polite">
            <span className="t-label text-fg-3">Peso</span>
            <span className="t-num-lg num text-fg">{snap.weightG === null ? '—' : formatG(snap.weightG, 1)}</span>
            <p className="t-caption text-fg-3">
              {snap.deviceName ?? 'Báscula'}
              {snap.batteryPct !== null ? (
                <>
                  {' · batería '}
                  <span className="num">{snap.batteryPct} %</span>
                </>
              ) : null}
            </p>
            {standby ? (
              <p className="t-caption text-fg-3">
                Se apaga sola a los <span className="num">{standby}</span>
              </p>
            ) : null}
          </div>
        ) : (
          <p className="t-body text-fg-2">
            {action === 'esperar' ? view.label : 'Enciende la báscula y cierra la app Bookoo si está abierta.'}
          </p>
        )}

        {blocked ? <Banner tone="warning">{blocked}</Banner> : null}
        {snap.errorText ? <Banner tone="warning">{snap.errorText}</Banner> : null}
        {lowBattery(snap) ? <Banner tone="warning">Carga la báscula antes de un brew largo.</Banner> : null}

        {action === 'buscar' ? (
          <>
            <Button onClick={() => service?.connect()}>Buscar báscula</Button>
            <p className="t-caption text-fg-3">
              Si la lista sale vacía, permite a Chrome usar los dispositivos cercanos en los ajustes del teléfono.
            </p>
          </>
        ) : null}
        {action === 'reconectar' ? <Button onClick={() => service?.reconnect()}>Reconectar</Button> : null}
        {action === 'esperar' ? (
          <Button loading disabled>
            {view.label}
          </Button>
        ) : null}
        {action === 'desconectar' ? (
          <Button variant="secondary" onClick={() => service?.disconnect()}>
            Desconectar
          </Button>
        ) : null}
        <p className="t-caption text-fg-3">El brew sigue por tiempo aunque la báscula se desconecte.</p>
      </div>
    </BottomSheet>
  )
}
