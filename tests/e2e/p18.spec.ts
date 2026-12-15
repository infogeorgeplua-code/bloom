import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Capturas 390×844: SHOTS=<carpeta> npm run e2e -- p18 */
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true })
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
}

const level = (page: Page, attr: string, name: string) => page.getByRole('radiogroup', { name: attr, exact: true }).getByRole('radio', { name, exact: true })

/** Café de tueste medio y lavado → Dulzor → Hario V60 papel → Brew Mode → Evaluar taza */
async function brewDulzor(page: Page) {
  await page.goto('/hacer-cafe')
  await page.getByRole('button', { name: 'Agregar café nuevo' }).click()
  await page.getByRole('radiogroup', { name: 'Tueste' }).getByRole('radio', { name: 'Medio', exact: true }).click()
  await page.getByRole('radiogroup', { name: 'Proceso' }).getByRole('radio', { name: 'Lavado' }).click()
  await page.getByLabel('Nombre del café (opcional)').fill('Huila')
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await page.getByRole('radio', { name: 'Dulzor' }).click()
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await page.getByRole('button', { name: /^Hario V60 · papel/ }).click()
  await page.getByRole('button', { name: 'Preparar', exact: true }).click()
  await page.getByRole('button', { name: 'Listo' }).click()
  for (let i = 0; i < 6; i++) {
    await page.clock.fastForward(60_000)
    await page.clock.runFor(100)
  }
  await page.getByRole('button', { name: 'Terminar brew' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Evaluar taza' }).click()
  await expect(page.getByRole('heading', { name: '¿Qué percibes en tu café?' })).toBeVisible()
}

test.describe('P-18 · Evaluar receta (Brew Review)', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-14T08:00:00') })
    await page.setViewportSize({ width: 390, height: 844 })
  })

  test('ejemplo de §5.4 (D-49, una sola cata): Dulzor · medio · lavado → Perfil conseguido 90 %; ácido punzante en la cata final → −3 clics', async ({ page }) => {
    await brewDulzor(page)
    await shot(page, '80-paso-1')
    await axe(page)
    // Sin momentos ni temperatura (D-49)
    await expect(page.getByRole('radiogroup', { name: 'Momento de la cata' })).toHaveCount(0)
    // "No lo percibo" ≠ "No sé": cada una es su propia opción
    await expect(page.getByRole('button', { name: 'No lo percibo' })).toHaveCount(8)
    await expect(page.getByRole('button', { name: 'No sé identificarlo' })).toHaveCount(8)

    await level(page, 'Aroma', 'Medio').click()
    await level(page, 'Sabor', 'Medio').click()
    await level(page, 'Acidez', 'Bajo').click()
    await level(page, 'Dulzor', 'Alto').click()
    // Cerrar la app a la mitad del Paso 1: retoma con lo respondido (cada respuesta se guarda al tocarla)
    await expect(level(page, 'Dulzor', 'Alto')).toHaveAttribute('aria-checked', 'true')
    await page.waitForTimeout(500)
    await page.reload()
    await expect(level(page, 'Dulzor', 'Alto')).toHaveAttribute('aria-checked', 'true')
    await level(page, 'Cuerpo', 'Muy alto').click()
    await level(page, 'Claridad', 'Bajo').click()
    await level(page, 'Retrogusto', 'Medio').click()
    await level(page, 'Amargor', 'Bajo').click()
    await page.getByRole('button', { name: 'Siguiente' }).click()

    // Paso 2: calidad en 4 ítems; con 2 no hay número, con 3 el promedio
    await expect(page.getByRole('heading', { name: '¿Cómo quedó tu café?' })).toBeVisible()
    await expect(page.getByRole('radiogroup', { name: 'Aroma', exact: true })).toHaveCount(0)
    await level(page, 'Sabor', 'Excelente').click()
    await level(page, 'Acidez', 'Muy buena').click()
    await expect(page.getByText('Responde al menos 3 de 4 para ver un promedio.')).toBeVisible()
    await level(page, 'Sensación en boca', 'Excelente').click()
    await expect(page.getByText(/Calidad percibida: 4,7\s*\/ 5/)).toBeVisible()
    // Lo que notaste: ácido punzante, y sabor extraño + papa (se anota, no cambia la receta)
    await page.getByRole('group', { name: 'Síntomas' }).getByRole('button', { name: 'Ácido punzante' }).click()
    await page.getByRole('group', { name: 'Síntomas' }).getByRole('button', { name: 'Sabor extraño' }).click()
    await page.getByRole('radiogroup', { name: 'Sabor extraño' }).getByRole('radio', { name: 'Papa' }).click()
    await expect(page.getByText(/no de la receta/)).toBeVisible()
    // La nota va en la misma pantalla: sin nota no hay resultado
    await expect(page.getByRole('button', { name: 'Ver resultado' })).toBeDisabled()
    await page.getByRole('radio', { name: 'Le falta algo' }).click()
    await shot(page, '81-paso-2')
    await axe(page)
    await page.getByRole('button', { name: 'Ver resultado' }).click()

    // Paso 3: resultado y "Para la próxima taza" en la misma pantalla
    await expect(page.getByRole('heading', { name: 'Perfil conseguido' })).toBeVisible()
    await expect(page.getByText(/5\s*de\s*7\s*atributos en su rango/)).toBeVisible()
    await expect(page.getByText(/·\s*90\s*%/)).toBeVisible()
    await expect(page.getByText('Tu taza tuvo más cuerpo y menos claridad de lo que buscaba el perfil.')).toBeVisible()
    await expect(page.getByRole('table')).toBeVisible()
    await expect(page.getByText(/~ Hipótesis de Bloom/)).toBeVisible()
    await expect(page.getByText('Anotado: sabor papa (no cambia la receta).')).toBeVisible()
    await expect(page.getByText('Para la próxima taza')).toBeVisible()
    await expect(page.getByText(/Por lo que notaste, a tu taza le faltó extracción/)).toBeVisible()
    await expect(page.locator('dd', { hasText: '69' })).toBeVisible() // 72 → 69 clics
    await expect(page.getByText('Una molienda más fina extrae un poco más.')).toBeVisible()
    await shot(page, '82-paso-3')
    await axe(page)
  })

  test('solo el dulzor respondido → Evaluación incompleta, sin porcentaje', async ({ page }) => {
    await brewDulzor(page)
    await level(page, 'Dulzor', 'Alto').click()
    await page.getByRole('button', { name: 'Siguiente' }).click()
    await page.getByRole('radio', { name: 'Muy rica' }).click()
    await page.getByRole('button', { name: 'Ver resultado' }).click()
    await expect(page.getByRole('heading', { name: 'Evaluación incompleta' })).toBeVisible()
    await expect(page.getByText(/atributos en su rango/)).toHaveCount(0)
    await expect(page.getByText(/Evaluación parcial/)).toBeVisible()
  })
})
