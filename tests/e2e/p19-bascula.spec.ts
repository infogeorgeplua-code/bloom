import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/**
 * P-19 bloque C · Brew Mode con báscula (rediseño de George, 15 dic), con la báscula simulada
 * (NEXT_PUBLIC_SCALE_FAKE=1 en playwright.config.ts) reproduciendo la traza V60 4:6 del spike.
 * `from=91000` deja la traza quieta hasta la tara + timer del brew: el primer vertido cae en el Bloom.
 * Capturas 390×844: SHOTS=<carpeta> npm run e2e -- p19
 */
const URL = '/brew-mode/kasuya-46%402?scale=fake&trace=v60-kasuya-46&from=91000'

async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` })
}

async function connect(page: Page) {
  await page.getByRole('button', { name: 'Conectar báscula' }).click()
  await page.getByRole('button', { name: 'Buscar báscula' }).click()
  await expect(page.getByText('Desconectar')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /^Báscula · \d+ %$/ })).toBeVisible()
}

test.describe('P-19 bloque C · Brew Mode con báscula', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
  })

  test('sin báscula: el anillo sigue por tiempo, como hoy', async ({ page }) => {
    await page.goto('/brew-mode/kasuya-46%402')
    await page.getByRole('button', { name: 'Listo' }).click()
    const ring = page.getByRole('timer')
    await expect(ring).toBeVisible({ timeout: 6000 })
    await expect(ring).not.toHaveAttribute('data-scale')
    await expect(page.getByRole('timer').getByText('Vierte agua hasta')).toBeVisible()
    await expect(page.locator('p[data-status="remaining"]')).toHaveText(/^\d+ s restantes$/)
    await shot(page, '1-sin-bascula')
  })

  test('con báscula: Vierte → Para → En la meta, con tara automática y solo el tiempo debajo', async ({ page }) => {
    test.setTimeout(90_000)
    await page.goto(URL)
    await connect(page)
    // Registra cada cambio de la instrucción del anillo
    await page.evaluate(() => {
      const w = window as unknown as { __seq: Array<{ k: string; g: string }> }
      w.__seq = []
      setInterval(() => {
        const r = document.querySelector('[role=timer]') as HTMLElement | null
        const k = r?.dataset.scale
        const g = document.querySelector('[data-weight]')?.textContent ?? ''
        if (k && w.__seq.at(-1)?.k !== k) w.__seq.push({ k, g })
      }, 30)
    })
    await page.getByRole('button', { name: 'Listo' }).click()

    const ring = page.getByRole('timer')
    // Tara automática: el primer vertido empieza en 0 g
    await expect(ring).toHaveAttribute('data-scale', 'vierte', { timeout: 8000 })
    await expect(page.locator('[data-weight]')).toHaveText('0g')
    await expect(page.locator('[data-reference]')).toHaveText('de 50')
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(axe.violations.map((v) => v.id)).toEqual([])
    await expect.poll(async () => Number((await page.locator('[data-weight]').textContent())?.replace('g', '')), { timeout: 10_000 }).toBeGreaterThan(10)
    await shot(page, '2-vertiendo')

    await expect(ring).toHaveAttribute('data-scale', 'para', { timeout: 15_000 })
    await shot(page, '3-para')
    await expect(ring).toHaveAttribute('data-scale', 'meta', { timeout: 10_000 })
    await shot(page, '4-en-la-meta')

    const seq = await page.evaluate(() => (window as unknown as { __seq: Array<{ k: string; g: string }> }).__seq)
    const kinds = seq.map((s) => s.k)
    expect(kinds.indexOf('vierte')).toBeGreaterThanOrEqual(0)
    expect(kinds.indexOf('para')).toBeGreaterThan(kinds.indexOf('vierte'))
    expect(kinds.indexOf('meta')).toBeGreaterThan(kinds.indexOf('para'))
    // "Para" aparece antes de llegar a la meta
    expect(Number(seq.find((s) => s.k === 'para')!.g.replace('g', ''))).toBeLessThan(50)
    // En V60 no hay "Más lento" (P-120)
    expect(kinds).not.toContain('lento')

    // Debajo del anillo solo hay un tiempo
    await expect(page.locator('p[data-status]')).toHaveText(/^\d+ s$/)
    const html = await page.content()
    expect(html).not.toContain('Faltan')
    expect(html).not.toContain('Corta ya')
    expect(html).not.toContain('En la báscula')
  })

  test('si la báscula se desconecta, el anillo vuelve al tiempo y el brew sigue', async ({ page }) => {
    test.setTimeout(60_000)
    await page.goto(URL)
    await connect(page)
    await page.getByRole('button', { name: 'Listo' }).click()
    const ring = page.getByRole('timer')
    await expect(ring).toHaveAttribute('data-scale', 'vierte', { timeout: 8000 })
    await page.getByRole('button', { name: /^Báscula · \d+ %$/ }).click()
    await page.getByRole('button', { name: 'Desconectar' }).click()
    await page.keyboard.press('Escape')
    await expect(ring).not.toHaveAttribute('data-scale')
    await expect(page.getByRole('timer').getByText('Vierte agua hasta')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Conectar báscula' })).toBeVisible()
  })
})
