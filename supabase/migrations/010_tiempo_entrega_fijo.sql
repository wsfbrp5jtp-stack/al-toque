-- 010: el local elige su tiempo de entrega UNA sola vez; después solo el admin lo cambia.
alter table public.businesses
  add column if not exists delivery_time_locked boolean not null default false;

create or replace function public.lock_delivery_time()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  privileged boolean := (auth.uid() is null) or public.is_admin();
begin
  if new.delivery_time is distinct from old.delivery_time then
    if privileged then
      return new;
    end if;
    if old.delivery_time_locked then
      raise exception 'El tiempo de entrega ya fue fijado. Para cambiarlo, comunícate con Al Toque.'
        using errcode = 'P0001';
    end if;
    new.delivery_time_locked := true;
  elsif new.delivery_time_locked is distinct from old.delivery_time_locked and not privileged then
    new.delivery_time_locked := old.delivery_time_locked;
  end if;
  return new;
end $$;

drop trigger if exists businesses_lock_delivery_time on public.businesses;
create trigger businesses_lock_delivery_time
  before update on public.businesses
  for each row execute function public.lock_delivery_time();
