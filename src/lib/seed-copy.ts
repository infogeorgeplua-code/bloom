/**
 * Capa de textos sobre el seed v2 (spec P-15; choque F, aprobado por George el 29 nov).
 * El seed v2 volvía a textos anteriores a P-27 ("agita") y P-13, y algunos propósitos de las
 * recetas base prometían un resultado sensorial ("mejora el dulzor", "da mayor claridad").
 * Aquí se reemplaza SOLO texto (purpose / technique) por id de receta y de paso: ningún número
 * cambia y el JSON del seed queda tal cual lo entregó George.
 */
import type { RecipeVersion } from '@/lib/schemas/recipe-seed'

type StepCopy = { purpose?: string | null; technique?: string | null }

export const SEED_COPY: Record<string, Record<string, StepCopy>> = {
  'base-v60@1': {
    'v60-bloom': {
      purpose: 'Hidrata el café y libera el CO₂ del tueste antes de los vertidos.',
      technique: 'Vierte en espiral rápida y gira suavemente el dripper 3 veces.',
    },
    'v60-pour1': {
      purpose: 'Primer vertido tras el bloom: empieza la extracción principal.',
      technique: 'Espiral lenta desde el centro hacia afuera, sin tocar los bordes.',
    },
    'v60-pour2': { purpose: 'Sigue la extracción con un vertido al centro.', technique: 'Al centro, lento y constante.' },
    'v60-pour3': { purpose: 'Completa el agua de la receta.', technique: 'Espiral exterior, sin girar el dripper ni remover el café.' },
    'v60-wait': { purpose: 'Deja que el café termine de pasar por el filtro.', technique: 'No añadas agua. Retira el dripper al terminar.' },
  },
  'base-aeropress@1': {
    'aero-bloom': {
      purpose: 'Hidrata el café y libera el CO₂ del tueste antes del vertido principal.',
      technique: 'Remueve el café con la paleta 5 veces.',
    },
    // P-13 (textos de George sobre guías públicas)
    'aero-pour': {
      purpose: 'Completa el agua y satura todo el café por igual. Remover ahora reparte la extracción en toda la inmersión.',
      technique: 'Remueve con la paleta 3 veces, en cruz.',
    },
    'aero-wait': { purpose: 'Inmersión completa: el café se extrae mientras esperas.', technique: 'No remuevas. Espera hasta 1:30 en total.' },
    'aero-press': {
      purpose: 'Separa el café del poso y cierra la extracción. Detenerte al primer silbido evita empujar aire a través del café.',
    },
  },
}

export function applySeedCopy(r: RecipeVersion): RecipeVersion {
  const copy = SEED_COPY[r.id]
  if (!copy) return r
  return {
    ...r,
    params: { ...r.params, steps: r.params.steps.map((s) => (copy[s.id] ? { ...s, ...copy[s.id] } : s)) },
  }
}
