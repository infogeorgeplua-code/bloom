/**
 * P-16 · Implementos y café del autor en Vista previa, Ver receta y Brew Mode (D-26…D-28).
 * Solo muestra lo que devuelve recipe-equipment.ts: ningún texto se arma aquí con datos inferidos.
 * Un implemento que falta nunca bloquea: el estado es un aviso (✓ / aviso suave / neutro).
 * TODO(ds-pendiente): P-48 — Figma no tiene frames de implementos ni de café del autor; compuesto
 * con Banner, TrustBadge y filas de tabla. Los chips de paso usan el aspecto de Chip en solo lectura.
 */
import { Check, CircleHelp, TriangleAlert, type LucideIcon } from 'lucide-react'
import { Banner, TrustBadge } from '@/components'
import { cn } from '@/lib/cn'
import { EQUIPMENT_CATALOG } from '@/lib/recipes'
import {
  clicksOutOfRange,
  coffeeFitView,
  gearLines,
  grinderNote,
  headlineText,
  prepGearLine,
  stepGearChips,
  type GearState,
  type RecipeLike,
  type UserGear,
} from '@/lib/recipe-equipment'

const STATE: Record<GearState, { icon: LucideIcon; tone: string; sr: string }> = {
  tienes: { icon: Check, tone: 'text-success', sr: 'lo tienes' },
  variante: { icon: CircleHelp, tone: 'text-fg-3', sr: 'tienes otro modelo' },
  no_tienes: { icon: TriangleAlert, tone: 'text-warning', sr: 'no lo tienes' },
  sin_dato: { icon: CircleHelp, tone: 'text-fg-3', sr: 'sin marcar en Mi equipo' },
}

/** Arriba de la receta: "Esta receta usa Melodrip." con el estado de su fuente. */
export function GearHeadline({ recipe }: { recipe: RecipeLike | null }) {
  const text = recipe ? headlineText(recipe, EQUIPMENT_CATALOG) : null
  if (!recipe || !text) return null
  const statuses = (recipe.equipment?.items ?? [])
    .filter((it) => it.use === 'receta' && EQUIPMENT_CATALOG.find((c) => c.id === it.catalogId)?.kind === 'accesorio')
    .map((it) => it.status)
  const badge = statuses.length && statuses.every((s) => s === 'verificado') ? 'verificado' : statuses.every((s) => s !== 'pendiente') ? 'observado' : null
  return (
    <Banner tone="neutral">
      <span className="flex flex-wrap items-center gap-2">
        {text}
        {badge ? <TrustBadge status={badge} /> : null}
      </span>
    </Banner>
  )
}

function SourceLink({ source }: { source: string }) {
  if (!/^https?:\/\//.test(source)) return <span>{source}</span>
  let host = source
  try {
    host = new URL(source).hostname.replace(/^www\./, '')
  } catch {
    /* fuente sin URL válida: se muestra tal cual */
  }
  return (
    <a href={source} target="_blank" rel="noreferrer" className="underline underline-offset-2">
      {host}
    </a>
  )
}

/** Abajo de la receta: "Implementos" (gearLines, molino del autor y su agua). */
export function GearSection({
  recipe,
  gear,
  withGrinder = true,
  itemsOnly = false,
}: {
  recipe: RecipeLike | null
  gear: UserGear | null
  /** false en Ver receta: ahí la nota del molino va junto a la molienda (GrinderHint), no dos veces */
  withGrinder?: boolean
  /** George (13 dic): en Otras recetas solo los implementos, sin molino ni agua del autor */
  itemsOnly?: boolean
}) {
  if (!recipe?.equipment || !gear) return null
  const lines = gearLines(recipe, gear, EQUIPMENT_CATALOG)
  const grinder = withGrinder && !itemsOnly ? grinderNote(recipe, gear) : null
  const outOfRange = withGrinder && !itemsOnly ? clicksOutOfRange(recipe, gear) : null
  const water = itemsOnly ? null : recipe.equipment.water
  if (!lines.length && !grinder && !water) return null
  return (
    <section className="flex flex-col gap-2" aria-labelledby="implementos">
      <h2 id="implementos" className="t-label text-fg-3">
        Implementos
      </h2>
      <ul className="m-0 flex list-none flex-col p-0">
        {lines.map((l) => {
          const s = STATE[l.state]
          return (
            <li key={l.catalogId} className="flex items-start gap-3 border-b border-line py-3">
              <s.icon size={20} strokeWidth={1.5} className={cn('mt-0.5 shrink-0', s.tone)} aria-label={s.sr} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="t-body text-fg">
                  {l.label}
                  {l.use === 'opcional' ? <span className="t-caption text-fg-3"> · opcional</span> : null}
                </p>
                {l.detail ? <p className="t-caption text-fg-2">{l.detail}</p> : null}
                {l.message ? <p className={cn('t-caption', l.state === 'no_tienes' ? 'text-warning' : 'text-fg-2')}>{l.message}</p> : null}
                {l.whatItDoes ? <p className="t-caption text-fg-3">{l.whatItDoes}</p> : null}
                {l.note ? <p className="t-caption text-fg-3">{l.note}</p> : null}
              </div>
            </li>
          )
        })}
        {grinder ? (
          <li className="flex flex-col gap-1 border-b border-line py-3">
            <p className="t-body text-fg">Molino</p>
            <p className="t-caption text-fg-2">{grinder}</p>
          </li>
        ) : null}
        {water ? (
          <li className="flex flex-col gap-1 border-b border-line py-3">
            <p className="t-body text-fg">Agua del autor</p>
            <p className="t-caption text-fg-2">{water.text}</p>
            <p className="t-caption text-fg-3">
              Fuente: <SourceLink source={water.source} />
            </p>
          </li>
        ) : null}
      </ul>
      {outOfRange ? <Banner tone="warning">{outOfRange}</Banner> : null}
    </section>
  )
}

/** Junto a la molienda en Ver receta: la nota del molino y, si cae fuera de rango, el aviso. */
export function GrinderHint({ recipe, gear }: { recipe: RecipeLike | null; gear: UserGear | null }) {
  if (!recipe || !gear) return null
  const note = grinderNote(recipe, gear)
  const out = clicksOutOfRange(recipe, gear)
  if (!note && !out) return null
  return (
    <div className="flex flex-col gap-2">
      {note ? <p className="t-caption text-fg-2">{note}</p> : null}
      {out ? <Banner tone="warning">{out}</Banner> : null}
    </div>
  )
}

/** "Café del autor": solo con fuente (D-28). Si coffeeFitView() es null, no se muestra nada. */
export function AuthorCoffeeSection({ recipe }: { recipe: RecipeLike | null }) {
  const view = recipe ? coffeeFitView(recipe) : null
  if (!view) return null
  return (
    <section className="flex flex-col gap-2" aria-labelledby="cafe-del-autor">
      <h2 id="cafe-del-autor" className="t-label text-fg-3">
        Café del autor
      </h2>
      {view.authorCoffeeLine ? <p className="t-body text-fg">{view.authorCoffeeLine}</p> : null}
      {view.roastLevel ? <p className="t-body text-fg-2">Tueste: {view.roastLevel}</p> : null}
      {view.roastGuidance.map((g) => (
        <p key={g} className="t-body text-fg-2">
          {g}
        </p>
      ))}
      {view.authorNote ? <p className="t-body text-fg-2">{view.authorNote}</p> : null}
      <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Fuentes">
        {view.sources.map((s) => (
          <li key={s} className="t-caption text-fg-3">
            Fuente: <SourceLink source={s} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Primer paso de preparación en Brew Mode: "Ten a mano: Melodrip · Filtro Aesir." */
export function PrepGearLine({ recipe }: { recipe: RecipeLike | null }) {
  const line = recipe ? prepGearLine(recipe, EQUIPMENT_CATALOG) : null
  return line ? <p className="t-body text-fg">{line}</p> : null
}

/** Chips de un paso en Brew Mode: "Con Melodrip" con su estado. Solo lectura, nunca bloquean. */
export function StepGearChips({ recipe, gear, stepId, className }: { recipe: RecipeLike | null; gear: UserGear | null; stepId: string; className?: string }) {
  if (!recipe || !gear) return null
  const chips = stepGearChips(recipe, stepId, gear, EQUIPMENT_CATALOG)
  if (!chips.length) return null
  return (
    <ul className={cn('m-0 flex list-none flex-wrap justify-center gap-2 p-0', className)} aria-label="Implementos del paso">
      {chips.map((c) => {
        const s = STATE[c.state]
        return (
          <li key={c.label} className="t-body inline-flex h-10 items-center gap-2 rounded-chip bg-surface-2 px-4 text-fg-2">
            <s.icon size={20} strokeWidth={1.5} className={cn('shrink-0', s.tone)} aria-hidden="true" />
            <span>
              {c.label}
              {c.optional ? ' (opcional)' : ''}
              <span className="sr-only">, {s.sr}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
