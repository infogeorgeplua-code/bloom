/**
 * "Tu receta" → Brew Mode → Salir antes de empezar el tiempo: vuelves a la receta, no al inicio
 * (George, 13 dic). El flujo marca la versión al abrir el brew; Brew Mode la consume al salir.
 */
const KEY = 'bloom.brew-return'

export function markBrewReturn(versionId: string): void {
  try {
    sessionStorage.setItem(KEY, versionId)
  } catch {
    // Sin sessionStorage: salir lleva al inicio, como antes
  }
}

export function takeBrewReturn(versionId: string): boolean {
  try {
    const v = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    return v === versionId
  } catch {
    return false
  }
}
