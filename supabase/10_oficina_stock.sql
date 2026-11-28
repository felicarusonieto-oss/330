-- =====================================================================
--  330 - OFICINA (antes "Tareas Oficina"): solo usuarios con acceso a
--  Oficina (felipe y andrea). Adentro: Tareas + Stock de perfiles.
--  Ejecutar después de 09. Idempotente.
-- =====================================================================
alter table public.profiles add column if not exists acceso_oficina boolean not null default false;
update public.profiles set acceso_oficina = true where username in ('felipe', 'andrea');

create or replace function public.is_oficina()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and active and acceso_oficina);
$$;
revoke execute on function public.is_oficina() from public, anon;
grant  execute on function public.is_oficina() to authenticated;

-- Lista de usuarios (para asignar tareas): ahora indica quién tiene acceso a Oficina
drop function if exists public.list_users_basic();
create function public.list_users_basic()
returns table (id uuid, username text, full_name text, acceso_oficina boolean)
language sql stable security definer set search_path = public as $$
  select id, username, full_name, acceso_oficina from public.profiles
   where active order by coalesce(nullif(full_name, ''), username);
$$;
revoke execute on function public.list_users_basic() from public, anon;
grant  execute on function public.list_users_basic() to authenticated;

-- Tareas de Oficina: solo quien tiene acceso a Oficina
drop policy if exists tareas_select on public.tareas;
create policy tareas_select on public.tareas for select to authenticated
  using ((area <> 'oficina' or public.is_oficina())
         and (public.is_admin() or asignado_a = auth.uid() or creado_por = auth.uid()));

drop policy if exists tareas_insert on public.tareas;
create policy tareas_insert on public.tareas for insert to authenticated
  with check (creado_por = auth.uid() and (area <> 'oficina' or public.is_oficina()));

drop policy if exists tareas_update on public.tareas;
create policy tareas_update on public.tareas for update to authenticated
  using ((area <> 'oficina' or public.is_oficina())
         and (public.is_admin() or asignado_a = auth.uid() or creado_por = auth.uid()))
  with check (area <> 'oficina' or public.is_oficina());

drop policy if exists tareas_delete on public.tareas;
create policy tareas_delete on public.tareas for delete to authenticated
  using ((area <> 'oficina' or public.is_oficina())
         and (public.is_admin() or creado_por = auth.uid()));

-- ---------------------------------------------------------------------
-- STOCK de perfiles (dentro de Oficina)
-- color = color de referencia de la planilla (ej. "#974706")
-- ---------------------------------------------------------------------
create table if not exists public.stock (
  id              bigint generated always as identity primary key,
  perfil          text not null default '',
  medida          text not null default '',
  cantidad        numeric(12,2) not null default 1,
  detalle         text not null default '',
  proveedor       text not null default '',
  acabado         text not null default '',
  dato            text not null default '',
  obra            text not null default '',
  fecha_planilla  text not null default '',
  fecha_control   text not null default '',
  color           text not null default '',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists stock_perfil_idx on public.stock(perfil);

create or replace function public.stock_touch()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists stock_touch on public.stock;
create trigger stock_touch before update on public.stock
  for each row execute function public.stock_touch();

alter table public.stock enable row level security;
revoke all on public.stock from anon;
drop policy if exists stock_oficina on public.stock;
create policy stock_oficina on public.stock for all to authenticated
  using (public.is_oficina()) with check (public.is_oficina());

-- ADMIN: dar o quitar el acceso a Oficina
create or replace function public.admin_set_oficina(p_user_id uuid, p_value boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo el administrador'; end if;
  if p_user_id = auth.uid() and not p_value then
    raise exception 'No podés quitarte a vos mismo el acceso a Oficina';
  end if;
  update public.profiles set acceso_oficina = p_value where id = p_user_id;
end $$;
revoke execute on function public.admin_set_oficina(uuid, boolean) from public, anon;
grant  execute on function public.admin_set_oficina(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
