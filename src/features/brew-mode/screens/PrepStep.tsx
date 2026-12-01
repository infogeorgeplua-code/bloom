import { ListChecks } from 'lucide-react'
import { Button, RecipeParams, TopBar } from '@/components'
import { StepProgress } from './StepProgress'
import { formatNumber } from '@/lib/format'
import type { RecipeVersion } from '@/lib/schemas/recipe-seed'
import { STEP_ICON } from '../icons'
import { tempValue } from '../step-view'
import { fillTemplate, templateVars, type BrewWater } from '../water-view'

const POINT_LABEL = { hervidor: 'temperatura del agua', camara_superior: 'temperatura en la cámara superior', esfera_inferior: 'temperatura en la esfera', caldera: 'temperatura de la caldera' } as const

/** Paso de preparación (DS §4.3.b, Figma 03 · 8:171). Sin anillo ni tiempo total. */
export function PrepStep({
  recipe,
  water,
  prepIndex,
  onClose,
  onDone,
}: {
  recipe: RecipeVersion
  water: BrewWater
  prepIndex: number
  onClose: () => void
  onDone: () => void
}) {
  const p = recipe.params
  const preps = p.steps.filter((s) => s.type === 'prep')
  // Un brew retomado de antes de unir pasos puede traer un índice mayor
  const index = Math.min(prepIndex, preps.length - 1)
  const step = preps[index]!
  const isLastPrep = index === preps.length - 1
  const stepNumber = p.steps.indexOf(step) + 1

  return (
    <div className="flex min-h-dvh flex-col gap-3 px-5 pt-2 pb-6">
      <TopBar onClose={onClose} />
      <StepProgress total={p.steps.length} current={stepNumber} />
      <h1 className="t-title-lg step-enter flex items-center gap-2.5 pt-2 text-fg" key={step.id}>
        {(() => {
          const Icon = step.icon === 'list-checks' ? ListChecks : STEP_ICON[step.icon]
          return <Icon size={28} strokeWidth={1.5} aria-hidden="true" />
        })()}
        {step.name}
      </h1>
      {/* Plantillas de agua (spec P-15 §4.3): "Mezcla 436 g de Dasani y 54 g de Tesalia (490 g)" */}
      {/* Una línea por acción (preparación unida, George 30 nov) */}
      {(step.instruction ? fillTemplate(step.instruction, templateVars(water)).split('\n') : []).map((line) => (
        <p key={line} className="t-body-lg text-fg">
          {line}
        </p>
      ))}
      {index === 0 ? (
        <RecipeParams
          className="[&>div]:border-b [&>div]:border-line"
          rows={[
            { label: 'de café', value: formatNumber(p.doseG), unit: 'g' },
            ...(p.grind.clicks
              ? [{ label: `molienda ${p.grind.descriptor}`, value: formatNumber(p.grind.clicks), unit: 'clicks' }]
              : []),
            ...(p.tempC !== null || p.tempRangeC ? [{ label: POINT_LABEL[p.tempPoint], value: tempValue(p), unit: '°C' }] : []),
          ]}
        />
      ) : null}
      {index === 0 && p.grind.clicks ? (
        // S-15: los clicks son un punto de partida hasta que exista Setup (fase 3)
        <p className="t-caption text-fg-3">Clicks: punto de partida; ajusta a tu molino.</p>
      ) : null}
      <div className="flex-1" />
      {isLastPrep ? (
        <p className="t-caption text-center text-fg-2">Al tocar Listo empieza una cuenta de 3 segundos.</p>
      ) : null}
      <Button size="xl" fullWidth onClick={onDone}>
        Listo
      </Button>
    </div>
  )
}
