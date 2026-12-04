import { ListChecks } from 'lucide-react'
import { Button, RecipeParams, TopBar } from '@/components'
import { StepProgress } from './StepProgress'
import { formatNumber } from '@/lib/format'
import type { RecipeVersion } from '@/lib/schemas/recipe-seed'
import { STEP_ICON } from '../icons'
import { tempValue } from '../step-view'
import { fillTemplate, templateVars, type BrewWater } from '../water-view'
import { postSteps, prepSteps } from '../brew-machine'
import { formatDuration } from '@/lib/format'
import { PrepGearLine, StepGearChips } from '@/features/recipes/RecipeGear'
import type { RecipeLike, UserGear } from '@/lib/recipe-equipment'

const POINT_LABEL = { hervidor: 'temperatura del agua', camara_superior: 'temperatura en la cámara superior', esfera_inferior: 'temperatura en la esfera', caldera: 'temperatura de la caldera' } as const

/**
 * Paso de preparación (DS §4.3.b, Figma 03 · 8:171). Sin anillo ni tiempo total.
 * P-16: también los pasos `post` (dilución final), con el reloj ya detenido: "Listo" avanza y el
 * último dice "Terminar brew". El primer paso muestra "Ten a mano" y cada paso sus implementos.
 */
export function PrepStep({
  recipe,
  water,
  prepIndex,
  onClose,
  onDone,
  phase = 'prep',
  brewElapsedMs = null,
  onFinish,
  gearRecipe = null,
  gear = null,
}: {
  recipe: RecipeVersion
  water: BrewWater
  prepIndex: number
  onClose: () => void
  onDone: () => void
  /** 'post': pasos después del último con tiempo (P-16) */
  phase?: 'prep' | 'post'
  /** Tiempo del brew fijado al terminar los pasos con tiempo (solo post) */
  brewElapsedMs?: number | null
  /** "Terminar brew" en el último paso post */
  onFinish?: () => void
  gearRecipe?: RecipeLike | null
  gear?: UserGear | null
}) {
  const p = recipe.params
  const post = phase === 'post'
  const preps = post ? postSteps(p) : prepSteps(p)
  // Un brew retomado de antes de unir pasos puede traer un índice mayor
  const index = Math.min(prepIndex, preps.length - 1)
  const step = preps[index]!
  const isLastPrep = index === preps.length - 1
  const stepNumber = p.steps.indexOf(step) + 1
  const first = !post && index === 0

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
      {post && brewElapsedMs !== null ? (
        <p className="t-caption text-fg-2">
          Tiempo del brew: <span className="num">{formatDuration(brewElapsedMs / 1000)}</span>
        </p>
      ) : null}
      {/* P-16: lo que usa la receta, desde el primer paso */}
      {first ? <PrepGearLine recipe={gearRecipe} /> : null}
      {/* George (1 dic): el primer paso, todo en tabla: agua, temperatura, café y molienda */}
      {first ? (
        <RecipeParams
          className="[&>div]:border-b [&>div]:border-line"
          rows={[
            ...(water.plan ? [{ label: 'agua a calentar', value: formatNumber(water.plan.kettleTotalG), unit: 'g' }] : []),
            ...(water.split
              ? [
                  { label: `de ${water.split.baseLabel}`, value: formatNumber(water.split.baseG), unit: 'g' },
                  { label: 'de Tesalia', value: formatNumber(water.split.tesaliaG), unit: 'g' },
                ]
              : []),
            ...(water.plan?.separateG ? [{ label: 'aparte, agua tibia', value: formatNumber(water.plan.separateG), unit: 'g' }] : []),
            ...(p.tempC !== null || p.tempRangeC ? [{ label: POINT_LABEL[p.tempPoint], value: tempValue(p), unit: '°C' }] : []),
            { label: 'de café', value: formatNumber(p.doseG), unit: 'g' },
            ...(p.grind.clicks
              ? [{ label: `molienda ${p.grind.descriptor}`, value: formatNumber(p.grind.clicks), unit: 'clicks' }]
              : []),
          ]}
        />
      ) : null}
      {/* Plantillas de agua (spec P-15 §4.3); una acción por fila (George, 30 nov y 1 dic) */}
      <ul className="m-0 flex list-none flex-col p-0" aria-label="Qué hacer">
        {(step.instruction ? fillTemplate(step.instruction, templateVars(water)).split('\n') : []).map((line) => (
          <li key={line} className="t-body-lg border-b border-line py-3 text-fg">
            {line}
          </li>
        ))}
      </ul>
      <StepGearChips recipe={gearRecipe} gear={gear} stepId={step.id} className="justify-start" />
      {first && p.grind.clicks ? (
        // S-15: los clicks son un punto de partida hasta que exista Setup (fase 3)
        <p className="t-caption text-fg-3">Clicks: punto de partida; ajusta a tu molino.</p>
      ) : null}
      <div className="flex-1" />
      {isLastPrep && !post ? (
        <p className="t-caption text-center text-fg-2">Al tocar Listo empieza una cuenta de 3 segundos.</p>
      ) : null}
      {post && isLastPrep ? (
        <Button size="xl" fullWidth onClick={onFinish}>
          Terminar brew
        </Button>
      ) : (
        <Button size="xl" fullWidth onClick={onDone}>
          Listo
        </Button>
      )}
    </div>
  )
}
