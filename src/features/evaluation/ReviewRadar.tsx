/**
 * Radar del Paso 3 (P-18 §5.1): el rango buscado como banda y lo obtenido como línea. SVG propio, sin
 * librería. La tabla equivalente va al lado (ResultTable): el radar sirve para ver la forma; la tabla,
 * para leer el valor exacto y para lectores de pantalla (el SVG es decorativo para ellos).
 * TODO(ds-pendiente): P-88 — sin frame de Figma para el radar con bandas.
 */
import { ATTR_LABEL, type AttrResult } from '@/lib/brew-review'

// Más ancho que alto: las etiquetas de los lados (Retrogusto, Dulzor) no se cortan
const W = 400
const H = 320
const C = W / 2
const CY = H / 2
const R = 104

function point(i: number, n: number, level: number): [number, number] {
  const a = -Math.PI / 2 + (2 * Math.PI * i) / n
  const r = (R * level) / 5
  return [C + r * Math.cos(a), CY + r * Math.sin(a)]
}
const poly = (pts: Array<[number, number]>) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ') + ' Z'

export function ReviewRadar({ attrs }: { attrs: AttrResult[] }) {
  const axes = attrs.filter((a) => a.expected !== null)
  const n = axes.length
  if (n < 3) return null
  const hi = axes.map((a, i) => point(i, n, a.expected![1]))
  const lo = axes.map((a, i) => point(i, n, a.expected![0]))
  const got = axes.map((a, i) => (a.obtained !== null ? point(i, n, a.obtained) : null)).filter((p): p is [number, number] => p !== null)

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((l) => (
        <path key={l} d={poly(axes.map((_, i) => point(i, n, l)))} className="fill-none stroke-line" strokeWidth={1} />
      ))}
      {axes.map((_, i) => {
        const [x, y] = point(i, n, 5)
        return <line key={i} x1={C} y1={CY} x2={x} y2={y} className="stroke-line" strokeWidth={1} />
      })}
      {/* Banda: entre el mínimo y el máximo esperado de cada atributo */}
      <path d={`${poly(hi)} ${poly(lo)}`} fillRule="evenodd" className="fill-surface-3 stroke-line-strong" strokeWidth={1} strokeDasharray="4 3" />
      {got.length >= 2 ? <path d={poly(got)} className="fill-none stroke-fg" strokeWidth={2} strokeLinejoin="round" /> : null}
      {got.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={4} className="fill-fg" />
      ))}
      {axes.map((a, i) => {
        const [x, y] = point(i, n, 6.3)
        const anchor = Math.abs(x - C) < 8 ? 'middle' : x > C ? 'start' : 'end'
        return (
          <text key={a.attr} x={x} y={y} textAnchor={anchor} dominantBaseline="middle" className="t-caption fill-fg-2">
            {ATTR_LABEL[a.attr]}
          </text>
        )
      })}
    </svg>
  )
}
