/**
 * Mi equipo (P-16, D-26): qué implementos tienes. Lógica pura; se guarda en meta.userGear (local,
 * P-58). Un implemento que falta nunca bloquea una receta: solo cambia el aviso.
 * Termómetro (P-57): una sola verdad, `setup.thermometer` (Servicio, P-15b). El ítem `termometro`
 * de Mi equipo lee y escribe ese campo.
 */
import type { CatalogEntry, EquipmentKind, UserGear } from '@/lib/recipe-equipment'

export type GearMark = 'tengo' | 'no_tengo' | 'sin_marcar'

export const GEAR_MARK_OPTIONS: Array<{ value: GearMark; label: string }> = [
  { value: 'tengo', label: 'Lo tengo' },
  { value: 'no_tengo', label: 'No lo tengo' },
  { value: 'sin_marcar', label: 'Sin marcar' },
]

export const THERMOMETER_ID = 'termometro'

/** Grupos de Mi equipo, en orden. El molino tiene su propia sección (nombre, modelo y tabla). */
export const GEAR_GROUPS: Array<{ kind: Exclude<EquipmentKind, 'molino'>; title: string }> = [
  { kind: 'cafetera', title: 'Cafeteras' },
  { kind: 'filtro', title: 'Filtros' },
  { kind: 'accesorio', title: 'Accesorios' },
  { kind: 'medicion', title: 'Medición' },
  { kind: 'calor', title: 'Calor' },
]

export function markOf(gear: UserGear, id: string): GearMark {
  if (gear.has.includes(id)) return 'tengo'
  if (gear.hasNot.includes(id)) return 'no_tengo'
  return 'sin_marcar'
}

export function setMark(gear: UserGear, id: string, mark: GearMark): UserGear {
  const has = gear.has.filter((x) => x !== id)
  const hasNot = gear.hasNot.filter((x) => x !== id)
  if (mark === 'tengo') has.push(id)
  if (mark === 'no_tengo') hasNot.push(id)
  return { ...gear, has, hasNot }
}

/** El equipo que ven las recetas: el guardado, con el termómetro que diga Setup › Servicio si lo dijo. */
export function effectiveGear(gear: UserGear, thermometer: boolean | undefined): UserGear {
  if (thermometer === undefined) return gear
  return setMark(gear, THERMOMETER_ID, thermometer ? 'tengo' : 'no_tengo')
}

/** Lo que el ítem termómetro de Mi equipo escribe en setup.thermometer */
export const thermometerFromMark = (mark: GearMark): boolean | undefined =>
  mark === 'tengo' ? true : mark === 'no_tengo' ? false : undefined

/** Grupos con sus implementos; cada variante va justo después de su implemento padre. */
export function groupedCatalog(catalog: CatalogEntry[]): Array<{ kind: EquipmentKind; title: string; items: CatalogEntry[] }> {
  return GEAR_GROUPS.map((g) => {
    const ofKind = catalog.filter((c) => c.kind === g.kind)
    const roots = ofKind.filter((c) => !c.parent || !ofKind.some((p) => p.id === c.parent))
    const items = roots.flatMap((r) => [r, ...ofKind.filter((c) => c.parent === r.id)])
    return { ...g, items }
  }).filter((g) => g.items.length > 0)
}
