import { ListChecks } from 'lucide-react'
import { Banner, Button, RecipeParams, TopBar } from '@/components'
import { StepProgress } from './StepProgress'
import { formatNumber, formatRatio } from '@/lib/format'
import { configById } from '@/features/make-coffee/motor-recipe'
import { WaterTotal } from './WaterTotal'
import type { RecipeVersion } from '@/lib/schemas/recipe-seed'
import { STEP_ICON } from '../icons'
import { tempValue } from '../step-view'
import { fillTemplate, templateVars, type BrewWater } from '../water-view'
import { postSteps, prepSteps } from '../brew-machine'
import { formatDuration } from '@/lib/format'
import { GearHeadline, PrepGearLine, StepGearChips } from '@/features/recipes/RecipeGear'
import type { RecipeLike, UserGear } from '@/lib/recipe-equipment'

/** Subtítulo del primer paso en recetas del motor (George, 13 dic): "Filtro: de papel" */
const FILTER_TEXT: Record<string, string> = { papel: 'de papel', able_kone: 'Able Kone (metálico)', metal_aeropress: 'disco metálico', tela: 'de tela' }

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
  onChooseBlend,
}: {
  recipe: RecipeVersion
  water: BrewWater
  /** "Base de hoy" dentro del desglose del agua */
  onChooseBlend?: (id: string) => void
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
  const motorConfig = p.motor ? configById(p.motor.configId) : null
  const filterLine = first && motorConfig ? `Filtro: ${FILTER_TEXT[motorConfig.config.filter] ?? motorConfig.config.filter}` : null

  return (
    <div className="flex min-h-dvh flex-col gap-3 px-5 pt-2 pb-6">
      <TopBar onClose={onClose} />
      <StepProgress total={p.steps.length} current={stepNumber} />
      <h1 className="t-title-lg step-enter flex items-center gap-2.5 pt-2 text-fg" key={step.id}>
        {(() => {
          const Icon = step.icon === 'list-checks' ? ListChecks : STEP_ICON[step.icon]
          return <Icon size={28} strokeWidth={1.5} aria-hidden="true" />
        })()}
        {/* George (13 dic): el primer paso se llama así en todas las recetas */}
        {first ? 'Preparando la magia' : step.name}
      </h1>
      {post && brewElapsedMs !== null ? (
        <p className="t-caption text-fg-2">
          Tiempo del brew: <span className="num">{formatDuration(brewElapsedMs / 1000)}</span>
        </p>
      ) : null}
      {/* P-16: lo que usa la receta, desde el primer paso */}
      {first && filterLine ? <p className="t-body text-fg">{filterLine}</p> : null}
      {/* Sin vista previa (George, 13 dic): el aviso de implementos (D-27) pasa al primer paso */}
      {first && !filterLine ? <GearHeadline recipe={gearRecipe} /> : null}
      {/* Avisos de la receta ("requiere calibración"), antes en la vista previa */}
      {first
        ? p.warnings.map((w) => (
            <Banner key={w} tone="warning">
              {w}
            </Banner>
          ))
        : null}
      {first && !filterLine ? <PrepGearLine recipe={gearRecipe} /> : null}
      {/* George (1 dic): el primer paso, todo en tabla: agua, temperatura, café y molienda */}
      {first ? (
        // George (13 dic): el agua conserva su desglose (ya no hay vista previa) y se suma el ratio
        <div className="flex flex-col divide-y divide-line border-b border-line">
          <WaterTotal water={water} params={p} onChooseBlend={onChooseBlend} />
          <RecipeParams
            className="[&>div]:border-b [&>div]:border-line [&>div:last-child]:border-b-0"
            rows={[
              ...(p.tempC !== null || p.tempRangeC ? [{ label: POINT_LABEL[p.tempPoint], value: tempValue(p), unit: '°C' }] : []),
              { label: 'de café', value: formatNumber(p.doseG), unit: 'g' },
              { label: 'ratio', value: formatRatio(p.waterG, p.doseG) },
              ...(p.grind.clicks
                ? [{ label: `molienda ${p.grind.descriptor}`, value: formatNumber(p.grind.clicks), unit: 'clicks' }]
                : []),
            ]}
          />
        </div>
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
