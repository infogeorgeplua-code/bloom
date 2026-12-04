'use client'

import { useEffect, useState } from 'react'
import { gearRecipeFor, getUserGear } from '@/lib/library-db'
import { getDb } from '@/lib/offline-db'
import { equipmentFor } from '@/lib/recipes'
import type { RecipeLike, UserGear } from '@/lib/recipe-equipment'
import type { RecipeVersion } from '@/lib/schemas/recipe-seed'

/**
 * Implementos de una receta (P-16) y tu equipo. La receta seed se resuelve al instante (sin red ni
 * Dexie); una copia o versión tuya, al leer su cadena en IndexedDB. `gear` es null mientras carga.
 */
export function useRecipeGear(version: RecipeVersion | null): { recipe: RecipeLike | null; gear: UserGear | null } {
  const [gear, setGear] = useState<UserGear | null>(null)
  const [resolved, setResolved] = useState<{ id: string; recipe: RecipeLike | null } | null>(null)

  useEffect(() => {
    void getUserGear(getDb()).then(setGear)
  }, [])

  useEffect(() => {
    if (!version) return
    let cancelled = false
    void gearRecipeFor(getDb(), version).then((recipe) => {
      if (!cancelled) setResolved({ id: version.id, recipe })
    })
    return () => {
      cancelled = true
    }
  }, [version])

  const recipe = version ? (resolved?.id === version.id ? resolved.recipe : equipmentFor(version)) : null
  return { recipe, gear }
}
