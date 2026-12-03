-- =====================================================================
--  330 - Catálogo en CARPETAS (una por catálogo/línea, con nombre).
--  El catálogo ya cargado queda en la carpeta "Línea Módena".
--  Ejecutar después de 13. Idempotente.
-- =====================================================================
create table if not exists public.catalogos (
  id           bigint generated always as identity primary key,
  nombre       text not null unique check (length(trim(nombre)) > 0),
  descripcion  text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
drop trigger if exists catalogos_touch on public.catalogos;
create trigger catalogos_touch before update on public.catalogos
  for each row execute function public.stock_touch();

alter table public.catalogos enable row level security;
revoke all on public.catalogos from anon;
drop policy if exists catalogos_oficina on public.catalogos;
create policy catalogos_oficina on public.catalogos for all to authenticated
  using (public.is_oficina()) with check (public.is_oficina());

-- Cada código pertenece a una carpeta (no se puede borrar una carpeta con códigos adentro)
alter table public.catalogo add column if not exists catalogo_id bigint references public.catalogos(id) on delete restrict;

insert into public.catalogos (nombre) values ('Línea Módena') on conflict (nombre) do nothing;
update public.catalogo
   set catalogo_id = (select id from public.catalogos where nombre = 'Línea Módena')
 where catalogo_id is null;

-- El mismo código puede repetirse en catálogos distintos, pero no dentro del mismo
alter table public.catalogo drop constraint if exists catalogo_codigo_key;
create unique index if not exists catalogo_carpeta_codigo_uq on public.catalogo(catalogo_id, codigo);

notify pgrst, 'reload schema';
