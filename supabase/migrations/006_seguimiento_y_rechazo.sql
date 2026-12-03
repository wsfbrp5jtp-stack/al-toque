-- =====================================================================
--  AL TOQUE · Seguimiento del pedido para el cliente + rechazar pedidos
--  Pegar en Supabase → SQL Editor → Run (se puede correr varias veces).
-- =====================================================================

-- Código secreto para que el cliente vea su pedido (sin cuenta) y ubicación de entrega
alter table public.orders add column if not exists track_token uuid not null default gen_random_uuid();
create unique index if not exists orders_track_token_idx on public.orders (track_token);
alter table public.orders add column if not exists customer_lat double precision;
alter table public.orders add column if not exists customer_lng double precision;
alter table public.orders add column if not exists address text not null default '';
alter table public.orders add column if not exists zone text not null default '';

-- Ubicación del local (para el mapa)
alter table public.businesses add column if not exists lat double precision;
alter table public.businesses add column if not exists lng double precision;

-- El negocio puede rechazar un pedido (con motivo)
alter table public.store_orders add column if not exists reject_reason text not null default '';
alter table public.store_orders add column if not exists updated_at timestamptz not null default now();
alter table public.store_orders drop constraint if exists store_orders_status_check;
alter table public.store_orders add constraint store_orders_status_check
  check (status in ('nuevo', 'recibido', 'listo', 'rechazado'));
grant update (status, reject_reason) on public.store_orders to authenticated;

create or replace function public.touch_store_order()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists touch_store_order on public.store_orders;
create trigger touch_store_order before update on public.store_orders
  for each row execute function public.touch_store_order();

-- Nuevo pedido: devuelve número y código de seguimiento
create or replace function public.create_order_v3(
  p_customer_name text,
  p_total numeric,
  p_stores jsonb,
  p_lat double precision default null,
  p_lng double precision default null,
  p_address text default '',
  p_zone text default ''
)
returns json language plpgsql security definer set search_path = public as $$
declare
  n integer;
  tok uuid;
  s jsonb;
  stores jsonb := case when jsonb_typeof(p_stores) = 'array' then p_stores else '[]'::jsonb end;
  cname text := left(coalesce(p_customer_name, ''), 80);
begin
  n := nextval('public.order_number_seq');
  insert into public.orders (number, customer_id, customer_name, business_id, total, customer_lat, customer_lng, address, zone)
  values (
    n,
    auth.uid(),
    cname,
    case when jsonb_array_length(stores) = 1
      then (select id from public.businesses where id = stores -> 0 ->> 'store_id') end,
    greatest(coalesce(p_total, 0), 0),
    case when p_lat between -90 and 90 then p_lat end,
    case when p_lng between -180 and 180 then p_lng end,
    left(coalesce(p_address, ''), 200),
    left(coalesce(p_zone, ''), 80)
  )
  returning track_token into tok;

  for s in select value from jsonb_array_elements(stores) limit 20 loop
    if exists (
      select 1 from public.businesses b
      where b.id = s ->> 'store_id' and b.status = 'aprobado' and b.open_mode <> 'cerrado'
    ) then
      insert into public.store_orders (order_number, business_id, customer_name, items, subtotal)
      values (
        n,
        s ->> 'store_id',
        cname,
        case when jsonb_typeof(s -> 'items') = 'array' and jsonb_array_length(s -> 'items') <= 60
          then s -> 'items' else '[]'::jsonb end,
        greatest(coalesce((s ->> 'subtotal')::numeric, 0), 0)
      );
    end if;
  end loop;

  return json_build_object('number', n, 'token', tok);
end $$;
grant execute on function public.create_order_v3(text, numeric, jsonb, double precision, double precision, text, text) to anon, authenticated;

-- Estado del pedido para el cliente (solo con su código secreto)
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
        'updated_at', so.updated_at
      ) order by so.id)
      from public.store_orders so
      join public.businesses b on b.id = so.business_id
      where so.order_number = o.number
    ), '[]'::json)
  )
  from public.orders o
  where o.track_token = p_token;
$$;
grant execute on function public.order_status(uuid) to anon, authenticated;
