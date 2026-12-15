'use client'

import { shownWarnings } from '@/features/make-coffee/motor-recipe'
import { useState } from 'react'
import { ChevronDown, ChevronUp, Timer } from 'lucide-react'
import { Banner, Button, RecipeParams, SegmentedControl, StepTimeline, TopBar, type TimelineStep } from '@/components'
import { formatDuration, formatNumber } from '@/lib/format'
import type { RecipeVersion } from '@/lib/schemas/recipe-seed'
import { METHOD_LABEL } from '@/features/home/monthly-stats'
import { STEP_ICON } from '../icons'
import { goalText, stepStartText } from '../step-view'
import { WATER_USE_LABEL, type BrewWater } from '../water-view'
import { AuthorCoffeeSection, GearHeadline, GearSection } from '@/features/recipes/RecipeGear'
import type { RecipeLike, UserGear } from '@/lib/recipe-equipment'

/**
 * Vista previa (DS §4.3.a, Figma 02 · 8:87) con la spec P-15: un solo tiempo por paso y una sola
 * meta (D-25), agua total a calentar con desglose y "Base de hoy" (D-22).
 * TODO(ds-pendiente): P-29 — Figma no tiene frame de la vista previa con agua total.
 * P-16: arriba el aviso de implementos; abajo "Implementos" y "Café del autor" (P-48: sin frame).
 */
export function Preview({
  recipe,
  water,
  onChooseBlend,
  onBack,
  onStart,
  gearRecipe = null,
  gear = null,
}: {
  recipe: RecipeVersion
  /** La receta con sus implementos resueltos (equipmentFor), y tu equipo */
  gearRecipe?: RecipeLike | null
  gear?: UserGear | null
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
      </section>
      <GearHeadline recipe={gearRecipe} />

      {plan ? (
        <section className="flex flex-col gap-2 rounded-tile bg-surface-2 p-4" aria-labelledby="agua-total">
          {/* George (1 dic): rótulo y total en una fila */}
          <div className="flex items-center justify-between gap-3">
            <h2 id="agua-total" className="t-label text-fg-3">
              Agua total a calentar
            </h2>
            <p className="flex shrink-0 items-baseline gap-1 text-fg">
              <span className="t-num-lg">{formatNumber(plan.kettleTotalG)}</span>
              <span className="t-title">g</span>
            </p>
          </div>
          {plan.separateG ? (
            <p className="t-caption text-fg-2">
              Y <span className="num">{formatNumber(plan.separateG)}</span> g aparte, de agua tibia, para el remojo del filtro.
            </p>
          ) : null}
          {water.options.length > 1 ? (
            <SegmentedControl
              aria-label="Mezcla de hoy"
              options={water.options.map((o) => ({ value: o.id, label: o.label }))}
              value={water.blendId ?? water.options[0]!.id}
              onChange={onChooseBlend}
            />
          ) : null}
          {water.split ? (
            <p className="t-body text-center text-fg">
              <span className="num">{water.split.baseG}</span> g de {water.split.baseLabel} + <span className="num">{water.split.addG}</span> g de{' '}
              {water.split.addLabel}
            </p>
          ) : null}
          {/* P-16 (P-60): el plan de agua no suma la dilución final; se dice aparte, con el texto del seed */}
          {p.bypass ? <p className="t-caption text-fg-2">Al final, dilución: {p.bypass.text}</p> : null}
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
        </section>
      ) : null}

      {shownWarnings(p.warnings).map((w) => (
        <Banner key={w} tone="warning">
          {w}
        </Banner>
      ))}
      <StepTimeline steps={steps} className="pt-3" />
      {/* George (1 dic): la meta cierra la tabla de pasos en lugar de ir arriba */}
      <div className="flex min-h-14 items-center gap-3 border-b border-line py-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-pill bg-surface-2 text-fg-2">
          <Timer size={18} strokeWidth={1.5} aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="t-body font-medium text-fg">Tiempo total</span>
          {goal ? null : <span className="t-caption text-fg-3">La fuente no publica un tiempo total: tu primera taza es la calibración.</span>}
        </span>
        {p.totalMaxS !== null ? (
          <span className="t-body shrink-0 text-fg-2">
            antes de <span className="t-num-sm text-fg">{formatDuration(p.totalMaxS)}</span>
          </span>
        ) : (
          <span className="t-num-sm shrink-0 text-fg">—</span>
        )}
      </div>
      <GearSection recipe={gearRecipe} gear={gear} />
      <AuthorCoffeeSection recipe={gearRecipe} />
      <div className="flex-1" />
      <Button size="xl" fullWidth onClick={onStart}>
        Empezar
      </Button>
    </div>
  )
}
