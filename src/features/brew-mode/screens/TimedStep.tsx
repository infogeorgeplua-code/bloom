import { Pause } from 'lucide-react'
import { ScaleChip } from '@/features/scale/ScaleChip'
import { Button, IconButton, InfoList, TimerRing, TopBar } from '@/components'
import { formatDuration } from '@/lib/format'
import { StepProgress } from './StepProgress'
import type { RecipeVersion } from '@/lib/schemas/recipe-seed'
import { STEP_ICON } from '../icons'
import type { TimedView } from '../step-view'
import { StepGearChips } from '@/features/recipes/RecipeGear'
import type { RecipeLike, UserGear } from '@/lib/recipe-equipment'
import { ringScaleFor, scaleStatus } from '@/features/scale/brew-scale'
import type { BrewScaleView } from '@/features/scale/use-brew-scale'

/**
 * Paso con tiempo (D-16, Figma 05 · 9:158) y último paso (D-17, Figma 08 · 9:324).
 * Jerarquía: meta de gramos > tiempo restante > nombre > propósito > técnica > después.
 * P-19 (George, 15 dic): con báscula, en los vertidos manda el peso real (instrucción · peso · "de 50").
 */
export function TimedStep({
  recipe,
  view,
  elapsedMs,
  paused,
  onExit,
  onPause,
  onFinish,
  hasPost = false,
  onTimedDone,
  gearRecipe = null,
  gear = null,
  scale = null,
}: {
  recipe: RecipeVersion
  view: TimedView
  elapsedMs: number
  paused: boolean
  onExit: () => void
  onPause: () => void
  onFinish: () => void
  /** P-16: siguen pasos post; el último paso con tiempo dice "Listo" y detiene el reloj */
  hasPost?: boolean
  onTimedDone?: () => void
  gearRecipe?: RecipeLike | null
  gear?: UserGear | null
  /** P-19: báscula conectada; en los vertidos el anillo guía por peso (tres zonas) */
  scale?: BrewScaleView | null
}) {
  const p = recipe.params
  const Icon = STEP_ICON[view.step.icon]
  const ringScale = scale ? ringScaleFor(p, view.index, recipe.method, scale.live, scale.on) : null

  return (
    <div className="flex min-h-dvh flex-col gap-3 px-5 pt-2 pb-6" aria-hidden={paused || undefined}>
      <TopBar
        variant="brew"
        windowText={p.totalMaxS === null ? '—' : formatDuration(p.totalMaxS)}
        elapsedText={formatDuration(elapsedMs / 1000)}
        onExit={onExit}
        extra={<ScaleChip compact />}
      />
      <StepProgress total={p.steps.length} current={view.index + 1} align="center" />
      <div key={view.step.id} className="step-enter flex flex-col gap-3">
        <h1 className="t-title-lg flex items-center justify-center gap-2.5 pt-2 text-fg">
          <Icon size={28} strokeWidth={1.5} aria-hidden="true" />
          {view.step.name}
        </h1>
        <TimerRing
          elapsedMs={view.ring.elapsedMs}
          durationMs={view.ring.durationMs}
          mode={view.ring.mode}
          primary={view.ring.primary}
          caption={view.ring.caption}
          status={ringScale ? scaleStatus(view.status) : view.status}
          scale={ringScale}
          paused={paused}
        />
        <StepGearChips recipe={gearRecipe} gear={gear} stepId={view.step.id} />
        <InfoList
          items={[
            { label: 'Propósito', value: view.step.purpose, emphasis: 'primary' },
            { label: 'Técnica', value: view.step.technique },
            { label: 'Después', value: view.after },
          ]}
        />
      </div>
      <div className="flex-1" />
      <div className="flex items-center justify-center gap-3">
        <IconButton label="Pausar" icon={Pause} size="xl" onClick={onPause} />
        {view.isLast && hasPost ? (
          <Button size="xl" className="flex-1" onClick={onTimedDone}>
            Listo
          </Button>
        ) : view.isLast ? (
          <Button size="xl" className="flex-1" onClick={onFinish}>
            Terminar brew
          </Button>
        ) : null}
      </div>
    </div>
  )
}
