-- P-15b · Servicio en 3 tiempos (spec P-15 §7, D-23)
-- brew_sessions.serving: lo servido en cada tiempo { beverageG, beverageMeasured, times[] }.
-- Columna nueva y nullable: los clientes anteriores no la envían y siguen funcionando.
alter table public.brew_sessions add column if not exists serving jsonb;
