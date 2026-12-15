/**
 * P-16 · Arma el seed: recipes.seed.v2.json (docs) + delta de implementos y café del autor (v2.2)
 * + delta de agua del bloque C de P-17 (v3: docs/recipes.seed.v3.water.delta.json).
 *   node scripts/build-seed-v2.2.ts
 * Las @1 no se tocan (hay brews que las referencian); la vigente de cada receta es latestVersion().
 * Falla si una receta vigente tiene issues de validateRecipe() o no está completa: así no entra al
 * teléfono una receta que nombra un implemento que no declara.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { applyDelta, completeness, latestVersion, validateRecipe, type Delta, type SeedLike } from '../src/lib/recipe-equipment.ts'
import { isKnownFalsePositive } from './seed-known-issues.ts'

const seed = JSON.parse(readFileSync('docs/recipes.seed.v2.json', 'utf8')) as SeedLike
const delta = JSON.parse(readFileSync('docs/recipes.seed.v2.2.delta.json', 'utf8')) as Delta

const waterDelta = JSON.parse(readFileSync('docs/recipes.seed.v3.water.delta.json', 'utf8')) as WaterDelta

/**
 * Agua v3 (P-17 bloque C, D-37). Por id: una entrada con `label` reemplaza la fuente o mezcla entera
 * (no hereda datos de otra fuente); una sin `label` solo marca campos (p. ej. `retired: true`).
 * Orden: el del delta (la predeterminada primero); lo que el delta no nombra va al final. Nada se borra.
 */
type Row = { id: string; label?: string } & Record<string, unknown>
interface WaterDelta {
  _meta: { version: string; updated: string }
  waterSources: Row[]
  waterBlends: Row[]
}
function mergeById(base: Row[], changes: Row[]): Row[] {
  const byId = new Map(base.map((r) => [r.id, r]))
  for (const c of changes) if (!c.label && !byId.has(c.id)) throw new Error(`Agua v3: ${c.id} no existe y no trae datos`)
  const changed = changes.map((c) => (c.label ? c : { ...byId.get(c.id)!, ...c }))
  return [...changed, ...base.filter((r) => !changes.some((c) => c.id === r.id))]
}
function applyWaterDelta(s: SeedLike, d: WaterDelta): SeedLike {
  const x = s as SeedLike & { waterSources: Row[]; waterBlends: Row[] }
  const waterSources = mergeById(x.waterSources, d.waterSources)
  const waterBlends = mergeById(x.waterBlends, d.waterBlends)
  const sourceIds = new Set(waterSources.map((r) => r.id))
  for (const b of waterBlends) {
    const parts = b.parts as { sourceId: string; pct: number }[]
    for (const p of parts) if (!sourceIds.has(p.sourceId)) throw new Error(`Agua v3: ${b.id} usa ${p.sourceId}, que no existe`)
    const total = parts.reduce((a, p) => a + p.pct, 0)
    if (Math.abs(total - 100) > 0.001) throw new Error(`Agua v3: ${b.id} suma ${total} %`)
  }
  const defaults = waterBlends.filter((b) => b.default && !b.retired)
  if (defaults.length !== 1) throw new Error(`Agua v3: debe haber una sola mezcla predeterminada activa (hay ${defaults.length})`)
  return { ...s, _meta: { ...s._meta, version: d._meta.version, updated: d._meta.updated }, waterSources, waterBlends } as SeedLike
}

const merged = applyWaterDelta(applyDelta(seed, delta), waterDelta)
const current = [...new Set(merged.recipes.map((r) => r.recipeId))].map((id) => latestVersion(merged.recipes, id)!)

const problems: string[] = []
for (const r of current) {
  for (const i of validateRecipe(r, delta.equipmentCatalog)) if (!isKnownFalsePositive(i)) problems.push(`${i.recipeId} · ${i.code}: ${i.message}`)
  if (completeness(r, delta.equipmentCatalog) !== 'completa') problems.push(`${r.recipeId}: incompleta`)
}
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}

writeFileSync('src/data/recipes.seed.json', JSON.stringify(merged, null, 2) + '\n')
console.log(`Seed ${String(merged._meta.version)}: ${merged.recipes.length} versiones, ${current.length} vigentes, 0 issues.`)
