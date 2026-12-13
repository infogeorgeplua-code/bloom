'use client'

import { useId, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { IconButton } from '@/components'

/**
 * Fila de parámetro (mismo trazo que RecipeParams) con un desglose que se abre con la flecha
 * (George, 13 dic: agua total y vertidos). Cerrado por defecto.
 * TODO(ds-pendiente): P-69 — sin frame de Figma para la fila con desglose: RecipeParams + IconButton.
 */
export function DisclosureRow({
  label,
  value,
  unit,
  children,
  className,
  sequence = false,
}: {
  /** Secuencia larga ("70 → 120 → … g"): texto más chico, con el rótulo antes, para que quepa en 390 px */
  sequence?: boolean
  label: string
  /** Número ya formateado, o una secuencia ("70 → 120 → 300") */
  value: ReactNode
  unit?: string
  children: ReactNode
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className={className}>
      <div className="flex items-center gap-4 py-1">
        {sequence ? (
          <p className="m-0 flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="t-body text-fg-2">{label}</span>
            <span className="num t-body text-fg">
              {value}
              {unit ? <span className="t-caption text-fg-2"> {unit}</span> : null}
            </span>
          </p>
        ) : (
          <>
            <p className="t-num-md m-0 flex min-w-20 shrink-0 items-baseline gap-2 text-fg">
              <span>{value}</span>
              {unit ? <span className="t-caption -ml-1 text-fg-2">{unit}</span> : null}
            </p>
            <p className="t-body min-w-0 flex-1 text-fg-2">{label}</p>
          </>
        )}
        <IconButton
          variant="ghost"
          icon={open ? ChevronUp : ChevronDown}
          label={open ? `Ocultar desglose: ${label}` : `Ver desglose: ${label}`}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
        />
      </div>
      {open ? (
        // George (13 dic): el desglose abierto lleva un fondo apenas distinto para leerlo como un bloque
        <div id={id} className="mb-3 rounded-field bg-surface-2 px-3 py-1">
          {children}
        </div>
      ) : null}
    </div>
  )
}
