/**
 * Recetas de autor y experimentos propios (spec P-15 §2, P-15c). Viven en `recipes` con
 * source 'user' y sin café: son plantillas. Editar crea una versión nueva (parentVersionId);
 * las viejas quedan porque hay brews que las referencian.
 */
import type { BloomDB, RecipeVersionRecord } from '@/lib/offline-db'
import { SEED, recipesForMethod } from '@/lib/recipes'
import { applySeedCopy } from '@/lib/seed-copy'
import type { Method, RecipeVersion } from '@/lib/schemas/recipe-seed'
import { getSetup, saveSetup } from '@/lib/library-db'

const strip = (r: RecipeVersionRecord): RecipeVersion => {
  const { createdAtEpochMs: _omit, ...rest } = r
  void _omit
  return rest
}

/** recipeId del "Recomendado" del método: el tuyo (Setup) o el del seed */
export async function recommendedRecipeId(db: BloomDB, method: Method): Promise<string | null> {
  const setup = await getSetup(db)
  return setup.recommendedByMethod?.[method] ?? SEED.defaultRecipeByMethod[method] ?? null
}

export async function setRecommended(db: BloomDB, method: Method, recipeId: string): Promise<void> {
  const setup = await getSetup(db)
  await saveSetup(db, { ...setup, recommendedByMethod: { ...(setup.recommendedByMethod ?? {}), [method]: recipeId } })
}

/**
 * Plantillas del método: las del seed más tus recetas, la última versión de cada una.
 * Si editaste una del seed (Simpo Brew v2), tu versión reemplaza a la del seed.
 */
export async function loadTemplates(db: BloomDB, method: Method): Promise<{ templates: RecipeVersion[]; recommended: RecipeVersion | null }> {
  const mine = (await db.recipes.where('method').equals(method).toArray()).filter(
    (r) => r.source === 'user' && r.coffeeId === null && !r.retired && (r.origin === 'autor' || r.origin === 'experimento'),
  )
  const latest = new Map<string, RecipeVersion>()
  for (const r of [...recipesForMethod(method), ...mine.map(strip)]) {
    const cur = latest.get(r.recipeId)
    if (!cur || r.number > cur.number) latest.set(r.recipeId, applySeedCopy(r))
  }
  const recId = await recommendedRecipeId(db, method)
  return { templates: [...latest.values()], recommended: (recId && latest.get(recId)) || null }
}

/** Número de la versión nueva de una receta: la siguiente a la más alta que exista */
export async function nextNumber(db: BloomDB, recipeId: string, base: RecipeVersion | null): Promise<number> {
  const rows = await db.recipes.where('recipeId').equals(recipeId).toArray()
  return Math.max(base?.number ?? 0, ...rows.map((r) => r.number)) + 1
}

export async function saveAuthorVersion(db: BloomDB, version: RecipeVersion, nowEpochMs: number, useAsRecommended: boolean): Promise<void> {
  await db.recipes.put({ ...version, createdAtEpochMs: nowEpochMs })
  if (useAsRecommended) await setRecommended(db, version.method, version.recipeId)
}
