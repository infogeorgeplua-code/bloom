-- P-18 · Evaluar receta (Brew Review), P-95.
-- Antes de aplicarla al Supabase real: respaldo en supabase/backups/ y OK de George (CLAUDE.md).
-- No borra datos. Columnas nullable: los clientes anteriores siguen funcionando.

-- La evaluación (perfil, calidad, defecto, etapa, resultado) y los chips de la evaluación de la fase 4
-- que no tienen equivalente en el vocabulario nuevo (quedan como texto, sin inventar equivalencias).
alter table public.brew_sessions add column if not exists review jsonb;
alter table public.brew_sessions add column if not exists legacy_symptoms text[];

alter table public.brew_sessions drop constraint if exists brew_sessions_review_check;
alter table public.brew_sessions add constraint brew_sessions_review_check
  check (review is null or jsonb_typeof(review) = 'object');
