import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

/** Capturas 390×844: SHOTS=<carpeta> npm run e2e -- p17b */
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true })
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
}

/** Primera visita con red: el service worker precachea Hacer café y Brew Mode; luego, modo avión */
async function goOffline(page: Page, context: BrowserContext) {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }))
    }
  })
  await page.waitForFunction(async () => Boolean((await caches.match('/hacer-cafe')) && (await caches.match('/brew'))), undefined, {
    timeout: 20_000,
    polling: 250,
  })
  await context.setOffline(true)
}

/** Describe tu café: Geisha natural, tueste claro, tostado hace 9 días (spec P-17 §6.3, ejemplo A) */
async function describeGeisha(page: Page) {
  await page.getByRole('button', { name: 'Agregar café nuevo' }).click()
  await expect(page.getByRole('heading', { name: 'Describe tu café' })).toBeVisible()
  // El tueste es obligatorio
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(page.getByText('Elige el tueste para calcular la receta.')).toBeVisible()
  await page.getByRole('radiogroup', { name: 'Tueste' }).getByRole('radio', { name: 'Claro', exact: true }).click()
  await page.getByRole('radiogroup', { name: 'Proceso' }).getByRole('radio', { name: 'Natural' }).click()
  await page.getByRole('radiogroup', { name: 'Variedad' }).getByRole('radio', { name: 'Geisha' }).click()
  await page.getByLabel('Fecha de tueste (opcional)').fill('2026-12-04')
  await expect(page.getByText(/Tostado hace 9\sdías/)).toBeVisible()
  await page.getByLabel('Nombre del café (opcional)').fill('Geisha')
}

/** Ejemplo A: 94 °C, 0.7.0, 19,4 g / 300 g, 4:6 brillante 70/120/180/240/300 */
async function expectExampleA(page: Page) {
  await expect(page.getByRole('heading', { name: 'Geisha con perfil floral o frutal' })).toBeVisible()
  await expect(page.getByText('Hario V60 · papel · Floral o frutal')).toBeVisible()
  await expect(page.locator('dd', { hasText: '94' })).toBeVisible()
  await expect(page.locator('dd', { hasText: '19,4' })).toBeVisible()
  // George (13 dic): el agua de la receta, con el desglose del hervidor detrás de la flecha
  await expect(page.locator('p.t-num-md', { hasText: '300' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ver desglose: Agua' })).toBeVisible()
  await expect(page.getByText('Molienda · K-Ultra 0.7.0')).toBeVisible()
  // George (13 dic): los vertidos en una fila con desglose cerrado (tiempos adentro)
  await expect(page.getByText(/^70 → 120 → 180 → 240 → 300\s*g$/)).toBeVisible()
}

test.describe('P-17 bloque B · Hacer café v2 en modo avión', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-13T08:00:00') })
    await page.setViewportSize({ width: 390, height: 844 })
  })

  test('café primero: Geisha natural claro → Floral → V60 papel → receta del motor → Brew Mode', async ({ page, context }) => {
    await goOffline(page, context)
    await page.goto('/hacer-cafe')
    await expect(page.getByRole('heading', { name: '¿Qué café?' })).toBeVisible()
    await shot(page, '60-que-cafe')
    await axe(page)

    await describeGeisha(page)
    await shot(page, '61-describe-tu-cafe')
    await axe(page)
    await page.getByRole('button', { name: 'Siguiente' }).click()

    await expect(page.getByRole('heading', { name: '¿Qué perfil buscas?' })).toBeVisible()
    await expect(page.getByRole('radiogroup', { name: 'Perfil' }).getByRole('radio')).toHaveCount(6)
    await page.getByRole('radio', { name: 'Floral o frutal' }).click()
    await shot(page, '62-perfil')
    await axe(page)
    await page.getByRole('button', { name: 'Siguiente' }).click()

    await expect(page.getByRole('heading', { name: 'Métodos recomendados' })).toBeVisible()
    await expect(page.getByText('Geisha · Perfil floral o frutal')).toBeVisible()
    const recommended = page.getByRole('region', { name: 'Recomendadas' }).getByRole('button')
    await expect(recommended).toHaveText([/V60 · papel/, /V60 cerámico · papel/])
    // George (13 dic): las bloqueadas ya no se listan; lo demás preparable es sugerencia experimental
    await expect(page.getByText(/no tiene palanca con AeroPress · papel/)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^AeroPress · papel/ })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Sugerencia experimental' }).getByRole('button')).toHaveText([/V60 · Able Kone/])
    await expect(page.getByText(/Con este método rinde mejor en equilibrio y redondez o cuerpo/)).toBeVisible()
    await shot(page, '63-configuracion')
    await axe(page)
    await recommended.first().click()

    await expectExampleA(page)
    await page.getByRole('button', { name: 'Reglas aplicadas' }).click()
    await expect(page.getByText(/^Natural · /)).toBeVisible()
    await expect(page.getByText('Geisha · +1,5 °C · −2 clicks · Tostador')).toBeVisible()
    await shot(page, '64-tu-receta')
    await axe(page)

    // Vertidos con sus tiempos, cerrados hasta tocar la flecha; agua total con su desglose
    await page.getByRole('button', { name: 'Ver desglose: Vertidos' }).click()
    await expect(page.getByText('Bloom · desde 0:00')).toBeVisible()
    await page.getByRole('button', { name: 'Ver desglose: Agua' }).click()
    await expect(page.getByText('Extracción (la receta)')).toBeVisible()
    await expect(page.getByText('Total', { exact: true })).toBeVisible()
    // P-17 bloque C (criterio de listo): V60 con 550 g a calentar = 358 g de Splendor + 192 g de Panna,
    // y el aviso de alcalinidad para Floral o frutal (P-17 §7.2)
    await expect(page.getByText(/358\s*g de Splendor \+ 192\s*g de Acqua Panna/)).toBeVisible()
    await expect(page.getByText(/el bicarbonato amortigua la acidez\. Splendor \+ Epsom la baja a ~32–34 ppm/)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Implementos' })).toBeVisible()
    await shot(page, '64b-tu-receta-desglose')
    await axe(page)

    // Atrás no pierde el proceso (George, 13 dic)
    await page.getByRole('button', { name: 'Volver' }).click()
    await expect(page.getByRole('heading', { name: 'Métodos recomendados' })).toBeVisible()
    await recommended.first().click()
    await expectExampleA(page)

    // Brew Mode con la plantilla kasuya-46 escalada y los números del motor, sin vista previa
    await page.getByRole('button', { name: 'Preparar', exact: true }).click()
    await expect(page).toHaveURL(/\/brew\?v=/)
    await expect(page.getByRole('heading', { name: 'Preparemos tu café' })).toBeVisible()
    await expect(page.getByText('Filtro: de papel para tu Hario V60')).toBeVisible()
    await expect(page.getByText('1:15,5', { exact: true })).toBeVisible()
    await expect(page.getByText(/punto de partida/)).toHaveCount(0)
    await shot(page, '66-prepara')

    // Salir antes de empezar el tiempo: vuelves a tu receta, no al inicio
    await page.getByRole('button', { name: 'Cerrar' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Salir' }).click()
    await expectExampleA(page)
    await page.getByRole('button', { name: 'Preparar', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Preparemos tu café' })).toBeVisible()
    await expect(page.getByText('Muele 19,4 g a 0.7.0 (70 clicks) en tu K-Ultra.')).toBeVisible()
    await expect(page.getByText('Agua a 94 °C.')).toBeVisible()
    await page.getByRole('button', { name: 'Listo' }).click()
    await page.clock.fastForward(3_000)
    await page.clock.runFor(100)
    await expect(page.getByText('70', { exact: true }).first()).toBeVisible()
    await expect(page.getByText(/Sin conexión/)).toHaveCount(0)
    await context.setOffline(false)
  })

  test('método primero: AeroPress papel → Floral bloqueado → "Cambiar a V60 papel" → la misma receta', async ({ page, context }) => {
    await goOffline(page, context)
    await page.goto('/hacer-cafe')
    await page.getByRole('button', { name: 'Elegir método primero' }).click()
    await expect(page.getByRole('heading', { name: '¿Con qué lo preparas?' })).toBeVisible()
    await page.getByRole('button', { name: 'AeroPress · papel' }).click()

    await expect(page.getByRole('heading', { name: '¿Qué café?' })).toBeVisible()
    await describeGeisha(page)
    await page.getByRole('button', { name: 'Siguiente' }).click()

    await expect(page.getByRole('heading', { name: '¿Qué perfil buscas?' })).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Floral o frutal' })).toBeDisabled()
    await expect(page.getByRole('radio', { name: 'Cuerpo' })).toBeDisabled()
    await expect(page.getByText(/Floral o frutal no tiene palanca con AeroPress · papel.*Para este perfil: Hario V60 papel o Hario V60 cerámico papel/)).toBeVisible()
    await shot(page, '65-perfil-bloqueado')
    await axe(page)
    await page.getByRole('button', { name: 'Cambiar a Hario V60 papel' }).click()

    await expectExampleA(page)
    await context.setOffline(false)
  })
})
