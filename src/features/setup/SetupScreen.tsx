'use client'

/**
 * Setup (product §18, fase 3): molino (P-17: solo K-Ultra y su ajuste del cero), altitud donde
 * preparas y vibración del Brew Mode. Se guarda solo al cambiar (sin botón "Guardar").
 * P-15c (spec P-15 §4, §5.4, §6): agua (base de hoy, mezclas y plan), servicio (taza y
 * termómetro), sifón (fuente de calor y filtro) y tu nombre como autor.
 * P-16: Mi equipo (implementos que tienes y tu molino).
 */
import { useEffect, useState } from 'react'
import { SegmentedControl, Stepper, TextField, Toggle } from '@/components'
import { AppShell } from '@/features/shell/AppShell'
import { AccountSection } from '@/features/account/AccountSection'
import { MyGearSection } from './MyGearSection'
import { parseNumber } from '@/features/coffees/coffee-form'
import { METHOD_LABEL } from '@/features/home/monthly-stats'
import { localBoilingPointC } from '@/lib/recipe-math'
import { K_ULTRA, kUltraSetup } from '@/features/recipes/grinders'
import { getSetup, getWaterSetup, saveBaseBlend, saveSetup } from '@/lib/library-db'
import { SEED } from '@/lib/recipes'
import { shortLabel, WATER_USE_LABEL, withWaterSetup } from '@/features/brew-mode/water-view'
import { getDb, getHapticsEnabled, setHapticsEnabled } from '@/lib/offline-db'
import { formatNumber } from '@/lib/format'
import type { SetupRecord } from '@/lib/schemas/coffee'
import { SiphonFilter, SiphonHeat } from '@/lib/schemas/coffee'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h2 className="t-label text-fg-3">{title}</h2>
      {children}
    </section>
  )
}

export function SetupScreen() {
  const [setup, setSetup] = useState<SetupRecord | null>(null)
  const [haptics, setHaptics] = useState(true)
  const [altitudeText, setAltitudeText] = useState('')
  const [altitudeError, setAltitudeError] = useState<string>()
  const [status, setStatus] = useState('')
  const [baseBlendId, setBaseBlendId] = useState<string | null>(null)
  const [planMethod, setPlanMethod] = useState<'v60' | 'aeropress' | 'sifon'>('v60')
  const [authorText, setAuthorText] = useState('')

  useEffect(() => {
    void (async () => {
      const db = getDb()
      const [s, h, w] = await Promise.all([getSetup(db), getHapticsEnabled(db), getWaterSetup(db)])
      setSetup(s)
      setHaptics(h)
      setBaseBlendId(w.baseBlendId)
      setAuthorText(s.authorName ?? '')
      setAltitudeText(s.brewAltitudeM === null ? '' : String(s.brewAltitudeM))
    })()
  }, [])

  if (!setup) return <main className="min-h-dvh" aria-busy="true" />

  const commit = async (next: SetupRecord) => {
    setSetup(next)
    await saveSetup(getDb(), next)
    setStatus('Guardado')
  }

  const grinder = setup.grinder ?? kUltraSetup()

  const commitAltitude = () => {
    const a = parseNumber(altitudeText)
    if (a !== null && (Number.isNaN(a) || a > 5000 || !Number.isInteger(a))) {
      setAltitudeError('Escribe la altitud en metros, hasta 5000')
      return
    }
    setAltitudeError(undefined)
    void commit({ ...setup, brewAltitudeM: a })
  }
  const boiling = setup.brewAltitudeM ? localBoilingPointC(setup.brewAltitudeM) : null
  const setWater = (patch: NonNullable<SetupRecord['water']>) => void commit({ ...setup, water: { ...setup.water, ...patch } })
  const waterMine = withWaterSetup(SEED.waterBlends, SEED.waterPlanDefaults, setup.water)
  const baseOptions = SEED.waterBlends.map((b) => {
    const base = b.parts.filter((p) => p.sourceId !== 'tesalia').sort((x, y) => y.pct - x.pct)[0]
    return { value: b.id, label: shortLabel(SEED.waterSources.find((s) => s.id === base?.sourceId)?.label ?? b.label) }
  })

  return (
    <AppShell active="setup">
      <header className="flex min-h-12 items-center justify-between pt-[env(safe-area-inset-top)]">
        <h1 className="t-title-lg text-fg">Setup</h1>
        <p className="t-caption text-fg-3" aria-live="polite">
          {status}
        </p>
      </header>

      {/* P-17 (D-39): único molino, 1Zpresso K-Ultra. Los clics base por configuración están en Mi equipo. */}
      <Section title="Molino">
        <div className="flex flex-col gap-1">
          <p className="t-body text-fg">{K_ULTRA.name}</p>
          <p className="t-caption text-fg-3">
            <span className="num">1</span> clic = <span className="num">{K_ULTRA.micronsPerClick}</span> µm ·{' '}
            <span className="num">{K_ULTRA.clicksPerTurn}</span> clics por vuelta. Bloom muestra vuelta.número.clic (
            <span className="num">0.7.3</span> = <span className="num">73</span> clics).
          </p>
        </div>
        <div className="flex items-center justify-between gap-4 border-b border-line py-3">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="t-body text-fg">Ajuste del cero</p>
            <p className="t-caption text-fg-3">Si recalibras tu K-Ultra, cuántos clics se movió el cero. De fábrica: 0.</p>
          </div>
          <Stepper
            aria-label="Ajuste del cero del K-Ultra"
            value={grinder.offsetZero}
            min={-50}
            max={50}
            onChange={(v) => void commit({ ...setup, grinder: { ...grinder, offsetZero: v } })}
          />
        </div>
      </Section>

      <MyGearSection setup={setup} onSetup={(next) => void commit(next)} onSaved={() => setStatus('Guardado')} />

      <Section title="Agua">
        <p className="t-body text-fg-2">Base de hoy</p>
        <SegmentedControl
          aria-label="Base de hoy"
          options={baseOptions}
          value={baseBlendId ?? baseOptions[0]!.value}
          onChange={(v) => {
            setBaseBlendId(v)
            void saveBaseBlend(getDb(), v).then(() => setStatus('Guardado'))
          }}
        />
        <div className="flex flex-col">
          {waterMine.blends.map((b) => {
            const base = b.parts.find((p) => p.sourceId !== 'tesalia')
            const tesalia = b.parts.find((p) => p.sourceId === 'tesalia')
            if (!base || !tesalia) return null
            const label = shortLabel(SEED.waterSources.find((s) => s.id === base.sourceId)?.label ?? base.sourceId)
            return (
              <div key={b.id} className="flex items-center justify-between gap-4 border-b border-line py-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="t-body text-fg">{label}</p>
                  <p className="t-caption text-fg-3">
                    + Tesalia <span className="num">{tesalia.pct}</span> %
                  </p>
                </div>
                <Stepper
                  aria-label={`Porcentaje de ${label} en la mezcla`}
                  value={base.pct}
                  min={50}
                  max={100}
                  display={`${base.pct} %`}
                  onChange={(v) => setWater({ blendBasePct: { ...(setup.water?.blendBasePct ?? {}), [b.id]: v } })}
                />
              </div>
            )
          })}
        </div>
        <p className="t-caption text-fg-3">Mezclas de Simpo Brew. Lo que cambies aquí se usa en el agua total de la vista previa.</p>

        <h3 className="t-label pt-2 text-fg-3">Plan de agua</h3>
        <SegmentedControl
          aria-label="Método del plan de agua"
          options={[
            { value: 'v60', label: METHOD_LABEL.v60 },
            { value: 'aeropress', label: METHOD_LABEL.aeropress },
            { value: 'sifon', label: METHOD_LABEL.sifon },
          ]}
          value={planMethod}
          onChange={(v) => setPlanMethod(v as typeof planMethod)}
        />
        <div className="flex flex-col">
          {waterMine.defaults[planMethod].map((d) => {
            const value = d.gPerCup ?? d.g ?? 0
            return (
              <div key={d.kind} className="flex items-center justify-between gap-4 border-b border-line py-3">
                <p className="t-body min-w-0 text-fg">
                  {WATER_USE_LABEL[d.kind]} <span className="text-fg-3">({d.gPerCup !== undefined ? 'g por taza' : 'g'})</span>
                </p>
                <Stepper
                  aria-label={`Gramos para ${WATER_USE_LABEL[d.kind]}`}
                  value={value}
                  min={0}
                  max={1000}
                  step={10}
                  onChange={(v) => setWater({ planG: { ...(setup.water?.planG ?? {}), [`${planMethod}.${d.kind}`]: v } })}
                />
              </div>
            )
          })}
        </div>
        <p className="t-caption text-fg-3">Punto de partida: pesa el hervidor antes y después una vez y ajústalo.</p>
      </Section>

      <Section title="Servicio">
        <div className="flex items-center justify-between gap-4">
          <p className="t-body text-fg">Taza</p>
          <Stepper
            aria-label="Mililitros de tu taza"
            value={setup.cupMaxMl ?? SEED.servingDefaults.cupMaxMl}
            min={40}
            max={500}
            step={2}
            display={`${setup.cupMaxMl ?? SEED.servingDefaults.cupMaxMl} ml`}
            onChange={(v) => void commit({ ...setup, cupMaxMl: v })}
          />
        </div>
        <Toggle label="Tengo termómetro" checked={setup.thermometer ?? false} onChange={(v) => void commit({ ...setup, thermometer: v })} />
        <p className="t-caption text-fg-3">Con termómetro, al servir anotas la temperatura de cada tiempo y manda tu lectura.</p>
      </Section>

      <Section title="Sifón">
        <p className="t-body text-fg-2">Fuente de calor</p>
        <SegmentedControl
          aria-label="Fuente de calor del sifón"
          options={[
            { value: 'alcohol', label: 'Alcohol' },
            { value: 'butano', label: 'Butano' },
            { value: 'halogeno', label: 'Halógeno' },
          ]}
          value={setup.siphon?.heat ?? ''}
          onChange={(v) => void commit({ ...setup, siphon: { heat: SiphonHeat.parse(v), filter: setup.siphon?.filter ?? null } })}
        />
        <p className="t-body text-fg-2">Filtro</p>
        <SegmentedControl
          aria-label="Filtro del sifón"
          options={[
            { value: 'tela', label: 'Tela' },
            { value: 'papel', label: 'Papel' },
            { value: 'metal', label: 'Metal' },
          ]}
          value={setup.siphon?.filter ?? ''}
          onChange={(v) => void commit({ ...setup, siphon: { heat: setup.siphon?.heat ?? null, filter: SiphonFilter.parse(v) } })}
        />
      </Section>

      <Section title="Recetas de autor">
        <TextField
          label="Tu nombre como autor"
          value={authorText}
          maxLength={60}
          onChange={(e) => setAuthorText(e.target.value)}
          onBlur={() => void commit({ ...setup, authorName: authorText.trim() || null })}
        />
        <p className="t-caption text-fg-3">Firma las recetas que creas, como “Simpo Brew · George”.</p>
      </Section>

      <Section title="Donde preparas">
        <TextField
          label="Altitud (opcional)"
          numeric
          suffix="m"
          value={altitudeText}
          onChange={(e) => {
            setAltitudeText(e.target.value)
            setAltitudeError(undefined)
          }}
          onBlur={commitAltitude}
          error={altitudeError}
        />
        <p className="t-caption text-fg-3">
          {boiling !== null ? (
            <>
              A esta altitud el agua hierve a ~<span className="num">{formatNumber(boiling)}</span> °C: en V60 y AeroPress la receta no pasa de ahí.
            </>
          ) : (
            'En altura el agua hierve antes; con este dato Bloom ajusta la temperatura máxima.'
          )}
        </p>
      </Section>

      <AccountSection />

      <Section title="Brew Mode">
        <Toggle
          label="Vibración"
          checked={haptics}
          onChange={async (v) => {
            await setHapticsEnabled(getDb(), v)
            setHaptics(v)
            setStatus('Guardado')
          }}
        />
        <p className="t-caption text-fg-3">El aviso en pantalla siempre está, con o sin vibración.</p>
      </Section>
    </AppShell>
  )
}
