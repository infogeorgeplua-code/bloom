/**
 * P-16 · Arma el seed v2.2: recipes.seed.v2.json (docs) + delta de implementos y café del autor.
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

const merged = applyDelta(seed, delta)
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
