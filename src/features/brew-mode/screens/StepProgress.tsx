import { ProgressDots } from '@/components'

/** Más de 10 pasos (Multi-Pour, 13) no caben como puntos: "Paso 5 de 13" (P-33) */
export const MAX_DOTS = 10

export function StepProgress({ total, current, align }: { total: number; current: number; align?: 'center' }) {
  if (total > MAX_DOTS) {
    return (
      <p className={align === 'center' ? 't-label text-center text-fg-3' : 't-label text-fg-3'}>
        Paso <span className="num">{current}</span> de <span className="num">{total}</span>
      </p>
    )
  }
  return <ProgressDots total={total} current={current} align={align} />
}
