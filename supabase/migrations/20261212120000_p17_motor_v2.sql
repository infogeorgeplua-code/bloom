-- P-17 · Café primero y motor de recetas v2 (bloque A, paso 4; D-30…D-39)
-- Antes de aplicarla al Supabase real: respaldo en supabase/backups/ y OK de George (CLAUDE.md).
-- No borra datos. Todas las columnas nuevas son nullable: los clientes anteriores siguen funcionando.

-- 1 · Cafés: tuestes y procesos del motor v2, variedad aparte del texto libre (choque 4)
--     "otro" pasa a null ("No sé"), igual que la migración v4 de Dexie.
update public.coffees set process = null where process = 'otro';

alter table public.coffees drop constraint if exists coffees_process_check;
alter table public.coffees add constraint coffees_process_check
  check (process in ('lavado', 'honey', 'natural', 'anaerobico', 'cofermentado',
                     'nitrogeno', 'descascarado_humedo', 'descafeinado', 'kopi_luwak'));

alter table public.coffees drop constraint if exists coffees_roast_level_check;
alter table public.coffees add constraint coffees_roast_level_check
  check (roast_level in ('ligero', 'claro', 'medio', 'medio_oscuro', 'oscuro'));

alter table public.coffees add column if not exists variety_id text;
alter table public.coffees drop constraint if exists coffees_variety_id_check;
alter table public.coffees add constraint coffees_variety_id_check
  check (variety_id in ('geisha', 'etiope', 'sl28_sl34', 'sidra', 'pink_bourbon', 'chiroso',
                        'bourbon_typica_caturra', 'castillo', 'ombligon', 'pacamara_maragogype', 'gayo'));

-- 2 · Brews: café declarado, configuración, perfil, reglas, sello y cata por momento.
--     El Switch entra como método (P-17 §5.1).
alter table public.brew_sessions drop constraint if exists brew_sessions_method_check;
alter table public.brew_sessions add constraint brew_sessions_method_check
  check (method in ('v60', 'aeropress', 'espresso', 'sifon', 'switch'));
alter table public.recipe_versions drop constraint if exists recipe_versions_method_check;
alter table public.recipe_versions add constraint recipe_versions_method_check
  check (method in ('v60', 'aeropress', 'espresso', 'sifon', 'switch'));

alter table public.brew_sessions add column if not exists coffee_input jsonb;
alter table public.brew_sessions add column if not exists config_id text;
alter table public.brew_sessions add column if not exists profile text;
alter table public.brew_sessions add column if not exists rules jsonb;
alter table public.brew_sessions add column if not exists confidence jsonb;
alter table public.brew_sessions add column if not exists tasting jsonb;

alter table public.brew_sessions drop constraint if exists brew_sessions_config_id_check;
alter table public.brew_sessions add constraint brew_sessions_config_id_check
  check (config_id in ('v60-papel', 'v60-able', 'v60c-papel', 'switch-papel',
                       'ap-papel', 'ap-metal', 'apgo-papel', 'sifon-tela'));
alter table public.brew_sessions drop constraint if exists brew_sessions_profile_check;
alter table public.brew_sessions add constraint brew_sessions_profile_check
  check (profile in ('equilibrio_redondez', 'claridad_ligereza', 'dulzor',
                     'floral_frutal', 'cuerpo', 'intensidad'));

create index if not exists brew_sessions_config_idx on public.brew_sessions (user_id, coffee_id, config_id, profile);

-- 3 · Setup (profiles.setup, jsonb): el molino pasa a 1Zpresso K-Ultra con el cero de fábrica (D-39).
--     El cliente también lo normaliza al leer; esto deja la nube igual que el teléfono.
update public.profiles
   set setup = jsonb_set(setup, '{grinder}', '{"presetId": "k-ultra", "name": "1Zpresso K-Ultra", "offsetZero": 0}'::jsonb)
 where setup ? 'grinder'
   and coalesce(setup->'grinder'->>'presetId', '') <> 'k-ultra';
