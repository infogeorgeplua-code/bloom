-- Bloom · migración 2 · spec P-15 (29 nov 2026): sifón, origen de receta, mezcla de agua y los ids
-- del seed v2 (choques E y G, aprobados por George el 29 nov).
--
-- 1. method acepta 'sifon' (D-21).
-- 2. recipe_versions: origin, author, retired, serving (spec P-15 §7). brew_sessions: water_blend_id.
-- 3. Ids del seed v1 → seed v2, en la misma transacción y sin filas huérfanas:
--      v60-base-v1 → base-v60@1 · aeropress-base-v1 → base-aeropress@1 · espresso-base-v1 → base-espresso@1
--      recipe_id   v60-base → base-v60 · aeropress-base → base-aeropress · espresso-base → base-espresso
--    Se crea la fila nueva copiando la vieja, se repuntan versiones hijas y brews, y se borra la vieja.
--    Si el usuario ya tenía la fila nueva, se conserva la que tenga el updated_at más reciente.

-- ── 1 · Sifón ────────────────────────────────────────────────────────────────
alter table public.recipe_versions drop constraint if exists recipe_versions_method_check;
alter table public.recipe_versions add constraint recipe_versions_method_check
  check (method in ('v60', 'aeropress', 'espresso', 'sifon'));
alter table public.brew_sessions drop constraint if exists brew_sessions_method_check;
alter table public.brew_sessions add constraint brew_sessions_method_check
  check (method in ('v60', 'aeropress', 'espresso', 'sifon'));

-- ── 2 · Columnas nuevas ──────────────────────────────────────────────────────
alter table public.recipe_versions
  add column if not exists origin text,
  add column if not exists author jsonb,
  add column if not exists retired boolean not null default false,
  add column if not exists serving jsonb;

update public.recipe_versions
set origin = case source when 'seed' then 'sistema' when 'engine' then 'motor' else 'experimento' end
where origin is null;

alter table public.recipe_versions alter column origin set not null;
alter table public.recipe_versions add constraint recipe_versions_origin_check
  check (origin in ('autor', 'campeon', 'referente', 'sistema', 'encontrada', 'experimento', 'motor'));

alter table public.brew_sessions add column if not exists water_blend_id text;

-- ── 3 · Ids del seed v1 → v2 ────────────────────────────────────────────────
create temporary table seed_id_map (old_id text primary key, new_id text not null) on commit drop;
insert into seed_id_map values
  ('v60-base-v1', 'base-v60@1'),
  ('aeropress-base-v1', 'base-aeropress@1'),
  ('espresso-base-v1', 'base-espresso@1');

create temporary table recipe_id_map (old_id text primary key, new_id text not null) on commit drop;
insert into recipe_id_map values
  ('v60-base', 'base-v60'),
  ('aeropress-base', 'base-aeropress'),
  ('espresso-base', 'base-espresso');

-- 3a · Copia de la versión vieja con el id nuevo (gana la más reciente si ya existía)
insert into public.recipe_versions (
  user_id, id, recipe_id, number, parent_version_id, status, method, objective, coffee_id, source,
  seed_version, name, params, traceability, engine_version, adjust_meta, locked_at, created_at, updated_at,
  origin, author, retired, serving
)
select
  v.user_id, m.new_id, coalesce(r.new_id, v.recipe_id), v.number, v.parent_version_id, v.status, v.method,
  v.objective, v.coffee_id, v.source, v.seed_version, v.name, v.params, v.traceability, v.engine_version,
  v.adjust_meta, v.locked_at, v.created_at, v.updated_at, v.origin, v.author, v.retired, v.serving
from public.recipe_versions v
join seed_id_map m on m.old_id = v.id
left join recipe_id_map r on r.old_id = v.recipe_id
on conflict (user_id, id) do update set
  status = excluded.status,
  locked_at = excluded.locked_at,
  updated_at = excluded.updated_at
where public.recipe_versions.updated_at < excluded.updated_at;

-- 3b · Versiones derivadas: recipe_id y parent_version_id nuevos
update public.recipe_versions v set recipe_id = r.new_id from recipe_id_map r where v.recipe_id = r.old_id;
update public.recipe_versions v set parent_version_id = m.new_id from seed_id_map m where v.parent_version_id = m.old_id;

-- 3c · Brews: apuntan a la versión nueva (la FK compuesta la exige existente: 3a ya la creó)
update public.brew_sessions s set version_id = m.new_id from seed_id_map m where s.version_id = m.old_id;

-- 3d · Ya nadie referencia las filas viejas: se borran (si algo quedara colgando, la FK lo impide)
delete from public.recipe_versions v using seed_id_map m where v.id = m.old_id;
