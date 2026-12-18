-- =====================================================================
--  330 - Presupuestos: alojamiento de vidrio por perfil
--  Para cada perfil "base" de una tipología (el de vidrio simple) se listan sus variantes
--  con el espacio para el vidrio (mm). La calculadora usa la variante más chica donde
--  el vidrio entra dejando 2 mm para sellar.
--  Medidas de los dibujos del catálogo A30 New (perfiles y "uso de contravidrios").
-- =====================================================================
create table if not exists public.presup_alojamientos (
  id          bigint generated always as identity primary key,
  catalogo_id bigint not null references public.catalogos(id) on delete cascade,
  base        text not null,           -- perfil que figura en la tipología
  perfil      text not null,           -- perfil que se usa según el vidrio
  alojamiento numeric(5,1) not null check (alojamiento > 0),   -- espacio para el vidrio (mm)
  notas       text not null default '',
  unique (catalogo_id, base, perfil)
);
alter table public.presup_alojamientos enable row level security;
drop policy if exists "presup_alojamientos comercial" on public.presup_alojamientos;
create policy "presup_alojamientos comercial" on public.presup_alojamientos
  for all to authenticated using (public.is_comercial()) with check (public.is_comercial());
revoke all on public.presup_alojamientos from anon;

insert into public.presup_alojamientos (catalogo_id, base, perfil, alojamiento, notas)
select c.id, v.base, v.perfil, v.aloj, v.notas
  from public.catalogos c,
  (values
    ('6034','6034',12,'Parante lateral vidrio simple'), ('6034','8006',18,'Parante lateral vidrio 16 mm'), ('6034','6071',28,'Parante lateral DVH'),
    ('6035','6035',12,'Parante central vidrio simple'), ('6035','8005',18,'Parante central vidrio 16 mm'), ('6035','6072',28,'Parante central DVH'),
    ('6061','6061',12,'Zócalo y cabezal vidrio simple'), ('6061','8003',18,'Zócalo y cabezal vidrio 16 mm'), ('6061','6073',28,'Zócalo y cabezal DVH'),
    ('6062','6062',12,'Zócalo alto vidrio simple'), ('6062','8002',18,'Zócalo alto vidrio 16 mm'), ('6062','6074',28,'Zócalo alto DVH'),
    ('5996','5996',12,'Travesaño vidrio simple'), ('5996','5997',28,'Travesaño DVH (no hay de 16 mm)'),
    ('6083','6083',12,'Parante tercer hoja vidrio simple'), ('6083','6082',28,'Parante tercer hoja DVH (no hay de 16 mm)'),
    ('6045','6045',11,'Contravidrio recto vidrio simple'), ('6045','8007',18,'Contravidrio vidrio 16 mm'), ('6045','6046',29,'Contravidrio recto DVH'),
    ('6047','6047',11,'Contravidrio curvo vidrio simple'), ('6047','8007',18,'Contravidrio vidrio 16 mm (es recto: no hay curvo de 16 mm)'), ('6047','6048',29,'Contravidrio curvo DVH')
  ) as v(base, perfil, aloj, notas)
 where c.nombre = 'Línea A30 New'
on conflict (catalogo_id, base, perfil) do nothing;

notify pgrst, 'reload schema';

select base, perfil, alojamiento, notas from public.presup_alojamientos order by base, alojamiento;
