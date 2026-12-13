import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/**
 * P-16 · Implementos y café del autor. Capturas 390×844: SHOTS=<carpeta> npm run e2e -- p16
 */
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
  await page.clock.runFor(300)
}

const STANICA = '/brew-mode/wac-2024-stanica%401'

test('Stanica en modo avión: aviso de Melodrip, "Ten a mano", chips, "Listo" detiene el reloj, Diluye y "Terminar brew"', async ({ context, page }) => {
  // Primera visita con red: el service worker deja en caché la receta nueva (P-16)
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }))
    }
  })
  await page.waitForFunction(async (url) => Boolean(await caches.match(url)), STANICA, { timeout: 20_000, polling: 250 })

  await context.setOffline(true)
  await page.clock.install({ time: new Date('2026-12-04T08:00:00') })
  await page.goto(STANICA)

  // Vista previa: el aviso desde el inicio (D-27) y la dilución bajo el agua total (P-60)
  await expect(page.getByRole('heading', { name: 'WAC 2024 · George Stanica' })).toBeVisible()
  await expect(page.getByText('Esta receta usa Melodrip.')).toBeVisible()
  await expect(page.getByText(/^Al final, dilución:/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Implementos' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Café del autor' })).toBeVisible()
  await expect(page.getByText(/El autor la preparó con: Etiopía · Guji/)).toBeVisible()
  await expect(page.getByRole('list', { name: 'Pasos de la receta' }).getByRole('listitem')).toHaveCount(9)
  await axe(page)
  await shot(page, '46-p16-stanica-vista-previa')

  await page.getByRole('button', { name: 'Empezar' }).click()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Paso 1 de 9')
  await expect(page.getByText('Ten a mano: Melodrip · Filtro Aesir.')).toBeVisible()
  await axe(page)
  await shot(page, '47-p16-stanica-prepara')
  await page.getByRole('button', { name: 'Listo' }).click()
  await advance(page, 3)
  await expect(page.locator('[data-status="running"]')).toBeVisible()

  // Chips en los dos vertidos; el revuelto no lleva chip
  const chips = page.getByRole('list', { name: 'Implementos del paso' })
  await expect(page.getByRole('heading', { name: 'Primer vertido' })).toBeVisible()
  await expect(chips.getByText('Con Melodrip')).toBeVisible()
  await shot(page, '48-p16-stanica-vertido-melodrip')
  await advance(page, 36)
  await expect(page.getByRole('heading', { name: 'Segundo vertido' })).toBeVisible()
  await expect(chips.getByText('Con Melodrip')).toBeVisible()
  await advance(page, 7)
  await expect(page.getByRole('heading', { name: 'Revuelve' })).toBeVisible()
  await expect(chips).toHaveCount(0)

  // Último paso con tiempo: "Listo" (no "Terminar brew") y nunca avanza solo
  await advance(page, 60)
  await expect(page.getByRole('heading', { name: 'Presiona' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Terminar brew' })).toHaveCount(0)
  await advance(page, 120)
  await expect(page.locator('[data-status="running"]')).toBeVisible()
  await page.getByRole('button', { name: 'Listo' }).click()

  // Paso post: el reloj quedó detenido; "Terminar brew" cierra
  await expect(page.locator('[data-status="post"]')).toBeVisible()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Paso 9 de 9')
  await expect(page.getByRole('heading', { name: 'Diluye' })).toBeVisible()
  await expect(page.getByText(/^Tiempo del brew:/)).toBeVisible()
  const frozen = await page.locator('[data-mode="brew"]').getAttribute('data-elapsed-ms')
  await advance(page, 30)
  await expect(page.locator('[data-mode="brew"]')).toHaveAttribute('data-elapsed-ms', frozen!)
  await axe(page)
  await shot(page, '49-p16-stanica-diluye')
  await page.getByRole('button', { name: 'Terminar brew' }).click()
  await expect(page.locator('[data-status="finished"]')).toBeVisible()
  // Brew Mode nunca muestra "Sin conexión"
  await expect(page.getByText(/Sin conexión/)).toHaveCount(0)
  await context.setOffline(false)
})

test('Hacer café › AeroPress: las 5 recetas de campeones en "Otras recetas" y el Recomendado no cambia', async ({ page }) => {
  await page.goto('/hacer-cafe/otras')
  await page.getByRole('button', { name: /Sin café registrado/ }).click()
  await page.getByRole('radio', { name: 'AeroPress' }).click()
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(page.getByRole('radio', { name: 'Base Bloom AeroPress', exact: true })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: 'Otras recetas' }).click()
  for (const name of [/WAC 2019/, /WAC 2022/, /WAC 2023/, /WAC 2024/, /WAC 2025/]) await expect(page.getByRole('button', { name })).toBeVisible()
})

test('Ver receta de Kasuya 4:6: implementos, molino K-Ultra sin convertir clics y café del autor con fuente', async ({ page }) => {
  await page.goto('/hacer-cafe/otras')
  await page.getByRole('button', { name: /Sin café registrado/ }).click()
  await page.getByRole('radio', { name: 'V60' }).click()
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await page.getByRole('button', { name: 'Otras recetas' }).click()
  await page.getByRole('button', { name: /Método 4:6/ }).click()
  await page.getByRole('button', { name: 'Ver receta' }).click()

  await expect(page.getByRole('heading', { name: 'Implementos' })).toBeVisible()
  await expect(page.getByText(/Ajusta a tu 1Zpresso K-Ultra\. Referencia del autor: Gruesa/).first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Café del autor' })).toBeVisible()
  await expect(page.getByText(/El autor la preparó con: Panamá/)).toBeVisible()
  await expect(page.getByRole('list', { name: 'Fuentes' }).getByRole('link').first()).toHaveAttribute('href', /^https:\/\//)
  await axe(page)
  await shot(page, '50-p16-kasuya-ver-receta')
})

test('Simpo Brew: sin datos de café del autor, la sección no aparece (D-28)', async ({ page }) => {
  await page.goto('/brew-mode/simpo-brew%401')
  await expect(page.getByRole('heading', { name: 'Implementos' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Café del autor' })).toHaveCount(0)
  await expect(page.getByText(/^Esta receta usa/)).toHaveCount(0)
})

test('Mi equipo: marcar que no tienes Melodrip cambia el aviso sin bloquear la receta', async ({ page }) => {
  await page.goto('/setup')
  const mine = page.getByRole('region', { name: 'Mi equipo' })
  await expect(mine.getByRole('heading', { name: 'Accesorios' })).toBeVisible()
  await expect(mine.getByText('Rango por método, desde el cero de fábrica')).toBeVisible()
  await expect(mine.getByRole('tablist', { name: 'Melodrip' }).getByRole('tab', { name: 'Lo tengo', exact: true })).toHaveAttribute('aria-selected', 'true')
  // Termómetro: uno solo con Servicio (P-57)
  await expect(mine.getByRole('tablist', { name: 'Termómetro' }).getByRole('tab', { name: 'No lo tengo', exact: true })).toHaveAttribute('aria-selected', 'true')
  await axe(page)
  await shot(page, '51-p16-mi-equipo')

  await mine.getByRole('tablist', { name: 'Melodrip' }).getByRole('tab', { name: 'No lo tengo', exact: true }).click()
  await expect(page.getByText('Guardado')).toBeVisible()
  await mine.getByRole('tablist', { name: 'Termómetro' }).getByRole('tab', { name: 'Lo tengo', exact: true }).click()
  await expect(page.getByRole('switch', { name: 'Tengo termómetro' })).toBeChecked()

  await page.goto(STANICA)
  await expect(page.getByText('La receta original lo usa. Puedes prepararla sin él, pero ya no es la receta original.')).toBeVisible()
  await page.getByRole('button', { name: 'Empezar' }).click()
  await expect(page.getByRole('heading', { name: 'Prepara' })).toBeVisible()
})
