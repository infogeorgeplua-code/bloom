import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

const config = [
  ...nextVitals,
  ...nextTs,
  // P-17: el motor v2 es copia exacta de docs/recipe-engine.P-17.ts (no se edita a mano; lo verifica un test)
  { files: ['src/lib/recipe-engine.ts'], rules: { 'prefer-const': 'off' } },
  { ignores: ['.next/**', 'node_modules/**', 'coverage/**', 'playwright-report/**', 'test-results/**', '.lighthouseci/**', 'next-env.d.ts', 'docs/**'] },
]

export default config
