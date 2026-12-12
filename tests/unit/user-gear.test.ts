import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { effectiveGear, groupedCatalog, markOf, setMark, thermometerFromMark } from '@/features/setup/user-gear'
import { EQUIPMENT_CATALOG, USER_GEAR_DEFAULTS } from '@/lib/recipes'
import { BloomDB } from '@/lib/offline-db'
import { getSavedUserGear, getUserGear, saveSetup, saveUserGear, getSetup } from '@/lib/library-db'

describe('Mi equipo (P-16)', () => {
  let db: BloomDB | null = null
  afterEach(async () => {
    await db?.delete()
    db = null
  })

  it('sin guardar nada, es el equipo de George del seed', () => {
    expect(markOf(USER_GEAR_DEFAULTS, 'melodrip')).toBe('tengo')
    expect(markOf(USER_GEAR_DEFAULTS, 'tamiz')).toBe('no_tengo')
    expect(markOf(USER_GEAR_DEFAULTS, 'palillo')).toBe('sin_marcar')
    expect(USER_GEAR_DEFAULTS.grinder?.label).toBe('1Zpresso K-Ultra')
  })

  it('marcar mueve el id entre has y hasNot, y "sin marcar" lo quita de los dos', () => {
    const g1 = setMark(USER_GEAR_DEFAULTS, 'melodrip', 'no_tengo')
    expect([g1.has.includes('melodrip'), g1.hasNot.includes('melodrip')]).toEqual([false, true])
    const g2 = setMark(g1, 'melodrip', 'sin_marcar')
    expect(markOf(g2, 'melodrip')).toBe('sin_marcar')
    expect(USER_GEAR_DEFAULTS.has).toContain('melodrip') // no muta
  })

  it('termómetro: manda setup.thermometer (P-57)', () => {
    expect(markOf(effectiveGear(USER_GEAR_DEFAULTS, undefined), 'termometro')).toBe('no_tengo')
    expect(markOf(effectiveGear(USER_GEAR_DEFAULTS, true), 'termometro')).toBe('tengo')
    expect([thermometerFromMark('tengo'), thermometerFromMark('no_tengo'), thermometerFromMark('sin_marcar')]).toEqual([true, false, undefined])
  })

  it('grupos por tipo, sin el molino, con cada variante después de su implemento', () => {
    const groups = groupedCatalog(EQUIPMENT_CATALOG)
    expect(groups.map((g) => g.title)).toEqual(['Cafeteras', 'Filtros', 'Accesorios', 'Medición', 'Calor'])
    const cafeteras = groups[0]!.items.map((c) => c.id)
    expect(cafeteras.slice(0, 3)).toEqual(['v60', 'v60-ceramico', 'v60-neo'])
    const filtros = groups[1]!.items.map((c) => c.id)
    expect(filtros.indexOf('filtro-aesir')).toBeGreaterThan(filtros.indexOf('filtro-papel-aeropress'))
    expect(groups.flatMap((g) => g.items).some((c) => c.kind === 'molino')).toBe(false)
    expect(groups.flatMap((g) => g.items)).toHaveLength(EQUIPMENT_CATALOG.length - 1)
  })

  it('se guarda en meta.userGear y el termómetro sale del Setup', async () => {
    db = new BloomDB('gear-' + Math.random())
    expect(await getSavedUserGear(db)).toEqual(USER_GEAR_DEFAULTS)
    await saveUserGear(db, setMark(USER_GEAR_DEFAULTS, 'melodrip', 'no_tengo'))
    await saveSetup(db, { ...(await getSetup(db)), thermometer: true })
    const g = await getUserGear(db)
    expect(markOf(g, 'melodrip')).toBe('no_tengo')
    expect(markOf(g, 'termometro')).toBe('tengo')
  })
})
