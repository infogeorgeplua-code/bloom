import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Capturas 390×844: SHOTS=<carpeta> npm run e2e -- fase-4 */
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true })
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
}

/** Recorre un V60 completo y toca "Evaluar taza": abre el Paso 1 de la evaluación (P-18) */
async function brewAndEvaluate(page: Page) {
  await page.getByRole('button', { name: 'Listo' }).click()
  await page.clock.fastForward(3_000)
  await page.clock.runFor(100)
  await page.clock.fastForward(170_000)
  await page.clock.runFor(100)
  await page.getByRole('button', { name: 'Terminar brew' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Evaluar taza' }).click()
  await expect(page).toHaveURL(/\/evaluar\?s=/)
  await expect(page.getByRole('heading', { name: '¿Qué percibes en tu café?' })).toBeVisible()
}

/**
 * P-18: Paso 1 y 2 sin respuestas (todo es opcional), los síntomas de cada momento y la nota al final.
 * Un momento sin síntomas se salta.
 */
async function taste(page: Page, moments: { caliente?: string[]; tibio?: string[]; al_enfriarse?: string[] }, rating: string) {
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(page.getByRole('heading', { name: '¿Cómo quedó tu café?' })).toBeVisible()
  for (const s of moments.caliente ?? []) await page.getByRole('group', { name: 'Síntomas' }).getByRole('button', { name: s, exact: true }).click()
  await page.getByRole('button', { name: 'Ver resultado' }).click()
  // La receta base no tiene perfil elegido: no hay con qué comparar
  await expect(page.getByRole('heading', { name: 'Tu perfil quedó registrado' })).toBeVisible()
  await page.getByRole('button', { name: 'Seguir catando: tibio' }).click()
  for (const m of ['tibio', 'al_enfriarse'] as const) {
    const picks = moments[m] ?? []
    for (const s of picks) await page.getByRole('group', { name: 'Síntomas' }).getByRole('button', { name: s, exact: true }).click()
    await page.getByRole('button', { name: picks.length ? 'Guardar' : 'Saltar' }).click()
  }
  await expect(page.getByRole('heading', { name: '¿Qué tal esta receta?' })).toBeVisible()
  await expect(page.getByText('Piensa en toda la taza, hasta que se enfrió.')).toBeVisible()
  await page.getByRole('radio', { name: rating }).click()
}

test.describe('Fase 4 · evaluación y aprendizaje (product §10.3, con la cata de P-18)', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-05T08:00:00') })
    await page.setViewportSize({ width: 390, height: 844 })
  })

  // P-64 (George, 4 dic): la base V60 vigente es su @2 (implementos, P-16), así que tu primer ajuste es V3
  test('V2 → V3 revertida → V2 bloqueada, de punta a punta', async ({ page }) => {
    // V2 · receta base del V60: ácido punzante en caliente y tibio → subextraído (D-45). Sin clics en la
    // base (P-73), la molienda no se puede mover: "Quedó bien" (R4, medio paso) → +0,5 °C
    await page.goto('/brew-mode/v60-base-v1')
    await brewAndEvaluate(page)
    await shot(page, '20-evaluar')
    await axe(page)
    await taste(page, { caliente: ['Ácido punzante'], tibio: ['Ácido punzante'] }, 'Quedó bien')
    await expect(page.getByText('Para la próxima taza')).toBeVisible()
    await expect(page.getByText(/En caliente y tibio, tu taza le faltó extracción/)).toBeVisible()
    await expect(page.locator('dd', { hasText: '92,5' })).toBeVisible()
    await expect(page.getByText('Más temperatura extrae un poco más del café.')).toBeVisible()
    await expect(page.getByText('Basado en tu última taza de esta receta')).toBeVisible()
    await shot(page, '22-ajuste')
    await axe(page)
    await page.getByRole('button', { name: 'Usar V3 la próxima vez' }).click()

    // Home: el hero ya apunta a V3 (R1: la propuesta aceptada se prueba primero)
    await expect(page.getByRole('heading', { name: '¿Qué preparamos?' })).toBeVisible()
    await expect(page.getByText('V60 · Receta V3')).toBeVisible()
    await page.getByRole('button', { name: 'Preparar ahora' }).click()
    await expect(page).toHaveURL(/\/brew\?v=/)

    // V3 · amargo en tibio y al enfriarse + "Le falta algo" → peor que V2: revertir (R6)
    await brewAndEvaluate(page)
    await taste(page, { tibio: ['Amargo'], al_enfriarse: ['Amargo'] }, 'Le falta algo')
    await expect(page.getByText('V3 salió peor que V2.')).toBeVisible()
    await expect(page.getByText(/Te propongo volver a V2\./)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Seguir con V3' })).toBeVisible()
    await shot(page, '23-revertir')
    await axe(page)
    await page.getByRole('button', { name: 'Volver a V2' }).click()

    // V2 · "De campeonato" → ¿Bloqueamos? → bloqueada (R2)
    await expect(page.getByText('V60 · Receta V2')).toBeVisible()
    await page.getByRole('button', { name: 'Preparar ahora' }).click()
    await brewAndEvaluate(page)
    await taste(page, {}, 'De campeonato')
    await expect(page.getByRole('heading', { name: '¿Bloqueamos esta receta?' })).toBeVisible()
    await shot(page, '24-bloquear')
    await axe(page)
    await page.getByRole('button', { name: 'Bloquear receta' }).click()
    await expect(page.getByRole('heading', { name: /Receta bloqueada/ })).toBeVisible()
    await page.getByRole('button', { name: 'Listo' }).click()
    await expect(page.getByRole('img', { name: 'Receta bloqueada' })).toBeVisible()
    await expect(page.getByText('V60 · Receta V2')).toBeVisible()
  })

  test('La ✕ deja la evaluación pendiente; a medias es "Cata pendiente" y retoma donde quedó; sin síntoma, sin cambio (R8)', async ({ page }) => {
    await page.goto('/brew-mode/v60-base-v1')
    await page.getByRole('button', { name: 'Listo' }).click()
    await page.clock.fastForward(3_000)
    await page.clock.runFor(100)
    await page.clock.fastForward(170_000)
    await page.clock.runFor(100)
    await page.getByRole('button', { name: 'Terminar brew' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click()

    await expect(page.getByText('Tu último V60 está sin evaluar.')).toBeVisible()
    await page.getByRole('button', { name: 'Evaluar', exact: true }).click()
    await expect(page.getByRole('heading', { name: '¿Qué percibes en tu café?' })).toBeVisible()
    await page.getByRole('radiogroup', { name: 'Aroma' }).getByRole('radio', { name: 'Alto', exact: true }).click()
    await page.getByRole('radiogroup', { name: 'Sabor' }).getByRole('radio', { name: 'Medio' }).click()

    // Cerrar la app a mitad del Paso 1: vuelve al inicio y retoma con lo respondido
    await page.waitForTimeout(500)
    await page.goto('/')
    await expect(page.getByText(/Cata pendiente\./)).toBeVisible()
    await page.getByRole('button', { name: 'Retomar' }).click()
    await expect(page.getByRole('heading', { name: '¿Qué percibes en tu café?' })).toBeVisible()
    await expect(page.getByRole('radiogroup', { name: 'Aroma' }).getByRole('radio', { name: 'Alto', exact: true })).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByRole('radiogroup', { name: 'Sabor' }).getByRole('radio', { name: 'Medio' })).toHaveAttribute('aria-checked', 'true')

    await page.getByRole('button', { name: 'Siguiente' }).click()
    await page.getByRole('button', { name: 'Ver resultado' }).click()
    await page.getByRole('button', { name: 'Terminar ahora' }).click()
    await page.getByRole('radio', { name: 'Le falta algo' }).click()
    await expect(page.getByText('Sin cambio propuesto.')).toBeVisible()
    await page.getByRole('button', { name: 'Listo' }).click()
    await expect(page.getByRole('heading', { name: '¿Qué preparamos?' })).toBeVisible()
    await expect(page.getByText(/está sin evaluar|Cata pendiente/)).toHaveCount(0)
  })

  test('un síntoma en un solo momento queda como pista, sin cambio (diagnoseTasting)', async ({ page }) => {
    await page.goto('/brew-mode/v60-base-v1')
    await brewAndEvaluate(page)
    await taste(page, { caliente: ['Plano'] }, 'Muy rica')
    await expect(page.getByText(/Solo en caliente notaste que le sobró extracción/)).toBeVisible()
    await axe(page)
  })
})
