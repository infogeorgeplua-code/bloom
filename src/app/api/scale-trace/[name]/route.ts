/**
 * P-19 · trazas del spike para la báscula simulada (`?scale=fake&trace=<nombre>`).
 * Solo responde en desarrollo o en el build de pruebas (NEXT_PUBLIC_SCALE_FAKE=1). En producción: 404.
 * Se sirven desde el servidor para que las trazas (~400 KB) no entren en el JavaScript de la app
 * ni en el precache del service worker.
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NextResponse } from 'next/server'

// Mismas trazas y misma condición que `src/lib/scale/fake.ts` (ese módulo es de cliente y no se importa aquí)
const NAMES = ['v60-kasuya-46', 'aeropress-presion', 'tara', 'signo-negativo', 'frecuencia']
const enabled = () => process.env.NODE_ENV === 'development' || process.env.NEXT_PUBLIC_SCALE_FAKE === '1'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params
  if (!enabled() || !NAMES.includes(name)) {
    return new NextResponse(null, { status: 404 })
  }
  const json = await readFile(join(process.cwd(), 'tests', 'fixtures', 'scale', `${name}.json`), 'utf8')
  return new NextResponse(json, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}
