'use client'

import { useState } from 'react'
import { ChevronDown, ChevronUp, Sun } from 'lucide-react'
import { Banner, Button, RecipeParams, SegmentedControl, StepTimeline, TopBar, type TimelineStep } from '@/components'
import { formatNumber } from '@/lib/format'
import type { RecipeVersion } from '@/lib/schemas/recipe-seed'
import { METHOD_LABEL } from '@/features/home/monthly-stats'
import { STEP_ICON } from '../icons'
import { goalText, stepStartText } from '../step-view'
import { GoalLine } from './GoalLine'
import { WATER_USE_LABEL, type BrewWater } from '../water-view'

/**
 * Vista previa (DS §4.3.a, Figma 02 · 8:87) con la spec P-15: un solo tiempo por paso y una sola
 * meta (D-25), agua total a calentar con desglose y "Base de hoy" (D-22).
 * TODO(ds-pendiente): P-29 — Figma no tiene frame de la vista previa con agua total.
 */
export function Preview({
  recipe,
  water,
  onChooseBlend,
  onBack,
  onStart,
}: {
  recipe: RecipeVersion
  water: BrewWater
  onChooseBlend: (id: string) => void
  onBack: () => void
  onStart: () => void
}) {
  const [showWater, setShowWater] = useState(false)
  const p = recipe.params
  const goal = goalText(p)
  const steps: TimelineStep[] = p.steps.map((s) => ({
    id: s.id,
    name: s.name,
    kind: s.type === 'prep' ? 'prep' : 'timed',
    icon: STEP_ICON[s.icon],
    goal: s.targetG ? String(s.targetG) : undefined,
    // D-25: solo el momento de inicio ("0:45"), nunca la ventana
    windowText: stepStartText(s) ?? undefined,
  }))
  const plan = water.plan

  return (
    <div className="flex min-h-dvh flex-col gap-3 px-5 pt-2 pb-6">
      <TopBar onBack={onBack} meta={METHOD_LABEL[recipe.method]} />
      <section className="flex flex-col gap-0.5 pt-3">
        <h1 className="t-title-lg text-fg">{recipe.name}</h1>
        <p className="t-label pt-2 text-fg-3">Meta</p>
        <GoalLine params={p} />
        <p className="t-caption text-fg-2">
          {goal ? 'Desde el primer vertido hasta la última gota.' : 'La fuente no publica un tiempo total: tu primera taza es la calibración.'}
        </p>
      </section>

      {plan ? (
        <section className="flex flex-col gap-2 rounded-tile bg-surface-2 p-4" aria-labelledby="agua-total">
          <h2 id="agua-total" className="t-label text-fg-3">
            Agua total a calentar
          </h2>
          <p className="flex items-baseline gap-1.5 text-fg">
            <span className="t-num-lg">{formatNumber(plan.kettleTotalG)}</span>
            <span className="t-title">g</span>
          </p>
          {plan.separateG ? (
            <p className="t-caption text-fg-2">
              Y <span className="num">{formatNumber(plan.separateG)}</span> g aparte, de agua tibia, para el remojo del filtro.
            </p>
          ) : null}
          {water.options.length > 1 ? (
            <SegmentedControl
              aria-label="Base de hoy"
              options={water.options.map((o) => ({ value: o.id, label: o.baseLabel }))}
              value={water.blendId ?? water.options[0]!.id}
              onChange={onChooseBlend}
            />
          ) : null}
          {water.split ? (
            <p className="t-body text-fg">
              <span className="num">{water.split.baseG}</span> g de {water.split.baseLabel} + <span className="num">{water.split.tesaliaG}</span> g de
              Tesalia
            </p>
          ) : null}
          <Button
            variant="tertiary"
            size="md"
            icon={showWater ? ChevronUp : ChevronDown}
            aria-expanded={showWater}
            onClick={() => setShowWater((v) => !v)}
          >
            {showWater ? 'Ocultar desglose' : 'Ver desglose'}
          </Button>
          {showWater ? (
            <RecipeParams
              rows={plan.items.map((i) => ({ label: WATER_USE_LABEL[i.kind], value: formatNumber(i.g), unit: 'g' }))}
            />
          ) : null}
          <p className="t-caption text-fg-3">Lo que no es la receta es un punto de partida: pesa el hervidor antes y después una vez.</p>
        </section>
      ) : null}

      {p.warnings.map((w) => (
        <Banner key={w} tone="warning">
          {w}
        </Banner>
      ))}
      <StepTimeline steps={steps} className="pt-3" />
      <div className="flex-1" />
      <p className="t-caption flex items-center gap-2 text-fg-2">
        <Sun size={18} strokeWidth={1.5} aria-hidden="true" />
        La pantalla se mantiene encendida mientras preparas.
      </p>
      <Button size="xl" fullWidth onClick={onStart}>
        Empezar
      </Button>
    </div>
  )
}
