'use client'

import { useEffect, useState } from 'react'
import { getDb } from '@/lib/offline-db'
import { getSetup, getWaterSetup, saveBaseBlend } from '@/lib/library-db'
import { SEED } from '@/lib/recipes'
import type { Method, RecipeParams } from '@/lib/schemas/recipe-seed'
import { acidityWaterNotice, brewWater, withWaterSetup, type BrewWater, type WaterOverrides } from './water-view'

/**
 * Agua de una receta: tu plan y tus mezclas (Setup → Agua, P-15c) o el seed, y la "Mezcla de hoy"
 * (spec P-15 §4.3) que se recuerda entre brews. Lo usan Brew Mode y "Tu receta". Solo IndexedDB.
 */
export function useBrewWater(method: Method, params: RecipeParams): { water: BrewWater; chooseBlend: (id: string) => void } {
  const [baseBlendId, setBaseBlendId] = useState<string | null>(null)
  const [overrides, setOverrides] = useState<WaterOverrides | undefined>(undefined)
  useEffect(() => {
    void getWaterSetup(getDb()).then((w) => setBaseBlendId(w.baseBlendId))
    void getSetup(getDb()).then((s) => setOverrides(s.water))
  }, [])
  const mine = withWaterSetup(SEED.waterBlends, SEED.waterPlanDefaults, overrides)
  const base = brewWater({
    method,
    params,
    blends: mine.blends,
    sources: SEED.waterSources,
    defaults: mine.defaults,
    preferredBlendId: baseBlendId,
    cups: SEED.servingDefaults.personas,
  })
  const water = { ...base, notice: acidityWaterNotice(base, params.motor?.profile, mine.blends, SEED.waterSources) }
  const chooseBlend = (id: string) => {
    setBaseBlendId(id)
    void saveBaseBlend(getDb(), id)
  }
  return { water, chooseBlend }
}
