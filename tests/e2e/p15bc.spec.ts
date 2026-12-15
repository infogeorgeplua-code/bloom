import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Capturas 390×844: SHOTS=<carpeta> npm run e2e -- p15bc */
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

/** Simpo Brew de principio a fin hasta "Tu café está listo" */
async function brewSimpo(page: Page) {
  await page.goto('/brew-mode/simpo-brew%401')
  await page.getByRole('button', { name: 'Listo' }).click()
  await advance(page, 3)
  await advance(page, 102)
  await page.getByRole('button', { name: 'Terminar brew' }).click()
  return page.getByRole('dialog', { name: 'Tu café está listo' })
}

test.describe('P-15b/c y ajustes de George (30 nov)', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-30T08:00:00') })
    await page.setViewportSize({ width: 390, height: 844 })
  })

  test('pausa: la ✕ abre "¿Salir del brew?"', async ({ page }) => {
    await page.goto('/brew-mode/simpo-brew%401')
    await page.getByRole('button', { name: 'Listo' }).click()
    await advance(page, 3)
    await advance(page, 10)
    await page.getByRole('button', { name: 'Pausar' }).click()
    const paused = page.getByRole('dialog', { name: 'Brew pausado' })
    await expect(paused.getByRole('button', { name: 'Salir del brew' })).toBeVisible()
    await shot(page, '36-pausa-con-x')
    await paused.getByRole('button', { name: 'Salir del brew' }).click()
    await expect(page.getByRole('dialog', { name: '¿Salir del brew?' })).toBeVisible()
    await page.getByRole('button', { name: 'Seguir preparando' }).click()
    await expect(paused).toBeVisible()
  })

  test('primer paso sin vista previa y sin los textos que estorban', async ({ page }) => {
    await page.goto('/brew-mode/simpo-brew%401')
    // George (13 dic): sin vista previa; el primer paso trae el agua total, el ratio y la tabla
    await expect(page.getByRole('heading', { name: 'Preparemos tu café' })).toBeVisible()
    await expect(page.getByText('Meta', { exact: true })).toHaveCount(0)
    await expect(page.getByText('490', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Ver desglose: agua a calentar' }).click()
    await expect(page.getByText(/g de Splendor \+ \d+\s*g de Acqua Panna/)).toBeVisible()
    await shot(page, '44-prepara-desglose')
    const table = page.locator('dl').last()
    await expect(table).toContainText('temperatura del agua')
    await expect(table).toContainText('ratio')
    await expect(table).toContainText('molienda media')
    await expect(page.getByRole('list', { name: 'Qué hacer' }).getByRole('listitem')).toHaveCount(4)
    await shot(page, '45-prepara-tabla')
    await expect(page.getByText(/Desde el primer vertido/)).toHaveCount(0)
    await expect(page.getByText(/pesa el hervidor antes/)).toHaveCount(0)
    await expect(page.getByText(/La pantalla se mantiene encendida/)).toHaveCount(0)
  })

  test('Tu café está listo → Servir taza → 3 tiempos → Evaluar taza', async ({ page }) => {
    const sheet = await brewSimpo(page)
    await expect(sheet.getByRole('button', { name: 'Evaluar taza' })).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Servir taza' })).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Cerrar' })).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Más tarde' })).toHaveCount(0)
    await expect(sheet.getByRole('button').filter({ hasText: /taza/ })).toHaveText(['Servir taza', 'Evaluar taza'])
    await shot(page, '37-cafe-listo')
    await axe(page)
    await sheet.getByRole('button', { name: 'Servir taza' }).click()

    await expect(page).toHaveURL(/\/servir\?s=/)
    await expect(page.getByRole('heading', { name: 'Sirve en 3 tiempos' })).toBeVisible()
    await expect(page.getByText('Huele ahora, apenas sirves.')).toBeVisible()
    // George (13 dic): cascada; el aroma abre la línea de tiempo y cada tiempo va compacto
    const cascade = page.getByRole('list', { name: 'Tiempos' }).getByRole('listitem')
    await expect(cascade).toHaveCount(4)
    const times = cascade.filter({ hasText: /^Tiempo/ })
    await expect(times).toHaveCount(3)
    await expect(times.nth(0)).toContainText('40')
    await expect(times.nth(0)).toContainText('ideal ~70 °C')
    await expect(page.getByText(/Estimado: jarra/)).toHaveCount(0)
    await expect(page.getByText(/Desde que terminaste/)).toHaveCount(0)
    await expect(times.nth(1)).toContainText('70')
    await expect(times.nth(2)).toContainText('ideal ~64 °C')
    // George (1 dic): sin porqués, "Observa" ni notas
    await expect(page.getByText(/World Brewers Cup|UC Davis|Observa:|ley de Newton|En la jarra quedan/)).toHaveCount(0)
    await expect(page.getByText(/Sirve en 0:/)).toBeVisible()
    await shot(page, '38-servir')
    await axe(page)

    await advance(page, 60)
    await expect(page.getByText('Es el momento de servir.')).toBeVisible()
    await page.getByRole('button', { name: 'Servido' }).click()
    await expect(times.nth(0)).toContainText('Servido')
    await expect(times.nth(1)).toHaveAttribute('aria-current', 'step')
    await advance(page, 180)
    await page.getByRole('button', { name: 'Servido' }).click()
    await advance(page, 180)
    await page.getByRole('button', { name: 'Servido' }).click()
    await expect(page.getByRole('button', { name: 'Servido' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Maridaje' }).click()
    await expect(page.getByText('Agua para limpiar el paladar entre tiempos.')).toBeVisible()
    await shot(page, '39-servido')
    await page.getByRole('button', { name: 'Evaluar taza' }).click()
    await expect(page).toHaveURL(/\/evaluar\?s=/)
  })

  // P-18 (D-44): "Me gusta así" reemplaza a "Sin modificaciones" y es excluyente con los demás síntomas
  test('"Me gusta así" es excluyente y no propone cambios', async ({ page }) => {
    const sheet = await brewSimpo(page)
    await sheet.getByRole('button', { name: 'Evaluar taza' }).click()
    await page.getByRole('button', { name: 'Siguiente' }).click()
    const chips = page.getByRole('group', { name: 'Síntomas' })
    await chips.getByRole('button', { name: 'Ácido punzante' }).click()
    await chips.getByRole('button', { name: 'Me gusta así' }).click()
    await expect(chips.getByRole('button', { name: 'Me gusta así' })).toHaveAttribute('aria-pressed', 'true')
    await expect(chips.getByRole('button', { name: 'Ácido punzante' })).toHaveAttribute('aria-pressed', 'false')
    await shot(page, '43-me-gusta-asi')
    await axe(page)
    await page.getByRole('radio', { name: 'Quedó bien' }).click()
    await page.getByRole('button', { name: 'Ver resultado' }).click()
    await expect(page.getByText('Sin cambio propuesto.')).toBeVisible()
  })

  test('espresso: sin "Servir taza"', async ({ page }) => {
    await page.goto('/brew-mode/base-espresso%401')
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Listo' }).click()
    await advance(page, 3)
    await advance(page, 40)
    await page.getByRole('button', { name: 'Terminar brew' }).click()
    const sheet = page.getByRole('dialog', { name: 'Tu café está listo' })
    await expect(sheet.getByRole('button', { name: 'Evaluar taza' })).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Servir taza' })).toHaveCount(0)
  })

  test('Setup: agua, servicio, sifón y autor', async ({ page }) => {
    await page.goto('/setup')
    await expect(page.getByRole('region', { name: 'Agua' })).toBeVisible()
    // P-17 bloque C: mezcla de hoy con las dos activas; Tesalia y sus mezclas ya no aparecen
    await expect(page.getByRole('tab', { name: 'Splendor + Panna' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('tab', { name: 'Splendor + Epsom' })).toBeVisible()
    await expect(page.getByText(/Tesalia/)).toHaveCount(0)
    await page.getByRole('switch', { name: 'Tengo termómetro' }).click()
    await page.getByRole('tab', { name: 'Butano' }).click()
    await page.getByLabel('Tu nombre como autor').fill('George')
    await page.getByLabel('Tu nombre como autor').blur()
    await expect(page.getByText('Guardado')).toBeVisible()
    await shot(page, '40-setup')
    await axe(page)
  })

  test('Agregar receta de autor y verla como Recomendado', async ({ page }) => {
    await page.goto('/hacer-cafe/otras')
    await page.getByRole('button', { name: /Sin café registrado/ }).click()
    await page.getByRole('radio', { name: 'V60' }).click()
    await page.getByRole('button', { name: 'Siguiente' }).click()
    await expect(page.getByText('Recomendado:')).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Simpo Brew', exact: true })).toHaveAttribute('aria-checked', 'true')
    await shot(page, '41-que-receta')
    await page.getByRole('button', { name: 'Otras recetas' }).click()
    await page.getByRole('button', { name: /Agregar receta/ }).click()

    await expect(page.getByRole('heading', { name: 'Agregar receta' })).toBeVisible()
    await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Mi V60 de prueba')
    await page.getByRole('textbox', { name: 'Autor', exact: true }).fill('George')
    await page.getByRole('switch', { name: 'Usar como Recomendado en V60' }).click()
    await page.getByRole('textbox', { name: 'Café', exact: true }).fill('15')
    await page.getByRole('textbox', { name: 'Agua', exact: true }).fill('250')
    await page.getByRole('textbox', { name: 'Temperatura', exact: true }).fill('93')
    await page.getByRole('textbox', { name: 'Molienda', exact: true }).fill('media')
    await page.getByRole('textbox', { name: 'Termina antes de', exact: true }).fill('2:30')
    await page.getByRole('textbox', { name: 'Nombre del paso' }).nth(0).fill('Prepara')
    await page.getByRole('textbox', { name: 'Nombre del paso' }).nth(1).fill('Bloom')
    await page.getByRole('textbox', { name: 'Vierte hasta' }).nth(0).fill('250')
    await shot(page, '42-agregar-receta')
    await axe(page)
    await page.getByRole('button', { name: 'Guardar receta' }).click()

    await expect(page).toHaveURL(/\/hacer-cafe/)
    await page.getByRole('button', { name: /Sin café registrado/ }).click()
    await page.getByRole('radio', { name: 'V60' }).click()
    await page.getByRole('button', { name: 'Siguiente' }).click()
    await expect(page.getByRole('radio', { name: 'Mi V60 de prueba' })).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('button', { name: 'Ver receta' }).click()
    await expect(page.getByRole('heading', { name: 'Mi V60 de prueba' })).toBeVisible()
    await page.getByRole('button', { name: 'Preparar ahora' }).click()
    await expect(page).toHaveURL(/\/brew\?v=/)
    await expect(page.getByRole('heading', { name: 'Preparemos tu café' })).toBeVisible()
  })
})
