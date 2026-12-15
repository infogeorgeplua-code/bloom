/**
 * Una V1 del motor P-14.1 como la guardaba Hacer café antes de P-17. El motor se borró en el bloque D
 * (P-74), pero los teléfonos pueden tener versiones así: las pruebas de la fase 4 las siguen usando.
 * Params: foto en tests/fixtures/engine-p14-v1.json.
 */
import fixture from '../../fixtures/engine-p14-v1.json'
import { RecipeParams } from '@/lib/schemas/recipe-seed'
import type { BloomDB } from '@/lib/offline-db'
import type { CoffeeRecord } from '@/lib/schemas/coffee'

export const LEGACY_V1_PARAMS = RecipeParams.parse(fixture.params)

const OBJECTIVE_LABEL: Record<string, string> = { equilibrado: 'Equilibrado', dulce: 'Dulce', brillante: 'Brillante' }

export async function addLegacyVersion(
  db: BloomDB,
  args: { coffee: CoffeeRecord | null; objective: string; id?: string; nowEpochMs?: number },
): Promise<string> {
  const id = args.id ?? `legacy-${args.objective}-${Math.random().toString(36).slice(2)}`
  await db.recipes.add({
    id,
    recipeId: `${args.coffee?.id ?? 'sin-cafe'}:v60:${args.objective}`,
    number: 1,
    parentVersionId: null,
    status: 'active',
    method: 'v60',
    objective: args.objective,
    coffeeId: args.coffee?.id ?? null,
    source: 'engine',
    seedVersion: null,
    name: `${args.coffee?.name ?? 'V60'} · ${OBJECTIVE_LABEL[args.objective] ?? args.objective}`,
    params: LEGACY_V1_PARAMS,
    traceability: {
      kind: 'regla_tecnica',
      label: 'Regla técnica: receta base de Bloom ajustada a tu objetivo y a tu café',
      status: 'inferido',
      url: null,
      year: null,
      championRef: null,
    },
    engineVersion: 'P-14.1',
    createdAtEpochMs: args.nowEpochMs ?? 1,
  })
  return id
}
