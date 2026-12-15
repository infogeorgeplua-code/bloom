'use client'

/**
 * "Para la próxima taza" (P-18 §5.1 punto 7, product §10.4): el resultado del motor de ajuste R1–R8,
 * alimentado solo con el diagnóstico de la cata final (D-45, D-49). Un solo cambio por taza.
 * Va debajo del resultado, en la misma pantalla (Paso 3): `lead` trae el resumen del perfil y la calidad.
 */
import { useState, type ReactNode } from 'react'
import { Star } from 'lucide-react'
import { Banner, Button, RecipeParams, TopBar } from '@/components'
import { FlowShell } from '@/features/shell/AppShell'
import { acceptProposal, lockVersion, revertVersion, unlockVersion, type EvaluationResult } from '@/lib/evaluation-db'
import { getDb } from '@/lib/offline-db'
import type { TastingResult } from '@/lib/recipe-engine'
import type { RecipeVersion } from '@/lib/schemas/recipe-seed'
import { reasonFor } from './brew-adjust'
import { basedOnText, diffRows } from './evaluation-copy'
import { formatClock } from './able-kone'

const DIAG_TEXT: Record<NonNullable<TastingResult['diagnosis']>, string> = {
  subextraido: 'le faltó extracción (ácido punzante, salado, aguado o final corto)',
  sobreextraido: 'le sobró extracción (amargo, astringente, seco o plano)',
  falta_fuerza: 'le faltó fuerza (rico pero débil)',
  sobra_fuerza: 'le sobró fuerza (demasiado intenso)',
}

/** Qué dijo la cata, en una frase (describe, no promete) */
function tastingLine(t: TastingResult | null): string | null {
  if (!t) return null
  if (t.action === 'cambiar' && t.diagnosis) return `Por lo que notaste, a tu taza ${DIAG_TEXT[t.diagnosis]}.`
  if (t.action === 'preguntar') return 'Notaste señales de falta y de exceso de extracción a la vez: no cambio nada. Cuéntame cómo sale la próxima taza.'
  return null
}

export function Outcome({
  result,
  recipe,
  tasting,
  hasGrinder,
  onHome,
  onSetup,
  lead,
  header: headerProp,
}: {
  result: EvaluationResult | null
  recipe: RecipeVersion
  tasting: TastingResult | null
  hasGrinder: boolean
  onHome: () => void
  onSetup: () => void
  /** Resumen del resultado (Paso 3) que va arriba de la propuesta */
  lead?: ReactNode
  header?: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const header = headerProp ?? <TopBar onClose={onHome} meta={`${recipe.name} · V${recipe.number}`} />
  const H = lead ? 'h2' : 'h1'
  const top = lead ? <>{lead}<div className="border-t border-line" aria-hidden="true" /></> : null
  const done = (
    <Button size="lg" fullWidth onClick={onHome}>
      Listo
    </Button>
  )
  const o = result?.outcome
  const line = tastingLine(tasting)
  // Able Kone (P-17 bloque D, P-107): manda el drenaje; la cata queda como texto
  const d = result?.drain
  const drainLine = d ? `Tiempo total ${formatClock(d.totalS)}${d.overflow ? ' y rebalsó' : ''}. ${d.why}` : null

  if (message || !o) {
    return (
      <FlowShell header={header} footer={done}>
        <h1 className="t-title-lg flex items-center gap-2 text-fg">
          {message?.startsWith('Receta bloqueada') ? (
            <Star size={24} strokeWidth={1.5} className="fill-accent text-accent" aria-label="Receta bloqueada" />
          ) : null}
          {message ?? 'Guardado.'}
        </h1>
      </FlowShell>
    )
  }

  // R2 · De campeonato: ¿la bloqueamos?
  if (o.kind === 'lock_proposal') {
    return (
      <FlowShell
        header={header}
        footer={
          <div className="flex flex-col gap-2">
            <Button
              size="lg"
              fullWidth
              loading={busy}
              onClick={async () => {
                setBusy(true)
                await lockVersion(getDb(), recipe.id)
                setBusy(false)
                setMessage('Receta bloqueada. Será tu punto de partida y Bloom no la ajustará sola.')
              }}
            >
              Bloquear receta
            </Button>
            <Button variant="tertiary" size="lg" fullWidth onClick={() => setMessage('Guardado.')}>
              Ahora no
            </Button>
          </div>
        }
      >
        {top}
        <H className="t-title-lg flex items-center gap-2 text-fg">
          <Star size={24} strokeWidth={1.5} className="fill-accent text-accent" aria-hidden="true" />
          ¿Bloqueamos esta receta?
        </H>
        <p className="t-body text-fg-2">Será tu punto de partida y Bloom no la ajustará sola.</p>
      </FlowShell>
    )
  }

  if (o.kind === 'unlock_suggestion') {
    return (
      <FlowShell
        header={header}
        footer={
          <div className="flex flex-col gap-2">
            <Button
              size="lg"
              fullWidth
              onClick={async () => {
                await unlockVersion(getDb(), o.versionId)
                onHome()
              }}
            >
              Desbloquear receta
            </Button>
            <Button variant="secondary" size="lg" fullWidth onClick={onHome}>
              Mantener bloqueada
            </Button>
          </div>
        }
      >
        {top}
        <H className="t-title-lg text-fg">¿Desbloqueamos la receta?</H>
        <p className="t-body-lg text-fg">Tu receta bloqueada salió floja dos veces seguidas.</p>
        {o.daysSinceRoast !== null ? (
          <p className="t-body text-fg-2">
            El café lleva <span className="num">{o.daysSinceRoast}</span> {o.daysSinceRoast === 1 ? 'día' : 'días'} desde el tueste: puede
            estar perdiendo frescura. Desbloqueada, Bloom vuelve a ajustarla con tus catas.
          </p>
        ) : (
          <p className="t-body text-fg-2">Desbloqueada, Bloom vuelve a ajustarla con tus catas.</p>
        )}
      </FlowShell>
    )
  }

  if ((o.kind === 'propose' || o.kind === 'revert') && o.changes.length && o.meta) {
    const base = o.base
    const meta = o.meta
    const textChanges = o.changes.filter((c) => c.variable === 'agitation')
    return (
      <FlowShell
        header={header}
        footer={
          <div className="flex flex-col gap-2">
            <Button
              size="lg"
              fullWidth
              loading={busy}
              onClick={async () => {
                setBusy(true)
                await acceptProposal(getDb(), {
                  base,
                  changes: o.changes,
                  meta,
                  revertVersionId: o.kind === 'revert' ? o.revertedVersionId : undefined,
                })
                onHome()
              }}
            >
              {`Usar V${result?.nextNumber ?? base.number + 1} la próxima vez`}
            </Button>
            {o.kind === 'revert' ? (
              <>
                <Button
                  variant="secondary"
                  size="lg"
                  fullWidth
                  disabled={busy}
                  onClick={async () => {
                    await revertVersion(getDb(), o.revertedVersionId)
                    onHome()
                  }}
                >
                  {`Volver a V${base.number}`}
                </Button>
                <Button variant="tertiary" size="md" fullWidth disabled={busy} onClick={onHome}>
                  {`Seguir con V${recipe.number}`}
                </Button>
              </>
            ) : (
              <Button variant="secondary" size="lg" fullWidth disabled={busy} onClick={onHome}>
                {`Mantener V${base.number}`}
              </Button>
            )}
          </div>
        }
      >
        {top}
        <p className="t-label text-fg-3">Para la próxima taza</p>
        {o.kind === 'revert' ? (
          <Banner tone="neutral">
            V{recipe.number} salió peor que V{base.number}. Te propongo volver a V{base.number} y probar otra cosa.
          </Banner>
        ) : null}
        {line && o.kind === 'propose' ? <p className="t-body text-fg-2">{line}</p> : null}
        {drainLine && o.kind === 'propose' ? <p className="t-body text-fg">{drainLine}</p> : null}
        {diffRows(o.changes).length ? (
          <RecipeParams variant="diff" rows={diffRows(o.changes).map((r) => ({ label: r.label, before: r.before, value: r.value, unit: r.unit }))} />
        ) : null}
        {textChanges.map((c) => (
          <p key={c.stepId} className="t-body text-fg">
            Técnica: {String(c.after)}
          </p>
        ))}
        <div className="flex flex-col gap-2">
          {o.changes.map((c) => (
            <p key={c.variable} className="t-body-lg text-fg">
              {reasonFor(c)}
            </p>
          ))}
        </div>
        <p className="t-caption text-fg-3">Un cambio por taza: así la próxima te dice si funcionó.</p>
        <p className="t-caption text-fg-3">{basedOnText(result?.evaluatedCount ?? 1)}</p>
      </FlowShell>
    )
  }

  // R6 sin otra variable que probar: volver también se aprueba
  if (o.kind === 'revert') {
    const revertedId = o.revertedVersionId
    return (
      <FlowShell
        header={header}
        footer={
          <div className="flex flex-col gap-2">
            <Button
              size="lg"
              fullWidth
              onClick={async () => {
                await revertVersion(getDb(), revertedId)
                onHome()
              }}
            >
              {`Volver a V${o.base.number}`}
            </Button>
            <Button variant="tertiary" size="md" fullWidth onClick={onHome}>
              {`Seguir con V${recipe.number}`}
            </Button>
          </div>
        }
      >
        {top}
        <H className="t-title-lg text-fg">Guardado.</H>
        <Banner tone="neutral">
          V{recipe.number} salió peor que V{o.base.number}.
        </Banner>
        <p className="t-body text-fg-2">Ya probamos las dos variables de la tabla para este síntoma. Te propongo volver a V{o.base.number}.</p>
      </FlowShell>
    )
  }

  // Sin propuesta: pista, R8 (sin síntomas), versión bloqueada o sin opción con tu equipo
  let body: React.ReactNode = <p className="t-body text-fg-2">Sin cambio propuesto.</p>
  const water = result?.waterChange
  if (water) {
    // D-37: el agua fue el cambio de esta taza; no se propone otro ajuste
    body = (
      <p className="t-body text-fg-2">
        En esta taza cambiaste el agua ({water.from} → {water.to}): ese fue el cambio de esta taza, así que no propongo otro.
        Si la próxima taza con esta agua sale igual, ahí te propongo un ajuste.
      </p>
    )
  } else if (o.kind === 'keep' && o.hint) {
    body = (
      <p className="t-body text-fg-2">
        Lo anoté como pista: si se repite en tu próxima taza de esta receta, te propongo un cambio.
      </p>
    )
  } else if (o.kind === 'no_option') {
    body = (
      <>
        <p className="t-body text-fg-2">
          No hay un ajuste posible dentro de los límites de esta receta{hasGrinder ? '.' : ' sin un molino configurado.'}
        </p>
        {!hasGrinder ? (
          <Banner
            tone="neutral"
            action={
              <Button variant="tertiary" size="md" onClick={onSetup}>
                Configurar
              </Button>
            }
          >
            Con tu molino en Setup, Bloom también puede ajustar la molienda.
          </Banner>
        ) : null}
      </>
    )
  } else if (line && tasting?.action === 'preguntar') {
    body = <p className="t-body text-fg-2">{line}</p>
  }

  return (
    <FlowShell header={header} footer={done}>
      {top}
      <p className="t-label text-fg-3">Para la próxima taza</p>
      {lead ? null : <h1 className="t-title-lg text-fg">Guardado.</h1>}
      {line && tasting?.action === 'cambiar' && o.kind !== 'no_option' ? <p className="t-body text-fg-2">{line}</p> : null}
      {drainLine && !water ? <p className="t-body text-fg">{drainLine}</p> : null}
      {body}
    </FlowShell>
  )
}
