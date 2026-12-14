'use client'

/**
 * "Evaluar receta" (P-18 · Brew Review, D-40): tres pasos sobre la cata en 3 momentos (D-36).
 *   Paso 1 · ¿Qué percibes? — 8 atributos de intensidad + familias de sabor (descriptivo, sin juicio).
 *   Paso 2 · ¿Cómo quedó? — calidad de las 6 dimensiones de la SCA-104 / WBrC + síntomas del momento.
 *   Paso 3 · ¿Conseguiste lo que buscabas? — scoreReview frente al perfil elegido (D-42, D-43).
 * Después: tibio y al enfriarse (solo síntomas), la nota 1–5 al final (D-47) y "Para la próxima taza",
 * que sale solo de diagnoseTasting + R1–R8 (D-45). Todo se autoguarda en IndexedDB y funciona sin red.
 * TODO(ds-pendiente): P-88 — sin frames de Figma para estas pantallas: compuestas con componentes del DS.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check, ChevronUp, Info } from 'lucide-react'
import { Button, Chip, ChipGrid, RatingScale, SegmentedControl, TextField, TopBar } from '@/components'
import { FlowShell } from '@/features/shell/AppShell'
import { todayISO } from '@/features/coffees/coffee-form'
import {
  ATTRS,
  ATTR_ANCHORS,
  ATTR_HINT,
  ATTR_LABEL,
  ATTR_QUESTION,
  DEFECT_HELP,
  DEFECT_LABEL,
  DEFECT_NOTE,
  DEFECT_ORDER,
  FLAVOR_FAMILIES,
  LEVEL_LABEL,
  MAX_FLAVOR_FAMILIES,
  MIN_QUALITY_ITEMS,
  QUALITY_INTRO,
  QUALITY_LABEL,
  QUALITY_LEVEL_LABEL,
  QUALITY_ORDER,
  STATUS_LABEL,
  SYMPTOM_HELP,
  SYMPTOM_LABEL,
  SYMPTOM_ORDER,
  qualityScore,
  readout,
  type Answer,
  type AttrResult,
  type FlavorFamily,
} from '@/lib/brew-review'
import { MOMENTS, PROFILE_LABEL, type Moment, type Symptom } from '@/lib/recipe-engine'
import { getRecipeVersion, getSetup } from '@/lib/library-db'
import { evaluateBrew, saveMoment, saveReview, startReview, type EvaluationResult } from '@/lib/evaluation-db'
import { getDb, type BrewSessionRecord } from '@/lib/offline-db'
import { SEED } from '@/lib/recipes'
import { formatNumber } from '@/lib/format'
import type { BrewReview } from '@/lib/schemas/brew-review'
import type { RatingLevel } from '@/lib/schemas/evaluation'
import type { RecipeVersion } from '@/lib/schemas/recipe-seed'
import { ambientC, estimateBeverageG } from '@/lib/water-and-serving'
import { ReviewRadar } from './ReviewRadar'
import { LevelScale } from './LevelScale'
import { Outcome } from './EvaluationOutcome'
import {
  MOMENT_ORDER,
  engineSymptoms,
  estimateCupTempC,
  scoreOf,
  snapshotOf,
  toggleFamily,
  toggleSymptom,
} from './review-flow'

type Phase = 'perfil' | 'calidad' | 'resultado' | 'momento' | 'nota' | 'outcome'

const SERVE = SEED.servingDefaults as typeof SEED.servingDefaults & { serveStartC?: number; cupDropC?: number }
const MOMENT_TITLE: Record<Moment, string> = {
  caliente: '¿Cómo sabe en este momento?',
  tibio: '¿Cómo sabe ahora que está tibio?',
  al_enfriarse: '¿Cómo sabe ahora que se enfrió?',
}
const VERDICT_TEXT: Record<AttrResult['verdict'], string> = {
  en_rango: 'En rango',
  superior: 'Superior',
  inferior: 'Inferior',
  sin_dato: 'Sin dato',
  sin_expectativa: 'No puntúa',
}
const rangeText = (r: readonly [number, number] | null) => (r === null ? '—' : r[0] === r[1] ? `${r[0]}` : `${r[0]}–${r[1]}`)

interface Loaded {
  session: BrewSessionRecord
  recipe: RecipeVersion
  thermometer: boolean
  hasGrinder: boolean
}

/** Momentos que quedan después del de la captura (D-36) */
const laterMoments = (capture: Moment) => MOMENT_ORDER.slice(MOMENT_ORDER.indexOf(capture) + 1)

function resumePhase(review: BrewReview, tasting: BrewSessionRecord['tasting']): { phase: Phase; moment: Moment | null } {
  if (review.stage === 'perfil') return { phase: 'perfil', moment: null }
  if (review.stage === 'calidad') return { phase: 'calidad', moment: null }
  if (review.stage === 'nota') return { phase: 'nota', moment: null }
  const pending = laterMoments(review.captureMoment).filter((m) => !tasting?.[m])
  // Sin ningún momento posterior todavía: vuelve al resultado, que es donde quedaste
  if (pending.length === laterMoments(review.captureMoment).length) return { phase: 'resultado', moment: null }
  return pending.length ? { phase: 'momento', moment: pending[0]! } : { phase: 'nota', moment: null }
}

export function EvaluationScreen() {
  const router = useRouter()
  const sessionId = useSearchParams().get('s') ?? ''
  const [loaded, setLoaded] = useState<Loaded | null | 'missing'>(null)
  const [review, setReview] = useState<BrewReview | null>(null)
  const [phase, setPhase] = useState<Phase>('perfil')
  const [moment, setMoment] = useState<Moment | null>(null)
  const [symptoms, setSymptoms] = useState<Symptom[]>([])
  const [tempText, setTempText] = useState('')
  const [rating, setRating] = useState<RatingLevel | null>(null)
  const [result, setResult] = useState<EvaluationResult | null>(null)
  const [diagMoments, setDiagMoments] = useState<ReturnType<typeof engineSymptoms>['result'] | null>(null)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [tasting, setTasting] = useState<BrewSessionRecord['tasting']>(null)

  useEffect(() => {
    void (async () => {
      const db = getDb()
      const s = await db.brewSessions.get(sessionId)
      if (!s) return setLoaded('missing')
      const [recipe, setup] = await Promise.all([getRecipeVersion(db, s.versionId), getSetup(db)])
      if (!recipe) return setLoaded('missing')
      const r = s.rating === null ? await startReview(db, sessionId) : s.review ?? null
      setLoaded({ session: s, recipe, thermometer: Boolean(setup.thermometer), hasGrinder: Boolean(setup.grinder) })
      setReview(r)
      setTasting(s.tasting ?? null)
      if (r) {
        const at = resumePhase(r, s.tasting)
        setPhase(at.phase)
        setMoment(at.moment)
        if (at.phase === 'calidad') setSymptoms(s.tasting?.[r.captureMoment]?.symptoms ?? [])
      }
    })()
  }, [sessionId])

  // La temperatura estimada cambia mientras catas
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(t)
  }, [])

  const home = useCallback(() => router.push('/'), [router])

  const update = useCallback(
    (next: BrewReview) => {
      setReview(next)
      void saveReview(getDb(), sessionId, next)
    },
    [sessionId],
  )

  const estimated = useMemo(() => {
    if (!loaded || loaded === 'missing') return null
    const p = loaded.recipe.params
    return estimateCupTempC({
      minutes: (now - loaded.session.finishedAtEpochMs) / 60_000,
      beverageG: estimateBeverageG(p.waterG, p.doseG),
      ambientC: ambientC('salinas', new Date(now).getMonth()),
      startC: SERVE.serveStartC ?? 82,
      cupDropC: SERVE.cupDropC ?? 4,
    })
  }, [loaded, now])

  if (loaded === null) return <main className="min-h-dvh" aria-busy="true" />
  if (loaded === 'missing' || (!review && !result)) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-5 text-center">
        <p className="t-title text-fg">{loaded === 'missing' ? 'No encontramos esta taza' : 'Ya evaluaste esta taza'}</p>
        <Button onClick={home}>Ir al inicio</Button>
      </main>
    )
  }

  const { recipe, session } = loaded
  const meta = `${recipe.name} · V${recipe.number}`

  if (phase === 'outcome' && result) {
    return (
      <Outcome
        result={result}
        recipe={recipe}
        tasting={diagMoments}
        hasGrinder={loaded.hasGrinder}
        onHome={home}
        onSetup={() => router.push('/setup')}
      />
    )
  }
  if (!review) return null

  const momentTemp = () => {
    const typed = Number(tempText.replace(',', '.'))
    if (loaded.thermometer && tempText.trim() && Number.isFinite(typed)) return { tempC: typed, tempEstimated: false }
    return { tempC: estimated, tempEstimated: true }
  }

  const saveSymptomsFor = async (m: Moment) => {
    await saveMoment(getDb(), sessionId, m, { symptoms, ...momentTemp() })
    setTasting((t) => ({ ...(t ?? {}), [m]: { symptoms, ...momentTemp() } }))
    setTempText('')
  }

  const temperatureBlock = (m: Moment) => (
    <div className="flex flex-col gap-2">
      <p className="t-body text-fg-2">
        {MOMENTS[m].label} · ideal <span className="num">{MOMENTS[m].targetC[0]}–{MOMENTS[m].targetC[1]}</span> °C
        {estimated !== null ? (
          <>
            {' · ahora '}
            <span className="num">~{estimated}</span> °C
          </>
        ) : null}
      </p>
      {estimated !== null && estimated > MOMENTS[m].targetC[1] && m !== 'caliente' ? (
        <p className="t-caption text-fg-3">Aún está más caliente que eso: si puedes, espera un poco.</p>
      ) : null}
      {loaded.thermometer ? (
        <TextField numeric label="Temperatura medida (°C), opcional" value={tempText} onChange={(e) => setTempText(e.target.value)} />
      ) : (
        <p className="t-caption text-fg-3">~ Estimada con el enfriamiento de la taza desde que terminaste.</p>
      )}
    </div>
  )

  const stepBar = (current: number, onBack: () => void) => <TopBar variant="flow" current={current} total={3} onBack={onBack} />

  // ── Paso 1 · ¿Qué percibes en tu café? ──
  if (phase === 'perfil') {
    return (
      <FlowShell
        header={stepBar(1, home)}
        footer={
          <div className="flex flex-col gap-2">
            <Button
              size="lg"
              fullWidth
              onClick={() => {
                update({ ...review, stage: 'calidad' })
                setSymptoms(tasting?.[review.captureMoment]?.symptoms ?? [])
                setPhase('calidad')
                window.scrollTo(0, 0)
              }}
            >
              Siguiente
            </Button>
            <Button variant="tertiary" size="md" fullWidth onClick={home}>
              Más tarde
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-2">
          <p className="t-label text-fg-3">{meta}</p>
          <h1 className="t-title-lg text-fg">¿Qué percibes en tu café?</h1>
          <p className="t-body text-fg-2">Cuánto hay de cada cosa, no si es bueno. Todo es opcional.</p>
        </div>
        <section aria-label="Momento de la cata" className="flex flex-col gap-2">
          <SegmentedControl
            aria-label="Momento de la cata"
            options={MOMENT_ORDER.map((m) => ({ value: m, label: MOMENTS[m].label }))}
            value={review.captureMoment}
            onChange={(v) => update({ ...review, captureMoment: v as Moment })}
          />
          <p className="t-caption text-fg-3">
            Ideal <span className="num">{MOMENTS[review.captureMoment].targetC[0]}–{MOMENTS[review.captureMoment].targetC[1]}</span> °C
            {estimated !== null ? (
              <>
                {' · ahora '}
                <span className="num">~{estimated}</span> °C
              </>
            ) : null}
          </p>
        </section>
        <ol className="flex flex-col">
          {ATTRS.map((a) => (
            <li key={a} className="flex flex-col gap-3 border-b border-line py-5 first:pt-0">
              <div className="flex flex-col gap-1">
                <p className="t-label text-fg-3">{ATTR_LABEL[a]}</p>
                <p className="t-body-lg text-fg">{ATTR_QUESTION[a]}</p>
                {ATTR_HINT[a] ? <p className="t-caption text-fg-3">{ATTR_HINT[a]}</p> : null}
              </div>
              <LevelScale
                label={ATTR_LABEL[a]}
                value={review.attrs[a]}
                onChange={(v) => {
                  const attrs = { ...review.attrs }
                  if (v === undefined) delete attrs[a]
                  else attrs[a] = v as Answer
                  update({ ...review, attrs })
                }}
                levelLabel={LEVEL_LABEL}
                anchors={ATTR_ANCHORS[a]}
                unknowns
              />
            </li>
          ))}
        </ol>
        <section aria-labelledby="sabores" className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="sabores" className="t-label text-fg-3">
              Sabores que reconoces
            </h2>
            <p className="t-caption text-fg-3">Opcional · hasta {MAX_FLAVOR_FAMILIES}</p>
          </div>
          <ChipGrid
            aria-label="Sabores que reconoces"
            multiple
            columns={2}
            options={(Object.keys(FLAVOR_FAMILIES) as FlavorFamily[]).map((f) => ({ value: f, label: FLAVOR_FAMILIES[f].label }))}
            value={review.flavorFamilies}
            onChange={(v) => {
              const added = v.find((x) => !review.flavorFamilies.includes(x as FlavorFamily)) as FlavorFamily | undefined
              const removed = review.flavorFamilies.find((x) => !v.includes(x))
              const target = added ?? removed
              if (target) update({ ...review, flavorFamilies: toggleFamily(review.flavorFamilies, target) })
            }}
          />
          {review.flavorFamilies.map((f) => (
            <p key={f} className="t-caption text-fg-3">
              {FLAVOR_FAMILIES[f].label}: {FLAVOR_FAMILIES[f].examples}
            </p>
          ))}
        </section>
      </FlowShell>
    )
  }

  // ── Paso 2 · ¿Cómo quedó tu café? ──
  if (phase === 'calidad') {
    const q = qualityScore(review.quality)
    return (
      <FlowShell
        header={stepBar(2, () => setPhase('perfil'))}
        footer={
          <Button
            size="lg"
            fullWidth
            loading={busy}
            onClick={async () => {
              setBusy(true)
              await saveSymptomsFor(review.captureMoment)
              const t = Date.now()
              update({ ...review, stage: 'momentos', durationMs: review.durationMs ?? t - review.startedAt })
              setBusy(false)
              setPhase('resultado')
              window.scrollTo(0, 0)
            }}
          >
            Ver resultado
          </Button>
        }
      >
        <div className="flex flex-col gap-2">
          <p className="t-label text-fg-3">{meta}</p>
          <h1 className="t-title-lg text-fg">¿Cómo quedó tu café?</h1>
          <p className="t-body text-fg-2">{QUALITY_INTRO}</p>
        </div>
        <ol className="flex flex-col">
          {QUALITY_ORDER.map((k) => (
            <li key={k} className="flex flex-col gap-3 border-b border-line py-5 first:pt-0">
              <div className="flex flex-col gap-1">
                <p className="t-label text-fg-3">{QUALITY_LABEL[k].label}</p>
                <p className="t-body-lg text-fg">{QUALITY_LABEL[k].question}</p>
              </div>
              <LevelScale
                label={QUALITY_LABEL[k].label}
                value={review.quality[k] ?? undefined}
                onChange={(v) => {
                  const quality = { ...review.quality }
                  if (typeof v === 'number') quality[k] = v
                  else delete quality[k]
                  update({ ...review, quality })
                }}
                levelLabel={QUALITY_LEVEL_LABEL}
              />
            </li>
          ))}
        </ol>
        <p className="t-caption text-fg-3">
          {q.score !== null ? (
            <>
              Calidad percibida: <span className="num">{formatNumber(q.score)}</span> / 5
            </>
          ) : (
            `Responde al menos ${MIN_QUALITY_ITEMS} de 6 para ver un promedio.`
          )}
        </p>
        <SymptomsSection
          title={MOMENT_TITLE[review.captureMoment]}
          value={symptoms}
          onChange={setSymptoms}
          defect={review.defect}
          onDefect={(d) => update({ ...review, defect: d })}
        />
        {temperatureBlock(review.captureMoment)}
      </FlowShell>
    )
  }

  // ── Paso 3 · ¿Conseguiste lo que buscabas? ──
  if (phase === 'resultado') {
    const score = scoreOf(review)
    const q = qualityScore(review.quality)
    const next = laterMoments(review.captureMoment).find((m) => !tasting?.[m]) ?? null
    return (
      <FlowShell
        header={stepBar(3, () => setPhase('calidad'))}
        footer={
          <div className="flex flex-col gap-2">
            {next ? (
              <Button
                size="lg"
                fullWidth
                onClick={() => {
                  setSymptoms([])
                  setMoment(next)
                  setPhase('momento')
                  window.scrollTo(0, 0)
                }}
              >
                {`Seguir catando: ${MOMENTS[next].label.toLowerCase()}`}
              </Button>
            ) : null}
            <Button
              variant={next ? 'tertiary' : 'primary'}
              size={next ? 'md' : 'lg'}
              fullWidth
              onClick={() => {
                update({ ...review, stage: 'nota' })
                setPhase('nota')
                window.scrollTo(0, 0)
              }}
            >
              {next ? 'Terminar ahora' : 'Calificar la receta'}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-2">
          <p className="t-label text-fg-3">{review.profile ? `Perfil ${PROFILE_LABEL[review.profile].toLowerCase()}` : meta}</p>
          <h1 className="t-title-lg text-fg">{score ? STATUS_LABEL[score.status] : 'Tu perfil quedó registrado'}</h1>
          {score && score.status !== 'incompleta' ? (
            <p className="t-body text-fg-2">
              <span className="num">{score.inRange}</span> de <span className="num">{score.answered}</span> atributos en su rango
              <span className="text-fg-3">
                {' · '}
                <span className="num">{score.pctShown}</span> %
              </span>
            </p>
          ) : null}
          {!score ? <p className="t-body text-fg-2">Esta receta no tiene un perfil elegido: no hay con qué comparar tu taza.</p> : null}
        </div>

        {score ? (
          <>
            <div className="flex flex-col gap-2">
              {readout(score).map((l) => (
                <p key={l} className="t-body-lg text-fg">
                  {l}
                </p>
              ))}
            </div>
            {score.status === 'incompleta' ? (
              <div>
                <Button variant="secondary" size="md" onClick={() => setPhase('perfil')}>
                  Completar respuestas
                </Button>
              </div>
            ) : (
              <>
                <ReviewRadar attrs={score.attrs} />
                <ResultTable attrs={score.attrs} />
              </>
            )}
            <p className="t-caption text-fg-3">
              ~ Hipótesis de Bloom: los rangos que busca cada perfil son una propuesta de diseño, no una norma de la SCA ni del WBrC. Se
              validan con tus tazas.
            </p>
            {score.attrs.flatMap((a) => a.adjustedBy).length ? (
              <ul className="flex flex-col gap-1">
                {[...new Set(score.attrs.flatMap((a) => a.adjustedBy))].map((n) => (
                  <li key={n} className="t-caption text-fg-2">
                    {n}
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}

        <section aria-labelledby="calidad" className="flex flex-col gap-1 border-t border-line pt-4">
          <h2 id="calidad" className="t-label text-fg-3">
            Calidad percibida
          </h2>
          {q.score !== null ? (
            <p className="t-title text-fg">
              <span className="num">{formatNumber(q.score)}</span>
              <span className="t-body text-fg-3"> / 5</span>
            </p>
          ) : (
            <p className="t-body text-fg-2">
              Evaluación parcial: <span className="num">{q.n}</span> de 6 respondidas
            </p>
          )}
          <p className="t-caption text-fg-3">Aparte del perfil: una taza puede cumplirlo y no gustarte.</p>
        </section>

        {review.flavorFamilies.length || review.defect ? (
          <section className="flex flex-col gap-1">
            {review.flavorFamilies.length ? (
              <p className="t-body text-fg-2">Sabores: {review.flavorFamilies.map((f) => FLAVOR_FAMILIES[f].label.toLowerCase()).join(', ')}</p>
            ) : null}
            {review.defect ? <p className="t-body text-fg-2">Anotado: sabor {DEFECT_LABEL[review.defect].toLowerCase()} (no cambia la receta).</p> : null}
          </section>
        ) : null}
      </FlowShell>
    )
  }

  // ── Tibio y al enfriarse: solo síntomas ──
  if (phase === 'momento' && moment) {
    const after = laterMoments(moment).find((m) => !tasting?.[m]) ?? null
    const go = (m: Moment | null) => {
      setSymptoms([])
      if (m) {
        setMoment(m)
      } else {
        update({ ...review, stage: 'nota' })
        setPhase('nota')
      }
      window.scrollTo(0, 0)
    }
    return (
      <FlowShell
        header={<TopBar onBack={() => setPhase('resultado')} meta="Cata" />}
        footer={
          <div className="flex flex-col gap-2">
            <Button
              size="lg"
              fullWidth
              loading={busy}
              disabled={!symptoms.length}
              onClick={async () => {
                setBusy(true)
                await saveSymptomsFor(moment)
                setBusy(false)
                go(after)
              }}
            >
              Guardar
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="tertiary" size="md" fullWidth onClick={() => go(after)}>
                Saltar
              </Button>
              <Button variant="tertiary" size="md" fullWidth onClick={() => go(null)}>
                Terminar ahora
              </Button>
            </div>
          </div>
        }
      >
        <div className="flex flex-col gap-2">
          <p className="t-label text-fg-3">{MOMENTS[moment].label}</p>
          <h1 className="t-title-lg text-fg">{MOMENT_TITLE[moment]}</h1>
        </div>
        {temperatureBlock(moment)}
        <SymptomsSection title="Elige lo que notes" value={symptoms} onChange={setSymptoms} defect={review.defect} onDefect={(d) => update({ ...review, defect: d })} />
        <p className="t-caption text-fg-3">Puedes salir y volver: la cata queda pendiente en el inicio.</p>
      </FlowShell>
    )
  }

  // ── Nota 1–5: el "General" de la SCA y del WBrC (D-47) ──
  const rate = async (r: RatingLevel) => {
    setRating(r)
    setBusy(true)
    const db = getDb()
    const fresh = await db.brewSessions.get(sessionId)
    const diag = engineSymptoms(session.method, fresh?.tasting)
    setDiagMoments(diag.result)
    const res = await evaluateBrew(db, { sessionId, rating: r, symptoms: diag.keys, notes: null, todayISO: todayISO() })
    const t = Date.now()
    const done: BrewReview = { ...review, stage: 'completa', completedAt: t }
    update({ ...done, snapshot: snapshotOf(done) })
    setResult(res)
    setBusy(false)
    setPhase('outcome')
    window.scrollTo(0, 0)
  }
  return (
    <FlowShell header={<TopBar onClose={home} meta={meta} />}>
      <div className="flex flex-col gap-2">
        <h1 className="t-display text-fg">¿Qué tal esta receta?</h1>
        <p className="t-body text-fg-2">Piensa en toda la taza, hasta que se enfrió.</p>
      </div>
      <RatingScale value={rating} onChange={(r) => void rate(r)} />
      {busy ? <p className="t-caption text-fg-3">Guardando…</p> : null}
    </FlowShell>
  )
}

/** Tabla equivalente al radar: Esperado · Obtenido · Resultado (nunca solo por color) */
function ResultTable({ attrs }: { attrs: AttrResult[] }) {
  return (
    <table className="w-full text-left">
      <caption className="t-label pb-2 text-left text-fg-3">Esperado frente a obtenido (niveles 1–5)</caption>
      <thead>
        <tr className="t-caption text-fg-3">
          <th scope="col" className="py-2 font-normal">
            Atributo
          </th>
          <th scope="col" className="py-2 font-normal">
            Esperado
          </th>
          <th scope="col" className="py-2 font-normal">
            Obtenido
          </th>
          <th scope="col" className="py-2 font-normal">
            Resultado
          </th>
        </tr>
      </thead>
      <tbody>
        {attrs.map((a) => (
          <tr key={a.attr} className="t-body border-t border-line">
            <th scope="row" className="py-3 font-normal text-fg">
              {ATTR_LABEL[a.attr]}
            </th>
            <td className="num py-3 text-fg-2">{a.expected ? `~${rangeText(a.expected)}` : '—'}</td>
            <td className="num py-3 text-fg">{a.obtained ?? '—'}</td>
            <td className="py-3 text-fg-2">
              <span className="inline-flex items-center gap-1">
                {a.verdict === 'en_rango' ? <Check size={16} strokeWidth={1.5} aria-hidden="true" className="text-success" /> : null}
                {VERDICT_TEXT[a.verdict]}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Los 12 chips del vocabulario único (D-44) con su ayuda, y el detalle de "Sabor extraño" */
function SymptomsSection({
  title,
  value,
  onChange,
  defect,
  onDefect,
}: {
  title: string
  value: Symptom[]
  onChange: (v: Symptom[]) => void
  defect: BrewReview['defect']
  onDefect: (d: BrewReview['defect']) => void
}) {
  const [help, setHelp] = useState(false)
  return (
    <section aria-labelledby="sintomas" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="sintomas" className="t-title text-fg">
          {title}
        </h2>
        <Chip icon={help ? ChevronUp : Info} aria-expanded={help} onClick={() => setHelp((h) => !h)}>
          {help ? 'Ocultar' : 'Qué es'}
        </Chip>
      </div>
      {help ? (
        <dl className="flex flex-col gap-2 rounded-field bg-surface-2 px-4 py-3">
          {SYMPTOM_ORDER.map((s) => (
            <div key={s}>
              <dt className="t-body font-medium text-fg">{SYMPTOM_LABEL[s]}</dt>
              <dd className="t-caption text-fg-2">{SYMPTOM_HELP[s]}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <ChipGrid
        aria-label="Síntomas"
        multiple
        columns={2}
        options={SYMPTOM_ORDER.map((s) => ({ value: s, label: SYMPTOM_LABEL[s] }))}
        value={value}
        onChange={(v) => {
          const added = v.find((x) => !value.includes(x as Symptom)) as Symptom | undefined
          const removed = value.find((x) => !v.includes(x))
          const target = added ?? removed
          if (target) onChange(toggleSymptom(value, target))
        }}
      />
      {value.includes('sabor_extrano') ? (
        <div className="flex flex-col gap-3 rounded-field bg-surface-2 px-4 py-3">
          <p className="t-body font-medium text-fg">¿Reconoces cuál? Opcional</p>
          <ChipGrid
            aria-label="Sabor extraño"
            columns={3}
            options={DEFECT_ORDER.map((d) => ({ value: d, label: DEFECT_LABEL[d] }))}
            value={defect ?? ''}
            onChange={(v) => onDefect(v === defect ? undefined : (v as BrewReview['defect']))}
          />
          {defect ? <p className="t-caption text-fg-2">{DEFECT_HELP[defect]}</p> : null}
          <p className="t-caption text-fg-3">{DEFECT_NOTE}</p>
        </div>
      ) : null}
    </section>
  )
}

