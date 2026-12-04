'use client'

/**
 * Setup › Mi equipo (P-16 §4, D-26). Cada implemento del catálogo: Lo tengo / No lo tengo / Sin
 * marcar. Molino: nombre y modelo, y la tabla del fabricante en solo lectura, con su fuente.
 * Lo que marques solo cambia los avisos de las recetas: ninguna receta se bloquea.
 * TODO(ds-pendiente): P-48 — Figma no tiene frame de Mi equipo; compuesto con SegmentedControl,
 * TextField y filas de tabla como el resto de Setup.
 */
import { useEffect, useState } from 'react'
import { SegmentedControl, TextField } from '@/components'
import { getSavedUserGear, saveUserGear } from '@/lib/library-db'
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

export function MyGearSection({ setup, onSetup, onSaved }: { setup: SetupRecord; onSetup: (next: SetupRecord) => void; onSaved: () => void }) {
  const [saved, setSaved] = useState<UserGear | null>(null)
  const [grinderText, setGrinderText] = useState({ label: '', model: '' })

  useEffect(() => {
    void getSavedUserGear(getDb()).then((g) => {
      setSaved(g)
      setGrinderText({ label: g.grinder?.label ?? '', model: g.grinder?.model ?? '' })
    })
  }, [])

  if (!saved) return null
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

  const commitGrinder = () => {
    const label = grinderText.label.trim()
    const model = grinderText.model.trim() || null
    if (!label) return persist({ ...saved, grinder: null })
    // la tabla del fabricante queda con el molino; cambiar el nombre no la borra
    persist({ ...saved, grinder: { ...(saved.grinder ?? {}), label, model } })
  }

  const ranges = gear.grinder?.ranges ?? []

  return (
    <section className="flex flex-col gap-3" aria-label="Mi equipo">
      <h2 className="t-label text-fg-3">Mi equipo</h2>
      <p className="t-caption text-fg-3">Las recetas te avisan qué usa el autor y qué te falta. Nada te impide prepararlas.</p>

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

      <h3 className="t-label pt-2 text-fg-3">Molino</h3>
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label="Nombre"
          value={grinderText.label}
          maxLength={40}
          onChange={(e) => setGrinderText((g) => ({ ...g, label: e.target.value }))}
          onBlur={commitGrinder}
        />
        <TextField
          label="Modelo"
          value={grinderText.model}
          maxLength={60}
          onChange={(e) => setGrinderText((g) => ({ ...g, model: e.target.value }))}
          onBlur={commitGrinder}
        />
      </div>
      {ranges.length ? (
        <div className="flex flex-col">
          <table className="w-full">
            <caption className="t-caption pb-2 text-left text-fg-3">Rangos del fabricante (clicks)</caption>
            <tbody>
              {ranges.map((r) => (
                <tr key={r.category} className="border-b border-line">
                  <th scope="row" className="t-body py-3 text-left font-normal text-fg">
                    {r.label}
                  </th>
                  <td className="py-3 text-right">
                    <span className="t-num-sm text-fg">
                      {r.min}–{r.max}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {gear.grinder?.rangesSource ? <p className="t-caption pt-2 text-fg-3">Fuente: {gear.grinder.rangesSource}.</p> : null}
          <p className="t-caption text-fg-3">Bloom no convierte clicks de otros molinos: no hay datos de micras por click.</p>
        </div>
      ) : null}
    </section>
  )
}
