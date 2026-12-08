-- 011: el local escribe UN número de minutos (1 a 20), lo acepta y queda fijo.
create or replace function public.lock_delivery_time()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  privileged boolean := (auth.uid() is null) or public.is_admin();
  mins int;
begin
  if new.delivery_time is distinct from old.delivery_time then
    if privileged then
      return new;
    end if;
    if old.delivery_time_locked then
      raise exception 'El tiempo de entrega ya fue fijado. Para cambiarlo, comunícate con Al Toque.'
        using errcode = 'P0001';
    end if;
    if new.delivery_time !~ '^[0-9]{1,2} min$' then
      raise exception 'Escribe el tiempo en minutos, del 1 al 20.' using errcode = 'P0001';
    end if;
    mins := split_part(new.delivery_time, ' ', 1)::int;
    if mins < 1 or mins > 20 then
      raise exception 'El tiempo de entrega debe ser de 1 a 20 minutos.' using errcode = 'P0001';
    end if;
    new.delivery_time_locked := true;
  elsif new.delivery_time_locked is distinct from old.delivery_time_locked and not privileged then
    new.delivery_time_locked := old.delivery_time_locked;
  end if;
  return new;
end $$;
