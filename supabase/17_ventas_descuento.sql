-- =====================================================================
--  330 - Ventas: descuento otorgado (lo que se cobró de menos)
--  Saldo del cliente = total − descuento − cobrado.
--  Utilidad = total − descuento − compras asociadas.
--  Ejecutar en Supabase > SQL Editor después de 16. Idempotente.
-- =====================================================================
alter table public.ventas add column if not exists descuento numeric(14,2) not null default 0;

create or replace view public.ventas_resumen with (security_invoker = true) as
select v.id, v.fecha, v.cliente, v.descripcion, v.precio_final, v.created_at,
       coalesce(c.total, 0)::numeric(14,2)                                  as compra_total,
       (v.precio_final - v.descuento - coalesce(c.total, 0))::numeric(14,2) as utilidad,
       coalesce(c.cantidad, 0)::int                                         as compras_cant,
       v.vendedor, v.pagos, v.descuento
  from public.ventas v
  left join (select venta_id, sum(monto) as total, count(*) as cantidad
               from public.compras where venta_id is not null
              group by venta_id) c on c.venta_id = v.id;
revoke all on public.ventas_resumen from anon;

create or replace function public.guardar_venta(p jsonb)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint := nullif(p->>'id', '')::bigint;
  ids  bigint[] := coalesce(array(select (x)::bigint from jsonb_array_elements_text(coalesce(p->'compra_ids', '[]'::jsonb)) x), '{}');
  v_desc numeric := greatest(coalesce(nullif(p->>'descuento', '')::numeric, 0), 0);
begin
  if not public.is_comercial() then raise exception 'No tenés acceso a Ventas'; end if;
  if jsonb_typeof(coalesce(p->'pagos', '[]'::jsonb)) <> 'array' then raise exception 'Pagos inválidos'; end if;

  if v_id is null then
    insert into public.ventas (fecha, cliente, descripcion, precio_final, vendedor, pagos, descuento)
    values (coalesce(nullif(p->>'fecha', '')::date, current_date),
            coalesce(trim(p->>'cliente'), ''), coalesce(trim(p->>'descripcion'), ''),
            coalesce(nullif(p->>'precio_final', '')::numeric, 0),
            coalesce(p->>'vendedor', ''), coalesce(p->'pagos', '[]'::jsonb), v_desc)
    returning id into v_id;
  else
    update public.ventas
       set fecha        = coalesce(nullif(p->>'fecha', '')::date, fecha),
           cliente      = coalesce(trim(p->>'cliente'), ''),
           descripcion  = coalesce(trim(p->>'descripcion'), ''),
           precio_final = coalesce(nullif(p->>'precio_final', '')::numeric, 0),
           vendedor     = coalesce(p->>'vendedor', ''),
           pagos        = coalesce(p->'pagos', '[]'::jsonb),
           descuento    = v_desc
     where id = v_id;
    if not found then raise exception 'La venta no existe'; end if;
  end if;

  update public.compras set venta_id = v_id where id = any(ids);
  update public.compras set venta_id = null where venta_id = v_id and not (id = any(ids));
  return v_id;
end $$;
revoke execute on function public.guardar_venta(jsonb) from public, anon;
grant  execute on function public.guardar_venta(jsonb) to authenticated;

notify pgrst, 'reload schema';
