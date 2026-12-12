'use client'

/**
 * Hacer café (Flujo 1, product §6): café → método → receta → Brew Mode.
 * R0 (spec P-15 §2.2): historial del café con el método → "Recomendado" del método → base.
 * Las recetas del seed se preparan tal cual (D-18); los objetivos usan el motor sobre la base.
 * Sin frame en Figma:
 * TopBar flow + ChipGrid + RecipeParams del DS. El botón atrás de Android retrocede un paso.
 */
import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { BookOpen, Coffee, Package, Pencil, Plus } from 'lucide-react'
import { Banner, Button, Chip, ChipGrid, ListRow, RecipeParams, TopBar, TrustBadge, type ParamRow } from '@/components'
import { FlowShell } from '@/features/shell/AppShell'
import { CoffeeRow } from '@/features/coffees/StockScreen'
import { todayISO } from '@/features/coffees/coffee-form'
import { inStock, type CoffeeSummary } from '@/features/inventory/library'
import { METHOD_LABEL } from '@/features/home/monthly-stats'
import { coffeeHistoryVersion, findActiveVersion, getSetup, loadSummaries, saveEngineVersion, templateVersionForCoffee } from '@/lib/library-db'
import { ensureSeed, getDb } from '@/lib/offline-db'
import { asRecipeLike, brewHref, systemRecipe } from '@/lib/recipes'
import { loadTemplates } from '@/lib/author-db'
import { formatDuration, formatNumber, formatRatio } from '@/lib/format'
import { tempValue } from '@/features/brew-mode/step-view'
import { EMPTY_SETUP, type SetupRecord } from '@/lib/schemas/coffee'
import { METHODS, type Method, type RecipeParams as Params, type RecipeVersion } from '@/lib/schemas/recipe-seed'
import { OBJECTIVE_LABEL, OBJECTIVES, PREFERENCE_LABEL, PREFERENCES, type Objective, type Preference } from './engine-tables.legacy'
import { ENGINE_TRACEABILITY, generateRecipe, type Change, type RecipeOutput } from './recipe-engine.legacy'
import { AuthorCoffeeSection, GearHeadline, GearSection, GrinderHint } from './RecipeGear'
import { useRecipeGear } from './use-recipe-gear'
import type { RecipeLike } from '@/lib/recipe-equipment'

type Step = 1 | 2 | 3 | 4

/** Elección del paso 3: tu historial, una receta del seed tal cual o un objetivo del motor */
type Pick = { kind: 'history' } | { kind: 'template'; id: string } | { kind: 'objective' }
const pickValue = (p: Pick) => (p.kind === 'history' ? 'hist' : p.kind === 'template' ? 'tpl:' + p.id : null)

const ORIGIN_TEXT: Partial<Record<NonNullable<RecipeVersion['origin']>, string>> = {
  autor: 'Receta de autor',
  campeon: 'Receta de campeón',
  referente: 'Receta de referencia',
  sistema: 'Receta base',
  encontrada: 'Receta encontrada',
  experimento: 'Experimento',
}

/**
 * P-16 (P-54): la receta del motor (V1 sin padre) usa los implementos de la base del sistema del
 * método. Sin café del autor: no es su receta. Los clicks son los del motor, no los de la base.
 */
function engineGear(method: Method): RecipeLike | null {
  const base = systemRecipe(method)
  return base?.equipment ? { ...asRecipeLike(base), coffeeFit: undefined, params: { ...base.params, grind: { ...base.params.grind, clicks: null } } } : null
}

function paramRows(p: Params): ParamRow[] {
  // Sin molino, la molienda va en el aviso de abajo (descriptor), no como fila vacía
  const rows: ParamRow[] = [
    { label: 'Café', value: formatNumber(p.doseG), unit: 'g' },
    { label: 'Agua', value: formatNumber(p.waterG), unit: 'g' },
    { label: 'Temperatura', value: tempValue(p), unit: '°C' },
    { label: 'Ratio', value: formatRatio(p.waterG, p.doseG) },
  ]
  if (p.grind.clicks) rows.push({ label: `Molienda ${p.grind.descriptor}`, value: formatNumber(p.grind.clicks), unit: 'clicks' })
  // George (1 dic): la meta va en la tabla, no como titular arriba
  if (p.totalMaxS !== null) rows.push({ label: 'Tiempo total máximo', value: formatDuration(p.totalMaxS) })
  return rows
}

export function MakeCoffeeScreen() {
  const router = useRouter()
  const preselected = useSearchParams().get('cafe')
  const [list, setList] = useState<CoffeeSummary[] | null>(null)
  const [setup, setSetup] = useState<SetupRecord>(EMPTY_SETUP)
  const [step, setStep] = useState<Step>(preselected ? 2 : 1)
  const [coffeeId, setCoffeeId] = useState<string | null>(preselected)
  const [method, setMethod] = useState<Method | null>(null)
  const [objective, setObjective] = useState<Objective>('equilibrado')
  const [preference, setPreference] = useState<Preference | null>(null)
  const [existing, setExisting] = useState<{ id: string; number: number; params: Params; locked: boolean } | null>(null)
  const [starting, setStarting] = useState(false)
  const [pick, setPick] = useState<Pick>({ kind: 'objective' })
  const [history, setHistory] = useState<RecipeVersion | null>(null)
  const [showOthers, setShowOthers] = useState(false)
  // Plantillas del método: seed + tus recetas de autor (P-15c), y el Recomendado (tuyo o del seed)
  const [templates, setTemplates] = useState<RecipeVersion[]>([])
  const [recommended, setRecommended] = useState<RecipeVersion | null>(null)
  const firstStep: Step = preselected ? 2 : 1

  useEffect(() => {
    void (async () => {
      const db = getDb()
      await ensureSeed(db, Date.now())
      const [summaries, s] = await Promise.all([loadSummaries(db, Date.now()), getSetup(db)])
      setSetup(s)
      setList(summaries)
      const pre = summaries.find((x) => x.coffee.id === preselected)
      if (pre?.lastMethod) setMethod(pre.lastMethod)
    })()
  }, [preselected])

  // Pasos en el historial: el atrás de Android vuelve al paso anterior
  const goTo = useCallback((n: Step) => {
    window.history.pushState({ paso: n }, '')
    setStep(n)
  }, [])
  useEffect(() => {
    const onPop = (e: PopStateEvent) => setStep(((e.state as { paso?: Step } | null)?.paso ?? firstStep) as Step)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [firstStep])
  const back = () => (step > firstStep ? window.history.back() : router.push('/'))

  const selected = list?.find((s) => s.coffee.id === coffeeId) ?? null
  const coffee = selected?.coffee ?? null

  // R0: al elegir café y método, el punto de partida (historial → Recomendado → base)
  useEffect(() => {
    if (!method) return
    let cancelled = false
    void (async () => {
      const db = getDb()
      const [h, t] = await Promise.all([coffeeId ? coffeeHistoryVersion(db, coffeeId, method) : null, loadTemplates(db, method)])
      if (cancelled) return
      setHistory(h)
      setTemplates(t.templates)
      setRecommended(t.recommended)
      const rec = t.recommended
      setPick(h ? { kind: 'history' } : rec ? { kind: 'template', id: rec.id } : { kind: 'objective' })
      setShowOthers(false)
    })()
    return () => {
      cancelled = true
    }
  }, [coffeeId, method])

  const template = pick.kind === 'template' ? (templates.find((r) => r.id === pick.id) ?? null) : null
  // P-16: implementos y café del autor de la receta elegida (copias y versiones tuyas: por su cadena)
  const { recipe: chosenGear, gear } = useRecipeGear(pick.kind === 'history' ? history : template)

  // Puro y barato: se recalcula en cada render
  const output: RecipeOutput | null = method
    ? generateRecipe({
        method,
        objective,
        preference: objective === 'para_alguien_mas' ? preference : null,
        coffee,
        setup,
        todayISO: todayISO(),
      })
    : null

  // R1: si ya existe esta receta (café + método + objetivo), parte de tu versión
  useEffect(() => {
    if (step !== 4 || !method) return
    let cancelled = false
    void (async () => {
      const v = await findActiveVersion(getDb(), coffeeId, method, objective)
      if (!cancelled) setExisting(v ? { id: v.id, number: v.number, params: v.params, locked: v.status === 'locked' } : null)
    })()
    return () => {
      cancelled = true
    }
  }, [step, coffeeId, method, objective])

  const start = async () => {
    if (!method || !output) return
    setStarting(true)
    const db = getDb()
    let id: string
    if (pick.kind === 'history' && history) id = history.id
    else if (template) id = coffee ? await templateVersionForCoffee(db, coffee, template) : template.id
    else id = existing?.id ?? (await saveEngineVersion(db, { coffee, method, objective, output }))
    router.push(brewHref(id))
  }

  if (!list) return <main className="min-h-dvh" aria-busy="true" />

  const available = inStock(list)
  const header = <TopBar variant="flow" onBack={back} current={step} total={4} />

  // 1 · Café
  if (step === 1) {
    return (
      <FlowShell header={header}>
        <h1 className="t-title-lg text-fg">¿Qué café preparas?</h1>
        {available.length ? (
          <div>
            {available.map((s) => (
              <CoffeeRow
                key={s.coffee.id}
                s={s}
                onOpen={() => {
                  setCoffeeId(s.coffee.id)
                  setMethod((m) => m ?? s.lastMethod)
                  goTo(2)
                }}
              />
            ))}
          </div>
        ) : (
          <p className="t-body text-fg-2">Aún no tienes cafés con stock. Agrega uno o prepara una receta base.</p>
        )}
        <div>
          <ListRow
            thumb={<Coffee size={24} strokeWidth={1.5} aria-hidden="true" />}
            title="Sin café registrado"
            subtitle="Receta base del método"
            onClick={() => {
              setCoffeeId(null)
              goTo(2)
            }}
          />
        </div>
        <Button variant="secondary" size="lg" fullWidth icon={Plus} onClick={() => router.push('/cafe/nuevo')}>
          Tengo un café nuevo
        </Button>
      </FlowShell>
    )
  }

  // 2 · Método
  if (step === 2) {
    return (
      <FlowShell
        header={header}
        footer={
          <Button size="lg" fullWidth disabled={!method} onClick={() => goTo(3)}>
            Siguiente
          </Button>
        }
      >
        <div className="flex flex-col gap-2">
          <p className="t-label flex items-center gap-1.5 text-fg-3">
            {coffee ? <Package size={14} strokeWidth={1.5} aria-hidden="true" /> : null}
            {coffee?.name ?? 'Receta base'}
          </p>
          <h1 className="t-title-lg text-fg">¿Con qué lo preparas?</h1>
        </div>
        <ChipGrid
          aria-label="Método"
          columns={3}
          options={METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] }))}
          value={method}
          onChange={(v) => setMethod(v as Method)}
        />
      </FlowShell>
    )
  }

  // 3 · Objetivo
  if (step === 3) {
    const recipeChips = [
      ...(recommended ? [{ value: 'tpl:' + recommended.id, label: recommended.name }] : []),
      ...(history ? [{ value: 'hist', label: 'Tu receta · V' + history.number }] : []),
      ...(template && template.id !== recommended?.id ? [{ value: 'tpl:' + template.id, label: template.name }] : []),
    ]
    return (
      <FlowShell
        header={header}
        footer={
          <Button size="lg" fullWidth onClick={() => goTo(4)}>
            Ver receta
          </Button>
        }
      >
        <div className="flex flex-col gap-2">
          <p className="t-label text-fg-3">{[coffee?.name ?? 'Sin café registrado', method ? METHOD_LABEL[method] : null].filter(Boolean).join(' · ')}</p>
          <h1 className="t-title-lg text-fg">¿Qué receta preparas?</h1>
        </div>
        {/* Diseño de George (30 nov): "Recomendado:" + la receta y "Otras recetas" en la misma fila */}
        <section className="flex flex-col gap-2" aria-labelledby="recomendado">
          <p id="recomendado" className="t-caption text-fg-2">
            Recomendado:
          </p>
          <div role="radiogroup" aria-labelledby="recomendado" className="grid grid-cols-2 gap-2">
            {recipeChips.map((o) => (
              <Chip
                key={o.value}
                semantics="radio"
                size="grid"
                selected={pickValue(pick) === o.value}
                onClick={() => setPick(o.value === 'hist' ? { kind: 'history' } : { kind: 'template', id: o.value.slice(4) })}
              >
                {o.label}
              </Chip>
            ))}
            <Button variant="tertiary" size="md" icon={BookOpen} className="whitespace-nowrap px-2 [&>svg]:shrink-0" aria-expanded={showOthers} onClick={() => setShowOthers((x) => !x)}>
              Otras recetas
            </Button>
          </div>
        </section>
        {showOthers && method ? (
          <div>
            {templates
              .filter((r) => r.id !== recommended?.id)
              .map((r) => (
                <ListRow
                  key={r.id}
                  thumb={<BookOpen size={24} strokeWidth={1.5} aria-hidden="true" />}
                  title={r.name}
                  subtitle={[r.origin ? ORIGIN_TEXT[r.origin] : null, r.author?.name].filter(Boolean).join(' · ')}
                  onClick={() => {
                    setPick({ kind: 'template', id: r.id })
                    setShowOthers(false)
                  }}
                />
              ))}
            <ListRow
              thumb={<Plus size={24} strokeWidth={1.5} aria-hidden="true" />}
              title="Agregar receta"
              subtitle="Receta de autor o experimento"
              onClick={() => router.push(`/recetas/nueva?metodo=${method}`)}
            />
          </div>
        ) : null}
        <section className="flex flex-col gap-3" aria-labelledby="ajustar">
          <h2 id="ajustar" className="t-label text-fg-3">
            O ajusta la receta base a tu taza
          </h2>
          <ChipGrid
            aria-label="Objetivo de la taza"
            columns={2}
            options={OBJECTIVES.map((o) => ({ value: o, label: OBJECTIVE_LABEL[o] }))}
            value={pick.kind === 'objective' ? objective : null}
            onChange={(v) => {
              setObjective(v as Objective)
              setPick({ kind: 'objective' })
            }}
          />
        </section>
        {pick.kind === 'objective' && objective === 'para_alguien_mas' ? (
          <section className="flex flex-col gap-3" aria-labelledby="pref">
            <div className="flex flex-col gap-1">
              <h2 id="pref" className="t-label text-fg-3">
                ¿Qué le gusta?
              </h2>
              <p className="t-caption text-fg-3">No se guarda nada de la otra persona.</p>
            </div>
            <ChipGrid
              aria-label="Qué le gusta"
              columns={3}
              options={PREFERENCES.map((p) => ({ value: p, label: PREFERENCE_LABEL[p] }))}
              value={preference}
              onChange={(v) => setPreference(v as Preference)}
            />
          </section>
        ) : null}
      </FlowShell>
    )
  }

  // 4 · Receta
  if (!output || !method) return null
  const fixed = pick.kind === 'history' ? history : template
  const params = fixed?.params ?? existing?.params ?? output.params
  const changes: Change[] = fixed || existing ? [] : output.changes
  const short = selected?.stock && selected.stock.grams < params.doseG

  return (
    <FlowShell
      header={header}
      footer={
        <Button size="lg" fullWidth loading={starting} disabled={Boolean(short)} onClick={() => void start()}>
          Preparar ahora
        </Button>
      }
    >
      <div className="flex flex-col gap-2">
        <p className="t-label text-fg-3">
          {[coffee?.name ?? 'Sin café registrado', METHOD_LABEL[method], fixed ? null : OBJECTIVE_LABEL[objective]].filter(Boolean).join(' · ')}
        </p>
        <h1 className="t-title-lg text-fg">
          {pick.kind === 'history' && history
            ? 'Tu receta V' + history.number
            : template
              ? template.name
              : existing
                ? 'Tu receta V' + existing.number
                : 'Tu receta'}
        </h1>
        {template ? (
          <p className="t-caption text-fg-2">
            {[template.id === recommended?.id ? 'Recomendado' : null, template.origin ? ORIGIN_TEXT[template.origin] : null, template.author?.name]
              .filter(Boolean)
              .join(' · ')}
          </p>
        ) : null}
        {/* Editar una receta de autor crea una versión nueva (spec P-15 §2.4) */}
        {template && (template.origin === 'autor' || template.origin === 'experimento') ? (
          <div>
            <Button variant="tertiary" size="md" icon={Pencil} onClick={() => router.push(`/recetas/nueva?desde=${encodeURIComponent(template.id)}`)}>
              Editar receta
            </Button>
          </div>
        ) : null}
      </div>

      {short ? <Banner tone="danger">No alcanza para esta receta: quedan {formatNumber(selected!.stock!.grams)} g.</Banner> : null}

      {/* P-16: arriba, lo que usa la receta (D-27) */}
      <GearHeadline recipe={fixed ? chosenGear : null} />

      <RecipeParams rows={paramRows(params)} />
      <GrinderHint recipe={fixed ? chosenGear : engineGear(method)} gear={gear} />

      {!params.grind.clicks ? (
        <Banner
          tone="neutral"
          action={
            <Button variant="tertiary" size="md" onClick={() => router.push('/setup')}>
              Configurar
            </Button>
          }
        >
          Molienda {params.grind.descriptor}. Configura tu molino para ver los clicks.
        </Banner>
      ) : null}

      {/* Recetas del seed: se preparan tal cual (D-18), sin texto extra (George, 30 nov) */}
      {template ? null : (
        <section className="flex flex-col gap-3">
        <p className="t-body-lg text-fg">
          {pick.kind === 'history'
              ? 'Partes de tu mejor versión de esta receta con este café.'
              : existing
            ? existing.locked
              ? 'Tu receta bloqueada: es tu punto de partida y Bloom no la ajusta sola.'
              : 'Partes de tu mejor versión de esta receta. Tus calificaciones la siguen ajustando.'
            : output.priority}
        </p>
        {changes.length ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {changes.map((c) => (
              <li key={c.label} className="t-caption text-fg-2">
                {c.label}
              </li>
            ))}
          </ul>
        ) : null}
        {!fixed && !existing && output.objectiveEvidence === 'heuristica' ? (
          <p className="t-caption text-fg-3">Punto de partida: tu primera cata lo afina.</p>
        ) : null}
        {!fixed && !existing && output.objectiveEvidence === 'hipotesis' ? <p className="t-caption text-warning">Experimento</p> : null}
        <p className="t-caption flex flex-wrap items-center gap-2 text-fg-3">
          <TrustBadge status={fixed?.traceability.status ?? ENGINE_TRACEABILITY.status} inline />
          {fixed?.traceability.label ?? ENGINE_TRACEABILITY.label}
        </p>
        </section>
      )}

      <GearSection recipe={fixed ? chosenGear : engineGear(method)} gear={gear} withGrinder={false} />
      <AuthorCoffeeSection recipe={fixed ? chosenGear : null} />
    </FlowShell>
  )
}
