'use client'
/**
 * P-19 bloque B · Setup → Mi equipo → Báscula: modelo, firmware y "Probar conexión".
 * TODO(ds-pendiente): P-117 — Figma no tiene la sección Báscula; compuesta con SegmentedControl, TextField y Button.
 */
import { useState } from 'react'
import { Button, SegmentedControl, TextField } from '@/components'
import { setScaleFirmware, type BrewKit, type ScaleChoice } from '@/features/setup/brew-kit'
import { ScaleSheet } from './ScaleSheet'
import { applyScaleSetting, useScale } from './use-scale'

const MODEL_OPTIONS: Array<{ value: ScaleChoice; label: string }> = [
  { value: 'themis_mini', label: 'Themis Mini' },
  { value: 'themis_ultra', label: 'Themis Ultra' },
  { value: 'none', label: 'Sin báscula' },
]

export function ScaleSettings({ kit, onChange }: { kit: BrewKit; onChange: (next: BrewKit) => void }) {
  const { service } = useScale()
  const [fwText, setFwText] = useState(kit.scale.firmware ?? '')
  const [fwError, setFwError] = useState<string | undefined>(undefined)
  const [open, setOpen] = useState(false)

  const save = (next: BrewKit) => {
    applyScaleSetting(next.scale)
    onChange(next)
  }

  const commitFirmware = () => {
    const r = setScaleFirmware(kit, fwText)
    if (!r.ok) {
      setFwError('No reconozco esa versión. Escríbela como V1.4.3.')
      return
    }
    setFwError(undefined)
    if (r.kit.scale.firmware !== kit.scale.firmware) save(r.kit)
  }

  return (
    <div className="flex flex-col gap-3">
      <SegmentedControl
        aria-label="Báscula"
        options={MODEL_OPTIONS}
        value={kit.scale.model}
        onChange={(v) => {
          if (kit.scale.model === 'none' || v === 'none') service?.disconnect()
          save({ ...kit, scale: { ...kit.scale, model: v as ScaleChoice } })
        }}
      />
      {kit.scale.model === 'none' ? (
        <p className="t-caption text-fg-3">Brew Mode funciona por tiempo, como siempre.</p>
      ) : (
        <>
          <TextField
            label="Firmware (opcional)"
            value={fwText}
            onChange={(e) => setFwText(e.target.value)}
            onBlur={commitFirmware}
            error={fwError}
            autoComplete="off"
          />
          <p className="t-caption text-fg-3">
            Lo ves en la app Bookoo → Ajustes. Sin firmware, Bloom solo envía tara y temporizador.
          </p>
          <Button variant="secondary" onClick={() => setOpen(true)}>
            Probar conexión
          </Button>
          <ScaleSheet open={open} onOpenChange={setOpen} service={service} model={kit.scale.model} />
        </>
      )}
    </div>
  )
}
