'use client'

/**
 * Home (DS §4.1, Figma 01 · 7:13). El contenido de Figma es demo: "Tu café habitual" lo elige
 * el sistema (SDD §5.9) y Stock/recientes salen del inventario local (P-25, fase 3).
 */
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Banner, BottomNav, Button, CoffeeHero, Tile, TopBar, type HeroParam } from '@/components'
import { CoffeeRow } from '@/features/coffees/StockScreen'
import { finishExpired, restore, type RestoreResult } from '@/features/brew-mode/brew-machine'
import { pickHabitual, recentCoffees, stockTotals, type CoffeeSummary } from '@/features/inventory/library'
import { todayISO } from '@/features/coffees/coffee-form'
import { configById, configLabel, coffeeInputFromRecord, methodOfConfig, motorParams } from '@/features/make-coffee/motor-recipe'
import { ownedConfigs } from '@/features/make-coffee/flow'
import { lastMotorBrew } from '@/lib/motor-db'
import { computeRecipe, PROFILE_LABEL, recommendConfigs } from '@/lib/recipe-engine'
import { NAV_HREFS } from '@/features/shell/AppShell'
import { getBrewKit, getRecipeVersion, loadSummaries, saveBrewSession } from '@/lib/library-db'
import { nextVersionFor, pendingEvaluation } from '@/lib/evaluation-db'
import { formatDuration, formatNumber, formatRatio } from '@/lib/format'
import { ensureSeed, getDb, type BrewSessionRecord } from '@/lib/offline-db'
import { brewHref } from '@/lib/recipes'
import type { RecipeParams, RecipeVersion } from '@/lib/schemas/recipe-seed'
import { formatShare, METHOD_LABEL, monthlyStats, startOfMonth, type MonthlyStats } from './monthly-stats'
import { tempValue } from '@/features/brew-mode/step-view'

/** Lo que muestra la tarjeta "Tu café habitual" */
type Hero =
  | { kind: 'empty' }
  | { kind: 'filled'; name: string; method: RecipeVersion['method']; subtitle: string; locked: boolean; params: RecipeParams; href: string }

interface HomeData {
  dateText: string
  hero: Hero
  stats: MonthlyStats
  coffees: CoffeeSummary[]
  resume: { recipe: RecipeVersion; result: RestoreResult } | null
  /** Último brew sin evaluar ("Más tarde", DS §4.3.e) */
  pending: { sessionId: string; method: RecipeVersion['method']; started: boolean } | null
}

function dateLabel(now: number): string {
  const d = new Date(now)
  const weekday = new Intl.DateTimeFormat('es', { weekday: 'long' }).format(d)
  const month = new Intl.DateTimeFormat('es', { month: 'short' }).format(d).replace('.', '')
  return `${weekday} · ${d.getDate()} ${month}`
}

const heroParams = (p: RecipeParams): HeroParam[] => [
  { value: formatNumber(p.doseG), unit: 'g', label: 'Café' },
  { value: formatNumber(p.waterG), unit: 'g', label: 'Agua' },
  { value: tempValue(p), unit: '°C', label: 'Temp.' },
  { value: formatRatio(p.waterG, p.doseG), label: 'Ratio' },
]

const versionSubtitle = (v: RecipeVersion) => `${METHOD_LABEL[v.method]} · Receta V${v.number}`

/** El brew que decidiste no evaluar (George, 13 dic): su aviso no vuelve a salir */
const SKIP_EVAL_KEY = 'bloom.no-evaluar'

export function HomeScreen() {
  const router = useRouter()
  const [data, setData] = useState<HomeData | null>(null)
  const [skippedEval, setSkippedEval] = useState<string | null>(null)
  const skipEvaluation = (sessionId: string) => {
    setSkippedEval(sessionId)
    try {
      localStorage.setItem(SKIP_EVAL_KEY, sessionId)
    } catch {
      // Sin almacenamiento: se oculta solo en esta visita
    }
  }

  const load = useCallback(async () => {
    try {
      setSkippedEval(localStorage.getItem(SKIP_EVAL_KEY))
    } catch {
      // Sin almacenamiento: el aviso sigue
    }
    const db = getDb()
    const now = Date.now()
    await ensureSeed(db, now)
    const sessions: BrewSessionRecord[] = await db.brewSessions.orderBy('finishedAtEpochMs').toArray()
    const coffees = await loadSummaries(db, now)
    const habitual = pickHabitual(coffees)

    // Tu café habitual: el café que el sistema elige; si no hay, la última receta usada
    let hero: Hero = { kind: 'empty' }
    if (habitual) {
      // R1: la mejor versión de la última receta (bloqueada, propuesta aceptada o mejor promedio)
      const v = habitual.lastVersionId ? await nextVersionFor(db, habitual.lastVersionId) : null
      if (v) {
        hero = { kind: 'filled', name: habitual.coffee.name, method: v.method, subtitle: versionSubtitle(v), locked: v.status === 'locked', params: v.params, href: brewHref(v.id) }
      } else {
        // P-17: sin versión aún, la receta del motor v2 con Equilibrio y redondez y tu configuración
        // de siempre (o la primera recomendada de tu equipo). Sin tueste no hay receta que mostrar.
        const input = coffeeInputFromRecord(habitual.coffee, todayISO())
        const owned = ownedConfigs((await getBrewKit(db)).configs).map((c) => c.id)
        const lastUsed = (await lastMotorBrew(db))?.configId ?? null
        const cfg = recommendConfigs('equilibrio_redondez', owned, { lastUsed })[0]?.configId
        const config = cfg ? configById(cfg) : null
        const method = cfg ? methodOfConfig(cfg) : null
        if (input && cfg && config && method) {
          const out = computeRecipe(input, config.config, 'equilibrio_redondez')
          hero = {
            kind: 'filled',
            name: habitual.coffee.name,
            method,
            subtitle: `${configLabel(cfg)} · ${PROFILE_LABEL.equilibrio_redondez}`,
            locked: false,
            params: motorParams(out, { coffeeInput: input, configId: cfg, profile: 'equilibrio_redondez', rules: out.rules, confidence: out.confidence }),
            href: `/hacer-cafe?cafe=${encodeURIComponent(habitual.coffee.id)}`,
          }
        }
      }
    } else {
      const last = [...sessions].reverse().find((s) => s.outcome === 'completed')
      const v = last ? await nextVersionFor(db, last.versionId) : null
      if (v) hero = { kind: 'filled', name: v.name, method: v.method, subtitle: versionSubtitle(v), locked: v.status === 'locked', params: v.params, href: brewHref(v.id) }
    }

    const active = await db.activeBrew.get('current')
    let resume: HomeData['resume'] = null
    if (active) {
      const recipe = await getRecipeVersion(db, active.versionId)
      const result = recipe ? restore(active, recipe.params, now) : ({ kind: 'discard' } as const)
      if (recipe && result.kind !== 'discard') resume = { recipe, result }
      else await db.activeBrew.delete('current')
    }
    const p = await pendingEvaluation(db, now)
    setData({
      dateText: dateLabel(now),
      hero,
      pending: p ? { sessionId: p.id, method: p.method, started: Boolean(p.review) } : null,
      stats: monthlyStats(sessions.filter((s) => s.finishedAtEpochMs >= startOfMonth(now)), now),
      coffees,
      resume,
    })
  }, [])

  useEffect(() => {
    // Lectura inicial de IndexedDB (sistema externo); el estado se fija al resolver
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  if (!data) return <main className="min-h-dvh" aria-busy="true" />

  const { stats, resume, hero, coffees, pending } = data
  const totals = stockTotals(coffees)
  const hasStock = coffees.some((s) => !s.coffee.archived && s.activeBag)
  const recent = recentCoffees(coffees)

  return (
    <>
      <main className="flex flex-col gap-6 px-5 pt-2 pb-[calc(var(--nav-height)+env(safe-area-inset-bottom)+2rem)]">
        <TopBar variant="home" dateText={data.dateText} onSettings={() => router.push('/setup')} />
        <h1 className="t-display text-fg">¿Qué preparamos?</h1>

        {resume ? (
          resume.result.kind === 'offer' ? (
            <Banner
              tone="neutral"
              action={
                <Button variant="tertiary" size="md" onClick={() => router.push(brewHref(resume.recipe.id))}>
                  Retomar
                </Button>
              }
            >
              Retomar brew en <span className="num">{formatDuration(resume.result.resumeAtElapsedMs / 1000)}</span> ·{' '}
              {METHOD_LABEL[resume.recipe.method]}
            </Banner>
          ) : resume.result.kind === 'expired' ? (
            <Banner
              tone="warning"
              action={
                <Button
                  variant="tertiary"
                  size="md"
                  onClick={async () => {
                    const r = resume.result
                    if (r.kind !== 'expired') return
                    const db = getDb()
                    for (const fx of finishExpired(r.state, { params: resume.recipe.params, method: resume.recipe.method }, crypto.randomUUID())) {
                      if (fx.type === 'saveSession') await saveBrewSession(db, fx.session)
                      if (fx.type === 'clearPersisted') await db.activeBrew.delete('current')
                    }
                    await load()
                  }}
                >
                  Guardar
                </Button>
              }
            >
              Este brew terminó hace <span className="num">{Math.round(resume.result.endedAgoMs / 60_000)}</span> min.{' '}
              <button
                type="button"
                className="t-body text-fg-2 underline"
                onClick={async () => {
                  await getDb().activeBrew.delete('current')
                  await load()
                }}
              >
                Descartar
              </button>
            </Banner>
          ) : null
        ) : null}

        {pending && !resume && skippedEval !== pending.sessionId ? (
          <Banner tone="neutral">
            <span className="flex flex-col items-start gap-1">
              {/* P-18: una cata empezada se retoma donde quedó ("Cata pendiente") */}
              {pending.started ? (
                <span>
                  <span className="font-medium text-fg">Cata pendiente.</span> Tu último {METHOD_LABEL[pending.method]} está sin terminar de evaluar.
                </span>
              ) : (
                <span>Tu último {METHOD_LABEL[pending.method]} está sin evaluar.</span>
              )}
              <span className="-ml-6 flex flex-wrap">
                <Button variant="tertiary" size="md" onClick={() => router.push(`/evaluar?s=${encodeURIComponent(pending.sessionId)}`)}>
                  {pending.started ? 'Retomar' : 'Evaluar'}
                </Button>
                {/* George (13 dic): si no quieres evaluarla, la cierras y no vuelve a salir */}
                <Button variant="tertiary" size="md" onClick={() => skipEvaluation(pending.sessionId)}>
                  No evaluar
                </Button>
              </span>
            </span>
          </Banner>
        ) : null}

        {hero.kind === 'filled' ? (
          <CoffeeHero
            name={hero.name}
            // El Switch no tiene ilustración propia: usa la del V60 (mismo cono). TODO(ds-pendiente): P-69
            method={hero.method === 'switch' ? 'v60' : hero.method}
            subtitle={hero.subtitle}
            locked={hero.locked}
            params={heroParams(hero.params)}
            onPrepare={() => router.push(hero.href)}
          />
        ) : (
          <CoffeeHero empty onPrepare={() => router.push('/hacer-cafe')} />
        )}

        <div className="grid grid-cols-2 gap-3">
          {hasStock ? (
            <Tile
              content="meter"
              variant="interactive"
              onClick={() => router.push('/stock')}
              label="Stock"
              value={formatNumber(totals.grams)}
              unit="g"
              caption={`${totals.coffeesInStock} ${totals.coffeesInStock === 1 ? 'café' : 'cafés'} en stock`}
              level={totals.level}
              fill={totals.fill}
            />
          ) : null}
          <Tile content="orb" label="Este mes" value={String(stats.totalBrews)} caption={stats.totalBrews === 1 ? 'café' : 'cafés'} />
          {stats.topMethods.map((m, i) => (
            <Tile
              key={m.method}
              content="bar"
              label={METHOD_LABEL[m.method]}
              value={String(m.brews)}
              unit={m.brews === 1 ? 'brew' : 'brews'}
              share={m.share}
              barTone={i === 0 ? 'primary' : 'secondary'}
              caption={formatShare(m.share)}
            />
          ))}
        </div>

        <Button variant="secondary" size="lg" fullWidth onClick={() => router.push('/cafe/nuevo')}>
          Tengo un café nuevo
        </Button>

        {recent.length ? (
          <section className="flex flex-col gap-1" aria-labelledby="cafes-recientes">
            <h2 id="cafes-recientes" className="t-label text-fg-3">
              Cafés recientes
            </h2>
            <div>
              {recent.map((s) => (
                <CoffeeRow key={s.coffee.id} s={s} onOpen={() => router.push(`/cafe?id=${encodeURIComponent(s.coffee.id)}`)} />
              ))}
            </div>
          </section>
        ) : null}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-(--app-max-width)">
        <BottomNav active="home" hrefs={NAV_HREFS} />
      </div>
    </>
  )
}
