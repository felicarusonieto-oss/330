-- =====================================================================
--  330 - Presupuestos: tipologías de cada línea (catálogo) y sus perfiles
--  Cada tipología (ej. "Ventana corrediza 2 hojas") tiene su lista de perfiles
--  con cantidad, fórmula de corte (A = ancho, H = alto, en mm) y el perfil
--  alternativo para DVH. Solo Felipe y Andrea (acceso comercial).
--  Ejecutar en Supabase > SQL Editor después de 17. Idempotente.
-- =====================================================================
create table if not exists public.presup_tipologias (
  id          bigint generated always as identity primary key,
  catalogo_id bigint not null references public.catalogos(id) on delete cascade,
  codigo      text not null,
  nombre      text not null,
  grupo       text not null check (grupo in ('corrediza','abrir','desplazable','puerta','vaiven','pano_fijo')),
  hojas       int  not null default 1,
  notas       text not null default '',
  orden       int  not null default 0,
  created_at  timestamptz not null default now(),
  unique (catalogo_id, codigo)
);

create table if not exists public.presup_tipologia_perfiles (
  id           bigint generated always as identity primary key,
  tipologia_id bigint not null references public.presup_tipologias(id) on delete cascade,
  orden        int  not null default 0,
  cantidad     int  not null check (cantidad > 0),
  perfil       text not null,            -- vidrio simple
  perfil_dvh   text,                     -- si cambia para DVH
  descripcion  text not null default '',
  formula      text not null default '', -- ej. (A/2)-14 · H-86 · * = se replantea
  corte        text not null default '', -- ej. 45-45
  tipo         text not null default 'normal'
               check (tipo in ('normal','premarco','mosquitero','opcional','contravidrio')),
  notas        text not null default ''
);
create index if not exists presup_tp_tipologia on public.presup_tipologia_perfiles (tipologia_id, orden);

alter table public.presup_tipologias enable row level security;
alter table public.presup_tipologia_perfiles enable row level security;

drop policy if exists presup_tipologias_comercial on public.presup_tipologias;
create policy presup_tipologias_comercial on public.presup_tipologias for all to authenticated
  using (public.is_comercial()) with check (public.is_comercial());
drop policy if exists presup_tp_comercial on public.presup_tipologia_perfiles;
create policy presup_tp_comercial on public.presup_tipologia_perfiles for all to authenticated
  using (public.is_comercial()) with check (public.is_comercial());

revoke all on public.presup_tipologias, public.presup_tipologia_perfiles from anon;

notify pgrst, 'reload schema';
