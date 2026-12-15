'use client'

/**
 * Setup › Mi equipo. P-17 (D-39): las 8 configuraciones del motor v2 (activables, con sus clics base
 * en K-Ultra), la báscula (P-19: Themis Mini, Ultra o ninguna) y los rangos del K-Ultra. P-16 §4 (D-26): cada implemento del
 * catálogo, Lo tengo / No lo tengo / Sin marcar; solo cambia los avisos de las recetas de autor.
 * TODO(ds-pendiente): P-48 — Figma no tiene frame de Mi equipo; compuesto con SegmentedControl,
 * Toggle y filas de tabla como el resto de Setup. TODO(ds-pendiente): P-69 — tarjeta de configuración (P-17 la llamaba P-39).
 */
import { useEffect, useState } from 'react'
import { SegmentedControl, Toggle } from '@/components'
import { K_ULTRA, kUltraLabel } from '@/features/recipes/grinders'
import { configRows, toggleConfig, type BrewKit } from './brew-kit'
import { ScaleSettings } from '@/features/scale/ScaleSettings'
import { getBrewKit, getSavedUserGear, saveBrewKit, saveUserGear } from '@/lib/library-db'
import { getDb } from '@/lib/offline-db'
import { EQUIPMENT_CATALOG } from '@/lib/recipes'
import type { UserGear } from '@/lib/recipe-equipment'
import type { SetupRecord } from '@/lib/schemas/coffee'
import {
  GEAR_MARK_OPTIONS,
  THERMOMETER_ID,
  effectiveGear,
  groupedCatalog,
  markOf,
  setMark,
  thermometerFromMark,
  type GearMark,
} from './user-gear'

const GROUPS = groupedCatalog(EQUIPMENT_CATALOG)
const FAMILY_LABEL = { v60: 'V60', switch: 'Switch', aeropress: 'AeroPress', sifon: 'Sifón' } as const

export function MyGearSection({ setup, onSetup, onSaved }: { setup: SetupRecord; onSetup: (next: SetupRecord) => void; onSaved: () => void }) {
  const [saved, setSaved] = useState<UserGear | null>(null)
  const [kit, setKit] = useState<BrewKit | null>(null)

  useEffect(() => {
    const db = getDb()
    void Promise.all([getSavedUserGear(db), getBrewKit(db)]).then(([g, k]) => {
      setSaved(g)
      setKit(k)
    })
  }, [])

  if (!saved || !kit) return null
  const gear = effectiveGear(saved, setup.thermometer)

  const persist = (next: UserGear) => {
    setSaved(next)
    void saveUserGear(getDb(), next).then(onSaved)
  }

  const mark = (id: string, m: GearMark) => {
    // P-57: el termómetro es uno solo, el de Servicio
    if (id === THERMOMETER_ID) onSetup({ ...setup, thermometer: thermometerFromMark(m) })
    persist(setMark(saved, id, m))
  }

  const persistKit = (next: BrewKit) => {
    setKit(next)
    void saveBrewKit(getDb(), next).then(onSaved)
  }
  const NOTE = { tuyo: 'Tu punto', provisional: 'Provisional', calibra: 'Sin dato tuyo: calibra' } as const

  return (
    <section className="flex flex-col gap-3" aria-label="Mi equipo">
      <h2 className="t-label text-fg-3">Mi equipo</h2>
      <p className="t-caption text-fg-3">Las recetas te avisan qué usa el autor y qué te falta. Nada te impide prepararlas.</p>

      <h3 className="t-label pt-2 text-fg-3">Configuraciones</h3>
      <p className="t-caption text-fg-3">Cafetera y filtro. Bloom solo te recomienda las que tienes.</p>
      <div className="flex flex-col">
        {configRows(kit).map((c) => (
          <div key={c.id} className="flex flex-col border-b border-line py-1">
            <Toggle label={c.label} checked={c.owned} onChange={(on) => persistKit(toggleConfig(kit, c.id, on))} />
            <p className="t-caption pb-2 text-fg-3">
              Clics base: <span className="num">{kUltraLabel(c.clicks, setup.grinder)}</span> · {NOTE[c.note]}
            </p>
          </div>
        ))}
      </div>

      <h3 className="t-label pt-2 text-fg-3">Báscula</h3>
      <ScaleSettings kit={kit} onChange={persistKit} />

      <h3 className="t-label pt-2 text-fg-3">Molino · {K_ULTRA.name}</h3>
      <table className="w-full">
        <caption className="t-caption pb-2 text-left text-fg-3">Rango por método, desde el cero de fábrica</caption>
        <tbody>
          {(Object.entries(K_ULTRA.ranges) as Array<[keyof typeof K_ULTRA.ranges, (typeof K_ULTRA.ranges)[keyof typeof K_ULTRA.ranges]]>).map(([fam, r]) => (
            <tr key={fam} className="border-b border-line">
              <th scope="row" className="t-body py-3 text-left font-normal text-fg">
                {FAMILY_LABEL[fam]}
                {r.note ? ` (${r.note})` : ''}
              </th>
              <td className="py-3 text-right">
                <span className="t-num-sm text-fg">
                  {kUltraLabel(r.min, null)}–{kUltraLabel(r.max, null)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-caption text-fg-3">Fuente: bloom-motor §3.1 (guía «Ratios de café»). Bloom no convierte clics de otros molinos.</p>

      <h3 className="t-label pt-2 text-fg-3">Implementos</h3>
      {GROUPS.map((group) => (
        <div key={group.kind} className="flex flex-col">
          <h3 className="t-label pt-2 text-fg-3">{group.title}</h3>
          {group.items.map((item) => {
            const parent = item.parent ? EQUIPMENT_CATALOG.find((c) => c.id === item.parent) : undefined
            return (
              <div key={item.id} className="flex flex-col gap-2 border-b border-line py-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="t-body text-fg">{item.label}</p>
                  {parent ? <p className="t-caption text-fg-3">Variante de {parent.label}</p> : null}
                </div>
                <SegmentedControl
                  aria-label={item.label}
                  options={GEAR_MARK_OPTIONS}
                  value={markOf(gear, item.id)}
                  onChange={(v) => mark(item.id, v as GearMark)}
                />
              </div>
            )
          })}
        </div>
      ))}

    </section>
  )
}
