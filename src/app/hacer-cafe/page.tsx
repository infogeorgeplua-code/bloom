import { Suspense } from 'react'
import { MakeCoffeeFlow } from '@/features/make-coffee/MakeCoffeeFlow'

export default function MakeCoffeePage() {
  return (
    <Suspense fallback={<main className="min-h-dvh" aria-busy="true" />}>
      <MakeCoffeeFlow />
    </Suspense>
  )
}
