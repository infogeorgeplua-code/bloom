/**
 * Mi equipo (P-17 §9, D-39): qué configuraciones (cafetera + filtro) tienes y si tienes la Bookoo.
 * Las configuraciones son exactamente las 8 de `CONFIGS` del motor v2: aquí no se repiten.
 * Se guarda en meta.brewKit (solo local, como meta.userGear: P-58). Sin guardar = todo activo.
 * Lógica pura.
 */
import { BASE_CLICKS, CONFIGS, type Evidence } from '@/lib/recipe-engine'
import { z } from 'zod'

export const BrewKit = z.object({
  /** ids de CONFIGS que tienes */
  configs: z.array(z.string()),
  /** Báscula Bookoo Themis Ultra (validación del 7-dic) */
  bookoo: z.boolean(),
})
export type BrewKit = z.infer<typeof BrewKit>

const CONFIG_IDS = CONFIGS.map((c) => c.id)

export const BREW_KIT_DEFAULTS: BrewKit = { configs: CONFIG_IDS, bookoo: true }

/** Lo guardado, sin ids que ya no existen y en el orden de CONFIGS. */
export function normalizeBrewKit(raw: unknown): BrewKit {
  const parsed = BrewKit.safeParse(raw)
  if (!parsed.success) return BREW_KIT_DEFAULTS
  return { ...parsed.data, configs: CONFIG_IDS.filter((id) => parsed.data.configs.includes(id)) }
}

export function toggleConfig(kit: BrewKit, id: string, on: boolean): BrewKit {
  if (!CONFIG_IDS.includes(id)) return kit
  const next = on ? [...kit.configs, id] : kit.configs.filter((x) => x !== id)
  return { ...kit, configs: CONFIG_IDS.filter((x) => next.includes(x)) }
}

/** Los dos únicos datos que son tuyos (TUYO) se muestran sin aviso; el resto, "provisional" o "calibra". */
export function baseClicksNote(ev: Evidence): 'tuyo' | 'provisional' | 'calibra' {
  if (ev === 'TUYO') return 'tuyo'
  return ev === 'INF' ? 'calibra' : 'provisional'
}

export interface ConfigRow {
  id: string
  label: string
  clicks: number
  ev: Evidence
  note: 'tuyo' | 'provisional' | 'calibra'
  owned: boolean
}

export function configRows(kit: BrewKit): ConfigRow[] {
  return CONFIGS.map((c) => {
    const b = BASE_CLICKS[c.id]!
    return { id: c.id, label: c.label, clicks: b.clicks, ev: b.ev, note: baseClicksNote(b.ev), owned: kit.configs.includes(c.id) }
  })
}
