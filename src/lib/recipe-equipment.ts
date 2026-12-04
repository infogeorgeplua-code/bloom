/**
 * P-16 · Implementos y café del autor por receta.
 * Lógica pura, sin red ni IO (funciona offline en Brew Mode).
 *
 * Reglas (docs/P-16-implementos-y-cafe.md):
 *  - D-26: un implemento que falta NUNCA bloquea. La app avisa y deja preparar.
 *  - D-27: la receta avisa desde el inicio qué implementos usa; Brew Mode lo muestra en cada paso donde se usa.
 *  - D-28: sin inferencias. "Café del autor" y "guía de tueste" solo con fuente. Sin fuente → no se muestra.
 *  - Molino distinto: no se convierten clicks (no hay datos de micras por click); se muestra la referencia del autor.
 */
import type { Method } from '@/lib/schemas/recipe-seed'

export const ENGINE_VERSION_P16 = 'P-16'

// ───────────────────────── Tipos ─────────────────────────

export type EquipmentKind = 'cafetera' | 'filtro' | 'accesorio' | 'medicion' | 'calor' | 'molino'
export type SourceStatus = 'verificado' | 'observado' | 'pendiente'

export interface CatalogEntry {
  id: string
  label: string
  kind: EquipmentKind
  parent: string | null // variante de otro implemento (v60-ceramico → v60)
  keywords: string[] // palabras que, si aparecen en un paso, exigen este implemento en la receta
  whatItDoes: string | null // solo con fuente
  source: string | null
  withoutIt: string | null // texto fijo, sin promesa sensorial
}

export interface RecipeEquipmentItem {
  catalogId: string
  label: string | null // nombre como lo dice el autor; null = el del catálogo
  detail: string | null
  use: 'receta' | 'opcional' // receta = el autor lo usa en su método; opcional = el autor lo dice opcional
  stepIds: string[]
  status: SourceStatus
  source: string | null
  note: string | null
}

export interface RecipeEquipment {
  items: RecipeEquipmentItem[]
  grinder: { model: string | null; detail: string; status: SourceStatus; source: string; category?: GrindCategory | null } | null
  water: { text: string; source: string } | null
  notPublished: Array<'filtro' | 'molino' | 'agua'> // la fuente no lo publica: no cuenta como "incompleta"
  pending: string[]
}

export type GrindCategory = 'espresso' | 'moka' | 'pour_over' | 'french_press' | 'cold_brew'
export interface GrindRange { category: GrindCategory; label: string; min: number; max: number }

export interface Sourced<T> { text: T; source: string }

export interface AuthorCoffee {
  country: string | null
  region: string | null
  farm: string | null
  process: string | null
  variety: string | null
  altitudeM: [number, number] | null
  roaster: string | null
  roastLevel: string | null
  source: string
  status: SourceStatus
}

export interface CoffeeFit {
  authorCoffee: AuthorCoffee | null
  roastGuidance: Array<Sourced<string>>
  authorNote: Sourced<string> | null
}

export interface StepLike {
  id: string
  type: 'prep' | 'pour' | 'wait' | 'press' | 'extract' | 'stir'
  name: string
  instruction: string | null
  technique: string | null
  startS: number | null
  endS: number | null
  phase?: 'post'
}

export interface RecipeLike {
  id: string
  recipeId: string
  number: number
  parentVersionId: string | null
  method: Method
  origin: string
  params: { steps: StepLike[] } & Record<string, unknown>
  equipment?: RecipeEquipment
  coffeeFit?: CoffeeFit
  [k: string]: unknown
}

export interface UserGear {
  has: string[] // ids del catálogo que el usuario dijo tener
  hasNot: string[] // ids que el usuario dijo NO tener
  grinder: { label: string; model: string | null; levels?: number; ranges?: GrindRange[]; rangesSource?: string } | null
}

export type GearState = 'tienes' | 'no_tienes' | 'variante' | 'sin_dato'

// ───────────────────────── Equipo vs. receta ─────────────────────────

const byId = (catalog: CatalogEntry[]) => new Map(catalog.map((c) => [c.id, c]))

/** Estado de un implemento de la receta frente al equipo del usuario. Nunca bloquea. */
export function gearStateFor(catalogId: string, gear: UserGear, catalog: CatalogEntry[]): GearState {
  if (gear.has.includes(catalogId)) return 'tienes'
  if (gear.hasNot.includes(catalogId)) return 'no_tienes'
  const parent = byId(catalog).get(catalogId)?.parent
  if (parent && gear.has.includes(parent)) return 'variante'
  return 'sin_dato'
}

export interface GearLine {
  catalogId: string
  label: string
  detail: string | null
  use: 'receta' | 'opcional'
  state: GearState
  message: string | null
  whatItDoes: string | null
  note: string | null
}

export function itemLabel(it: RecipeEquipmentItem, catalog: CatalogEntry[]): string {
  return it.label ?? byId(catalog).get(it.catalogId)?.label ?? it.catalogId
}

/** Sección "Implementos" de Ver receta. */
export function gearLines(recipe: RecipeLike, gear: UserGear, catalog: CatalogEntry[]): GearLine[] {
  const cat = byId(catalog)
  return (recipe.equipment?.items ?? []).map((it) => {
    const entry = cat.get(it.catalogId)
    const label = itemLabel(it, catalog)
    const state = gearStateFor(it.catalogId, gear, catalog)
    let message: string | null = null
    if (state === 'tienes') message = 'Lo tienes.'
    else if (state === 'variante') message = `Tienes ${cat.get(entry?.parent ?? '')?.label ?? 'otro modelo'}; la receta usa ${label}.`
    else if (state === 'no_tienes') message = it.use === 'opcional' ? 'Opcional según el autor.' : entry?.withoutIt ?? null
    else message = '¿Lo tienes? Márcalo en Mi equipo.'
    return { catalogId: it.catalogId, label, detail: it.detail, use: it.use, state, message,
      whatItDoes: entry?.whatItDoes ?? null, note: it.note }
  })
}

/** Accesorios que el autor usa en su método: se avisan desde el inicio (vista previa y Ver receta). */
export function headlineAccessories(recipe: RecipeLike, catalog: CatalogEntry[]): string[] {
  const cat = byId(catalog)
  return (recipe.equipment?.items ?? [])
    .filter((it) => it.use === 'receta' && cat.get(it.catalogId)?.kind === 'accesorio')
    .map((it) => itemLabel(it, catalog))
}

export function headlineText(recipe: RecipeLike, catalog: CatalogEntry[]): string | null {
  const acc = headlineAccessories(recipe, catalog)
  if (acc.length === 0) return null
  return `Esta receta usa ${joinEs(acc)}.`
}

/** Línea para el primer paso de preparación de Brew Mode. */
export function prepGearLine(recipe: RecipeLike, catalog: CatalogEntry[]): string | null {
  const cat = byId(catalog)
  const kinds: EquipmentKind[] = ['accesorio', 'filtro', 'medicion', 'calor']
  const labels = (recipe.equipment?.items ?? [])
    .filter((it) => it.use === 'receta' && kinds.includes(cat.get(it.catalogId)?.kind as EquipmentKind))
    .map((it) => itemLabel(it, catalog))
  return labels.length ? `Ten a mano: ${labels.join(' · ')}.` : null
}

export interface StepChip { label: string; state: GearState; optional: boolean }

/** Chips del paso en Brew Mode: "Con Melodrip". Solo accesorios y medición (lo que cambia cómo haces el paso). */
export function stepGearChips(recipe: RecipeLike, stepId: string, gear: UserGear, catalog: CatalogEntry[]): StepChip[] {
  const cat = byId(catalog)
  return (recipe.equipment?.items ?? [])
    .filter((it) => it.stepIds.includes(stepId) && ['accesorio', 'medicion'].includes(cat.get(it.catalogId)?.kind ?? ''))
    .map((it) => ({ label: `Con ${itemLabel(it, catalog)}`, state: gearStateFor(it.catalogId, gear, catalog), optional: it.use === 'opcional' }))
}

/**
 * Molino: nunca convierte clicks entre molinos (no hay micras por click).
 * Si la receta fija una categoría de molienda (la dice el autor o el método) y tu molino tiene la tabla del
 * fabricante, muestra ese rango con su fuente. Si no, solo la referencia del autor.
 */
export function grinderNote(recipe: RecipeLike, gear: UserGear): string | null {
  const g = recipe.equipment?.grinder
  if (!g) return null
  const ref = (g.model ? `${g.model}: ${g.detail}` : g.detail).replace(/\.$/, "")
  if (!gear.grinder) return `Referencia del autor: ${ref}.`
  if (g.model && gear.grinder.model && normalize(g.model) === normalize(gear.grinder.model)) return `Mismo molino del autor: ${g.detail}.`
  const range = g.category ? gear.grinder.ranges?.find((r) => r.category === g.category) : undefined
  if (range) return `En tu ${gear.grinder.label}: rango ${range.label} ${range.min}–${range.max} (tabla del fabricante). Referencia del autor: ${ref}.`
  return `Ajusta a tu ${gear.grinder.label}. Referencia del autor: ${ref}.`
}

/** Un ajuste en clicks del seed que cae fuera del rango del fabricante para su categoría (aviso, no bloqueo). */
export function clicksOutOfRange(recipe: RecipeLike, gear: UserGear): string | null {
  const g = recipe.equipment?.grinder
  const clicks = (recipe.params as { grind?: { clicks?: number | null } }).grind?.clicks
  const range = g?.category ? gear.grinder?.ranges?.find((r) => r.category === g.category) : undefined
  if (clicks == null || !range || (clicks >= range.min && clicks <= range.max)) return null
  return `${clicks} clicks está fuera del rango ${range.label} de tu ${gear.grinder!.label} (${range.min}–${range.max}).`
}

// ───────────────────────── Café del autor (sin inferencias) ─────────────────────────

export interface CoffeeFitView {
  authorCoffeeLine: string | null
  roastLevel: string | null
  roastGuidance: string[]
  authorNote: string | null
  sources: string[]
}

/** null → la sección "Para qué café" no se muestra (D-28). */
export function coffeeFitView(recipe: RecipeLike): CoffeeFitView | null {
  const cf = recipe.coffeeFit
  if (!cf) return null
  const ac = cf.authorCoffee
  const parts = ac
    ? [ac.country, ac.region, ac.farm, ac.process, ac.variety,
       ac.altitudeM ? `${ac.altitudeM[0]}–${ac.altitudeM[1]} m s. n. m.` : null,
       ac.roaster ? `tostado por ${ac.roaster}` : null].filter(Boolean)
    : []
  const view: CoffeeFitView = {
    authorCoffeeLine: parts.length ? `El autor la preparó con: ${parts.join(' · ')}.` : null,
    roastLevel: ac?.roastLevel ?? null, // si la fuente no lo dice, no se muestra nada sobre tueste
    roastGuidance: cf.roastGuidance.map((r) => r.text),
    authorNote: cf.authorNote?.text ?? null,
    sources: [...new Set([ac?.source, ...cf.roastGuidance.map((r) => r.source), cf.authorNote?.source].filter((s): s is string => !!s))],
  }
  if (!view.authorCoffeeLine && view.roastGuidance.length === 0 && !view.authorNote) return null
  return view
}

// ───────────────────────── Validación ─────────────────────────

export interface Issue { recipeId: string; code: string; message: string }

const TIMED = new Set(['pour', 'wait', 'press', 'extract', 'stir'])

export function validateRecipe(recipe: RecipeLike, catalog: CatalogEntry[]): Issue[] {
  const out: Issue[] = []
  const push = (code: string, message: string) => out.push({ recipeId: recipe.recipeId, code, message })
  const cat = byId(catalog)
  const eqp = recipe.equipment
  const steps = recipe.params.steps
  const stepIds = new Set(steps.map((s) => s.id))
  if (!eqp) { push('sin_equipo', 'La receta no tiene bloque equipment.'); return out }

  for (const it of eqp.items) {
    if (!cat.has(it.catalogId)) push('catalogo', `Implemento desconocido: ${it.catalogId}`)
    for (const sid of it.stepIds) if (!stepIds.has(sid)) push('paso', `${it.catalogId} apunta a un paso que no existe: ${sid}`)
    if (it.use === 'receta' && cat.get(it.catalogId)?.kind === 'accesorio' && it.stepIds.length === 0)
      push('accesorio_sin_paso', `${it.catalogId} no se muestra en ningún paso de Brew Mode.`)
    if (!it.source) push('sin_fuente', `${it.catalogId} no tiene fuente.`)
  }

  // Un paso que nombra un implemento exige tenerlo en la lista (con su variante o su padre).
  const present = new Set(eqp.items.flatMap((it) => [it.catalogId, cat.get(it.catalogId)?.parent].filter(Boolean) as string[]))
  for (const s of steps) {
    const text = `${s.instruction ?? ''} ${s.technique ?? ''}`.toLowerCase()
    for (const c of catalog) {
      if (c.keywords.some((k) => text.includes(k.toLowerCase())) && !present.has(c.id))
        push('mencion', `El paso ${s.id} menciona «${c.label}» pero no está en implementos.`)
    }
  }

  // Pasos post: solo al final, después del último paso con tiempo.
  const lastTimed = steps.map((s) => TIMED.has(s.type)).lastIndexOf(true)
  steps.forEach((s, i) => {
    if (s.phase === 'post' && (s.type !== 'prep' || i < lastTimed)) push('post', `${s.id}: un paso post debe ser prep y venir al final.`)
    if (s.phase !== 'post' && s.type === 'prep' && i > lastTimed && lastTimed >= 0) push('post', `${s.id}: prep después del último paso con tiempo debe marcarse phase "post".`)
  })

  // D-28: sin inferencias en coffeeFit.
  const cf = recipe.coffeeFit
  if (cf) {
    if (cf.authorCoffee && (!cf.authorCoffee.source || (cf.authorCoffee.status as string) === 'inferido'))
      push('inferencia', 'authorCoffee sin fuente o inferido.')
    for (const r of cf.roastGuidance) if (!r.source) push('inferencia', `Guía de tueste sin fuente: ${r.text}`)
    if (cf.authorNote && !cf.authorNote.source) push('inferencia', 'Nota del autor sin fuente.')
  }
  return out
}

/** Receta de campeón o referente sin cafetera, filtro o molino (y sin "no publicado") = incompleta. */
export function completeness(recipe: RecipeLike, catalog: CatalogEntry[]): 'completa' | 'incompleta' {
  if (!['campeon', 'referente'].includes(recipe.origin)) return 'completa'
  const e = recipe.equipment
  if (!e) return 'incompleta'
  const kinds = new Set(e.items.map((it) => byId(catalog).get(it.catalogId)?.kind))
  const hasBrewer = kinds.has('cafetera')
  const hasFilter = recipe.method === 'espresso' || kinds.has('filtro') || e.notPublished.includes('filtro')
  const hasGrind = !!e.grinder || e.notPublished.includes('molino')
  return hasBrewer && hasFilter && hasGrind ? 'completa' : 'incompleta'
}

// ───────────────────────── Fusión con el seed v2 ─────────────────────────

export interface Delta {
  _meta: Record<string, unknown>
  equipmentCatalog: CatalogEntry[]
  userGearDefaults: UserGear & Record<string, unknown>
  recipeUpdates: Array<{ fromVersionId: string; newVersionId: string; equipment: RecipeEquipment; coffeeFit: CoffeeFit }>
  newRecipes: RecipeLike[]
}

export interface SeedLike { _meta: Record<string, unknown>; recipes: RecipeLike[]; [k: string]: unknown }

/** v2 + delta → v2.2. No toca @1 (hay brews que lo referencian): crea @2 con los mismos params. */
export function applyDelta(seed: SeedLike, delta: Delta): SeedLike {
  const byVersion = new Map(seed.recipes.map((r) => [r.id, r]))
  const added: RecipeLike[] = []
  for (const u of delta.recipeUpdates) {
    const from = byVersion.get(u.fromVersionId)
    if (!from) throw new Error(`No existe ${u.fromVersionId} en el seed`)
    if (byVersion.has(u.newVersionId)) throw new Error(`Ya existe ${u.newVersionId}`)
    added.push({ ...structuredClone(from), id: u.newVersionId, number: from.number + 1, parentVersionId: from.id,
      equipment: u.equipment, coffeeFit: u.coffeeFit })
  }
  for (const r of delta.newRecipes) if (byVersion.has(r.id)) throw new Error(`Ya existe ${r.id}`)
  return {
    ...seed,
    _meta: { ...seed._meta, version: '2.2', updated: delta._meta.updated, spec: delta._meta.spec },
    equipmentCatalog: delta.equipmentCatalog,
    userGearDefaults: delta.userGearDefaults,
    recipes: [...seed.recipes, ...added, ...delta.newRecipes],
  }
}

/** La versión vigente de una receta = la de número más alto. @1 queda intacta. */
export function latestVersion<T extends RecipeLike>(recipes: T[], recipeId: string): T | undefined {
  return recipes.filter((r) => r.recipeId === recipeId).sort((a, b) => b.number - a.number)[0]
}

// ───────────────────────── util ─────────────────────────

function joinEs(xs: string[]): string {
  if (xs.length <= 1) return xs.join('')
  return `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`
}
function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}
