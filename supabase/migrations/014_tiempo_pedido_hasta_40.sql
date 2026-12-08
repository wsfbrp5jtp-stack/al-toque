-- 014: el tiempo de cada pedido ahora puede ser de 1 a 40 minutos.
create or replace function public.store_order_prep_time()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  privileged boolean := (auth.uid() is null) or public.is_admin();
begin
  if new.prep_minutes is distinct from old.prep_minutes then
    if old.prep_minutes is not null and not privileged then
      raise exception 'Este pedido ya tiene su tiempo y no se puede cambiar.' using errcode = 'P0001';
    end if;
    if new.prep_minutes is not null and (new.prep_minutes < 1 or new.prep_minutes > 40) then
      raise exception 'El tiempo debe ser de 1 a 40 minutos.' using errcode = 'P0001';
    end if;
    new.ready_by := case when new.prep_minutes is null then null
                         else now() + make_interval(mins => new.prep_minutes) end;
  elsif new.ready_by is distinct from old.ready_by and not privileged then
    new.ready_by := old.ready_by;
  end if;
  return new;
end $$;

