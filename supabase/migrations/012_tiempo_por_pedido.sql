-- 012: quita el tiempo fijo por local. Ahora, al aceptar cada pedido, el local elige
-- en qué tiempo estará listo el plato (obligatorio, 1 a 20 min). Desde ahí corre una
-- cuenta regresiva que ven el local, el cliente y el motorizado.

-- 1) Fuera el bloqueo del tiempo general del local (idea anterior)
drop trigger if exists businesses_lock_delivery_time on public.businesses;
update public.businesses set delivery_time_locked = false where delivery_time_locked;

-- 2) Tiempo por pedido
alter table public.store_orders add column if not exists prep_minutes int;
alter table public.store_orders add column if not exists ready_by timestamptz;

create or replace function public.store_order_prep_time()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  privileged boolean := (auth.uid() is null) or public.is_admin();
begin
  if new.prep_minutes is distinct from old.prep_minutes then
    if old.prep_minutes is not null and not privileged then
      raise exception 'Este pedido ya tiene su tiempo y no se puede cambiar.' using errcode = 'P0001';
    end if;
    if new.prep_minutes is not null and (new.prep_minutes < 1 or new.prep_minutes > 20) then
      raise exception 'El tiempo debe ser de 1 a 20 minutos.' using errcode = 'P0001';
    end if;
    new.ready_by := case when new.prep_minutes is null then null
                         else now() + make_interval(mins => new.prep_minutes) end;
  elsif new.ready_by is distinct from old.ready_by and not privileged then
    new.ready_by := old.ready_by;
  end if;
  return new;
end $$;

drop trigger if exists store_orders_prep_time on public.store_orders;
create trigger store_orders_prep_time
  before update on public.store_orders
  for each row execute function public.store_order_prep_time();

-- 3) El cliente ve el tiempo de cada local
create or replace function public.order_status(p_token uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'number', o.number,
    'created_at', o.created_at,
    'customer_name', o.customer_name,
    'total', o.total,
    'lat', o.customer_lat,
    'lng', o.customer_lng,
    'address', o.address,
    'zone', o.zone,
    'delivery_status', o.delivery_status,
    'rider_name', o.rider_name,
    'rider_phone', case when o.delivery_status in ('asignado', 'en_camino') then o.rider_phone else '' end,
    'rider_lat', case when o.delivery_status in ('asignado', 'en_camino') then o.rider_lat end,
    'rider_lng', case when o.delivery_status in ('asignado', 'en_camino') then o.rider_lng end,
    'rider_at', o.rider_at,
    'stores', coalesce((
      select json_agg(json_build_object(
        'business_id', so.business_id,
        'name', b.name,
        'status', so.status,
        'reason', so.reject_reason,
        'lat', b.lat,
        'lng', b.lng,
        'items', so.items,
        'subtotal', so.subtotal,
        'updated_at', so.updated_at,
        'prep_minutes', so.prep_minutes,
        'ready_by', so.ready_by
      ) order by so.id)
      from public.store_orders so
      join public.businesses b on b.id = so.business_id
      where so.order_number = o.number
    ), '[]'::json)
  )
  from public.orders o
  where o.track_token = p_token;
$$;

-- 4) El motorizado también lo ve
create or replace function public.order_json(o public.orders)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'number', o.number,
    'created_at', o.created_at,
    'customer_name', o.customer_name,
    'total', o.total,
    'lat', o.customer_lat,
    'lng', o.customer_lng,
    'address', o.address,
    'zone', o.zone,
    'payment', o.payment_note,
    'delivery_status', o.delivery_status,
    'rider_id', o.rider_id,
    'stores', coalesce((
      select json_agg(json_build_object(
        'business_id', so.business_id,
        'name', b.name,
        'phone', b.phone,
        'status', so.status,
        'lat', b.lat,
        'lng', b.lng,
        'items', so.items,
        'subtotal', so.subtotal,
        'prep_minutes', so.prep_minutes,
        'ready_by', so.ready_by
      ) order by so.id)
      from public.store_orders so
      join public.businesses b on b.id = so.business_id
      where so.order_number = o.number
    ), '[]'::json)
  );
$$;
