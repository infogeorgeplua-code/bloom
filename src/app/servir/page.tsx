import { Suspense } from 'react'
import { ServingScreen } from '@/features/serving/ServingScreen'

/** "Sirve en 3 tiempos" (P-15b). Precacheada: funciona sin conexión. */
export default function ServePage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-bg" aria-busy="true" />}>
      <ServingScreen />
    </Suspense>
  )
}
