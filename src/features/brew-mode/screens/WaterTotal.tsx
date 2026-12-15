'use client'

import { RecipeParams, SegmentedControl } from '@/components'
import { formatNumber } from '@/lib/format'
import type { RecipeParams as Params } from '@/lib/schemas/recipe-seed'
import { DisclosureRow } from '@/features/recipes/DisclosureRow'
import { WATER_USE_LABEL, type BrewWater } from '../water-view'

/**
 * Agua total a calentar con su desglose cerrado (George, 13 dic): extracción, enjuague,
 * precalentar la taza, margen y el total. Reemplaza el bloque de la vista previa, que ya no existe.
 * La "Mezcla de hoy" y el reparto de la mezcla quedan dentro del desglose (P-17 bloque C).
 */
export function WaterTotal({
  water,
  params,
  label = 'agua a calentar',
  show = 'hervidor',
  onChooseBlend,
  className,
}: {
  /** receta: la fila dice el agua de la receta y el total va en el desglose (Tu receta). hervidor: el total a calentar (Prepara) */
  show?: 'receta' | 'hervidor'
  water: BrewWater
  params: Params
  label?: string
  onChooseBlend?: (id: string) => void
  className?: string
}) {
  const plan = water.plan
  if (!plan) return null
  return (
    <DisclosureRow label={label} value={formatNumber(show === 'receta' ? params.waterG : plan.kettleTotalG)} unit="g" className={className}>
      <div className="flex flex-col gap-2">
        <RecipeParams
          rows={[
            ...plan.items.map((i) => ({ label: WATER_USE_LABEL[i.kind], value: formatNumber(i.g), unit: 'g' })),
            { label: 'Total', value: formatNumber(plan.kettleTotalG), unit: 'g' },
          ]}
        />
        {plan.separateG ? (
          <p className="t-caption text-fg-2">
            Y <span className="num">{formatNumber(plan.separateG)}</span> g aparte, de agua tibia, para el remojo del filtro.
          </p>
        ) : null}
        {water.options.length > 1 && onChooseBlend ? (
          <SegmentedControl
            aria-label="Mezcla de hoy"
            options={water.options.map((o) => ({ value: o.id, label: o.label }))}
            value={water.blendId ?? water.options[0]!.id}
            onChange={onChooseBlend}
          />
        ) : null}
        {water.split ? (
          <p className="t-body text-fg">
            <span className="num">{formatNumber(water.split.baseG)}</span> g de {water.split.baseLabel} +{' '}
            <span className="num">{formatNumber(water.split.addG)}</span> g de {water.split.addLabel}
          </p>
        ) : null}
        {/* P-17 §7.2: aviso de alcalinidad en Floral o frutal. TODO(ds-pendiente): P-48, sin frame de Figma para el agua */}
        {water.notice ? <p className="t-caption text-fg-2">{water.notice}</p> : null}
        {/* P-16 (P-60): el plan de agua no suma la dilución final; se dice aparte, con el texto del seed */}
        {params.bypass ? <p className="t-caption text-fg-2">Al final, dilución: {params.bypass.text}</p> : null}
      </div>
    </DisclosureRow>
  )
}
