-- =====================================================================
--  AL TOQUE · Panel de motorizados y seguimiento en vivo
--  Pegar en Supabase → SQL Editor → Run (se puede correr varias veces).
-- =====================================================================

-- Nuevo tipo de cuenta: motorizado (el admin lo aprueba antes de que vea pedidos)
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('cliente', 'negocio', 'admin', 'motorizado'));
alter table public.profiles add column if not exists rider_approved boolean not null default false;

-- Nadie (salvo el admin) puede cambiarse el rol ni aprobarse como motorizado
create or replace function public.guard_profile()
returns trigger language plpgsql as $$
begin
  if not (public.is_admin() or current_user in ('postgres', 'supabase_admin', 'service_role')) then
    new.role := old.role;
    new.rider_approved := old.rider_approved;
  end if;
  new.id := old.id;
  return new;
end $$;

-- Registro: ahora también se puede elegir "motorizado"
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r text := coalesce(new.raw_user_meta_data ->> 'role', 'cliente');
  bname text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'business_name'), ''), 'Mi negocio');
  bkind text := coalesce(new.raw_user_meta_data ->> 'business_kind', 'restaurante');
  slug text;
begin
  if r not in ('cliente', 'negocio', 'motorizado') then
    r := 'cliente'; -- nadie puede registrarse como admin
  end if;

  insert into public.profiles (id, role, full_name, phone)
  values (
    new.id,
    r,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80),
    left(coalesce(new.raw_user_meta_data ->> 'phone', ''), 20)
  );

  if bkind not in ('restaurante', 'supermercado', 'licoreria', 'ferreteria') then
    bkind := 'restaurante';
  end if;

  if r = 'negocio' then
    slug := trim(both '-' from regexp_replace(translate(lower(bname), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]+', '-', 'g'));
    if slug = '' then
      slug := 'negocio';
    end if;
    if exists (select 1 from public.businesses where id = slug) then
      slug := slug || '-' || substr(replace(new.id::text, '-', ''), 1, 5);
    end if;
    insert into public.businesses (id, owner_id, kind, name, phone, contact_email, status)
    values (slug, new.id, bkind, left(bname, 80), left(coalesce(new.raw_user_meta_data ->> 'phone', ''), 20), coalesce(new.email, ''), 'pendiente');
  end if;
  return new;
end $$;

create or replace function public.is_rider()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and ((role = 'motorizado' and rider_approved) or role = 'admin')
  );
$$;

-- Datos de la entrega
alter table public.orders add column if not exists payment_note text not null default '';
alter table public.orders add column if not exists rider_id uuid references auth.users (id) on delete set null;
alter table public.orders add column if not exists rider_name text not null default '';
alter table public.orders add column if not exists rider_phone text not null default '';
alter table public.orders add column if not exists delivery_status text not null default 'pendiente';
alter table public.orders drop constraint if exists orders_delivery_status_check;
alter table public.orders add constraint orders_delivery_status_check
  check (delivery_status in ('pendiente', 'asignado', 'en_camino', 'entregado'));
alter table public.orders add column if not exists rider_lat double precision;
alter table public.orders add column if not exists rider_lng double precision;
alter table public.orders add column if not exists rider_at timestamptz;
alter table public.orders add column if not exists delivered_at timestamptz;

-- Pedido nuevo (ahora guarda también cómo paga el cliente, para el motorizado)
drop function if exists public.create_order_v3(text, numeric, jsonb, double precision, double precision, text, text);
create or replace function public.create_order_v3(
  p_customer_name text,
  p_total numeric,
  p_stores jsonb,
  p_lat double precision default null,
  p_lng double precision default null,
  p_address text default '',
  p_zone text default '',
  p_payment text default ''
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
  insert into public.orders (number, customer_id, customer_name, business_id, total, customer_lat, customer_lng, address, zone, payment_note)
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
    left(coalesce(p_zone, ''), 80),
    left(coalesce(p_payment, ''), 120)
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
grant execute on function public.create_order_v3(text, numeric, jsonb, double precision, double precision, text, text, text) to anon, authenticated;

-- Un pedido completo en formato JSON (para el motorizado)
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
        'subtotal', so.subtotal
      ) order by so.id)
      from public.store_orders so
      join public.businesses b on b.id = so.business_id
      where so.order_number = o.number
    ), '[]'::json)
  );
$$;
revoke execute on function public.order_json(public.orders) from anon, authenticated, public;

-- Pedidos para el motorizado: los disponibles (ya aceptados por los locales) y los suyos
create or replace function public.rider_orders()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_rider() then
    raise exception 'Tu cuenta de motorizado aún no está aprobada';
  end if;
  return json_build_object(
    'available', coalesce((
      select json_agg(public.order_json(o) order by o.created_at)
      from public.orders o
      where o.delivery_status = 'pendiente'
        and o.created_at > now() - interval '12 hours'
        and exists (select 1 from public.store_orders so where so.order_number = o.number and so.status in ('recibido', 'listo'))
        and not exists (select 1 from public.store_orders so where so.order_number = o.number and so.status = 'nuevo')
    ), '[]'::json),
    'mine', coalesce((
      select json_agg(public.order_json(o) order by o.created_at)
      from public.orders o
      where o.rider_id = auth.uid() and o.delivery_status in ('asignado', 'en_camino')
    ), '[]'::json),
    'done_today', (
      select count(*) from public.orders o
      where o.rider_id = auth.uid() and o.delivery_status = 'entregado'
        and o.delivered_at > (date_trunc('day', now() at time zone 'America/Guayaquil') at time zone 'America/Guayaquil')
    )
  );
end $$;
grant execute on function public.rider_orders() to authenticated;

-- Tomar un pedido (el primero que lo toma se lo queda)
create or replace function public.rider_take(p_number integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  p public.profiles;
begin
  if not public.is_rider() then raise exception 'No autorizado'; end if;
  select * into p from public.profiles where id = auth.uid();
  update public.orders
     set rider_id = auth.uid(), rider_name = p.full_name, rider_phone = p.phone, delivery_status = 'asignado'
   where number = p_number and delivery_status = 'pendiente';
  return found;
end $$;
grant execute on function public.rider_take(integer) to authenticated;

-- Cambiar estado: asignado → en_camino → entregado (o soltarlo: pendiente)
create or replace function public.rider_set_status(p_number integer, p_status text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_rider() then raise exception 'No autorizado'; end if;
  if p_status not in ('pendiente', 'en_camino', 'entregado') then raise exception 'Estado inválido'; end if;
  update public.orders
     set delivery_status = p_status,
         delivered_at = case when p_status = 'entregado' then now() else delivered_at end,
         rider_id = case when p_status = 'pendiente' then null else rider_id end,
         rider_name = case when p_status = 'pendiente' then '' else rider_name end,
         rider_phone = case when p_status = 'pendiente' then '' else rider_phone end,
         rider_lat = case when p_status = 'pendiente' then null else rider_lat end,
         rider_lng = case when p_status = 'pendiente' then null else rider_lng end
   where number = p_number and rider_id = auth.uid() and delivery_status in ('asignado', 'en_camino');
  return found;
end $$;
grant execute on function public.rider_set_status(integer, text) to authenticated;

-- Ubicación en vivo del motorizado (solo de sus pedidos activos)
create or replace function public.rider_location(p_lat double precision, p_lng double precision)
returns integer language plpgsql security definer set search_path = public as $$
declare
  c integer;
begin
  if not public.is_rider() then raise exception 'No autorizado'; end if;
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'Ubicación inválida'; end if;
  update public.orders
     set rider_lat = p_lat, rider_lng = p_lng, rider_at = now()
   where rider_id = auth.uid() and delivery_status in ('asignado', 'en_camino');
  get diagnostics c = row_count;
  return c;
end $$;
grant execute on function public.rider_location(double precision, double precision) to authenticated;

-- Estado del pedido para el cliente: ahora incluye al motorizado y dónde va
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
