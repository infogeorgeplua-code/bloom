import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** P-17 bloque D, punto 14 · Able Kone: el drenaje decide la molienda (P-107). Capturas: SHOTS=<carpeta> */
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true })
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
}

test.describe('P-17 bloque D · Able Kone', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-14T08:00:00') })
    await page.setViewportSize({ width: 390, height: 844 })
  })

  test('Cuerpo → V60 · Able Kone → drenó a las 3:45 → propone moler más grueso (+3 clics)', async ({ page }) => {
    await page.goto('/hacer-cafe')
    // ✕ para salir en cualquier paso (George, 14 dic)
    await expect(page.getByRole('button', { name: 'Salir', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Agregar café nuevo' }).click()
    await page.getByRole('radiogroup', { name: 'Tueste' }).getByRole('radio', { name: 'Medio', exact: true }).click()
    await page.getByRole('radiogroup', { name: 'Proceso' }).getByRole('radio', { name: 'Lavado' }).click()
    await page.getByLabel('Nombre del café (opcional)').fill('Huila')
    await page.getByRole('button', { name: 'Siguiente' }).click()
    await page.getByRole('radio', { name: 'Cuerpo' }).click()
    await page.getByRole('button', { name: 'Siguiente' }).click()
    await page.getByRole('button', { name: /^Hario V60 · Able Kone/ }).click()
    // El aviso interno del motor (nombra ableKoneGrindHint) no es para ti: ni en Tu receta ni en el paso 1
    await expect(page.getByRole('button', { name: 'Preparar', exact: true })).toBeVisible()
    await expect(page.getByText(/ableKoneGrindHint|no hay regla única/)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Salir', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Preparar', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Listo' })).toBeVisible()
    await expect(page.getByText(/ableKoneGrindHint|no hay regla única/)).toHaveCount(0)
    await page.getByRole('button', { name: 'Listo' }).click()
    for (let i = 0; i < 6; i++) {
      await page.clock.fastForward(60_000)
      await page.clock.runFor(100)
    }
    await page.getByRole('button', { name: 'Terminar brew' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Evaluar taza' }).click()
    await expect(page.getByRole('heading', { name: '¿Qué percibes en tu café?' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Salir', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Siguiente' }).click()

    // Paso 2: el drenaje del Able Kone, con el tiempo del brew propuesto y corregible
    await expect(page.getByRole('heading', { name: 'Drenaje del Able Kone' })).toBeVisible()
    const time = page.getByLabel('¿Cuándo terminó de drenar? (m:ss)')
    await expect(time).toHaveValue(/^\d+:\d\d$/)
    await time.fill('tres')
    await page.getByRole('radio', { name: 'Quedó bien' }).click()
    await expect(page.getByText('Escribe el tiempo como m:ss, por ejemplo 3:15')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ver resultado' })).toBeDisabled()
    await time.fill('3:45')
    await expect(page.getByRole('switch', { name: 'Rebalsó' })).toHaveAttribute('aria-checked', 'false')
    await shot(page, '90-able-paso-2')
    await axe(page)
    await page.getByRole('button', { name: 'Ver resultado' }).click()

    // Paso 3: la propuesta sale del drenaje, no se aplica sola
    await expect(page.getByText('Para la próxima taza')).toBeVisible()
    await expect(page.getByText('Tiempo total 3:45. Drenó después de 3:30: muele más grueso.')).toBeVisible()
    await expect(page.getByText('Una molienda más gruesa extrae un poco menos.')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Usar V\d+ la próxima vez$/ })).toBeVisible()
    await shot(page, '91-able-resultado')
    await axe(page)
  })
})
