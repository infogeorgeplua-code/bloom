import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Capturas 390×844 para comparar con Figma: SHOTS=<carpeta> npm run e2e -- fase-3 */
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true })
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
}

test.describe('Fase 3 · café nuevo → Hacer café → Brew → stock', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-04T08:00:00') })
    await page.setViewportSize({ width: 390, height: 844 })
  })

  test('flujo completo con inventario local', async ({ page }) => {
    // Home vacío: sin cafés, sin Stock
    await page.goto('/')
    await expect(page.getByRole('heading', { name: '¿Qué preparamos?' })).toBeVisible()
    await expect(page.getByText('Prepara tu primer café')).toBeVisible()
    await expect(page.getByRole('button', { name: /Stock/ })).toHaveCount(0)

    // Tengo un café nuevo
    await page.getByRole('button', { name: 'Tengo un café nuevo' }).click()
    await expect(page).toHaveURL(/\/cafe\/nuevo/)
    await page.getByRole('button', { name: 'Guardar café' }).click()
    await expect(page.getByText('Ponle un nombre para reconocerlo')).toBeVisible()
    await page.getByLabel('Nombre del café').fill('El Paraíso Sidra')
    await page.getByRole('radio', { name: 'Claro', exact: true }).click()
    // George (12 dic): sin proceso = "Sin registro" (antes "Otro")
    await expect(page.getByRole('radio', { name: 'Sin registro' })).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('radio', { name: 'Anaeróbico' }).click()
    await expect(page.getByRole('radio', { name: 'Sin registro' })).toHaveAttribute('aria-checked', 'false')
    await page.getByLabel('País (opcional)').fill('Colombia')
    await page.getByLabel('Altitud del cultivo (opcional)').fill('1950')
    await page.getByLabel('Fecha de tueste (opcional)').fill('2026-10-20')
    await expect(page.getByText(/Tostado hace 15\sdías · dentro de su ventana/)).toBeVisible()
    await page.getByRole('radio', { name: '250 g' }).click()
    await shot(page, '11-cafe-nuevo')
    await axe(page)
    await page.getByRole('button', { name: 'Guardar café' }).click()

    // Perfil del café
    await expect(page).toHaveURL(/\/cafe\?id=/)
    await expect(page.getByRole('heading', { name: 'El Paraíso Sidra' })).toBeVisible()
    await expect(page.getByText('250 g · ~16 preparaciones')).toBeVisible()
    await shot(page, '12-perfil-cafe')
    await axe(page)

    // Hacer café v2 (P-17): perfil → configuración → receta del motor.
    // George (13 dic): la ficha ya tiene tueste, así que "Tu café" no se vuelve a mostrar
    await page.getByRole('button', { name: 'Preparar este café' }).click()
    await expect(page.getByText('Paso 2 de 4')).toBeVisible()
    await expect(page.getByRole('heading', { name: '¿Qué perfil buscas?' })).toBeVisible()
    await page.getByRole('radio', { name: 'Dulzor' }).click()
    await shot(page, '13b-perfil')
    await axe(page)
    await page.getByRole('button', { name: 'Siguiente' }).click()
    await expect(page.getByRole('heading', { name: 'Métodos recomendados' })).toBeVisible()
    // Dulzor: Switch y V60 papel recomendados (Kasuya)
    await expect(page.getByRole('region', { name: 'Recomendadas' }).getByRole('button')).toHaveText([/Switch · papel/, /V60 · papel/])
    await shot(page, '13c-configuracion')
    await axe(page)
    await page.getByRole('button', { name: /^Hario V60 · papel/ }).click()
    await expect(page.getByRole('heading', { name: 'El Paraíso Sidra con perfil dulzor' })).toBeVisible()
    // Motor v2: claro + anaeróbico + altura 1.950 m + 15 días → 92,5 °C, 0.6.9 (69 clicks), 20 g / 300 g, 4:6 dulce
    await expect(page.locator('dd', { hasText: '92,5' })).toBeVisible()
    await expect(page.getByText('Molienda · K-Ultra 0.6.9')).toBeVisible()
    await expect(page.locator('dd', { hasText: '69' })).toBeVisible()
    await expect(page.getByText(/^50 → 120 → 180 → 240 → 300\s*g$/)).toBeVisible()
    await page.getByRole('button', { name: 'Reglas aplicadas' }).click()
    await expect(page.getByText(/^Anaeróbico · /)).toBeVisible()
    await shot(page, '14-receta')
    await axe(page)

    // Brew Mode (receta guardada en IndexedDB)
    await page.getByRole('button', { name: 'Preparar', exact: true }).click()
    await expect(page).toHaveURL(/\/brew\?v=/)
    await expect(page.getByRole('heading', { name: 'Preparemos tu café' })).toBeVisible()
    await expect(page.getByText('Filtro: de papel para tu Hario V60')).toBeVisible()
    await expect(page.getByText('Muele 20 g a 0.6.9 (69 clicks) en tu K-Ultra.')).toBeVisible()
    await page.getByRole('button', { name: 'Listo' }).click()
    await page.clock.fastForward(3_000)
    await page.clock.runFor(100)
    await page.clock.fastForward(200_000)
    await page.clock.runFor(100)
    await page.getByRole('button', { name: 'Terminar brew' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click()

    // Home con datos reales: café habitual, stock descontado, recientes
    await expect(page.getByRole('heading', { name: '¿Qué preparamos?' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'El Paraíso Sidra' })).toBeVisible()
    await expect(page.getByText('V60 · Receta V1')).toBeVisible()
    await expect(page.getByText('1 café en stock')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Cafés recientes' })).toBeVisible()
    await expect(page.getByRole('button', { name: /El Paraíso Sidra.*230/ })).toBeVisible()
    await shot(page, '01-home')
    await axe(page)
    // George (13 dic): el aviso de evaluar se puede cerrar sin evaluar, y no vuelve
    await expect(page.getByText(/está sin evaluar/)).toBeVisible()
    await page.getByRole('button', { name: 'No evaluar' }).click()
    await expect(page.getByText(/está sin evaluar/)).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('heading', { name: '¿Qué preparamos?' })).toBeVisible()
    await expect(page.getByText(/está sin evaluar/)).toHaveCount(0)

    // "Lo de siempre": repite café, perfil y configuración de la última taza
    await page.goto('/hacer-cafe')
    await expect(page.getByRole('heading', { name: '¿Qué café?' })).toBeVisible()
    await page.getByRole('button', { name: /Lo de siempre/ }).click()
    await expect(page.getByRole('heading', { name: 'El Paraíso Sidra con perfil dulzor' })).toBeVisible()
    await expect(page.getByText('Hario V60 · papel · Dulzor')).toBeVisible()

    // Stock y Setup
    await page.goto('/stock')
    await expect(page.getByRole('heading', { name: 'Stock' })).toBeVisible()
    await shot(page, '15-stock')
    await axe(page)
    await page.goto('/setup')
    await expect(page.getByText('1Zpresso K-Ultra').first()).toBeVisible()
    await expect(page.getByRole('group', { name: 'Ajuste del cero del K-Ultra' })).toBeVisible()
    await shot(page, '16-setup')
    await axe(page)
  })
})
