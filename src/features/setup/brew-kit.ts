/**
 * Mi equipo (P-17 §9, D-39): qué configuraciones (cafetera + filtro) tienes y qué báscula usas (P-19).
 * Las configuraciones son exactamente las 8 de `CONFIGS` del motor v2: aquí no se repiten.
 * Se guarda en meta.brewKit (solo local, como meta.userGear: P-58). Sin guardar = todo activo.
 * Lógica pura.
 */
import { BASE_CLICKS, CONFIGS, type Evidence } from '@/lib/recipe-engine'
import { parseFirmware } from '@/lib/scale/bookoo'
import { z } from 'zod'

/** Báscula de Mi equipo (P-19 §5). "none" = Sin báscula conectada: Brew Mode queda como siempre. */
export const ScaleChoice = z.enum(['themis_mini', 'themis_ultra', 'none'])
export type ScaleChoice = z.infer<typeof ScaleChoice>

export const ScaleSetting = z.object({
  model: ScaleChoice,
  /** Firmware que declaraste ("V1.4.3"). La báscula no lo informa (P-114); sin él no se envían comandos por versión (D-54). */
  firmware: z.string().nullable(),
})
export type ScaleSetting = z.infer<typeof ScaleSetting>

export const BrewKit = z.object({
  /** ids de CONFIGS que tienes */
  configs: z.array(z.string()),
  scale: ScaleSetting,
})
export type BrewKit = z.infer<typeof BrewKit>

/** Antes de P-19: un interruptor "Bookoo Themis Ultra" (7-dic). true → Themis Mini, false → Sin báscula. */
const LegacyBrewKit = z.object({ configs: z.array(z.string()), bookoo: z.boolean() })

const CONFIG_IDS = CONFIGS.map((c) => c.id)

export const SCALE_DEFAULT: ScaleSetting = { model: 'themis_mini', firmware: null }
export const BREW_KIT_DEFAULTS: BrewKit = { configs: CONFIG_IDS, scale: SCALE_DEFAULT }

/** Lo guardado, sin ids que ya no existen y en el orden de CONFIGS. Traduce el interruptor viejo de la Bookoo. */
export function normalizeBrewKit(raw: unknown): BrewKit {
  const parsed = BrewKit.safeParse(raw)
  const legacy = parsed.success ? null : LegacyBrewKit.safeParse(raw)
  const kit: BrewKit | null = parsed.success
    ? parsed.data
    : legacy?.success
      ? { configs: legacy.data.configs, scale: { model: legacy.data.bookoo ? 'themis_mini' : 'none', firmware: null } }
      : null
  if (!kit) return BREW_KIT_DEFAULTS
  return { ...kit, configs: CONFIG_IDS.filter((id) => kit.configs.includes(id)) }
}

/**
 * Firmware escrito en Setup. Vacío = sin firmware. Si no se reconoce ("V1.4.3", "1.4.2", "4.0.3"), no se guarda.
 */
export function setScaleFirmware(kit: BrewKit, text: string): { kit: BrewKit; ok: boolean } {
  const t = text.trim()
  if (!t) return { kit: { ...kit, scale: { ...kit.scale, firmware: null } }, ok: true }
  const fw = parseFirmware(t)
  if (!fw) return { kit, ok: false }
  return { kit: { ...kit, scale: { ...kit.scale, firmware: fw.raw } }, ok: true }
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
