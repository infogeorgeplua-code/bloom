import { Suspense } from 'react'
import { RecipeFormScreen } from '@/features/author-recipes/RecipeFormScreen'

/** "Agregar receta" / "Editar receta" (P-15c). Precacheada: funciona sin conexión. */
export default function NewRecipePage() {
  return (
    <Suspense fallback={<main className="min-h-dvh" aria-busy="true" />}>
      <RecipeFormScreen />
    </Suspense>
  )
}
