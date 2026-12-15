'use client'

/**
 * Pantalla completa del Brew Mode (DS §4.3). Orquesta: carga o retoma el brew, el botón atrás
 * de Android como ✕, y las hojas de salir y de resumen. La lógica vive en brew-machine.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Banner, BottomSheet, BrewSummarySheet, Button } from '@/components'
import { formatDuration, formatNumber } from '@/lib/format'
import { getDb } from '@/lib/offline-db'
import type { RecipeVersion } from '@/lib/schemas/recipe-seed'
import { COUNTDOWN_MS, currentElapsed, postSteps, prepSteps, restore } from './brew-machine'
import { useBrewStore } from './brew-store'
import { firstStepText, tempValue, timedView } from './step-view'
import { currentSeedId } from '@/lib/recipes'
import { useBrewWater } from './use-brew-water'
import { takeBrewReturn } from './brew-return'
import { applySeedCopy } from '@/lib/seed-copy'
import { canServe } from '@/features/serving/serving-view'
import { useBrewRuntime } from './useBrewRuntime'
import { Countdown } from './screens/Countdown'
import { Paused } from './screens/Paused'
import { PrepStep } from './screens/PrepStep'
import { Preview } from './screens/Preview'
import { TimedStep } from './screens/TimedStep'
import { useRecipeGear } from '@/features/recipes/use-recipe-gear'
import { activeBrewScaleRecord, useBrewScale } from '@/features/scale/use-brew-scale'
import { dripperSummary, poursSummary, targetOptsFor } from '@/features/scale/brew-scale'

export function BrewMode({ recipe: raw }: { recipe: RecipeVersion }) {
  // Textos y preparación en un paso (seed-copy) también para copias por café y versiones del motor
  const recipe = useMemo(() => applySeedCopy(raw), [raw])
  // P-16: implementos de la receta (también de copias y versiones tuyas) y tu equipo
  const { recipe: gearRecipe, gear } = useRecipeGear(recipe)
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [exitOpen, setExitOpen] = useState(false)
  const { clock, announcement, wakeLockFailed } = useBrewRuntime()
  const state = useBrewStore((s) => s.state)
  const now = useBrewStore((s) => s.nowEpochMs)
  const dispatch = useBrewStore((s) => s.dispatch)
  // P-19 bloque C: báscula (tara automática, peso por vertido, retiro del gotero)
  const scale = useBrewScale(recipe, clock.nowEpochMs)
  // Agua total, tu plan y la "Base de hoy" (spec P-15 §4.3, P-15c)
  const { water, chooseBlend } = useBrewWater(recipe.method, recipe.params)
  // George (13 dic): sin vista previa; el brew entra directo al primer paso. La vista previa
  // queda solo si cancelas la cuenta de una receta sin pasos de preparación.
  const autoStarted = useRef(false)
  // Al salir hacia la receta, el atrás del navegador no vuelve a abrir la hoja de salir
  const leaving = useRef(false)

  // Cargar o retomar (SDD §3.4)
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const store = useBrewStore.getState()
      const rec = await getDb().activeBrew.get('current')
      const t = clock.nowEpochMs()
      // Un brew a medias de una seed @1 se retoma en la vigente: los params son los mismos (P-53)
      if (rec && (rec.versionId === recipe.id || currentSeedId(rec.versionId) === recipe.id)) {
        const r = restore(rec, recipe.params, t)
        if (r.kind === 'offer') {
          store.setRecipe(recipe, r.state)
          store.setNow(t)
          if (!cancelled) setReady(true)
          return
        }
      }
      store.setRecipe(recipe)
      store.dispatch({ type: 'LOAD', versionId: recipe.id })
      store.setNow(t)
      if (!cancelled) setReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [recipe, clock])

  useEffect(() => {
    if (!ready || state.status !== 'preview' || autoStarted.current) return
    autoStarted.current = true
    dispatch({ type: 'START', nowEpochMs: clock.nowEpochMs() })
  }, [ready, state.status, dispatch, clock])

  const active = ['prep', 'countdown', 'running', 'paused', 'post'].includes(state.status)

  // Botón atrás de Android = ✕ con confirmación (DS §4.3)
  useEffect(() => {
    if (!active) return
    window.history.pushState({ brew: true }, '')
    const onPop = () => {
      if (leaving.current) return
      setExitOpen(true)
      window.history.pushState({ brew: true }, '')
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [active])

  // P-19: resumen de la báscula ("Vertidos: 4 de 5 en la meta (±2 g)", retiro del gotero)
  const finishedMs = state.status === 'finished' ? (state.finishedElapsedMs ?? 0) : null
  const scaleLines = useMemo(() => {
    if (finishedMs === null) return []
    const rec = activeBrewScaleRecord(finishedMs)
    if (!rec) return []
    return [poursSummary(rec.pours, targetOptsFor(recipe.method).tolG), dripperSummary(rec.dripperRemovedAtS)].filter((x): x is string => !!x)
  }, [finishedMs, recipe.method])

  const goHome = () => router.push('/')
  const nowMs = () => clock.nowEpochMs()

  if (!ready) return <div className="min-h-dvh bg-bg" aria-busy="true" />

  const p = recipe.params
  const elapsed = currentElapsed(state, now)
  let screen: React.ReactNode = null

  switch (state.status) {
    case 'idle':
    case 'preview':
      // Con pasos de preparación, el brew arranca solo (efecto de arriba): pantalla vacía un instante
      screen = prepSteps(p).length > 0 ? (
        <div className="min-h-dvh bg-bg" aria-busy="true" />
      ) : (
        <Preview
          recipe={recipe}
          gearRecipe={gearRecipe}
          gear={gear}
          water={water}
          onChooseBlend={chooseBlend}
          onBack={goHome}
          onStart={() => dispatch({ type: 'START', nowEpochMs: nowMs() })}
        />
      )
      break
    case 'prep':
      screen = (
        <PrepStep
          recipe={recipe}
          water={water}
          prepIndex={state.prepIndex}
          onChooseBlend={chooseBlend}
          gearRecipe={gearRecipe}
          gear={gear}
          onClose={() => setExitOpen(true)}
          onDone={() => dispatch({ type: 'PREP_DONE', nowEpochMs: nowMs() })}
        />
      )
      break
    case 'post':
      // P-16: dilución final; el reloj quedó en el tiempo del último paso con tiempo
      screen = (
        <PrepStep
          recipe={recipe}
          water={water}
          phase="post"
          prepIndex={state.postIndex}
          brewElapsedMs={state.finishedElapsedMs}
          gearRecipe={gearRecipe}
          gear={gear}
          onClose={() => setExitOpen(true)}
          onDone={() => dispatch({ type: 'POST_DONE' })}
          onFinish={() => dispatch({ type: 'FINISH', nowEpochMs: nowMs(), sessionId: crypto.randomUUID() })}
        />
      )
      break
    case 'countdown': {
      const left = Math.max(1, Math.ceil((COUNTDOWN_MS - (now - (state.countdownStartedAtEpochMs ?? now))) / 1000))
      screen = <Countdown seconds={left} firstStep={firstStepText(p, recipe.method)} onCancel={() => dispatch({ type: 'CANCEL_COUNTDOWN' })} />
      break
    }
    case 'running':
    case 'paused':
    case 'finished': {
      const view = timedView(p, elapsed, recipe.method)
      screen = (
        <>
          <TimedStep
            recipe={recipe}
            view={view}
            elapsedMs={elapsed}
            paused={state.status === 'paused'}
            hasPost={postSteps(p).length > 0}
            onTimedDone={() => dispatch({ type: 'TIMED_DONE', nowEpochMs: nowMs() })}
            gearRecipe={gearRecipe}
            gear={gear}
            scale={scale}
            onExit={() => setExitOpen(true)}
            onPause={() => dispatch({ type: 'PAUSE', nowEpochMs: nowMs() })}
            onFinish={() => dispatch({ type: 'FINISH', nowEpochMs: nowMs(), sessionId: crypto.randomUUID() })}
          />
          {state.status === 'paused' ? (
            <Paused
              elapsedMs={elapsed}
              stepLabel={`${view.step.name} · paso ${view.index + 1} de ${p.steps.length}`}
              onContinue={() => dispatch({ type: 'RESUME', nowEpochMs: nowMs() })}
              onNext={() => dispatch({ type: 'NEXT_STEP', nowEpochMs: nowMs(), sessionId: crypto.randomUUID() })}
              onRestart={() => dispatch({ type: 'RESTART_STEP', nowEpochMs: nowMs() })}
              onExit={() => setExitOpen(true)}
            />
          ) : null}
        </>
      )
      break
    }
    case 'abandoned':
      screen = <div className="min-h-dvh bg-bg" />
      break
  }

  return (
    <div data-mode="brew" data-status={state.status} data-elapsed-ms={Math.round(elapsed)} className="relative min-h-dvh bg-bg">
      {wakeLockFailed && active ? (
        <div className="px-5 pt-2">
          <Banner tone="neutral">No pudimos mantener la pantalla encendida. Revisa el ahorro de batería.</Banner>
        </div>
      ) : null}
      {screen}
      <p aria-live="assertive" className="sr-only-text">
        {announcement}
      </p>

      <BottomSheet
        open={exitOpen}
        onOpenChange={setExitOpen}
        title="¿Salir del brew?"
        description="Perderás el progreso de esta preparación."
      >
        <Button size="lg" fullWidth onClick={() => setExitOpen(false)}>
          Seguir preparando
        </Button>
        <Button
          variant="danger"
          size="lg"
          fullWidth
          onClick={() => {
            // George (13 dic): si aún no empieza el tiempo y vienes de "Tu receta", vuelves a ella
            const toRecipe = state.status === 'prep' && takeBrewReturn(recipe.id)
            dispatch({ type: 'ABANDON' })
            setExitOpen(false)
            if (toRecipe) {
              leaving.current = true
              // La entrada del brew y la que agrega el atrás de Android = ✕
              window.history.go(-2)
            } else goHome()
          }}
        >
          Salir
        </Button>
      </BottomSheet>

      <BrewSummarySheet
        open={state.status === 'finished'}
        totalText={formatDuration((state.finishedElapsedMs ?? 0) / 1000)}
        coffeeG={formatNumber(p.doseG)}
        waterG={formatNumber(p.waterG)}
        tempC={tempValue(p)}
        statusLine={
          scaleLines.length ? (
            <span className="flex flex-col gap-0.5" data-scale-summary>
              {scaleLines.map((l) => (
                <span key={l}>{l}</span>
              ))}
            </span>
          ) : undefined
        }
        onEvaluate={() => state.sessionId && router.push(`/evaluar?s=${encodeURIComponent(state.sessionId)}`)}
        onServe={canServe(recipe.method) && state.sessionId ? () => router.push(`/servir?s=${encodeURIComponent(state.sessionId!)}`) : undefined}
        onClose={goHome}
      />
    </div>
  )
}
