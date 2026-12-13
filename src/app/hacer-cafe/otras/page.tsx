import { Suspense } from 'react'
import { OtherRecipesScreen } from '@/features/recipes/OtherRecipesScreen'

export default function OtherRecipesPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh" aria-busy="true" />}>
      <OtherRecipesScreen />
    </Suspense>
  )
}
