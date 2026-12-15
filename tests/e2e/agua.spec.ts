import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** P-17 bloque C · Agua v3 (D-37): Splendor + Panna predeterminada en toda receta. Capturas: SHOTS=<carpeta> */
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true })
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
}

test.describe('P-17 bloque C · agua', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
  })

  test('Preparemos tu café: V60 4:6 con 550 g a calentar = 358 g de Splendor + 192 g de Panna', async ({ page }) => {
    await page.goto('/brew-mode/kasuya-46%402')
    await expect(page.getByRole('heading', { name: 'Preparemos tu café' })).toBeVisible()
    await expect(page.getByText('550', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Ver desglose: agua a calentar' }).click()
    await expect(page.getByText(/358\s*g de Splendor \+ 192\s*g de Acqua Panna/)).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Splendor + Panna' })).toHaveAttribute('aria-selected', 'true')
    await page.getByRole('tab', { name: 'Splendor + Epsom' }).click()
    await expect(page.getByText(/524\s*g de Splendor \+ 26\s*g de Concentrado de Epsom/)).toBeVisible()
    await shot(page, '80-agua-prepara')
    await axe(page)
  })

  test('Setup → Agua: dos mezclas, minerales y la elegida se usa en el brew', async ({ page }) => {
    await page.goto('/setup')
    const agua = page.getByRole('region', { name: 'Agua' })
    await expect(agua.getByText('Splendor + Panna · predeterminada')).toBeVisible()
    await expect(agua.getByText(/Por litro: 650\s*g de Splendor \+ 350\s*g de Acqua Panna/)).toBeVisible()
    await expect(agua.getByText(/Dureza ~50,9 ppm · alcalinidad ~52–54 ppm/)).toBeVisible()
    await expect(agua.getByText(/Por litro: 952\s*g de Splendor \+ 48\s*g de Concentrado de Epsom/)).toBeVisible()
    await expect(agua.getByText(/Dureza ~68,6 ppm · alcalinidad ~32–34 ppm/)).toBeVisible()
    await expect(agua.getByText(/Tesalia/)).toHaveCount(0)
    await shot(page, '81-setup-agua')
    await axe(page)
    await agua.getByRole('tab', { name: 'Splendor + Epsom' }).click()
    await expect(page.getByText('Guardado')).toBeVisible()

    await page.goto('/brew-mode/kasuya-46%402')
    await page.getByRole('button', { name: 'Ver desglose: agua a calentar' }).click()
    await expect(page.getByText(/524\s*g de Splendor \+ 26\s*g de Concentrado de Epsom/)).toBeVisible()
  })
})
