-- =====================================================================
--  330 - MODO SIMPLE (para quien no lee: íconos grandes, audio y fotos)
--        + fotos/audios en tareas y recordatorios
--        + "Lo vi" (tilde verde) en recordatorios
--  Ejecutar después de 11. Idempotente.
-- =====================================================================

-- Modo simple por usuario (Sergio)
alter table public.profiles add column if not exists modo_simple boolean not null default false;
update public.profiles set modo_simple = true where username = 'sergio';

create or replace function public.admin_set_modo_simple(p_user_id uuid, p_value boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo el administrador'; end if;
  update public.profiles set modo_simple = p_value where id = p_user_id;
end $$;
revoke execute on function public.admin_set_modo_simple(uuid, boolean) from public, anon;
grant  execute on function public.admin_set_modo_simple(uuid, boolean) to authenticated;

-- Fotos y audios (rutas dentro del bucket "adjuntos")
alter table public.tareas        add column if not exists foto_path  text;
alter table public.tareas        add column if not exists audio_path text;
alter table public.recordatorios add column if not exists foto_path  text;
alter table public.recordatorios add column if not exists audio_path text;

-- Un recordatorio puede ser solo audio o solo foto (sin texto)
alter table public.recordatorios drop constraint if exists recordatorios_texto_check;
alter table public.recordatorios drop constraint if exists recordatorios_contenido_check;
alter table public.recordatorios add constraint recordatorios_contenido_check
  check (length(texto) <= 500 and (length(trim(texto)) > 0 or audio_path is not null or foto_path is not null));

-- Quién vio cada recordatorio (tilde verde)
create table if not exists public.recordatorios_vistos (
  recordatorio_id  bigint not null references public.recordatorios(id) on delete cascade,
  user_id          uuid   not null default auth.uid() references public.profiles(id) on delete cascade,
  visto_at         timestamptz not null default now(),
  primary key (recordatorio_id, user_id)
);
alter table public.recordatorios_vistos enable row level security;
revoke all on public.recordatorios_vistos from anon;
drop policy if exists rec_vistos_select on public.recordatorios_vistos;
create policy rec_vistos_select on public.recordatorios_vistos for select to authenticated using (true);
drop policy if exists rec_vistos_insert on public.recordatorios_vistos;
create policy rec_vistos_insert on public.recordatorios_vistos for insert to authenticated
  with check (user_id = auth.uid());

-- Archivos de fotos y audios (privado: solo usuarios logueados)
insert into storage.buckets (id, name, public)
values ('adjuntos', 'adjuntos', false)
on conflict (id) do nothing;

drop policy if exists adjuntos_select on storage.objects;
create policy adjuntos_select on storage.objects for select to authenticated
  using (bucket_id = 'adjuntos');
drop policy if exists adjuntos_insert on storage.objects;
create policy adjuntos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'adjuntos');
drop policy if exists adjuntos_delete on storage.objects;
create policy adjuntos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'adjuntos' and public.is_admin());

notify pgrst, 'reload schema';
