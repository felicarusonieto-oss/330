-- =====================================================================
--  330 - Gastos hormiga: quién hizo el gasto (Felipe o Payo)
--  Ejecutar después de 12. Idempotente.
-- =====================================================================
alter table public.gastos add column if not exists quien text;

alter table public.gastos drop constraint if exists gastos_quien_check;
alter table public.gastos add constraint gastos_quien_check
  check (quien is null or quien in ('felipe', 'payo'));

notify pgrst, 'reload schema';
