/**
 * Migración SQL 5 (P-18, P-95), contra la base local: una base en la migración 4 rechaza la evaluación;
 * después de aplicarla, el brew sube con `review` y `legacy_symptoms` y vuelve igual al bajar (pull).
 * Los brews de antes siguen subiendo sin esos campos. No borra datos.
 * Reinicia la base local a la migración 4; corre después de migration-p17 y antes de rls-sync.
 */
import { execSync } from 'node:child_process'
import { beforeAll, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { testUser } from './local-stack'
import { brewFromRow, brewToRow } from '@/lib/sync/rows'
import { BrewSessionRow } from '@/lib/sync/schema'
import type { BrewSessionRecord } from '@/lib/offline-db'
import type { BrewReview } from '@/lib/schemas/brew-review'

const run = (cmd: string) => execSync(cmd, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' })
const T = '2026-12-14T10:00:00.000Z'

let A: { id: string; sb: SupabaseClient }

const REVIEW: BrewReview = {
  modelVersion: 'P-18.1',
  captureMoment: 'al_enfriarse',
  profile: 'dulzor',
  roast: 'medio',
  process: 'lavado',
  attrs: { aroma: 3, sabor: 3, dulzor: 4, acidez: 2, cuerpo: 5, claridad: 2, retrogusto: 3, amargor: 'no_percibo' },
  flavorFamilies: ['dulce'],
  quality: { sabor: 5, acidez: 4, boca: 5 },
  defect: 'papa',
  stage: 'completa',
  startedAt: Date.parse(T),
  completedAt: Date.parse(T) + 90_000,
  durationMs: 90_000,
  snapshot: { status: 'conseguido', pct: 90, pctShown: 90, coverage: 1, inRange: 5, answered: 7, quality: 4.7 },
}

const brew = (id: string, extra: Partial<BrewSessionRecord> = {}): BrewSessionRecord => ({
  id,
  versionId: 'v60-base@2',
  method: 'v60',
  coffeeId: null,
  bagId: null,
  startedAtEpochMs: Date.parse(T),
  finishedAtEpochMs: Date.parse(T) + 180_000,
  gramsUsed: 15,
  durationS: 180,
  outcome: 'completed',
  rating: 3,
  symptoms: ['subextraido'],
  notes: null,
  syncState: 'local',
  waterBlendId: null,
  tasting: { al_enfriarse: { symptoms: ['acido_punzante'], tempC: null, tempEstimated: true } },
  ...extra,
})

beforeAll(() => {
  // Base local en la migración 4 (P-17): esquema de producción antes de P-18
  run('npx supabase db reset --version 20261212120000')
}, 180_000)

describe('migración 5: evaluación (review) y chips viejos', () => {
  it('prepara la versión de receta del brew; sin la migración, la evaluación se rechaza', async () => {
    A = await testUser('p18')
    const v = await A.sb.from('recipe_versions').insert({
      id: 'v60-base@2', recipe_id: 'v60-base', number: 2, parent_version_id: null, status: 'active', method: 'v60',
      objective: null, coffee_id: null, source: 'engine', seed_version: null, name: 'V60', params: { doseG: 15 },
      traceability: { kind: 'regla_tecnica' }, engine_version: null, adjust_meta: null, locked_at: null, origin: 'motor',
      created_at: T, updated_at: T, user_id: A.id,
    })
    expect(v.error).toBeNull()
    const r = await A.sb.from('brew_sessions').insert({ ...brewToRow(brew('b-antes', { review: REVIEW }), Date.parse(T)), user_id: A.id })
    expect(r.error).not.toBeNull()
    // Un brew sin evaluación nueva sube igual (los teléfonos que aún no actualizan)
    const ok = await A.sb.from('brew_sessions').insert({ ...brewToRow(brew('b-viejo'), Date.parse(T)), user_id: A.id })
    expect(ok.error).toBeNull()
  })

  it('aplica la migración 5', () => {
    const out = run('npx supabase migration up')
    expect(out + '').not.toMatch(/error/i)
  }, 180_000)

  it('el brew de antes sigue igual, sin evaluación', async () => {
    const { data } = await A.sb.from('brew_sessions').select('id, review, legacy_symptoms').eq('id', 'b-viejo').single()
    expect(data).toEqual({ id: 'b-viejo', review: null, legacy_symptoms: null })
  })

  it('sube la evaluación y los chips viejos, y vuelven iguales al bajar', async () => {
    const b = brew('b-p18', { review: REVIEW, legacySymptoms: ['Vacío', 'Falta dulzor'] })
    const r = await A.sb.from('brew_sessions').insert({ ...brewToRow(b, Date.parse(T)), user_id: A.id })
    expect(r.error).toBeNull()
    const { data } = await A.sb.from('brew_sessions').select('*').eq('id', 'b-p18').single()
    const back = brewFromRow(BrewSessionRow.parse(data))
    expect(back.review).toEqual(REVIEW)
    expect(back.legacySymptoms).toEqual(['Vacío', 'Falta dulzor'])
    expect(back.tasting).toEqual(b.tasting)
  })

  it('rechaza una evaluación que no es un objeto', async () => {
    const bad = await A.sb.from('brew_sessions').insert({ ...brewToRow(brew('b-bad'), Date.parse(T)), review: [1, 2], user_id: A.id })
    expect(bad.error).not.toBeNull()
  })
})
