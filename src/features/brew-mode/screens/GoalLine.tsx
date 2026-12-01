import { formatDuration } from '@/lib/format'
import type { RecipeParams } from '@/lib/schemas/recipe-seed'

/** D-25: una sola meta, "Termina antes de 2:00" (la hora en mono); "—" si la fuente no publica tiempo total */
export function GoalLine({ params }: { params: RecipeParams }) {
  if (params.totalMaxS === null) return <p className="t-title text-fg">—</p>
  return (
    <p className="t-title text-fg">
      Termina antes de <span className="num">{formatDuration(params.totalMaxS)}</span>
    </p>
  )
}
