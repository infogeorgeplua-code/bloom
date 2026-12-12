/** P-17: cálculos fuera del motor (recipe-math): frescura del motor v2, ebullición local y límites. */
import { describe, expect, it } from 'vitest'
import { TEMP_LIMITS_BY_METHOD, clampTempC, daysSinceRoast, localBoilingPointC, roastWindow } from '@/lib/recipe-math'
import type { Method } from '@/lib/schemas/recipe-seed'

const METHODS: Method[] = ['v60', 'aeropress', 'espresso', 'sifon']
const TODAY = '2026-11-04'

describe('Frescura (bloom-motor §3.6 vía freshnessRow)', () => {
  it.each([
    [null, '2026-11-02', 2, 'reposo'], //          0–3 días: muy fresco
    ['medio', '2026-11-01', 3, 'reposo'],
    ['medio', '2026-10-31', 4, 'en_ventana'], //  4–14: ideal
    ['claro', '2026-10-29', 6, 'reposo'], //      claro < 7 días: aviso de reposo
    ['ligero', '2026-10-29', 6, 'reposo'],
    ['medio', '2026-10-29', 6, 'en_ventana'],
    ['claro', '2026-10-28', 7, 'en_ventana'],
    ['oscuro', '2026-10-05', 30, 'en_ventana'], // 15–30: estable
    ['oscuro', '2026-10-04', 31, 'fuera_de_ventana'], // > 30: maduro
  ] as const)('%s tostado el %s → %i d, %s', (roast, date, days, state) => {
    expect(roastWindow(date, TODAY, roast)).toEqual({ days, state })
  })
  it('nunca negativo', () => {
    expect(daysSinceRoast('2026-11-10', TODAY)).toBe(0)
  })
})

describe('Temperatura: límites por método y ebullición local', () => {
  it.each([
    [0, 100],
    [1500, 95],
    [2560, 91.5],
    [2850, 90.5],
    [4000, 86.7],
  ])('%i m → hierve a ~%s °C', (alt, t) => {
    expect(localBoilingPointC(alt)).toBe(t)
  })
  it('sin altitud no se infiere', () => {
    expect(localBoilingPointC(null)).toBeNull()
    expect(localBoilingPointC(undefined)).toBeNull()
  })
  it.each([
    ['v60', 92, 2850, 90.5, 'ebullicion'],
    ['aeropress', 88, 2850, 88, null],
    ['espresso', 93, 2850, 93, null], // caldera presurizada: sin techo de ebullición
    ['v60', 98, null, 96, 'metodo_max'],
    ['v60', 80, null, 85, 'metodo_min'],
    ['aeropress', 79, null, 80, 'metodo_min'],
    ['espresso', 87, null, 88, 'metodo_min'],
  ] as const)('%s %s °C a %s m → %s °C (%s)', (method, target, alt, tempC, cappedBy) => {
    const r = clampTempC(target, method, alt)
    expect(r).toMatchObject({ tempC, cappedBy })
    expect(r.warning !== null).toBe(cappedBy === 'ebullicion')
  })
  it('cada método tiene límites razonables', () => {
    for (const m of METHODS) expect(TEMP_LIMITS_BY_METHOD[m][0]).toBeLessThan(TEMP_LIMITS_BY_METHOD[m][1])
  })
})

