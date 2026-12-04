import seedJson from '@/data/recipes.seed.json'
import { RecipeSeedFile, type Method, type RecipeVersion } from '@/lib/schemas/recipe-seed'
import { applySeedCopy, SEED_COPY_VERSION } from './seed-copy'
import type { CatalogEntry, RecipeLike, UserGear } from './recipe-equipment'

/** Seed validado al cargar el módulo: si el JSON está mal, falla en build y en tests, no en el teléfono. */
export const SEED: RecipeSeedFile = RecipeSeedFile.parse(seedJson)
export const SEED_VERSION = SEED._meta.version
/** Lo que se guarda en meta.seedVersion: el seed y su capa de textos (cambiar cualquiera recarga las recetas) */
export const SEED_LOAD_VERSION = `${SEED_VERSION}+textos${SEED_COPY_VERSION}`

/** Recetas del seed con la capa de textos decidida (P-27, P-13; choque F). Nunca cambia números. */
const RECIPES: RecipeVersion[] = SEED.recipes.map(applySeedCopy)

/** Todas las versiones del seed (P-16: las @1 siguen; hay brews que las referencian) */
export const seedRecipes = (): RecipeVersion[] => RECIPES

/** La vigente de cada receta del seed: la de número más alto (P-16 §3, latestVersion) */
const latestOf = (recipeId: string): RecipeVersion | undefined =>
  RECIPES.filter((r) => r.recipeId === recipeId).sort((a, b) => b.number - a.number)[0]
const CURRENT: RecipeVersion[] = [...new Set(RECIPES.map((r) => r.recipeId))].map((id) => latestOf(id)!)

/** Recetas vigentes del seed (una por recipeId) */
export const currentSeedRecipes = (): RecipeVersion[] => CURRENT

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
/**
 * Id de seed → id de la versión vigente. Cubre los ids del seed v1 (choque E de P-15) y las @1 de
 * P-16 (choque C, P-53): `/brew-mode/simpo-brew@1` abre `simpo-brew@2`, con los mismos params.
 */
export const currentSeedId = (id: string): string => {
  const mapped = LEGACY_SEED_IDS[id] ?? id
  const seed = RECIPES.find((r) => r.id === mapped)
  return seed ? latestOf(seed.recipeId)!.id : mapped
}

/** La versión del seed con ese id (exacta), sin alias: para brews y versiones que la referencian */
export const exactSeedRecipe = (id: string): RecipeVersion | undefined => RECIPES.find((r) => r.id === (LEGACY_SEED_IDS[id] ?? id))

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
  return CURRENT.find((r) => r.recipeId === recipeId && r.method === method && !r.retired) ?? null
}

/** Receta base del sistema (origin 'sistema'); si el método no tiene (sifón), la Recomendado */
export function systemRecipe(method: Method): RecipeVersion | null {
  return CURRENT.find((r) => r.method === method && r.origin === 'sistema' && !r.retired) ?? recommendedRecipe(method)
}

/** Otras recetas del método para "Otras recetas" (autor, campeón, referente, encontrada, sistema): la vigente de cada una */
export function recipesForMethod(method: Method): RecipeVersion[] {
  return CURRENT.filter((r) => r.method === method && !r.retired)
}

/** Catálogo de implementos (P-16) y el equipo por defecto de George (`userGearDefaults`) */
export const EQUIPMENT_CATALOG: CatalogEntry[] = SEED.equipmentCatalog as CatalogEntry[]
export const USER_GEAR_DEFAULTS: UserGear = {
  has: SEED.userGearDefaults?.has ?? [],
  hasNot: SEED.userGearDefaults?.hasNot ?? [],
  grinder: (SEED.userGearDefaults?.grinder as UserGear['grinder']) ?? null,
}

/** RecipeVersion → la forma que espera recipe-equipment (origin es opcional en versiones viejas) */
export const asRecipeLike = (v: RecipeVersion): RecipeLike => ({ ...v, origin: v.origin ?? 'sistema' }) as unknown as RecipeLike

/**
 * Implementos y café del autor de una versión (P-16, choque D → P-54). Las copias por café y las
 * versiones ajustadas solo copian params: se sigue `parentVersionId` hasta la seed y se usa la
 * vigente de ese recipeId. Una V1 del motor sin padre toma los implementos de la receta base del
 * sistema del método (sin café del autor: no es su receta). Una receta tuya sin padre seed → null.
 * `lookup` resuelve versiones que no son seed (Dexie); se le pasa lo que la pantalla ya cargó.
 */
export function equipmentFor(
  recipe: RecipeVersion,
  lookup: (id: string) => RecipeVersion | undefined = () => undefined,
): RecipeLike | null {
  const seen = new Set<string>()
  let cur: RecipeVersion | undefined = recipe
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id)
    const seed = exactSeedRecipe(cur.id)
    if (seed) {
      const latest = latestOf(seed.recipeId)!
      if (!latest.equipment) return null
      return { ...asRecipeLike(recipe), equipment: latest.equipment, coffeeFit: latest.coffeeFit ?? undefined }
    }
    if (!cur.parentVersionId) break
    cur = lookup(cur.parentVersionId) ?? exactSeedRecipe(cur.parentVersionId)
  }
  if (cur && cur.source === 'engine' && !cur.parentVersionId) {
    const base = systemRecipe(recipe.method)
    if (base?.equipment) return { ...asRecipeLike(recipe), equipment: base.equipment, coffeeFit: undefined }
  }
  return null
}
