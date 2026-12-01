'use client'

/**
 * "Sirve en 3 tiempos" (spec P-15 §6, D-23). Pantalla completa, oscura y con la pantalla
 * encendida: aroma al terminar y tres tiempos (min 1, 4 y 7) con lo que sirves, la temperatura
 * ideal y la estimada (~). Vibra en el minuto de cada tiempo; el aviso visual basta solo.
 * Todo se calcula en el teléfono: funciona sin conexión.
 * TODO(ds-pendiente): P-29 — Figma no tiene frame de esta pantalla; se compone con el DS.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check, ChevronDown, ChevronUp, Wind } from 'lucide-react'
import { Banner, Button, TextField, TopBar, TrustBadge } from '@/components'
import { getRecipeVersion, getSetup } from '@/lib/library-db'
import { getDb, getHapticsEnabled, type BrewSessionRecord } from '@/lib/offline-db'
import { applySeedCopy } from '@/lib/seed-copy'
import type { CoffeeRecord } from '@/lib/schemas/coffee'
import type { RecipeVersion } from '@/lib/schemas/recipe-seed'
import type { BrewServing } from '@/lib/schemas/serving'
import { formatDuration } from '@/lib/format'
import { GENERAL_PAIRING_RULES, pairingFor } from '@/lib/water-and-serving'
import { vibrate } from '@/features/brew-mode/haptics'
import { useWakeLock } from '@/features/brew-mode/useWakeLock'
import { DEFAULT_SERVING_SETUP, markServed, newlyDue, planFor, progress, type ServingSetup } from './serving-view'

interface Loaded {
  session: BrewSessionRecord
  recipe: RecipeVersion
  coffee: CoffeeRecord | null
  setup: ServingSetup
  haptics: boolean
}

export function ServingScreen() {
  const router = useRouter()
  const sessionId = useSearchParams().get('s') ?? ''
  const [data, setData] = useState<Loaded | 'missing' | null>(null)
  const [serving, setServing] = useState<BrewServing | null>(null)
  const [now, setNow] = useState(0)
  const [tempText, setTempText] = useState('')
  const [showPairing, setShowPairing] = useState(false)
  const prevElapsed = useRef<number | null>(null)

  useEffect(() => {
    void (async () => {
      const db = getDb()
      const session = await db.brewSessions.get(sessionId)
      const recipe = session ? await getRecipeVersion(db, session.versionId) : null
      if (!session || !recipe) {
        setData('missing')
        return
      }
      const [setup, haptics, coffee] = await Promise.all([
        getSetup(db),
        getHapticsEnabled(db),
        session.coffeeId ? db.coffees.get(session.coffeeId) : Promise.resolve(undefined),
      ])
      setServing(session.serving ?? null)
      setData({
        session,
        recipe: applySeedCopy(recipe),
        coffee: coffee ?? null,
        setup: { cupMaxMl: setup.cupMaxMl ?? DEFAULT_SERVING_SETUP.cupMaxMl, thermometer: setup.thermometer ?? false },
        haptics,
      })
    })()
  }, [sessionId])

  // Reloj por timestamps (como el Brew Mode): nada se acumula
  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const id = window.setInterval(tick, 250)
    return () => window.clearInterval(id)
  }, [])

  const loaded = data && data !== 'missing' ? data : null
  const plan = useMemo(
    () =>
      loaded
        ? planFor(
            loaded.recipe,
            loaded.setup,
            new Date(loaded.session.finishedAtEpochMs).getMonth(),
            loaded.session.serving?.beverageMeasured ? loaded.session.serving.beverageG : null,
          )
        : null,
    [loaded],
  )
  const elapsed = loaded && now ? Math.max(0, now - loaded.session.finishedAtEpochMs) : 0
  const state = plan ? progress(plan, serving, elapsed) : null
  useWakeLock(Boolean(state && !state.done))

  // Vibra una vez cuando llega el minuto de cada tiempo (DS §2.7, patrón "step")
  useEffect(() => {
    if (!plan || !loaded || !now) return
    const prev = prevElapsed.current
    prevElapsed.current = elapsed
    if (prev !== null && newlyDue(plan, prev, elapsed).length) vibrate('step', loaded.haptics)
  }, [plan, loaded, now, elapsed])

  const evaluate = () => router.push(`/evaluar?s=${encodeURIComponent(sessionId)}`)

  if (data === null) return <main className="min-h-dvh bg-bg" aria-busy="true" />
  if (data === 'missing' || !plan || !state) {
    return (
      <main className="flex min-h-dvh flex-col gap-4 bg-bg px-5 pt-2">
        <TopBar onClose={() => router.push('/')} />
        <Banner tone="neutral">No encontramos este brew para servirlo.</Banner>
      </main>
    )
  }

  const { session, coffee, setup } = data as Loaded
  const serve = async (index: number) => {
    const t = Number(tempText.replace(',', '.'))
    const measured = setup.thermometer && tempText.trim() && Number.isFinite(t) ? Math.round(t * 10) / 10 : null
    const next = markServed(plan, serving, index, now, measured)
    setServing(next)
    setTempText('')
    await getDb().brewSessions.update(session.id, { serving: next })
  }
  const servedAt = (index: number) => serving?.times.find((t) => t.index === index)?.servedAtEpochMs ?? null
  const pairing = pairingFor({ variety: coffee?.variety, name: coffee?.name, process: coffee?.process })

  return (
    <main data-mode="brew" className="flex min-h-dvh flex-col gap-4 bg-bg px-5 pt-2 pb-6">
      <TopBar onClose={() => router.push('/')} meta="Servicio" />
      <section className="flex flex-col gap-1">
        <h1 className="t-title-lg text-fg">Sirve en {plan.times.length} tiempos</h1>
        <p className="t-body text-fg-2">
          Desde que terminaste: <span className="num text-fg">{formatDuration(elapsed / 1000)}</span>
        </p>
      </section>

      <section className="flex flex-col gap-1 rounded-tile bg-surface-1 p-4" aria-labelledby="aroma">
        <h2 id="aroma" className="t-title flex items-center gap-2 text-fg">
          <Wind size={20} strokeWidth={1.5} aria-hidden="true" />
          Aroma · ahora
        </h2>
        <p className="t-body text-fg">{plan.aroma.text}</p>
        <p className="t-caption text-fg-3">{plan.aroma.why}</p>
      </section>

      <ol className="m-0 flex list-none flex-col gap-3 p-0" aria-label="Tiempos">
        {plan.times.map((t, i) => {
          const at = servedAt(t.index)
          const current = state.current === i
          return (
            <li
              key={t.index}
              aria-current={current ? 'step' : undefined}
              className={current ? 'flex flex-col gap-2 rounded-tile border border-line-strong bg-surface-2 p-4' : 'flex flex-col gap-2 rounded-tile bg-surface-1 p-4'}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="t-title text-fg">{t.title}</h2>
                <p className="t-label text-fg-3">
                  min <span className="num">{t.atMin}</span>
                </p>
              </div>
              <p className="flex items-baseline gap-1.5 text-fg">
                <span className="t-num-lg">{t.ml}</span>
                <span className="t-title">ml</span>
              </p>
              <p className="t-body text-fg">{t.instruction}</p>
              <p className="t-caption flex flex-wrap items-center gap-2 text-fg-2">
                <TrustBadge status="inferido" inline />
                <span>
                  Estimado: jarra ~<span className="num">{t.jarraC}</span> °C · taza ~<span className="num">{t.cupC}</span> °C
                </span>
              </p>
              <p className="t-caption text-fg-3">{t.why}</p>
              <p className="t-caption text-fg-2">Observa: {t.observe}</p>
              {at !== null ? (
                <p className="t-body flex items-center gap-2 text-success">
                  <Check size={20} strokeWidth={1.5} aria-hidden="true" />
                  Servido
                </p>
              ) : current ? (
                <div className="flex flex-col gap-3 pt-1">
                  <p className="t-body text-fg" aria-live="polite">
                    {state.due ? (
                      'Es el momento de servir.'
                    ) : (
                      <>
                        Sirve en <span className="num">{formatDuration(state.untilMs / 1000)}</span>
                      </>
                    )}
                  </p>
                  {setup.thermometer ? (
                    <TextField numeric label="Temperatura en la taza" suffix="°C" value={tempText} onChange={(e) => setTempText(e.target.value)} />
                  ) : null}
                  <Button size="xl" fullWidth onClick={() => void serve(t.index)}>
                    Servido
                  </Button>
                </div>
              ) : null}
            </li>
          )
        })}
      </ol>

      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {plan.notes.map((n) => (
          <li key={n} className="t-caption text-fg-3">
            {n}
          </li>
        ))}
        {plan.leftoverMl > 0 ? (
          <li className="t-caption text-fg-3">
            En la jarra quedan ~<span className="num">{plan.leftoverMl}</span> ml.
          </li>
        ) : null}
      </ul>

      <section className="flex flex-col gap-2">
        <Button variant="tertiary" size="md" icon={showPairing ? ChevronUp : ChevronDown} aria-expanded={showPairing} onClick={() => setShowPairing((v) => !v)}>
          Maridaje
        </Button>
        {showPairing ? (
          <div className="flex flex-col gap-2 rounded-tile bg-surface-1 p-4">
            {pairing ? (
              <>
                <p className="t-body text-fg">Sí: {pairing.yes.join(', ')}.</p>
                <p className="t-body text-fg">No: {pairing.no.join(', ')}.</p>
                <p className="t-caption text-fg-3">{pairing.sourceNote}</p>
              </>
            ) : null}
            {GENERAL_PAIRING_RULES.always.map((r) => (
              <p key={r} className="t-body text-fg-2">
                {r}
              </p>
            ))}
            <p className="t-body text-fg-2">Evita: {GENERAL_PAIRING_RULES.never.join(', ').toLowerCase()}.</p>
          </div>
        ) : null}
      </section>

      <div className="flex-1" />
      <Button size="xl" fullWidth variant={state.done ? 'primary' : 'secondary'} onClick={evaluate}>
        Evaluar taza
      </Button>
    </main>
  )
}
