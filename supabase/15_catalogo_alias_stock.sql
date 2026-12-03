-- =====================================================================
--  330 - Catálogo: "cómo figura en el stock" (alias) para cruzar códigos
--  con renglones del stock anotados por medida (25x25, t50x25, u15x40,
--  redondo 45…). Ejecutar después de 14. Idempotente.
-- =====================================================================
alter table public.catalogo add column if not exists alias text[] not null default '{}';
create index if not exists catalogo_alias_idx on public.catalogo using gin (alias);

notify pgrst, 'reload schema';
