'use client'

/**
 * Otras recetas (P-17 §6.4): recetas de autor, de campeón, de referencia y tuyas, preparadas tal cual
 * (D-18) con la línea "Esta receta no se ajusta a tu café". Café → método → receta → Brew Mode.
 * Era la pantalla de Hacer café de P-15: los objetivos del motor P-14.1 salieron (el motor v2 vive en
 * Hacer café). El espresso solo se prepara desde aquí.
 * Sin frame en Figma: TopBar flow + ChipGrid + RecipeParams del DS. El atrás de Android retrocede un paso.
 */
import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { BookOpen, Coffee, Package, Pencil, Plus } from 'lucide-react'
import { Banner, Button, Chip, ChipGrid, ListRow, RecipeParams, TopBar, type ParamRow } from '@/components'
import { FlowShell } from '@/features/shell/AppShell'
import { CoffeeRow } from '@/features/coffees/StockScreen'
import { inStock, type CoffeeSummary } from '@/features/inventory/library'
import { METHOD_LABEL } from '@/features/home/monthly-stats'
import { coffeeHistoryVersion, loadSummaries, templateVersionForCoffee } from '@/lib/library-db'
import { ensureSeed, getDb } from '@/lib/offline-db'
import { brewHref } from '@/lib/recipes'
import { loadTemplates } from '@/lib/author-db'
import { formatDuration, formatNumber, formatRatio } from '@/lib/format'
import { tempValue } from '@/features/brew-mode/step-view'
import { Method as MethodSchema, METHODS, type Method, type RecipeParams as Params, type RecipeVersion } from '@/lib/schemas/recipe-seed'
import { AuthorCoffeeSection, GearHeadline, GearSection, GrinderHint } from './RecipeGear'
import { useRecipeGear } from './use-recipe-gear'

type Step = 1 | 2 | 3 | 4

/** Elección del paso 3: tu historial con este café o una receta tal cual */
type Pick = { kind: 'history' } | { kind: 'template'; id: string } | { kind: 'none' }
const pickValue = (p: Pick) => (p.kind === 'history' ? 'hist' : p.kind === 'template' ? 'tpl:' + p.id : null)

/** P-17 §6.4: la línea que acompaña a toda receta que no calcula el motor */
export const NOT_FITTED_TEXT = 'Esta receta no se ajusta a tu café.'

const ORIGIN_TEXT: Partial<Record<NonNullable<RecipeVersion['origin']>, string>> = {
  autor: 'Receta de autor',
  campeon: 'Receta de campeón',
  referente: 'Receta de referencia',
  sistema: 'Receta base',
  encontrada: 'Receta encontrada',
  experimento: 'Experimento',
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

export function OtherRecipesScreen() {
  const router = useRouter()
  const search = useSearchParams()
  const preselected = search.get('cafe')
  const methodParam = MethodSchema.safeParse(search.get('metodo'))
  const presetMethod = methodParam.success ? methodParam.data : null
  const [list, setList] = useState<CoffeeSummary[] | null>(null)
  // Desde "Tu receta" llegan el café y el método: directo a elegir la receta
  const firstStep: Step = preselected !== null && presetMethod ? 3 : preselected !== null ? 2 : 1
  const [step, setStep] = useState<Step>(firstStep)
  const [coffeeId, setCoffeeId] = useState<string | null>(preselected || null)
  const [method, setMethod] = useState<Method | null>(presetMethod)
  const [starting, setStarting] = useState(false)
  const [pick, setPick] = useState<Pick>({ kind: 'none' })
  const [history, setHistory] = useState<RecipeVersion | null>(null)
  const [showOthers, setShowOthers] = useState(false)
  // Plantillas del método: seed + tus recetas de autor (P-15c), y el Recomendado (tuyo o del seed)
  const [templates, setTemplates] = useState<RecipeVersion[]>([])
  const [recommended, setRecommended] = useState<RecipeVersion | null>(null)

  useEffect(() => {
    void (async () => {
      const db = getDb()
      await ensureSeed(db, Date.now())
      const summaries = await loadSummaries(db, Date.now())
      setList(summaries)
      const pre = summaries.find((x) => x.coffee.id === preselected)
      if (pre?.lastMethod) setMethod((m) => m ?? pre.lastMethod)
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
  const back = () => (step > firstStep ? window.history.back() : window.history.length > 1 ? router.back() : router.push('/'))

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
      setPick(h ? { kind: 'history' } : rec ? { kind: 'template', id: rec.id } : t.templates[0] ? { kind: 'template', id: t.templates[0].id } : { kind: 'none' })
      setShowOthers(false)
    })()
    return () => {
      cancelled = true
    }
  }, [coffeeId, method])

  const template = pick.kind === 'template' ? (templates.find((r) => r.id === pick.id) ?? null) : null
  // P-16: implementos y café del autor de la receta elegida (copias y versiones tuyas: por su cadena)
  const { recipe: chosenGear, gear } = useRecipeGear(pick.kind === 'history' ? history : template)

  const start = async () => {
    if (!method) return
    setStarting(true)
    const db = getDb()
    let id: string | null = null
    if (pick.kind === 'history' && history) id = history.id
    else if (template) id = coffee ? await templateVersionForCoffee(db, coffee, template) : template.id
    if (id) router.push(brewHref(id))
    else setStarting(false)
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

  // 3 · Receta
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
        {!recipeChips.length && !templates.length ? (
          <p className="t-body text-fg-2">Aún no hay recetas con fuente para este método. Prepáralo desde Hacer café con la receta calculada.</p>
        ) : null}
      </FlowShell>
    )
  }

  // 4 · Receta, tal cual
  const fixed = pick.kind === 'history' ? history : template
  if (!method || !fixed) return null
  const params = fixed.params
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
        <p className="t-label text-fg-3">{[coffee?.name ?? 'Sin café registrado', METHOD_LABEL[method]].join(' · ')}</p>
        <h1 className="t-title-lg text-fg">{pick.kind === 'history' && history ? 'Tu receta V' + history.number : fixed.name}</h1>
        {template ? (
          <p className="t-caption text-fg-2">
            {[template.id === recommended?.id ? 'Recomendado' : null, template.origin ? ORIGIN_TEXT[template.origin] : null, template.author?.name]
              .filter(Boolean)
              .join(' · ')}
          </p>
        ) : null}
        {template ? <p className="t-caption text-fg-3">{NOT_FITTED_TEXT}</p> : null}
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
      <GearHeadline recipe={chosenGear} />

      <RecipeParams rows={paramRows(params)} />
      <GrinderHint recipe={chosenGear} gear={gear} />

      {pick.kind === 'history' ? <p className="t-body-lg text-fg">Partes de tu mejor versión de esta receta con este café.</p> : null}

      <GearSection recipe={chosenGear} gear={gear} withGrinder={false} />
      <AuthorCoffeeSection recipe={chosenGear} />
    </FlowShell>
  )
}
