import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Capturas 390×844: SHOTS=<carpeta> npm run e2e -- p15a */
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true })
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
}

async function advance(page: Page, seconds: number) {
  await page.clock.fastForward(seconds * 1000)
  await page.clock.runFor(100)
}

test.describe('P-15a · recetas v2 y Brew Mode', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-29T08:00:00') })
    await page.setViewportSize({ width: 390, height: 844 })
  })

  test('Simpo Brew completo en modo avión con la base Splendor', async ({ context, page }) => {
    await page.goto('/')
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }))
      }
    })
    await page.waitForFunction(async () => Boolean(await caches.match('/brew-mode/simpo-brew%401')), undefined, { timeout: 20_000, polling: 250 })
    await context.setOffline(true)

    await page.goto('/brew-mode/simpo-brew%401')
    // Vista previa: una sola meta, agua total y "Base de hoy"
    await expect(page.getByText('antes de 2:00', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Agua total a calentar' })).toBeVisible()
    await expect(page.getByText('490', { exact: true })).toBeVisible()
    await expect(page.getByText(/436\s*g de Dasani \+ 54\s*g de\s*Tesalia/)).toBeVisible()
    await page.getByRole('tab', { name: 'Splendor' }).click()
    await expect(page.getByText(/475\s*g de Splendor \+ 15\s*g de\s*Tesalia/)).toBeVisible()
    await page.getByRole('button', { name: 'Ver desglose' }).click()
    await expect(page.getByText('Enjuague del filtro y precalentado')).toBeVisible()
    // D-25: un solo tiempo por paso ("0:45"), nunca la ventana
    const steps = page.getByRole('list', { name: 'Pasos de la receta' })
    await expect(steps.getByText('0:45', { exact: true })).toBeVisible()
    await expect(steps.getByText('1:05', { exact: true })).toBeVisible()
    await expect(page.getByText('0:45 – 1:05')).toHaveCount(0)
    await shot(page, '30-simpo-vista-previa')
    await axe(page)

    // Prep con la plantilla de agua resuelta
    await page.getByRole('button', { name: 'Empezar' }).click()
    // George (30 nov): en V60 la preparación es un solo paso
    await expect(page.getByRole('heading', { name: 'Prepara', exact: true })).toBeVisible()
    // George (1 dic): los números del paso van en tabla, con la base elegida
    const table = page.locator('dl')
    await expect(table.locator('div', { hasText: 'de Splendor' })).toContainText('475')
    await expect(table.locator('div', { hasText: 'de Tesalia' })).toContainText('15')
    await expect(table.locator('div', { hasText: 'agua a calentar' })).toContainText('490')
    // P-17 (George, 12 dic): los 15 clicks eran del molino anterior; molienda media sugerida en K-Ultra: 73
    await expect(table.locator('div', { hasText: 'molienda media' })).toContainText('73')
    await expect(page.getByRole('progressbar', { name: 'Progreso de la receta' })).toHaveAttribute('aria-valuemax', '6')
    await shot(page, '31-simpo-agua')
    await page.getByRole('button', { name: 'Listo' }).click()

    // 3-2-1 con el texto del primer paso; luego los pasos con su meta
    await expect(page.getByText('Primer paso: vierte 45 g de agua a 92 °C')).toBeVisible()
    await advance(page, 3)
    await expect(page.getByRole('heading', { name: 'Bloom' })).toBeVisible()
    await expect(page.getByText('Meta', { exact: true })).toBeVisible()
    await expect(page.getByText('2:00', { exact: true })).toBeVisible()
    await advance(page, 46)
    await expect(page.getByRole('heading', { name: 'Segundo vertido' })).toBeVisible()
    await expect(page.locator('.t-num-hero', { hasText: '150' })).toBeVisible()
    await shot(page, '32-simpo-paso')
    await advance(page, 20)
    await expect(page.getByRole('heading', { name: 'Pausa' })).toBeVisible()
    await advance(page, 20)
    await expect(page.getByRole('heading', { name: 'Vertido final' })).toBeVisible()
    await advance(page, 16)
    await expect(page.getByRole('heading', { name: 'Decantación' })).toBeVisible()
    await expect(page.getByText('En la ventana objetivo')).toBeVisible()
    await page.getByRole('button', { name: 'Terminar brew' }).click()
    await expect(page.getByRole('dialog', { name: 'Tu café está listo' })).toBeVisible()
    await expect(page.getByText(/Sin conexión/)).toHaveCount(0)
    await context.setOffline(false)
  })

  test('sifón Blue Bottle: "Agita 10 veces" en el centro del anillo', async ({ page }) => {
    await page.goto('/brew-mode/sifon-bluebottle%401')
    await expect(page.getByText(/400\s*$/).first()).toBeVisible()
    await expect(page.getByText(/200\s*g aparte/)).toBeVisible()
    await page.getByRole('button', { name: 'Empezar' }).click()
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Listo' }).click()
    await expect(page.getByText('Primer paso: agrega el café')).toBeVisible()
    await advance(page, 3)
    await expect(page.getByRole('heading', { name: 'Agrega el café' })).toBeVisible()
    await expect(page.getByText('Agrega los 20 g y sumérgelos con la paleta.').first()).toBeVisible()
    await advance(page, 72)
    await expect(page.getByRole('heading', { name: 'Retira y agita' })).toBeVisible()
    await expect(page.getByRole('timer').getByText('Agita 10 veces', { exact: true })).toBeVisible()
    await shot(page, '33-sifon-agita')
    await axe(page)
  })

  test('sifón Hario: META — y el último paso sin "En la ventana objetivo"', async ({ page }) => {
    await page.goto('/brew-mode/sifon-hario%401')
    await expect(page.getByText('La fuente no publica un tiempo total: tu primera taza es la calibración.')).toBeVisible()
    await page.getByRole('button', { name: 'Empezar' }).click()
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Listo' }).click()
    await advance(page, 3)
    await advance(page, 120)
    await expect(page.getByRole('heading', { name: 'Decantación' })).toBeVisible()
    await expect(page.getByText('—', { exact: true })).toBeVisible()
    await expect(page.getByText('En la ventana objetivo')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Terminar brew' })).toBeVisible()
    await shot(page, '34-hario-final')
  })

  test('Hacer café: el Recomendado de V60 viene preseleccionado (R0)', async ({ page }) => {
    await page.goto('/hacer-cafe/otras')
    await page.getByRole('button', { name: /Sin café registrado/ }).click()
    await page.getByRole('radio', { name: 'V60' }).click()
    await page.getByRole('button', { name: 'Siguiente' }).click()
    await expect(page.getByRole('radio', { name: 'Simpo Brew', exact: true })).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('button', { name: 'Otras recetas' }).click()
    await expect(page.getByRole('button', { name: /Método 4:6/ })).toBeVisible()
    await shot(page, '35-hacer-cafe-recomendado')
    await axe(page)
    await page.getByRole('button', { name: 'Ver receta' }).click()
    await expect(page.getByRole('heading', { name: 'Simpo Brew' })).toBeVisible()
    // George (30 nov): sin el texto "Se prepara tal cual…" ni la trazabilidad debajo
    await expect(page.getByText(/Se prepara tal cual/)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Editar receta' })).toBeVisible()
    await page.getByRole('button', { name: 'Preparar ahora' }).click()
    await expect(page).toHaveURL(/\/brew-mode\/simpo-brew/)
  })
})
