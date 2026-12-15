/**
 * Capa de textos sobre el seed v2 (spec P-15; choque F, aprobado por George el 29 nov).
 * Reemplaza SOLO texto (purpose / technique / instrucción de prep) y une pasos de preparación:
 * ningún número cambia y el JSON del seed queda tal cual lo entregó George.
 * Excepción P-17 (D-39): los clics del molino anterior dejan de mostrarse (ver OLD_GRINDER_CLICK_RECIPES); el JSON no cambia.
 *
 * 30 nov (George): "el texto del propósito es para leerlo y explicarlo a los demás" → cada
 * propósito dice POR QUÉ se hace el paso, en lenguaje simple, sin prometer un sabor. Los efectos
 * en la taza que vienen de un autor se citan como suyos ("según Kasuya").
 * 30 nov (George): en V60 los pasos 1 y 2 de preparación son uno solo.
 *
 * Va por id de PASO (únicos en todo el seed): así también llega a las copias por café y a las
 * versiones del motor, que conservan los ids de los pasos de su plantilla.
 */
import type { RecipeStep, RecipeVersion } from '@/lib/schemas/recipe-seed'
import { BASE_CLICKS, kUltra } from '@/lib/recipe-engine'

/** Súbelo cuando cambie esta capa: el teléfono vuelve a cargar las recetas del seed. */
export const SEED_COPY_VERSION = '5' // 5: Switch híbrido de Kasuya (P-68, 14 dic)

type StepCopy = { purpose?: string | null; technique?: string | null }

const BLOOM = 'El café recién tostado guarda CO₂. Este poco de agua lo deja salir, para que después el agua moje todo el café por igual.'
const DRAWDOWN = 'El agua que queda termina de pasar por el café y el filtro. Cuando deja de gotear, está listo.'
const SIFON_DRAWDOWN = 'Al enfriarse, la esfera hace vacío y jala el café hacia abajo a través del filtro; el poso se queda arriba.'
const K10_SHORT = 'Otro vertido corto de 30 g. Mantener el mismo ritmo hace que la extracción avance pareja.'

export const STEP_COPY: Record<string, StepCopy> = {
  // Simpo Brew (George)
  'simpo-bloom': { purpose: BLOOM },
  'simpo-pour2': { purpose: 'Aquí entra la mayor parte del agua: es el momento en que más se extrae el café.' },
  'simpo-pause': { purpose: 'Dejas bajar el nivel antes del último vertido, para que el agua no se acumule y siga pasando pareja por el café.' },
  'simpo-pour3': { purpose: 'Completa el agua de la receta: 240 g en la báscula.' },
  'simpo-drawdown': { purpose: DRAWDOWN },

  // Método 4:6 (Tetsu Kasuya)
  'k46-p1': { purpose: 'El 4:6 divide el agua en dos partes. Con el primer 40 % (este vertido y el siguiente) Kasuya regula el balance entre acidez y dulzor.' },
  'k46-p2': { purpose: 'Cierra el 40 %. Según Kasuya, si el primer vertido es más chico que este, la taza se inclina al dulzor; si es más grande, a la acidez.' },
  'k46-p3': { purpose: 'Empieza el 60 % restante. Según Kasuya, en cuántos vertidos lo repartes regula la intensidad de la taza.' },
  'k46-p4': { purpose: 'Segundo vertido del 60 %. Cada vertido espera a que baje el anterior.' },
  'k46-p5': { purpose: 'Último vertido: llegas a los 300 g de la receta.' },
  'k46-drawdown': { purpose: 'El café termina de pasar por el filtro. Kasuya retira el V60 a las 3:30 aunque quede agua, para que el final no se alargue.' },

  // Multi-Pour (Tetsu Kasuya)
  'k10-p01': { purpose: 'Moja todo el café y deja salir el CO₂ del tueste antes de la serie de vertidos cortos.' },
  'k10-p02': { purpose: 'Kasuya usa molienda muy gruesa y muchos vertidos cortos: cada vertido renueva el agua sobre el café y compensa que la partícula grande extrae más lento.' },
  'k10-p03': { purpose: K10_SHORT },
  'k10-p04': { purpose: K10_SHORT },
  'k10-p05': { purpose: K10_SHORT },
  'k10-p06': { purpose: K10_SHORT },
  'k10-p07': { purpose: K10_SHORT },
  'k10-p08': { purpose: K10_SHORT },
  'k10-p09': { purpose: K10_SHORT },
  'k10-p10': { purpose: 'Último vertido: llegas a los 300 g de la receta.' },
  'k10-drawdown': { purpose: DRAWDOWN },

  // V60 16 g / 240 g (video)
  'vid-bloom': { purpose: BLOOM },
  'vid-p1': { purpose: 'El agua entra por partes y no de una vez: así moja el café de forma más pareja que un solo vertido grande.' },
  'vid-p2': { purpose: 'Sigue sumando agua por partes, sin dejar que el nivel suba demasiado.' },
  'vid-p3': { purpose: 'Un vertido más antes del final, con el mismo ritmo.' },
  'vid-p4': { purpose: 'Último vertido, al centro: completa los 240 g sin mover el café de las paredes del filtro.' },
  'vid-drawdown': { purpose: 'El café termina de pasar. Agitar la jarra antes de servir mezcla las primeras y las últimas gotas, que salen distintas.' },

  // Sifón · Blue Bottle
  'bb-add': { purpose: 'El agua ya está arriba y caliente. Al sumergir el café con la paleta, todo el café empieza a extraerse al mismo tiempo.' },
  'bb-steep': { purpose: 'El café se extrae sumergido en el agua. El fuego bajo mantiene la temperatura arriba sin que hierva.' },
  'bb-stir': { purpose: 'Al quitar el fuego, la esfera se enfría y empieza a jalar el café hacia abajo. Agitar despega el café de las paredes para que baje parejo.' },
  'bb-drawdown': { purpose: SIFON_DRAWDOWN },

  // Sifón · Hario
  'ha-stir': { purpose: 'El café flota al principio. Remover lo hunde en el agua para que todo se extraiga a la vez.' },
  'ha-steep': { purpose: 'El café se extrae sumergido, con el calor encendido para que el agua se quede arriba.' },
  'ha-drawdown': { purpose: SIFON_DRAWDOWN },

  // Base Bloom V60 (P-27: "gira el dripper", nunca "agita")
  'v60-bloom': { purpose: BLOOM, technique: 'Vierte en espiral rápida y gira suavemente el dripper 3 veces.' },
  'v60-pour1': {
    purpose: 'Empieza la extracción principal. La espiral desde el centro moja todo el café sin tocar el papel, por donde el agua se escaparía sin pasar por el café.',
    technique: 'Espiral lenta desde el centro hacia afuera, sin tocar los bordes.',
  },
  'v60-pour2': { purpose: 'Sigue sumando agua al centro, lento, para que el nivel se mantenga estable.', technique: 'Al centro, lento y constante.' },
  'v60-pour3': { purpose: 'Completa el agua de la receta.', technique: 'Espiral exterior, sin girar el dripper ni remover el café.' },
  'v60-wait': { purpose: DRAWDOWN, technique: 'No añadas agua. Retira el dripper al terminar.' },

  // Base Bloom AeroPress (P-13: textos de George sobre guías públicas)
  'aero-bloom': {
    purpose: 'El café recién tostado guarda CO₂. Remover con poca agua lo deja salir y moja todo el café antes del vertido principal.',
    technique: 'Remueve el café con la paleta 5 veces.',
  },
  'aero-pour': {
    purpose: 'Completa el agua y satura todo el café por igual. Remover ahora reparte la extracción en toda la inmersión.',
    technique: 'Remueve con la paleta 3 veces, en cruz.',
  },
  'aero-wait': { purpose: 'Inmersión completa: el café se extrae mientras esperas.', technique: 'No remuevas. Espera hasta 1:30 en total.' },
  'aero-press': {
    purpose: 'Separa el café del poso y cierra la extracción. Detenerte al primer silbido evita empujar aire a través del café.',
  },

  // Base Bloom Espresso
  'esp-pre': {
    purpose: 'Moja el café compactado con poca presión antes de la presión plena, para que el agua no abra caminos fáciles (canales) y pase por todo el café.',
  },
  'esp-ext': {
    purpose: 'La presión empuja el agua a través del café molido fino y saca una bebida concentrada en pocos segundos. El color del chorro te dice cómo va.',
  },
}

/** Pasos de preparación que se muestran como uno solo (George, 30 nov). */
interface PrepMerge {
  ids: [string, ...string[]]
  into: Pick<RecipeStep, 'id' | 'name' | 'icon' | 'instruction'>
}

export const PREP_MERGES: PrepMerge[] = [
  {
    ids: ['simpo-water', 'simpo-prep'],
    into: {
      id: 'simpo-prep',
      name: 'Prepara',
      icon: 'list-checks',
      // George (1 dic): el agua (490 g, 436 + 54), los 92 °C, los 15 g y la molienda van en la tabla del paso
      // y salen de params; aquí quedan las acciones, una por fila. P-17: la molienda es la sugerida en K-Ultra
      instruction:
        'Mezcla las aguas y caliéntalas.\n' +
        'Muele el café.\n' +
        'Enjuaga el filtro y precalienta la jarra y las tazas; descarta el agua.\n' +
        'Tara con el V60 encima.',
    },
  },
]

function mergePreps(steps: RecipeStep[]): RecipeStep[] {
  let out = steps
  for (const m of PREP_MERGES) {
    const idx = m.ids.map((id) => out.findIndex((s) => s.id === id))
    if (idx.some((i) => i < 0)) continue // ya unidos, o la receta no los tiene
    const first = out[idx[0]!]!
    const merged: RecipeStep = { ...first, ...m.into }
    out = out.flatMap((s, i) => (i === idx[0] ? [merged] : m.ids.includes(s.id) ? [] : [s]))
  }
  return out
}

/**
 * P-17 (D-39): estas recetas traen clics del molino anterior, que salió de la app. Se muestra el descriptor del
 * autor sin número hasta que George dé su punto en K-Ultra. Bloom no convierte clics entre molinos (D-26).
 * El número sigue en el JSON del seed (no se edita); solo deja de mostrarse.
 * TODO(P-71, "P-41" en P-17): reemplazar por el punto de George en K-Ultra.
 *
 * Simpo Brew (George, 12 dic): "molienda media para V60" sugerida en K-Ultra = clics base del motor para
 * V60 con papel (`BASE_CLICKS['v60-papel']`, 73 = 0.7.3, provisional). Cae dentro de lo que reúne el manual
 * del K-Ultra (docs/k-ultra-manual.md, slide 3: usuarios 7.0–8.5, inicio sugerido 7.5). No es dato del autor.
 * Las bases V60 (media-fina), AeroPress y Espresso siguen sin número: no hay dato para su descriptor.
 */
export const OLD_GRINDER_CLICK_RECIPES = ['simpo-brew', 'base-v60', 'base-aeropress', 'base-espresso']
export const K_ULTRA_PENDING = 'Tu punto en K-Ultra está pendiente; ajusta con tu primera taza.'
/** Receta → configuración del motor de donde sale la molienda sugerida en K-Ultra. */
export const K_ULTRA_SUGGESTED: Record<string, string> = { 'simpo-brew': 'v60-papel' }
export const kUltraSuggestedText = (clicks: number) =>
  `Sugerido en K-Ultra: ${kUltra(clicks)} (${clicks} clicks), provisional; ajusta con tu primera taza.`

/** "Muele 15 g · 15 clicks (media)." → "Muele 15 g (media)." · "(18 clicks, media-fina)" → "(media-fina)" */
export function stripGrinderClicks(text: string): string {
  return text.replace(/ · \d+ clicks \(([^)]+)\)/g, ' ($1)').replace(/\(\d+ clicks, ([^)]+)\)/g, '($1)')
}

function withoutOldGrinderClicks(r: RecipeVersion): RecipeVersion {
  if (!OLD_GRINDER_CLICK_RECIPES.includes(r.recipeId)) return r
  const { grind } = r.params
  const descriptor = grind.descriptor.charAt(0).toUpperCase() + grind.descriptor.slice(1)
  const eq = r.equipment
  const config = K_ULTRA_SUGGESTED[r.recipeId]
  const clicks = config ? BASE_CLICKS[config].clicks : null
  const reference = clicks === null ? K_ULTRA_PENDING : kUltraSuggestedText(clicks)
  return {
    ...r,
    params: {
      ...r.params,
      grind: { ...grind, clicks, reference },
      steps: r.params.steps.map((s) => (s.instruction ? { ...s, instruction: stripGrinderClicks(s.instruction) } : s)),
    },
    ...(eq?.grinder ? { equipment: { ...eq, grinder: { ...eq.grinder, detail: `${descriptor}. ${reference}` } } } : {}),
  }
}

/** Idempotente. No toca versiones que escribiste tú (`source: 'user'`). */
export function applySeedCopy(r: RecipeVersion): RecipeVersion {
  if (r.source === 'user') return r
  const steps = mergePreps(r.params.steps).map((s) => (STEP_COPY[s.id] ? { ...s, ...STEP_COPY[s.id] } : s))
  return withoutOldGrinderClicks({ ...r, params: { ...r.params, steps } })
}
