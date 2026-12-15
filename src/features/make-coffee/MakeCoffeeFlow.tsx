'use client'

/**
 * Hacer café v2 (P-17 §2–§6, D-30…D-38): café → perfil → configuración → tu receta → Brew Mode.
 * Flujo secundario "método primero" (§2.1): configuración → café → perfil → receta.
 * Los números salen del motor v2 (`computeRecipe`); R0 (§6.4): tu versión bloqueada o mejor
 * calificada de café + configuración + perfil, si existe. Todo offline (IndexedDB).
 * TODO(ds-pendiente): P-69 — sin frames de Figma para "Describe tu café", la rejilla de perfiles,
 * la tarjeta de configuración y el sello de confianza: compuesto con componentes del DS.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { BookOpen, ChevronDown, ChevronUp, Coffee, Package, PenLine, Plus, Repeat, SlidersHorizontal } from 'lucide-react'
import { Banner, Button, ChipGrid, ListRow, MethodIcon, RecipeParams, TextField, Toggle, TopBar, type ParamRow } from '@/components'
import { FlowShell } from '@/features/shell/AppShell'
import { CoffeeRow } from '@/features/coffees/StockScreen'
import { daysWord, todayISO } from '@/features/coffees/coffee-form'
import { inStock, type CoffeeSummary } from '@/features/inventory/library'
import { createCoffee, getBrewKit, loadSummaries, updateCoffee } from '@/lib/library-db'
import { lastMotorBrew, motorStart, saveMotorVersion, starredConfigs } from '@/lib/motor-db'
import { ensureSeed, getDb, type RecipeVersionRecord } from '@/lib/offline-db'
import { brewHref } from '@/lib/recipes'
import { formatDuration, formatNumber, formatRatio } from '@/lib/format'
import { daysSinceRoast } from '@/lib/recipe-math'
import { coffeeTitle, computeRecipe, kUltra, PROFILE_LABEL, type CoffeeInput, type Family, type Profile } from '@/lib/recipe-engine'
import { PROCESS_LABEL, PROCESS_NONE_LABEL, ROAST_LABEL, VARIETY_LABEL, type ProcessType, type RoastLevel, type VarietyId } from '@/lib/schemas/coffee'
import type { Method, RecipeParams as Params } from '@/lib/schemas/recipe-seed'
import { useBrewWater } from '@/features/brew-mode/use-brew-water'
import { markBrewReturn } from '@/features/brew-mode/brew-return'
import { WaterTotal } from '@/features/brew-mode/screens/WaterTotal'
import { DisclosureRow } from '@/features/recipes/DisclosureRow'
import { GearSection } from '@/features/recipes/RecipeGear'
import { useRecipeGear } from '@/features/recipes/use-recipe-gear'
import {
  AGITATION_TEXT,
  draftFromInput,
  draftFromRecord,
  draftToInput,
  EMPTY_DRAFT,
  isBlocked,
  blockedReason,
  coffeeIsComplete,
  configReason,
  coffeeName,
  experimentalConfigs,
  leverText,
  ownedConfigs,
  recipeTitle,
  recordWithDraft,
  PROFILES,
  reasonText,
  ruleText,
  splitConfigs,
  stepsFor,
  stockInputFromDraft,
  suggestionsFor,
  type CoffeeDraft,
  type DraftError,
  type FlowMode,
} from './flow'
import { configById, configLabel, familyOfConfig, methodOfConfig, motorParams, shownWarnings, templateFor } from './motor-recipe'

const NONE = 'sin_registro'
const ROAST_OPTIONS = (Object.keys(ROAST_LABEL) as RoastLevel[]).map((v) => ({ value: v, label: ROAST_LABEL[v] }))
const PROCESS_OPTIONS = [...(Object.keys(PROCESS_LABEL) as ProcessType[]).map((v) => ({ value: v, label: PROCESS_LABEL[v] })), { value: NONE, label: PROCESS_NONE_LABEL }]
const VARIETY_OPTIONS = [...(Object.keys(VARIETY_LABEL) as VarietyId[]).map((v) => ({ value: v, label: VARIETY_LABEL[v] })), { value: NONE, label: PROCESS_NONE_LABEL }]

function Group({ title, hint, error, children }: { title: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <div className="flex flex-col gap-1">
        <h2 className="t-label text-fg-3">{title}</h2>
        {hint ? <p className="t-caption text-fg-3">{hint}</p> : null}
        {error ? (
          <p className="t-caption text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  )
}

/** Filas de la receta: los números del motor (o de tu versión), K-Ultra en v.n.c y clicks. El agua va aparte, con su desglose. */
function recipeRows(p: Params): ParamRow[] {
  const rows: ParamRow[] = [
    { label: p.tempNote ? 'Temperatura · 1.ª fase' : 'Temperatura', value: formatNumber(p.tempC ?? 0), unit: '°C' },
  ]
  const phase2 = p.tempNote?.match(/(\d+(?:,\d+)?) °C/)?.[1]
  if (phase2) rows.push({ label: 'Temperatura · 2.ª fase', value: phase2, unit: '°C' })
  rows.push({ label: 'Ratio', value: formatRatio(p.waterG, p.doseG) })
  if (p.grind.clicks) rows.push({ label: `Molienda · K-Ultra ${kUltra(p.grind.clicks)}`, value: formatNumber(p.grind.clicks), unit: 'clicks' })
  if (p.totalMaxS !== null) rows.push({ label: 'Tiempo total máximo', value: formatDuration(p.totalMaxS) })
  return rows
}

/** Agua de la receta con el desglose del hervidor (George, 13 dic). Componente aparte: usa hooks. */
function RecipeWater({ method, params }: { method: Method; params: Params }) {
  const { water, chooseBlend } = useBrewWater(method, params)
  if (!water.plan) {
    return <RecipeParams rows={[{ label: 'Agua', value: formatNumber(params.waterG), unit: 'g' }]} />
  }
  return (
    <WaterTotal water={water} params={params} label="Agua" show="receta" onChooseBlend={chooseBlend} />
  )
}

/** Implementos de la plantilla del método (George, 13 dic: abajo de la receta, sin textos del molino) */
function RecipeGearList({ family }: { family: Family | null }) {
  const template = useMemo(() => (family ? templateFor(family) : null), [family])
  const { recipe, gear } = useRecipeGear(template)
  return <GearSection recipe={recipe} gear={gear} itemsOnly />
}

/** Lo que el flujo recuerda al salir a Brew Mode y volver (George, 13 dic: atrás no pierde el proceso) */
const FLOW_KEY = 'bloom.hacer-cafe'
interface FlowSnapshot {
  mode: FlowMode
  coffeeId: string | null
  draft: CoffeeDraft
  profile: Profile | null
  configId: string | null
  skipDescribe: boolean
}

export function MakeCoffeeFlow() {
  const router = useRouter()
  const preselected = useSearchParams().get('cafe')
  const today = todayISO()

  const [list, setList] = useState<CoffeeSummary[] | null>(null)
  const [owned, setOwned] = useState<string[]>([])
  const [last, setLast] = useState<Awaited<ReturnType<typeof lastMotorBrew>>>(null)
  const [mode, setMode] = useState<FlowMode>('cafe')
  const [idx, setIdx] = useState(0)
  const [coffeeId, setCoffeeId] = useState<string | null>(null)
  const [draft, setDraft] = useState<CoffeeDraft>(EMPTY_DRAFT)
  const [draftErrors, setDraftErrors] = useState<DraftError[]>([])
  const [saveToStock, setSaveToStock] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [configId, setConfigId] = useState<string | null>(null)
  const [starred, setStarred] = useState<string[]>([])
  const [r0, setR0] = useState<RecipeVersionRecord | null>(null)
  const [useR0, setUseR0] = useState(true)
  const [showRules, setShowRules] = useState(false)
  const [starting, setStarting] = useState(false)
  const [skipDescribe, setSkipDescribe] = useState(false)

  const steps = stepsFor(mode, skipDescribe)
  const step = steps[idx]!

  useEffect(() => {
    void (async () => {
      const db = getDb()
      await ensureSeed(db, Date.now())
      const [summaries, kit, lastBrew] = await Promise.all([loadSummaries(db, Date.now()), getBrewKit(db), lastMotorBrew(db)])
      setList(summaries)
      setOwned(ownedConfigs(kit.configs).map((c) => c.id))
      setLast(lastBrew)
      // Vuelves de Brew Mode (o del atrás): el flujo sigue donde lo dejaste
      const paso = (window.history.state as { paso?: number } | null)?.paso
      const saved = paso !== undefined ? readSnapshot() : null
      if (saved && paso !== undefined) {
        setMode(saved.mode)
        setCoffeeId(saved.coffeeId)
        setDraft(saved.draft)
        setProfile(saved.profile)
        setConfigId(saved.configId)
        setSkipDescribe(saved.skipDescribe)
        setIdx(paso)
        return
      }
      // Desde la ficha del café o Home: el café ya elegido; si su ficha está completa, directo al perfil
      const pre = summaries.find((s) => s.coffee.id === preselected)
      if (pre) {
        setCoffeeId(pre.coffee.id)
        setDraft(draftFromRecord(pre.coffee))
        setSkipDescribe(coffeeIsComplete(pre.coffee))
        window.history.replaceState({ paso: 1 }, '')
        setIdx(1)
      }
    })()
  }, [preselected])

  // Pasos en el historial: el atrás de Android vuelve al paso anterior
  const goTo = useCallback((n: number) => {
    window.history.pushState({ paso: n }, '')
    setIdx(n)
  }, [])
  const next = () => goTo(idx + 1)
  useEffect(() => {
    const onPop = (e: PopStateEvent) => setIdx((e.state as { paso?: number } | null)?.paso ?? 0)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const back = () => (idx > 0 ? window.history.back() : router.push('/'))
  // ✕ en cualquier paso (George, 14 dic): sale al inicio y olvida el flujo a medias
  const exit = () => {
    try {
      sessionStorage.removeItem(FLOW_KEY)
    } catch {
      // sin sessionStorage no hay nada que olvidar
    }
    router.push('/')
  }

  // Se guarda en cada cambio: al volver de Brew Mode se restaura (sessionStorage: no es el brew)
  useEffect(() => {
    if (!list) return
    const snap: FlowSnapshot = { mode, coffeeId, draft, profile, configId, skipDescribe }
    try {
      sessionStorage.setItem(FLOW_KEY, JSON.stringify(snap))
    } catch {
      // Sin sessionStorage (modo privado): el flujo sigue, solo no se recuerda
    }
  }, [list, mode, coffeeId, draft, profile, configId, skipDescribe])

  const selected = list?.find((s) => s.coffee.id === coffeeId) ?? null
  const parsed = draftToInput(draft, coffeeId ? 'stock' : 'sin_registrar', today)
  const input: CoffeeInput | null = parsed.ok ? parsed.input : null
  const config = configId ? configById(configId) : null
  const allowed = Boolean(profile && configId && !isBlocked(profile, configId))
  // Puro y barato: se recalcula en cada render
  const output = useMemo(
    () => (input && profile && config && allowed ? computeRecipe(input, config.config, profile) : null),
    // input es un objeto nuevo en cada render: se compara por valor
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(input), profile, configId, allowed],
  )
  const fresh = output && input && profile ? motorParams(output, { coffeeInput: input, configId: output.configId, profile, rules: output.rules, confidence: output.confidence }) : null

  // Recomendación: versiones bloqueadas de este café ("starred" en el motor)
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const s = await starredConfigs(getDb(), coffeeId)
      if (!cancelled) setStarred(s)
    })()
    return () => {
      cancelled = true
    }
  }, [coffeeId])

  // R0 (§6.4): al llegar a la receta, tu mejor versión de café + configuración + perfil
  useEffect(() => {
    if (step !== 'receta' || !profile || !configId) return
    let cancelled = false
    void (async () => {
      const v = await motorStart(getDb(), coffeeId, configId, profile)
      if (!cancelled) {
        setR0(v)
        setUseR0(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [step, coffeeId, configId, profile])

  if (!list) return <main className="min-h-dvh" aria-busy="true" />

  const header = <TopBar variant="flow" onBack={back} onClose={exit} current={idx + 1} total={steps.length} />
  const title = input ? coffeeTitle(input) : null
  const contextLine = (...parts: (string | null | undefined)[]) => <p className="t-label text-fg-3">{parts.filter(Boolean).join(' · ')}</p>

  const chooseCoffee = (s: CoffeeSummary | null) => {
    // George (13 dic): un café del stock con ficha completa no vuelve a pasar por "Tu café"
    const skip = Boolean(s && coffeeIsComplete(s.coffee))
    setCoffeeId(s?.coffee.id ?? null)
    setDraft(s ? draftFromRecord(s.coffee) : EMPTY_DRAFT)
    setDraftErrors([])
    setSaveToStock(false)
    setSkipDescribe(skip)
    goTo(stepsFor(mode, skip).indexOf('cafe') + 1)
  }

  const repeatLast = () => {
    if (!last) return
    const stock = list.find((s) => s.coffee.id === last.coffeeId) ?? null
    const skip = Boolean(stock && coffeeIsComplete(stock.coffee))
    setMode('cafe')
    setCoffeeId(stock?.coffee.id ?? null)
    setDraft(stock ? draftFromRecord(stock.coffee) : draftFromInput(last.coffeeInput))
    setSkipDescribe(skip)
    setProfile(last.profile)
    const usable = owned.includes(last.configId) && !isBlocked(last.profile, last.configId)
    setConfigId(usable ? last.configId : null)
    goTo(stepsFor('cafe', skip).indexOf(usable ? 'receta' : 'config'))
  }

  const switchMode = (m: FlowMode) => {
    setMode(m)
    setProfile(null)
    setConfigId(null)
    window.history.replaceState({ paso: 0 }, '')
    setIdx(0)
  }

  // ── ¿Qué café? ─────────────────────────────────────────────────────────────────────
  if (step === 'cafe') {
    const available = inStock(list)
    return (
      <FlowShell header={header}>
        <div className="flex flex-col gap-2">
          {mode === 'metodo' && configId ? contextLine(configLabel(configId)) : null}
          <h1 className="t-title-lg text-fg">¿Qué café?</h1>
        </div>
        {last && mode === 'cafe' ? (
          <div>
            <ListRow
              thumb={<Repeat size={24} strokeWidth={1.5} aria-hidden="true" />}
              title="Lo de siempre"
              subtitle={[coffeeTitle(last.coffeeInput), configLabel(last.configId), PROFILE_LABEL[last.profile]].join(' · ')}
              onClick={repeatLast}
            />
          </div>
        ) : null}
        {available.length ? (
          <section className="flex flex-col gap-1" aria-labelledby="mi-stock">
            <h2 id="mi-stock" className="t-label text-fg-3">
              De tu stock
            </h2>
            <div>
              {available.map((s) => (
                <CoffeeRow key={s.coffee.id} s={s} onOpen={() => chooseCoffee(s)} />
              ))}
            </div>
          </section>
        ) : null}
        {/* George (13 dic): describir un café es agregar uno nuevo; un botón, no una fila más del stock */}
        <Button variant="secondary" size="lg" fullWidth icon={Plus} onClick={() => chooseCoffee(null)}>
          Agregar café nuevo
        </Button>
        <div className="flex flex-col items-start gap-1">
          {mode === 'cafe' ? (
            <Button variant="tertiary" size="md" icon={SlidersHorizontal} onClick={() => switchMode('metodo')}>
              Elegir método primero
            </Button>
          ) : null}
          <Button variant="tertiary" size="md" icon={BookOpen} onClick={() => router.push('/hacer-cafe/otras')}>
            Otras recetas
          </Button>
        </div>
      </FlowShell>
    )
  }

  // ── Describe tu café / tu café para esta taza ─────────────────────────────────────────
  if (step === 'describir') {
    const set = <K extends keyof CoffeeDraft>(k: K, v: CoffeeDraft[K]) => {
      setDraft((d) => ({ ...d, [k]: v }))
      setDraftErrors([])
    }
    const days = draft.roastDateISO && draft.roastDateISO <= today ? daysSinceRoast(draft.roastDateISO, today) : null
    const canSave = !coffeeId && Boolean(draft.name.trim())
    const submit = async () => {
      if (!parsed.ok) {
        setDraftErrors(parsed.errors)
        return
      }
      // George (13 dic): lo que completas de un café del stock queda en su ficha; no se vuelve a pedir
      if (selected) {
        const merged = recordWithDraft(selected.coffee, draft)
        if (merged) {
          const db = getDb()
          await updateCoffee(db, selected.coffee.id, merged)
          setList(await loadSummaries(db, Date.now()))
        }
      }
      if (saveToStock && canSave) {
        const stockInput = stockInputFromDraft(draft)
        if (stockInput) {
          const db = getDb()
          const id = await createCoffee(db, stockInput, null)
          setList(await loadSummaries(db, Date.now()))
          setCoffeeId(id)
          setSaveToStock(false)
        }
      }
      next()
    }
    return (
      <FlowShell
        header={header}
        footer={
          <Button size="lg" fullWidth onClick={() => void submit()}>
            Siguiente
          </Button>
        }
      >
        <div className="flex flex-col gap-2">
          {selected ? (
            <p className="t-label flex items-center gap-1.5 text-fg-3">
              <Package size={14} strokeWidth={1.5} aria-hidden="true" />
              {selected.coffee.name}
            </p>
          ) : mode === 'metodo' && configId ? (
            contextLine(configLabel(configId))
          ) : null}
          <h1 className="t-title-lg text-fg">{selected ? 'Tu café' : 'Describe tu café'}</h1>
          {selected ? null : <p className="t-body text-fg-2">Solo el tueste es obligatorio. Lo que no sabes no se adivina: esa regla no se aplica.</p>}
        </div>

        <Group title="Tueste" hint="Fija la temperatura de partida." error={draftErrors.includes('roast') ? 'Elige el tueste para calcular la receta.' : null}>
          <ChipGrid aria-label="Tueste" columns={2} options={ROAST_OPTIONS} value={draft.roast} onChange={(v) => set('roast', v as RoastLevel)} />
        </Group>

        <Group title="Proceso">
          <ChipGrid
            aria-label="Proceso"
            columns={3}
            options={PROCESS_OPTIONS}
            value={draft.process ?? NONE}
            onChange={(v) => set('process', v === NONE ? null : (v as ProcessType))}
          />
        </Group>

        <Group title="Variedad" hint="Cuenta solo si no sabes la altura.">
          <ChipGrid
            aria-label="Variedad"
            columns={2}
            options={VARIETY_OPTIONS}
            value={draft.variety ?? NONE}
            onChange={(v) => set('variety', v === NONE ? null : (v as VarietyId))}
          />
        </Group>

        <Group title="Origen y frescura">
          <TextField
            label="Altitud del cultivo (opcional)"
            numeric
            suffix="m"
            value={draft.altitude}
            onChange={(e) => set('altitude', e.target.value)}
            error={draftErrors.includes('altitude') ? 'Revisa la altitud (0 a 3.000 m).' : undefined}
          />
          <div className="flex flex-col gap-1">
            <TextField
              label="Fecha de tueste (opcional)"
              type="date"
              max={today}
              value={draft.roastDateISO}
              onChange={(e) => set('roastDateISO', e.target.value)}
              error={draftErrors.includes('date') ? 'La fecha no puede ser futura.' : undefined}
            />
            {days !== null ? (
              <p className="t-caption px-1 text-fg-2" aria-live="polite">
                Tostado hace <span className="num">{days}</span> {daysWord(days)}
              </p>
            ) : null}
          </div>
        </Group>

        {selected ? null : (
          <Group title="Nombre" hint="Para guardarlo en tu stock al seguir.">
            <TextField label="Nombre del café (opcional)" value={draft.name} onChange={(e) => set('name', e.target.value)} autoCapitalize="words" autoComplete="off" />
            <Toggle label="Guardar en mi stock" checked={saveToStock && canSave} disabled={!canSave} onChange={setSaveToStock} />
          </Group>
        )}
      </FlowShell>
    )
  }

  // ── ¿Qué perfil buscas? ───────────────────────────────────────────────────────────────
  if (step === 'perfil') {
    // Método primero: los perfiles sin palanca con esta configuración salen bloqueados (§2.2)
    const locked = mode === 'metodo' && configId ? PROFILES.filter((p) => isBlocked(p, configId)) : []
    return (
      <FlowShell
        header={header}
        footer={
          <Button size="lg" fullWidth disabled={!profile || locked.includes(profile)} onClick={next}>
            Siguiente
          </Button>
        }
      >
        <div className="flex flex-col gap-2">
          {contextLine(title, mode === 'metodo' && configId ? configLabel(configId) : null)}
          <h1 className="t-title-lg text-fg">¿Qué perfil buscas?</h1>
        </div>
        <ChipGrid
          aria-label="Perfil"
          columns={2}
          options={PROFILES.map((p) => ({ value: p, label: PROFILE_LABEL[p], disabled: locked.includes(p) }))}
          value={profile}
          onChange={(v) => setProfile(v as Profile)}
        />
        {locked.map((p) => {
          const sugg = suggestionsFor(p, owned)
          return (
            // El botón va debajo del texto: al lado lo aplastaba en 390 px
            <Banner key={p} tone="neutral">
              <span className="flex flex-col items-start gap-2">
                <span>
                  {blockedReason(p, configId!)}
                  {sugg.length ? ` Para este perfil: ${sugg.map((id) => configLabel(id).replace(' · ', ' ')).join(' o ')}.` : null}
                </span>
                {sugg[0] ? (
                  <Button
                    variant="tertiary"
                    size="md"
                    onClick={() => {
                      setConfigId(sugg[0]!)
                      setProfile(p)
                      goTo(steps.indexOf('receta'))
                    }}
                  >
                    Cambiar a {configLabel(sugg[0]).replace(' · ', ' ')}
                  </Button>
                ) : null}
              </span>
            </Banner>
          )
        })}
      </FlowShell>
    )
  }

  // ── ¿Con qué lo preparas? ─────────────────────────────────────────────────────────────
  if (step === 'config') {
    const pickConfig = (id: string) => {
      setConfigId(id)
      next()
    }
    const empty = owned.length === 0 ? (
      <Banner
        tone="warning"
        action={
          <Button variant="tertiary" size="md" onClick={() => router.push('/setup')}>
            Ir a Mi equipo
          </Button>
        }
      >
        No tienes ninguna configuración activa en Mi equipo.
      </Banner>
    ) : null

    if (mode === 'metodo') {
      return (
        <FlowShell header={header}>
          <h1 className="t-title-lg text-fg">¿Con qué lo preparas?</h1>
          {empty}
          <div>
            {owned.map((id) => (
              <ListRow key={id} thumb={<Coffee size={24} strokeWidth={1.5} aria-hidden="true" />} title={configLabel(id)} onClick={() => pickConfig(id)} />
            ))}
          </div>
          <div>
            <Button variant="tertiary" size="md" icon={PenLine} onClick={() => switchMode('cafe')}>
              Elegir café primero
            </Button>
          </div>
        </FlowShell>
      )
    }

    const lastUsed = last?.configId ?? null
    const { top } = profile ? splitConfigs(profile, owned, { starred, lastUsed }) : { top: [] }
    // George (13 dic): solo las recomendadas; lo demás que se puede preparar es "Sugerencia experimental"
    const experimental = profile ? experimentalConfigs(profile, owned, top) : []
    return (
      <FlowShell header={header}>
        <div className="flex flex-col gap-2">
          {input && profile ? (
            <p className="t-body text-fg-2">
              {coffeeName(input)} · Perfil {PROFILE_LABEL[profile].toLowerCase()}
            </p>
          ) : null}
          <h1 className="t-title-lg text-fg">Métodos recomendados</h1>
        </div>
        {empty}
        {top.length ? (
          <section className="flex flex-col gap-1" aria-labelledby="recomendadas">
            <h2 id="recomendadas" className="t-label text-fg-3">
              Recomendadas
            </h2>
            <div>
              {top.map((r) => (
                <ListRow
                  key={r.configId}
                  thumb={<ConfigIcon configId={r.configId} />}
                  title={configLabel(r.configId)}
                  subtitle={profile ? configReason(profile, r.configId, input, reasonText(r.reason)) : reasonText(r.reason)}
                  onClick={() => pickConfig(r.configId)}
                />
              ))}
            </div>
          </section>
        ) : null}
        {experimental.length && profile ? (
          <section className="flex flex-col gap-1" aria-labelledby="experimental">
            <h2 id="experimental" className="t-label text-fg-3">
              Sugerencia experimental
            </h2>
            <ul className="m-0 flex list-none flex-col p-0">
              {experimental.map((x) => (
                <li key={x.configId} className="flex flex-col">
                  <ListRow thumb={<ConfigIcon configId={x.configId} />} title={configLabel(x.configId)} onClick={() => pickConfig(x.configId)} />
                  <p className="t-caption pt-1 pb-3 text-fg-2">
                    No es de las recomendadas para {PROFILE_LABEL[profile].toLowerCase()}: tu cata manda.
                    {x.bestFor.length ? ` Con este método rinde mejor en ${x.bestFor.map((p) => PROFILE_LABEL[p].toLowerCase()).join(' o ')}.` : null}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </FlowShell>
    )
  }

  // ── Tu receta ─────────────────────────────────────────────────────────────────────────
  if (!input || !profile || !configId || !output || !fresh) {
    return (
      <FlowShell header={header}>
        <Banner tone="warning">Falta un dato para calcular la receta. Vuelve atrás y revisa el café, el perfil y la configuración.</Banner>
      </FlowShell>
    )
  }
  const usingR0 = Boolean(r0 && useR0)
  const params = usingR0 && r0 ? r0.params : fresh
  const rules = usingR0 && r0 ? (r0.params.motor?.rules ?? []) : output.rules
  const pourSteps = params.steps.filter((s) => s.type === 'pour' && s.targetG !== null)
  const pours = pourSteps.map((s) => s.targetG!)
  const short = selected?.stock && selected.stock.grams < params.doseG
  const method = methodOfConfig(configId)

  const start = async () => {
    setStarting(true)
    const id = usingR0 && r0 ? r0.id : await saveMotorVersion(getDb(), { coffeeId, coffeeInput: input, profile, output })
    markBrewReturn(id)
    router.push(brewHref(id))
  }

  return (
    <FlowShell
      header={header}
      footer={
        <Button size="lg" fullWidth loading={starting} disabled={Boolean(short)} onClick={() => void start()}>
          Preparar
        </Button>
      }
    >
      <div className="flex flex-col gap-2">
        {contextLine(configLabel(configId), PROFILE_LABEL[profile])}
        <h1 className="t-title-lg text-fg">{recipeTitle(input, profile)}</h1>
      </div>

      {r0 ? (
        <Banner tone="neutral">
          <span className="flex flex-col items-start gap-2">
            <span>
              {usingR0
                ? `Partes de tu V${r0.number}${r0.status === 'locked' ? ', bloqueada' : ''}: tu mejor versión de este café con esta configuración y este perfil.`
                : 'Ves la receta calculada hoy con los datos de tu café.'}
            </span>
            <Button variant="tertiary" size="md" onClick={() => setUseR0((v) => !v)}>
              {usingR0 ? 'Usar la receta calculada hoy' : `Volver a tu V${r0.number}`}
            </Button>
          </span>
        </Banner>
      ) : null}

      {short ? <Banner tone="danger">No alcanza para esta receta: quedan {formatNumber(selected!.stock!.grams)} g.</Banner> : null}

      <div className="flex flex-col divide-y divide-line">
        <RecipeParams rows={[{ label: 'Café', value: formatNumber(params.doseG), unit: 'g' }]} />
        {method ? <RecipeWater method={method} params={params} /> : null}
        <RecipeParams rows={recipeRows(params)} />
        {/* George (13 dic): los vertidos con sus tiempos, siempre cerrados */}
        {pours.length > 1 ? (
          <DisclosureRow sequence label="Vertidos" value={pours.map((g) => formatNumber(g)).join(' → ')} unit="g">
            <RecipeParams
              rows={pourSteps.map((s) => ({
                label: `${s.name} · desde ${formatDuration(s.startS ?? 0)}`,
                value: formatNumber(s.targetG!),
                unit: 'g',
              }))}
            />
          </DisclosureRow>
        ) : null}
      </div>
      {method === 'switch' ? <p className="t-body text-fg-2">{params.steps.find((s) => s.type !== 'prep')?.technique}</p> : null}

      {usingR0 ? null : (
        <section className="flex flex-col gap-1">
          <p className="t-body text-fg">{leverText(output.lever, pours)}</p>
          <p className="t-caption text-fg-3">Agitación: {AGITATION_TEXT[output.agitation]}</p>
        </section>
      )}

      {shownWarnings(params.warnings).map((w) => (
        <Banner key={w} tone="warning">
          {w}
        </Banner>
      ))}

      {rules.length ? (
        <section className="flex flex-col gap-2">
          <div>
            <Button variant="tertiary" size="md" icon={showRules ? ChevronUp : ChevronDown} aria-expanded={showRules} onClick={() => setShowRules((v) => !v)}>
              Reglas aplicadas
            </Button>
          </div>
          {showRules ? (
            <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
              {rules.map((r) => (
                <li key={r.id} className="t-caption py-2 text-fg-2">
                  {ruleText(r)}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      <RecipeGearList family={familyOfConfig(configId)} />

      {method ? (
        <section className="flex flex-col gap-1">
          <div>
            <Button
              variant="tertiary"
              size="md"
              icon={BookOpen}
              onClick={() => router.push(`/hacer-cafe/otras?cafe=${encodeURIComponent(coffeeId ?? '')}&metodo=${method}`)}
            >
              Otras recetas
            </Button>
          </div>
          <p className="t-caption text-fg-3">Recetas de autor y de campeones, tal cual. No se ajustan a tu café.</p>
        </section>
      ) : null}
    </FlowShell>
  )
}

function readSnapshot(): FlowSnapshot | null {
  try {
    const raw = sessionStorage.getItem(FLOW_KEY)
    return raw ? (JSON.parse(raw) as FlowSnapshot) : null
  } catch {
    return null
  }
}

/** Dibujo del método de cada configuración (George, 14 dic); sin método conocido, la taza de Lucide */
function ConfigIcon({ configId }: { configId: string }) {
  const m = methodOfConfig(configId)
  return m ? <MethodIcon method={m} /> : <Coffee size={24} strokeWidth={1.5} aria-hidden="true" />
}
