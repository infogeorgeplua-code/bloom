/**
 * Migración SQL 4 (P-17, bloque A), contra la base local: una base en la migración 3 con cafés
 * "otro", un Setup con el molino anterior y brews de antes queda, después de aplicarla, con
 * "otro" → null, el molino K-Ultra (sin perder el resto del Setup) y acepta lo nuevo del motor v2:
 * procesos y tueste nuevos, variedad, Switch y los campos P-17 del brew. No borra datos.
 * Reinicia la base local a la migración 3; corre después de migration-p15 y antes de rls-sync.
 */
import { execSync } from 'node:child_process'
import { beforeAll, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { testUser } from './local-stack'
import { brewToRow, coffeeToRow } from '@/lib/sync/rows'
import { computeRecipe } from '@/lib/recipe-engine'
import type { BrewSessionRecord } from '@/lib/offline-db'
import type { CoffeeRecord } from '@/lib/schemas/coffee'

const run = (cmd: string) => execSync(cmd, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' })
const T = '2026-12-01T10:00:00.000Z'

let A: { id: string; sb: SupabaseClient }

const coffee = (id: string, process: string | null, variety: string | null) => ({
  id,
  name: `Café ${id}`,
  roaster: null,
  origin_country: null,
  variety,
  process,
  roast_level: 'claro',
  roast_date: null,
  altitude_m: null,
  archived: false,
  created_at: T,
  updated_at: T,
})

const OLD_SETUP = {
  grinder: { presetId: 'leburry-38', name: 'LEBURRY · 38 posiciones', minClicks: 1, maxClicks: 38, clicksPerStep: 2, base: { v60: 15, aeropress: 11, espresso: 3 } },
  brewAltitudeM: 2850,
  thermometer: true,
}

beforeAll(() => {
  // Base local en la migración 3 (P-15b/c): esquema de producción de hoy
  run('npx supabase db reset --version 20261130120000')
}, 180_000)

describe('migración 4: motor v2, variedad y K-Ultra', () => {
  it('prepara datos con el esquema de hoy', async () => {
    A = await testUser('p17')
    const c = await A.sb.from('coffees').insert([
      { ...coffee('c-otro', 'otro', 'Geisha'), user_id: A.id },
      { ...coffee('c-lavado', 'lavado', null), user_id: A.id },
    ])
    expect(c.error).toBeNull()
    const p = await A.sb.from('profiles').upsert({ user_id: A.id, setup: OLD_SETUP, haptics: true, updated_at: T })
    expect(p.error).toBeNull()
    // Antes de migrar, lo nuevo se rechaza: por eso el bloque A no se despliega sin esta migración (P-75)
    const nuevo = await A.sb.from('coffees').insert({ ...coffee('c-nuevo', 'cofermentado', null), user_id: A.id })
    expect(nuevo.error).not.toBeNull()
  })

  it('aplica la migración 4', () => {
    const out = run('npx supabase migration up')
    expect(out + '').not.toMatch(/error/i)
  }, 180_000)

  it('"otro" pasa a null y el resto no cambia', async () => {
    const { data } = await A.sb.from('coffees').select('id, process, variety, variety_id, roast_level').order('id')
    expect(data).toEqual([
      { id: 'c-lavado', process: 'lavado', variety: null, variety_id: null, roast_level: 'claro' },
      { id: 'c-otro', process: null, variety: 'Geisha', variety_id: null, roast_level: 'claro' },
    ])
  })

  it('el Setup queda con el K-Ultra y conserva altitud y termómetro', async () => {
    const { data } = await A.sb.from('profiles').select('setup').eq('user_id', A.id).single()
    expect(data?.setup).toEqual({
      grinder: { presetId: 'k-ultra', name: '1Zpresso K-Ultra', offsetZero: 0 },
      brewAltitudeM: 2850,
      thermometer: true,
    })
  })

  it('acepta un café del motor v2 tal como lo sube el teléfono', async () => {
    const c: CoffeeRecord = {
      id: 'c-wallacea', name: 'Wallacea', roaster: null, originCountry: 'Indonesia', variety: 'Gayo', varietyId: 'gayo',
      process: 'kopi_luwak', roastLevel: 'ligero', roastDateISO: null, altitudeM: 1400, createdAtEpochMs: 0, archived: false,
    }
    const r = await A.sb.from('coffees').insert({ ...coffeeToRow(c, Date.parse(T)), user_id: A.id })
    expect(r.error).toBeNull()
    const bad = await A.sb.from('coffees').insert({ ...coffee('c-bad', 'otro', null), user_id: A.id })
    expect(bad.error).not.toBeNull()
  })

  it('acepta un brew P-17 (Switch, configuración, perfil, reglas, sello y cata) y rechaza ids desconocidos', async () => {
    const input = { source: 'sin_registrar', roast: 'medio', process: 'natural', variety: null, altitudeM: null, daysSinceRoast: 12, tags: [] } as const
    const out = computeRecipe({ ...input, tags: [] }, { brewer: 'switch', filter: 'papel' }, 'dulzor')
    const b: BrewSessionRecord = {
      id: 'b-p17', versionId: 'motor:switch', method: 'switch' as BrewSessionRecord['method'], coffeeId: null, bagId: null,
      startedAtEpochMs: Date.parse(T), finishedAtEpochMs: Date.parse(T) + 180_000, gramsUsed: out.doseG, durationS: 180,
      outcome: 'completed', rating: 4, symptoms: [], notes: null, syncState: 'local', waterBlendId: null,
      coffeeInput: { ...input, tags: [] }, configId: out.configId, profile: 'dulzor', rules: out.rules, confidence: out.confidence,
      tasting: { caliente: { symptoms: [], tempC: 66, tempEstimated: true } },
    }
    // La versión del brew (FK) también es Switch
    const v = await A.sb.from('recipe_versions').insert({
      id: 'motor:switch', recipe_id: 'motor:switch', number: 1, parent_version_id: null, status: 'active', method: 'switch',
      objective: null, coffee_id: null, source: 'engine', seed_version: null, name: 'Switch · Dulzor', params: { doseG: out.doseG },
      traceability: { kind: 'regla_tecnica' }, engine_version: null, adjust_meta: null, locked_at: null, origin: 'motor',
      created_at: T, updated_at: T, user_id: A.id,
    })
    expect(v.error).toBeNull()
    const row = brewToRow(b, Date.parse(T))
    const r = await A.sb.from('brew_sessions').insert({ ...row, user_id: A.id })
    expect(r.error).toBeNull()
    const { data } = await A.sb.from('brew_sessions').select('method, config_id, profile, confidence').eq('id', 'b-p17').single()
    expect(data).toEqual({ method: 'switch', config_id: 'switch-papel', profile: 'dulzor', confidence: out.confidence })

    const badConfig = await A.sb.from('brew_sessions').insert({ ...row, id: 'b-bad', config_id: 'leburry', user_id: A.id })
    expect(badConfig.error).not.toBeNull()
  })
})
