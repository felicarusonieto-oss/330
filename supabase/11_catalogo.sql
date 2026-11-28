-- =====================================================================
--  330 - CATÁLOGO de perfiles (dentro de Oficina, solo felipe y andrea)
--  codigo resaltado + usos (marco, hoja, corrediza, de abrir, puerta,
--  ventana, paño fijo, ...). Ejecutar después de 10. Idempotente.
-- =====================================================================
create table if not exists public.catalogo (
  id           bigint generated always as identity primary key,
  codigo       text not null unique check (length(trim(codigo)) > 0),
  usos         text[] not null default '{}',
  linea        text not null default '',
  proveedor    text not null default '',
  descripcion  text not null default '',
  peso_kg_m    numeric(10,3),
  notas        text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

drop trigger if exists catalogo_touch on public.catalogo;
create trigger catalogo_touch before update on public.catalogo
  for each row execute function public.stock_touch();

alter table public.catalogo enable row level security;
revoke all on public.catalogo from anon;
drop policy if exists catalogo_oficina on public.catalogo;
create policy catalogo_oficina on public.catalogo for all to authenticated
  using (public.is_oficina()) with check (public.is_oficina());

notify pgrst, 'reload schema';
