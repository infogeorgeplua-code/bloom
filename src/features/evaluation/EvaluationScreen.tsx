'use client'

/**
 * "Evaluar receta" (P-18 · Brew Review, D-40), sintetizada por George el 14 dic (D-49): una sola cata,
 * al final, cuando la taza ya se enfrió. Tres pantallas:
 *   Paso 1 · ¿Qué percibes? — 8 atributos de intensidad + familias de sabor (descriptivo, sin juicio).
 *   Paso 2 · ¿Cómo quedó? — calidad en 4 ítems, lo que notaste (síntomas) y la nota 1–5 (D-47).
 *   Paso 3 · Resultado — scoreReview frente al perfil (D-42, D-43) y "Para la próxima taza", que sale
 *   solo del diagnóstico de la cata final + R1–R8 (D-45, D-49). Todo se autoguarda en IndexedDB.
 * TODO(ds-pendiente): P-88 — sin frames de Figma para estas pantallas: compuestas con componentes del DS.
 */
import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check, ChevronUp, Info } from 'lucide-react'
import { Button, Chip, ChipGrid, RatingScale, TextField, Toggle, TopBar } from '@/components'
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
  QUALITY_INTRO,
  QUALITY_LABEL,
  QUALITY_LEVEL_LABEL,
  STATUS_LABEL,
  SYMPTOM_HELP,
  SYMPTOM_LABEL,
  SYMPTOM_ORDER,
  readout,
  type Answer,
  type AttrResult,
  type FlavorFamily,
} from '@/lib/brew-review'
import { PROFILE_LABEL, type Symptom, type TastingResult } from '@/lib/recipe-engine'
import { getRecipeVersion, getSetup } from '@/lib/library-db'
import { evaluateBrew, saveMoment, saveReview, startReview, type EvaluationResult } from '@/lib/evaluation-db'
import { getDb, type BrewSessionRecord } from '@/lib/offline-db'
import { formatNumber } from '@/lib/format'
import type { BrewReview } from '@/lib/schemas/brew-review'
import type { RatingLevel } from '@/lib/schemas/evaluation'
import type { RecipeVersion } from '@/lib/schemas/recipe-seed'
import { ReviewRadar } from './ReviewRadar'
import { LevelScale } from './LevelScale'
import { Outcome } from './EvaluationOutcome'
import {
  FINAL_MOMENT,
  FINAL_QUALITY,
  MIN_FINAL_QUALITY,
  engineSymptoms,
  finalQualityScore,
  scoreOf,
  snapshotOf,
  toggleFamily,
  toggleSymptom,
} from './review-flow'
import { ABLE_KONE_TARGET_S, formatClock, isAbleKone, parseClock } from './able-kone'

type Phase = 'perfil' | 'calidad' | 'resultado'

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
  hasGrinder: boolean
}

export function EvaluationScreen() {
  const router = useRouter()
  const sessionId = useSearchParams().get('s') ?? ''
  const [loaded, setLoaded] = useState<Loaded | null | 'missing'>(null)
  const [review, setReview] = useState<BrewReview | null>(null)
  const [phase, setPhase] = useState<Phase>('perfil')
  const [symptoms, setSymptoms] = useState<Symptom[]>([])
  const [rating, setRating] = useState<RatingLevel | null>(null)
  const [result, setResult] = useState<EvaluationResult | null>(null)
  const [diagnosis, setDiagnosis] = useState<TastingResult | null>(null)
  const [busy, setBusy] = useState(false)
  // Able Kone (P-17 bloque D): tiempo total (propuesto: el del brew) y si rebalsó
  const [drainText, setDrainText] = useState('')
  const [overflow, setOverflow] = useState(false)

  useEffect(() => {
    void (async () => {
      const db = getDb()
      const s = await db.brewSessions.get(sessionId)
      if (!s) return setLoaded('missing')
      const [recipe, setup] = await Promise.all([getRecipeVersion(db, s.versionId), getSetup(db)])
      if (!recipe) return setLoaded('missing')
      // Ya calificada: no se evalúa dos veces
      const r = s.rating === null ? await startReview(db, sessionId) : null
      setLoaded({ session: s, recipe, hasGrinder: Boolean(setup.grinder) })
      setReview(r)
      setDrainText(formatClock(r?.drain?.totalS ?? s.durationS))
      setOverflow(r?.drain?.overflow ?? false)
      // Retomar: el Paso 1 si no lo pasaste; si no, el Paso 2 con lo que ya marcaste (las etapas viejas también)
      if (r && r.stage !== 'perfil') {
        setPhase('calidad')
        setSymptoms(s.tasting?.[FINAL_MOMENT]?.symptoms ?? [])
      }
    })()
  }, [sessionId])

  const home = useCallback(() => router.push('/'), [router])

  const update = useCallback(
    (next: BrewReview) => {
      setReview(next)
      void saveReview(getDb(), sessionId, next)
    },
    [sessionId],
  )

  if (loaded === null) return <main className="min-h-dvh" aria-busy="true" />
  if (loaded === 'missing' || !review) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-5 text-center">
        <p className="t-title text-fg">{loaded === 'missing' ? 'No encontramos esta taza' : 'Ya evaluaste esta taza'}</p>
        <Button onClick={home}>Ir al inicio</Button>
      </main>
    )
  }

  const { recipe, session } = loaded
  const meta = `${recipe.name} · V${recipe.number}`
  // ✕ en cualquier paso: la evaluación queda pendiente ("Cata pendiente" en el Home) y se retoma donde quedó
  const stepBar = (current: number, onBack: () => void) => <TopBar variant="flow" current={current} total={3} onBack={onBack} onClose={home} />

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
          <p className="t-body text-fg-2">Cata cuando ya se enfrió un poco. Cuánto hay de cada cosa, no si es bueno. Todo es opcional.</p>
        </div>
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

  // ── Paso 2 · ¿Cómo quedó tu café? Calidad, lo que notaste y la nota ──
  if (phase === 'calidad') {
    const q = finalQualityScore(review.quality)
    const able = isAbleKone(session.configId ?? recipe.params.motor?.configId)
    const drainS = able ? parseClock(drainText) : null
    const drainError = able && drainS === null ? 'Escribe el tiempo como m:ss, por ejemplo 3:15' : undefined
    const pickSymptoms = (v: Symptom[]) => {
      setSymptoms(v)
      void saveMoment(getDb(), sessionId, FINAL_MOMENT, { symptoms: v, tempC: null, tempEstimated: true })
    }
    const finish = async () => {
      if (!rating || drainError) return
      setBusy(true)
      const db = getDb()
      await saveMoment(db, sessionId, FINAL_MOMENT, { symptoms, tempC: null, tempEstimated: true })
      const diag = engineSymptoms(session.method, { [FINAL_MOMENT]: { symptoms, tempC: null, tempEstimated: true } })
      setDiagnosis(diag.result)
      const drain = able && drainS !== null ? { totalS: drainS, overflow } : undefined
      const res = await evaluateBrew(db, { sessionId, rating, symptoms: diag.keys, notes: null, todayISO: todayISO(), drain, diagnosis: diag.result?.diagnosis ?? null })
      const t = Date.now()
      const done: BrewReview = { ...review, stage: 'completa', completedAt: t, durationMs: review.durationMs ?? t - review.startedAt, ...(drain ? { drain } : {}) }
      update({ ...done, snapshot: snapshotOf(done) })
      setResult(res)
      setBusy(false)
      setPhase('resultado')
      window.scrollTo(0, 0)
    }
    return (
      <FlowShell
        header={stepBar(2, () => setPhase('perfil'))}
        footer={
          <div className="flex flex-col gap-2">
            {!rating ? <p className="t-caption text-center text-fg-3">Elige una nota para ver el resultado.</p> : null}
            <Button size="lg" fullWidth loading={busy} disabled={!rating || Boolean(drainError)} onClick={() => void finish()}>
              Ver resultado
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-2">
          <p className="t-label text-fg-3">{meta}</p>
          <h1 className="t-title-lg text-fg">¿Cómo quedó tu café?</h1>
          <p className="t-body text-fg-2">{QUALITY_INTRO}</p>
        </div>
        <ol className="flex flex-col">
          {FINAL_QUALITY.map((k) => (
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
            `Responde al menos ${MIN_FINAL_QUALITY} de ${FINAL_QUALITY.length} para ver un promedio.`
          )}
        </p>
        <SymptomsSection
          title="¿Qué notaste en la taza?"
          value={symptoms}
          onChange={pickSymptoms}
          defect={review.defect}
          onDefect={(d) => update({ ...review, defect: d })}
        />
        {able ? (
          // TODO(ds-pendiente): P-48, sin frame de Figma para el drenaje del Able Kone; compuesto con componentes del DS
          <section aria-labelledby="drenaje" className="flex flex-col gap-3 border-t border-line pt-5">
            <div className="flex flex-col gap-1">
              <h2 id="drenaje" className="t-title text-fg">
                Drenaje del Able Kone
              </h2>
              <p className="t-body text-fg-2">
                Con el filtro metálico la molienda se ajusta por el drenaje. Meta: <span className="num">{formatClock(ABLE_KONE_TARGET_S[0])}</span>–
                <span className="num">{formatClock(ABLE_KONE_TARGET_S[1])}</span>.
              </p>
            </div>
            <TextField
              label="¿Cuándo terminó de drenar? (m:ss)"
              value={drainText}
              onChange={(e) => setDrainText(e.target.value)}
              inputMode="numeric"
              error={drainError}
            />
            <p className="t-caption text-fg-3">Propuesto: el tiempo de tu brew hasta Terminar brew. Corrígelo si siguió goteando.</p>
            <Toggle label="Rebalsó" checked={overflow} onChange={setOverflow} />
          </section>
        ) : null}
        <section aria-labelledby="nota" className="flex flex-col gap-3 border-t border-line pt-5">
          <div className="flex flex-col gap-1">
            <h2 id="nota" className="t-title text-fg">
              ¿Qué tal esta receta?
            </h2>
            <p className="t-body text-fg-2">Piensa en toda la taza, hasta que se enfrió.</p>
          </div>
          <RatingScale value={rating} onChange={setRating} />
        </section>
      </FlowShell>
    )
  }

  // ── Paso 3 · Resultado + "Para la próxima taza" ──
  const score = scoreOf(review)
  const q = finalQualityScore(review.quality)
  const summary = (
    <>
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
          {score.status !== 'incompleta' ? (
            <>
              <ReviewRadar attrs={score.attrs} />
              <ResultTable attrs={score.attrs} />
            </>
          ) : null}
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
      <section aria-labelledby="calidad" className="flex flex-col gap-1">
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
            Evaluación parcial: <span className="num">{q.n}</span> de <span className="num">{FINAL_QUALITY.length}</span> respondidas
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
    </>
  )
  return (
    <Outcome
      result={result}
      recipe={recipe}
      tasting={diagnosis}
      hasGrinder={loaded.hasGrinder}
      onHome={home}
      onSetup={() => router.push('/setup')}
      lead={summary}
      header={<TopBar variant="flow" current={3} total={3} onBack={home} onClose={home} />}
    />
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

