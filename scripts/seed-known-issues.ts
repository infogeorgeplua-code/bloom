/**
 * P-16 · Falsos positivos conocidos de validateRecipe(), registrados en PENDIENTES (P-52).
 * "más fino que V60" en la base AeroPress compara la molienda; no usa un V60. Ni el texto del seed ni
 * el delta se cambian sin George: el build y los tests los saltan uno por uno, con el mensaje exacto.
 */
export interface KnownIssue { recipeId: string; code: string; message: string }

export const KNOWN_FALSE_POSITIVES: KnownIssue[] = [
  { recipeId: 'base-aeropress', code: 'mencion', message: 'El paso aero-prep menciona «Hario V60» pero no está en implementos.' },
]

export const isKnownFalsePositive = (i: KnownIssue): boolean =>
  KNOWN_FALSE_POSITIVES.some((k) => k.recipeId === i.recipeId && k.code === i.code && k.message === i.message)
