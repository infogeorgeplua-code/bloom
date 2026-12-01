import { notFound } from 'next/navigation'
import { BrewMode } from '@/features/brew-mode/BrewMode'
import { PRERENDER_IDS, seedRecipe } from '@/lib/recipes'

/** Las recetas seed (y los ids viejos del seed v1, como alias) se prerenderizan para abrir sin conexión. */
export const dynamicParams = false
export function generateStaticParams() {
  return PRERENDER_IDS.map((versionId) => ({ versionId }))
}

export default async function BrewModePage({ params }: { params: Promise<{ versionId: string }> }) {
  const { versionId } = await params
  const recipe = seedRecipe(decodeURIComponent(versionId))
  if (!recipe) notFound()
  return <BrewMode recipe={recipe} />
}
