import { defineConfig, devices } from '@playwright/test'

const PORT = 3100

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    // Perfil Android de gama media (D-02). Se emula Chrome Android con viewport de Pixel.
    { name: 'pixel', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/ds`,
    reuseExistingServer: true,
    // P-19: la báscula simulada (?scale=fake) existe en el build de pruebas; en Vercel no
    env: { NEXT_PUBLIC_SCALE_FAKE: '1' },
    timeout: 240_000,
  },
})
