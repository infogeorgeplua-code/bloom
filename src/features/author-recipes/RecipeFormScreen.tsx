'use client'

/**
 * "Agregar receta" / "Editar receta" (product §15 + spec P-15 §2.4, P-15c). Origen "Receta de
 * autor" (con nombre y autor) o "Experimento". Editar nunca pisa: guarda una versión nueva con
 * parentVersionId. Se guarda en el teléfono y se sincroniza como cualquier receta tuya.
 * TODO(ds-pendiente): P-29 — Figma no tiene frame del formulario; se compone con el DS.
 */
import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Plus, Trash2 } from 'lucide-react'
import { Banner, Button, ChipGrid, SegmentedControl, Stepper, TextField, Toggle, TopBar } from '@/components'
import { FlowShell } from '@/features/shell/AppShell'
import { METHOD_LABEL } from '@/features/home/monthly-stats'
import { getRecipeVersion, getSetup } from '@/lib/library-db'
import { getDb } from '@/lib/offline-db'
import { nextNumber, recommendedRecipeId, saveAuthorVersion } from '@/lib/author-db'
import { SEED } from '@/lib/recipes'
import { applySeedCopy } from '@/lib/seed-copy'
import { METHODS, type Method, type RecipeVersion, type StepType } from '@/lib/schemas/recipe-seed'
import { buildVersion, draftFromVersion, emptyDraft, emptyStep, STEP_TYPE_LABEL, type DraftStep, type RecipeDraft } from './recipe-draft'

const TIMED_TYPES: StepType[] = ['pour', 'wait', 'stir', 'press', 'extract']

export function RecipeFormScreen() {
  const router = useRouter()
  const params = useSearchParams()
  const fromId = params.get('desde')
  const methodParam = params.get('metodo')
  const [draft, setDraft] = useState<RecipeDraft | null>(null)
  const [base, setBase] = useState<RecipeVersion | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void (async () => {
      const db = getDb()
      const setup = await getSetup(db)
      const from = fromId ? await getRecipeVersion(db, fromId) : null
      if (from) {
        const v = applySeedCopy(from)
        setBase(v)
        setDraft(draftFromVersion(v, (await recommendedRecipeId(db, v.method)) === v.recipeId))
        return
      }
      const method = (METHODS as string[]).includes(methodParam ?? '') ? (methodParam as Method) : 'v60'
      setDraft(emptyDraft(method, setup.authorName ?? ''))
    })()
  }, [fromId, methodParam])

  if (!draft) return <main className="min-h-dvh" aria-busy="true" />

  const set = (patch: Partial<RecipeDraft>) => setDraft({ ...draft, ...patch })
  const setStep = (key: string, patch: Partial<DraftStep>) => set({ steps: draft.steps.map((s) => (s.key === key ? { ...s, ...patch } : s)) })
  const hasServing = draft.method !== 'espresso'

  const save = async () => {
    setSaving(true)
    const db = getDb()
    const recipeId = base?.recipeId ?? `mia:${crypto.randomUUID()}`
    const result = buildVersion(draft, {
      id: crypto.randomUUID(),
      recipeId,
      number: base ? await nextNumber(db, recipeId, base) : 1,
      parentVersionId: base?.id ?? null,
    })
    if (!result.ok) {
      setErrors(result.errors)
      setSaving(false)
      window.scrollTo({ top: 0 })
      return
    }
    await saveAuthorVersion(db, result.version, Date.now(), draft.useAsRecommended)
    router.back()
  }

  return (
    <FlowShell
      header={<TopBar onBack={() => router.back()} meta={METHOD_LABEL[draft.method]} />}
      footer={
        <Button size="lg" fullWidth loading={saving} onClick={() => void save()}>
          {base ? 'Guardar versión nueva' : 'Guardar receta'}
        </Button>
      }
    >
      <div className="flex flex-col gap-2">
        <h1 className="t-title-lg text-fg">{base ? `Editar ${base.name}` : 'Agregar receta'}</h1>
        {base ? <p className="t-body text-fg-2">Se guarda como versión nueva. La anterior queda en tu historial.</p> : null}
      </div>

      {errors.length ? (
        <Banner tone="danger">
          {errors.map((e) => (
            <span key={e} className="block">
              {e}
            </span>
          ))}
        </Banner>
      ) : null}

      <section className="flex flex-col gap-3" aria-label="Receta">
        <SegmentedControl
          aria-label="Origen"
          options={[
            { value: 'autor', label: 'Receta de autor' },
            { value: 'experimento', label: 'Experimento' },
          ]}
          value={draft.origin}
          onChange={(v) => set({ origin: v as RecipeDraft['origin'] })}
        />
        <TextField label="Nombre" value={draft.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} />
        {draft.origin === 'autor' ? <TextField label="Autor" value={draft.author} maxLength={60} onChange={(e) => set({ author: e.target.value })} /> : null}
        {base ? null : (
          <ChipGrid
            aria-label="Método"
            columns={2}
            options={METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] }))}
            value={draft.method}
            onChange={(v) => set({ method: v as Method })}
          />
        )}
        <Toggle
          label={`Usar como Recomendado en ${METHOD_LABEL[draft.method]}`}
          checked={draft.useAsRecommended}
          onChange={(v) => set({ useAsRecommended: v })}
        />
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="parametros">
        <h2 id="parametros" className="t-label text-fg-3">
          Parámetros
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Café" numeric suffix="g" value={draft.doseG} onChange={(e) => set({ doseG: e.target.value })} />
          <TextField label={draft.method === 'espresso' ? 'En taza' : 'Agua'} numeric suffix="g" value={draft.waterG} onChange={(e) => set({ waterG: e.target.value })} />
          <TextField label={draft.method === 'sifon' ? 'Temp. (opcional)' : 'Temperatura'} numeric suffix="°C" value={draft.tempC} onChange={(e) => set({ tempC: e.target.value })} />
          <TextField label="Clicks (opcional)" numeric value={draft.grindClicks} onChange={(e) => set({ grindClicks: e.target.value })} />
        </div>
        <TextField label="Molienda" value={draft.grindDescriptor} maxLength={40} onChange={(e) => set({ grindDescriptor: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Termina antes de" value={draft.totalMax} placeholder="2:30" onChange={(e) => set({ totalMax: e.target.value })} />
          <TextField label="No antes de" value={draft.totalMin} placeholder="2:00" onChange={(e) => set({ totalMin: e.target.value })} />
        </div>
        <p className="t-caption text-fg-3">Tiempos como m:ss. “No antes de” es opcional; sin tiempo total, la barra del brew muestra “—”.</p>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="pasos">
        <h2 id="pasos" className="t-label text-fg-3">
          Pasos
        </h2>
        <p className="t-caption text-fg-3">Primero la preparación; después los pasos con tiempo, en orden. Cada uno termina cuando empieza el siguiente.</p>
        {draft.steps.map((s, i) => (
          <div key={s.key} className="flex flex-col gap-3 rounded-tile bg-surface-1 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="t-title text-fg">Paso {i + 1}</h3>
              <Button
                variant="tertiary"
                size="md"
                icon={Trash2}
                disabled={draft.steps.length <= 2}
                onClick={() => set({ steps: draft.steps.filter((x) => x.key !== s.key) })}
              >
                Quitar
              </Button>
            </div>
            <ChipGrid
              aria-label={`Tipo del paso ${i + 1}`}
              columns={3}
              options={(['prep', ...TIMED_TYPES] as StepType[]).map((t) => ({ value: t, label: STEP_TYPE_LABEL[t] }))}
              value={s.type}
              onChange={(v) => setStep(s.key, { type: v as StepType })}
            />
            <TextField label="Nombre del paso" value={s.name} maxLength={40} onChange={(e) => setStep(s.key, { name: e.target.value })} />
            {s.type === 'prep' ? (
              <TextField multiline label="Qué hacer" value={s.instruction} maxLength={400} onChange={(e) => setStep(s.key, { instruction: e.target.value })} />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <TextField label="Empieza en" value={s.start} placeholder="0:45" onChange={(e) => setStep(s.key, { start: e.target.value })} />
                  {s.type === 'pour' ? (
                    <TextField label="Vierte hasta" numeric suffix="g" value={s.targetG} onChange={(e) => setStep(s.key, { targetG: e.target.value })} />
                  ) : s.type === 'stir' ? (
                    <TextField label="Veces (opcional)" numeric value={s.count} onChange={(e) => setStep(s.key, { count: e.target.value })} />
                  ) : null}
                </div>
                <TextField label="Técnica" value={s.technique} maxLength={200} onChange={(e) => setStep(s.key, { technique: e.target.value })} />
                <TextField multiline label="Por qué (propósito)" value={s.purpose} maxLength={300} onChange={(e) => setStep(s.key, { purpose: e.target.value })} />
              </>
            )}
          </div>
        ))}
        <div className="flex flex-col gap-3">
          <Button variant="secondary" size="md" icon={Plus} onClick={() => set({ steps: [...draft.steps, emptyStep('pour')] })}>
            Paso con tiempo
          </Button>
          <Button
            variant="secondary"
            size="md"
            icon={Plus}
            onClick={() => {
              const firstTimed = draft.steps.findIndex((x) => x.type !== 'prep')
              const at = firstTimed < 0 ? draft.steps.length : firstTimed
              set({ steps: [...draft.steps.slice(0, at), emptyStep('prep'), ...draft.steps.slice(at)] })
            }}
          >
            Paso de preparación
          </Button>
        </div>
      </section>

      {hasServing ? (
        <section className="flex flex-col gap-3" aria-labelledby="agua-servicio">
          <h2 id="agua-servicio" className="t-label text-fg-3">
            Agua y servicio
          </h2>
          <ChipGrid
            multiple
            aria-label="Mezclas de agua"
            columns={2}
            options={SEED.waterBlends.filter((b) => !b.retired).map((b) => ({ value: b.id, label: b.label }))}
            value={draft.waterBlendIds}
            onChange={(v) => set({ waterBlendIds: v })}
          />
          <p className="t-caption text-fg-3">Sin mezcla elegida, se usa la predeterminada.</p>
          <div className="flex items-center justify-between gap-4">
            <p className="t-body text-fg">Tiempos al servir</p>
            <Stepper aria-label="Tiempos al servir" value={draft.tiempos} min={3} max={6} onChange={(v) => set({ tiempos: v })} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <p className="t-body text-fg">Primer tiempo</p>
            <Stepper aria-label="Mililitros del primer tiempo" value={draft.firstMl} min={20} max={70} step={5} display={`${draft.firstMl} ml`} onChange={(v) => set({ firstMl: v })} />
          </div>
        </section>
      ) : null}
    </FlowShell>
  )
}
