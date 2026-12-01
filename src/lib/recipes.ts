import seedJson from '@/data/recipes.seed.json'
import { RecipeSeedFile, type Method, type RecipeVersion } from '@/lib/schemas/recipe-seed'
import { applySeedCopy, SEED_COPY_VERSION } from './seed-copy'

/** Seed validado al cargar el módulo: si el JSON está mal, falla en build y en tests, no en el teléfono. */
export const SEED: RecipeSeedFile = RecipeSeedFile.parse(seedJson)
export const SEED_VERSION = SEED._meta.version
/** Lo que se guarda en meta.seedVersion: el seed y su capa de textos (cambiar cualquiera recarga las recetas) */
export const SEED_LOAD_VERSION = `${SEED_VERSION}+textos${SEED_COPY_VERSION}`

/** Recetas del seed con la capa de textos decidida (P-27, P-13; choque F). Nunca cambia números. */
const RECIPES: RecipeVersion[] = SEED.recipes.map(applySeedCopy)

export const seedRecipes = (): RecipeVersion[] => RECIPES

/**
 * Ids del seed v1 (fases 1–4) → ids del seed v2 (spec P-15, choque E). Brews, versiones ajustadas
 * y URLs viejas siguen funcionando: la migración Dexie v3 y la SQL 2 los reescriben, y las rutas
 * `/brew-mode/<id viejo>` abren la receta nueva.
 */
export const LEGACY_SEED_IDS: Record<string, string> = {
  'v60-base-v1': 'base-v60@1',
  'aeropress-base-v1': 'base-aeropress@1',
  'espresso-base-v1': 'base-espresso@1',
}
export const LEGACY_RECIPE_IDS: Record<string, string> = {
  'v60-base': 'base-v60',
  'aeropress-base': 'base-aeropress',
  'espresso-base': 'base-espresso',
}
export const currentSeedId = (id: string): string => LEGACY_SEED_IDS[id] ?? id

export function seedRecipe(id: string): RecipeVersion | undefined {
  const current = currentSeedId(id)
  return RECIPES.find((r) => r.id === current)
}

/** Ids que se prerenderizan para que Brew Mode funcione sin conexión (incluye los alias viejos). */
export const SEED_IDS = RECIPES.map((r) => r.id)
export const PRERENDER_IDS = [...SEED_IDS, ...Object.keys(LEGACY_SEED_IDS)]

/** Ruta de Brew Mode: las seed están prerenderizadas; las del motor viven en IndexedDB (`/brew?v=`) */
export function brewHref(versionId: string): string {
  const current = currentSeedId(versionId)
  return SEED_IDS.includes(current) ? `/brew-mode/${encodeURIComponent(current)}` : `/brew?v=${encodeURIComponent(versionId)}`
}

/** Receta predefinida del método ("Recomendado", D-19): la versión activa de su recipeId */
export function recommendedRecipe(method: Method): RecipeVersion | null {
  const recipeId = SEED.defaultRecipeByMethod[method]
  return RECIPES.find((r) => r.recipeId === recipeId && r.method === method && !r.retired) ?? null
}

/** Receta base del sistema (origin 'sistema'); si el método no tiene (sifón), la Recomendado */
export function systemRecipe(method: Method): RecipeVersion | null {
  return RECIPES.find((r) => r.method === method && r.origin === 'sistema' && !r.retired) ?? recommendedRecipe(method)
}

/** Otras recetas del método para "Otras recetas" (autor, campeón, referente, encontrada, sistema) */
export function recipesForMethod(method: Method): RecipeVersion[] {
  return RECIPES.filter((r) => r.method === method && !r.retired)
}
