/**
 * P-19 bloque A · trazas de la báscula (formato `bloom-scale-trace/1`, el que graba el spike).
 * `packets` es `[ms desde el inicio, hex]`; cada paquete se lee con `parsePacket()` de la lógica copiada.
 * Las usan las pruebas (tests/fixtures/scale/) y, en el bloque B, la báscula simulada (`?scale=fake`).
 */
import { z } from 'zod'
import { WEIGHT_IGNORED_STEP_TYPES, fromHex, parsePacket, pourStatus, type PourStatus, type PourTarget, type Sample, type TargetOpts } from './bookoo'

export const TRACE_FORMAT = 'bloom-scale-trace/1'

const entry = z.tuple([z.number().nonnegative(), z.string()])

export const scaleTraceSchema = z.object({
  format: z.literal(TRACE_FORMAT),
  name: z.string(),
  device: z.string().nullable().optional(),
  startedAt: z.string().optional(),
  packets: z.array(entry),
  commands: z.array(entry).optional(),
  cmdNotifications: z.array(z.unknown()).optional(),
  note: z.string().optional(),
})

export type ScaleTrace = z.infer<typeof scaleTraceSchema>

/** Valida el JSON de una traza. Lanza si no es `bloom-scale-trace/1`: nunca se adivina un formato. */
export function readTrace(json: unknown): ScaleTrace {
  return scaleTraceSchema.parse(json)
}

export interface TraceSamples {
  /** Una muestra por paquete de peso válido; `tMs` es la llegada al teléfono, no el timer de la báscula (D-52). */
  samples: Sample[]
  /** Paquetes descartados (longitud, cabecera o checksum) o que no eran de peso. */
  rejected: number
  /** Paquetes de peso cuyo byte de signo no estaba en `SIGN_MAP` (P-110). */
  unknownSign: number
}

export function traceSamples(trace: ScaleTrace): TraceSamples {
  const samples: Sample[] = []
  let rejected = 0
  let unknownSign = 0
  for (const [tMs, hex] of trace.packets) {
    const r = parsePacket(fromHex(hex))
    if (!r.ok || r.packet.kind !== 'weight') {
      rejected++
      continue
    }
    if (!r.packet.signKnown) unknownSign++
    samples.push({ tMs, g: r.packet.grams, flow: r.packet.flowGps })
  }
  return { samples, rejected, unknownSign }
}

/**
 * Estado del vertido para un paso de Brew Mode. En `press` y `stir` el peso no significa agua
 * (la mano empuja o remueve: en el spike la presión de AeroPress marcó 4 kg), así que no hay estado.
 */
export function stepPourStatus(stepType: string, weightG: number, flowGps: number, target: PourTarget, opts: TargetOpts): PourStatus | null {
  if ((WEIGHT_IGNORED_STEP_TYPES as readonly string[]).includes(stepType)) return null
  return pourStatus(weightG, flowGps, target, opts)
}
