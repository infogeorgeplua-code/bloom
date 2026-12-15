import type { ReactNode, SVGProps } from 'react'
import { cn } from '@/lib/cn'

/** Métodos con dibujo propio. Coincide con `Method` del seed. */
export type IconMethod = 'v60' | 'aeropress' | 'espresso' | 'sifon' | 'switch'

/**
 * Dibujo lineal de cada método, en la misma grilla que Lucide (24 × 24, trazo 1,5, `currentColor`),
 * para usarlo como ícono (thumb de `ListRow`) o escalado en `MethodIllustration`.
 * Dibujado en código a pedido de George (14 dic): Figma no tiene estos métodos.
 * TODO(ds-pendiente): P-31, revisar contra Figma cuando existan los frames de sifón y Switch.
 */
const PATHS: Record<IconMethod, ReactNode> = {
  // Cono con estrías sobre su base, y la taza debajo
  v60: (
    <>
      <path d="M3.5 5h17" />
      <path d="M4.5 5 10 13h4l5.5-8" />
      <path d="M8.5 7.5 11 11.5M15.5 7.5 13 11.5" />
      <path d="M7 15h10" />
      <path d="M10 13v2M14 13v2" />
      <path d="M8 17.5h8v1.5a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2z" />
    </>
  ),
  // Émbolo dentro de la cámara, con la tapa y el filtro abajo
  aeropress: (
    <>
      <path d="M8 2.5h8" />
      <path d="M9.5 2.5v7M14.5 2.5v7" />
      <path d="M5.5 8h13" />
      <path d="M7.5 8v10.5h9V8" />
      <path d="M9.5 9.5h5" />
      <path d="M6.5 18.5h11" />
      <path d="M9 21h6" />
      <path d="M12 18.5V21" />
    </>
  ),
  // Portafiltro con el mango, dos picos y la taza
  espresso: (
    <>
      <path d="M3.5 7.5h11v1.5a4 4 0 0 1-4 4h-3a4 4 0 0 1-4-4z" />
      <path d="M14.5 8.5h6" />
      <path d="M7.5 13v2M10.5 13v2" />
      <path d="M5 17h8v1a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z" />
      <path d="M13 18h1.5a1.5 1.5 0 0 0 0-3H13" />
    </>
  ),
  // Cámara alta con su tubo, esfera baja y el soporte con la llama
  sifon: (
    <>
      <path d="M8 2.5h8" />
      <path d="M8.5 2.5v3.5a3.5 3.5 0 0 0 7 0V2.5" />
      <path d="M12 9.5v3.5" />
      <path d="M9.5 11h5" />
      <circle cx="12" cy="16.5" r="3.5" />
      <path d="M5 21.5h14" />
      <path d="M7 11v10.5" />
    </>
  ),
  // Cono sobre la base de vidrio, con el anillo de la válvula y su palanca
  switch: (
    <>
      <path d="M3.5 4h17" />
      <path d="M4.5 4 10 11.5h4L19.5 4" />
      <path d="M9 11.5h6V14H9z" />
      <path d="M15 12.75h3" />
      <path d="M8.5 14v5a2 2 0 0 0 2 2h3a2 2 0 0 0 2-2v-5" />
    </>
  ),
}

export interface MethodIconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  method: IconMethod
  size?: number
}

export function MethodIcon({ method, size = 24, className, ...rest }: MethodIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-method={method}
      className={cn('shrink-0', className)}
      {...rest}
    >
      {PATHS[method]}
    </svg>
  )
}
