-- =====================================================================
--  330 - Compras: retenciones / percepciones (monto manual)
--  Total ("monto") = sin IVA + IVA 10,5 + IVA 21 + retenciones.
--  Ejecutar en Supabase > SQL Editor después de 15. Idempotente.
-- =====================================================================
alter table public.compras add column if not exists retenciones numeric(14,2) not null default 0;

-- Siempre cuadra: sin IVA + IVA 10,5 + IVA 21 + retenciones = total.
-- (Si el total se cambia desde Ventas, se ajusta el monto sin IVA.)
create or replace function public.compras_cuadrar()
returns trigger language plpgsql as $$
begin
  if new.neto is null
     or round(new.neto + new.iva_105 + new.iva_21 + new.retenciones, 2) <> round(new.monto, 2) then
    new.neto := new.monto - new.iva_105 - new.iva_21 - new.retenciones;
  end if;
  return new;
end $$;

notify pgrst, 'reload schema';
