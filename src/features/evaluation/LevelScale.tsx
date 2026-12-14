'use client'

/**
 * Escala segmentada de 5 niveles (P-18 D-41): un radiogroup de 5 radios de 48 px, con los extremos
 * neutros debajo y, si aplica, "No lo percibo" / "No sé identificarlo" aparte. El nivel elegido también
 * se dice en texto (nunca solo por color).
 * TODO(ds-pendiente): P-88 — sin frame de Figma para la escala de 5: compuesta con los estilos de Chip.
 */
import { useRef, type KeyboardEvent } from 'react'
import { Chip } from '@/components'
import type { Answer, Level } from '@/lib/brew-review'
import { cn } from '@/lib/cn'

const LEVELS: readonly Level[] = [1, 2, 3, 4, 5]

export interface LevelScaleProps {
  /** Etiqueta del grupo para lectores de pantalla ("Aroma") */
  label: string
  value: Answer | undefined
  onChange: (value: Answer | undefined) => void
  levelLabel: Record<Level, string>
  anchors?: readonly [string, string]
  /** Muestra "No lo percibo" y "No sé identificarlo" */
  unknowns?: boolean
}

export function LevelScale({ label, value, onChange, levelLabel, anchors, unknowns = false }: LevelScaleProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const selected = typeof value === 'number' ? value : null

  const pick = (l: Level) => onChange(selected === l ? undefined : l)
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!dir) return
    e.preventDefault()
    const next = Math.min(4, Math.max(0, i + dir))
    onChange(LEVELS[next])
    refs.current[next]?.focus()
  }

  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label={label} className="flex gap-1">
        {LEVELS.map((l, i) => {
          const on = selected === l
          return (
            <button
              key={l}
              ref={(el) => {
                refs.current[i] = el
              }}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={levelLabel[l]}
              tabIndex={on || (selected === null && i === 0) ? 0 : -1}
              onClick={() => pick(l)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cn(
                'num t-body pressable h-12 flex-1 rounded-chip transition-colors duration-(--dur-fast) ease-(--ease-standard)',
                on ? 'bg-inverse text-fg-inverse' : selected !== null && l < selected ? 'bg-surface-3 text-fg' : 'bg-surface-2 text-fg-2',
              )}
            >
              {l}
            </button>
          )
        })}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="t-caption text-fg-3">{anchors?.[0] ?? levelLabel[1]}</span>
        <span className="t-caption font-medium text-fg" aria-live="polite">
          {selected !== null ? levelLabel[selected] : value === 'no_percibo' ? 'No lo percibo' : value === 'no_se' ? 'No sé identificarlo' : ''}
        </span>
        <span className="t-caption text-fg-3">{anchors?.[1] ?? levelLabel[5]}</span>
      </div>
      {unknowns ? (
        <div className="flex flex-wrap gap-2">
          <Chip selected={value === 'no_percibo'} onClick={() => onChange(value === 'no_percibo' ? undefined : 'no_percibo')}>
            No lo percibo
          </Chip>
          <Chip selected={value === 'no_se'} onClick={() => onChange(value === 'no_se' ? undefined : 'no_se')}>
            No sé identificarlo
          </Chip>
        </div>
      ) : null}
    </div>
  )
}
