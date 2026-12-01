/**
 * Migración SQL 2 (spec P-15, choques E y G), contra la base local:
 * una base con brews sincronizados ANTES de la migración (ids del seed v1) queda, después de
 * aplicarla, con los ids del seed v2 y sin filas huérfanas: cada brew apunta a una versión que existe.
 * Este test reinicia la base local a la migración 1; corre antes que rls-sync (orden alfabético).
 */
import { execSync } from 'node:child_process'
import { beforeAll, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { testUser } from './local-stack'

const run = (cmd: string) => execSync(cmd, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' })
const T = new Date().toISOString()

let A: { id: string; sb: SupabaseClient }

const legacyVersion = (id: string, recipeId: string, parent: string | null, source: 'seed' | 'engine', coffeeId: string | null) => ({
  id,
  recipe_id: recipeId,
  number: parent ? 2 : 1,
  parent_version_id: parent,
  status: 'active',
  method: 'v60',
  objective: null,
  coffee_id: coffeeId,
  source,
  seed_version: source === 'seed' ? '2' : null,
  name: 'V60 · receta base',
  params: { doseG: 15, waterG: 240 },
  traceability: { kind: 'regla_tecnica' },
  engine_version: null,
  adjust_meta: null,
  locked_at: null,
  created_at: T,
  updated_at: T,
})

const brew = (id: string, versionId: string) => ({
  id,
  version_id: versionId,
  method: 'v60',
  coffee_id: null,
  bag_id: null,
  started_at: T,
  finished_at: T,
  grams_used: 15,
  duration_s: 170,
  outcome: 'completed',
  rating: 3,
  symptoms: [],
  notes: null,
  updated_at: T,
})

beforeAll(() => {
  // Base local en la migración 1 (fase 5): todavía con los ids del seed v1
  run('npx supabase db reset --version 20261106055358')
}, 180_000)

describe('migración 2: ids del seed v1 → v2 sin huérfanos', () => {
  it('prepara datos con los ids viejos (esquema de la fase 5)', async () => {
    A = await testUser('mig')
    const v = await A.sb.from('recipe_versions').insert([
      { ...legacyVersion('v60-base-v1', 'v60-base', null, 'seed', null), user_id: A.id },
      { ...legacyVersion('ajustada-2', 'v60-base', 'v60-base-v1', 'engine', null), user_id: A.id },
      { ...legacyVersion('aeropress-base-v1', 'aeropress-base', null, 'seed', null), method: 'aeropress', user_id: A.id },
    ])
    expect(v.error).toBeNull()
    const b = await A.sb.from('brew_sessions').insert([
      { ...brew('s-viejo', 'v60-base-v1'), user_id: A.id },
      { ...brew('s-ajustado', 'ajustada-2'), user_id: A.id },
      { ...brew('s-aero', 'aeropress-base-v1'), method: 'aeropress', user_id: A.id },
    ])
    expect(b.error).toBeNull()
  })

  it('aplica la migración 2', () => {
    const out = run('npx supabase migration up')
    expect(out + '').not.toMatch(/error/i)
  }, 180_000)

  it('las versiones tienen los ids nuevos, su origen y ninguna fila vieja', async () => {
    const { data } = await A.sb.from('recipe_versions').select('id, recipe_id, parent_version_id, origin, retired').order('id')
    expect(data).toEqual([
      { id: 'ajustada-2', recipe_id: 'base-v60', parent_version_id: 'base-v60@1', origin: 'motor', retired: false },
      { id: 'base-aeropress@1', recipe_id: 'base-aeropress', parent_version_id: null, origin: 'sistema', retired: false },
      { id: 'base-v60@1', recipe_id: 'base-v60', parent_version_id: null, origin: 'sistema', retired: false },
    ])
  })

  it('cada brew sincronizado antes de la migración apunta a una versión que existe', async () => {
    const { data: brews } = await A.sb.from('brew_sessions').select('id, version_id').order('id')
    expect(brews).toEqual([
      { id: 's-aero', version_id: 'base-aeropress@1' },
      { id: 's-ajustado', version_id: 'ajustada-2' },
      { id: 's-viejo', version_id: 'base-v60@1' },
    ])
    const { data: versions } = await A.sb.from('recipe_versions').select('id')
    const ids = new Set((versions ?? []).map((v) => v.id))
    for (const b of brews ?? []) expect(ids.has(b.version_id)).toBe(true)
  })

  it('el sifón ya se acepta', async () => {
    const r = await A.sb.from('recipe_versions').insert({
      ...legacyVersion('sifon-bluebottle@1', 'sifon-bluebottle', null, 'seed', null),
      method: 'sifon',
      origin: 'referente',
      user_id: A.id,
    })
    expect(r.error).toBeNull()
  })
})
