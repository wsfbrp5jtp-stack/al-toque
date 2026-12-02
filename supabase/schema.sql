-- =====================================================================
--  AL TOQUE · Esquema de base de datos (Supabase)
--  Pegar completo en Supabase → SQL Editor → Run.
--  Crea: perfiles (cliente / negocio / admin), negocios, platos,
--  beneficios, pedidos, ranking mensual, imágenes y reglas de seguridad.
-- =====================================================================

create extension if not exists pgcrypto;

-- ----------------------------- TABLAS --------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'cliente' check (role in ('cliente', 'negocio', 'admin')),
  full_name text not null default '',
  phone text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.businesses (
  id text primary key, -- se usa en la dirección: /restaurante/<id>
  owner_id uuid references auth.users (id) on delete set null,
  kind text not null default 'restaurante' check (kind in ('restaurante', 'supermercado', 'licoreria', 'ferreteria')),
  name text not null,
  description text not null default '',
  image text not null default '',
  schedule text not null default 'Lun a Dom · 12:00 – 22:00',
  open_hour text not null default '12:00',
  close_hour text not null default '22:00',
  delivery_time text not null default '30-40 min',
  phone text not null default '',
  contact_email text not null default '',
  status text not null default 'pendiente' check (status in ('pendiente', 'aprobado', 'rechazado')),
  sort integer not null default 100,
  created_at timestamptz not null default now()
);
create index if not exists businesses_owner_idx on public.businesses (owner_id);
-- (para bases creadas antes de que existieran los tipos de negocio)
alter table public.businesses add column if not exists kind text not null default 'restaurante';

create table if not exists public.dishes (
  id uuid primary key default gen_random_uuid(),
  business_id text not null references public.businesses (id) on delete cascade on update cascade,
  name text not null,
  description text not null default '',
  price numeric(10, 2) not null default 0 check (price >= 0),
  category text not null default 'Hamburguesas',
  image text not null default '',
  available boolean not null default true,
  sort integer not null default 100,
  created_at timestamptz not null default now()
);
create index if not exists dishes_business_idx on public.dishes (business_id);

create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  business_id text not null references public.businesses (id) on delete cascade on update cascade,
  title text not null,
  description text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists promotions_business_idx on public.promotions (business_id);

create sequence if not exists public.order_number_seq start 100;

create table if not exists public.orders (
  id bigint generated always as identity primary key,
  number integer not null,
  customer_id uuid references auth.users (id) on delete set null,
  customer_name text not null default '',
  business_id text references public.businesses (id) on delete set null on update cascade,
  total numeric(10, 2) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists orders_customer_idx on public.orders (customer_id, created_at);

-- --------------------------- AYUDANTES -------------------------------

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.owns_business(b text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.businesses where id = b and owner_id = auth.uid());
$$;

-- Al registrarse: crea el perfil y, si es negocio, su local en estado "pendiente".
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r text := coalesce(new.raw_user_meta_data ->> 'role', 'cliente');
  bname text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'business_name'), ''), 'Mi negocio');
  bkind text := coalesce(new.raw_user_meta_data ->> 'business_kind', 'restaurante');
  slug text;
begin
  if r not in ('cliente', 'negocio') then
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Nadie (salvo el admin) puede cambiarse el rol a sí mismo.
create or replace function public.guard_profile()
returns trigger language plpgsql as $$
begin
  if new.role is distinct from old.role
     and not (public.is_admin() or current_user in ('postgres', 'supabase_admin', 'service_role')) then
    new.role := old.role;
  end if;
  new.id := old.id;
  return new;
end $$;

drop trigger if exists guard_profile on public.profiles;
create trigger guard_profile before update on public.profiles
  for each row execute function public.guard_profile();

-- Un negocio no puede aprobarse solo ni cambiar de dueño.
create or replace function public.guard_business()
returns trigger language plpgsql as $$
begin
  if not (public.is_admin() or current_user in ('postgres', 'supabase_admin', 'service_role')) then
    new.id := old.id;
    new.status := old.status;
    new.owner_id := old.owner_id;
    new.sort := old.sort;
    new.contact_email := old.contact_email;
  end if;
  return new;
end $$;

drop trigger if exists guard_business on public.businesses;
create trigger guard_business before update on public.businesses
  for each row execute function public.guard_business();

-- Crea un pedido con número único para todos (#PED-100, #PED-101…).
create or replace function public.create_order(p_business_id text, p_customer_name text, p_total numeric)
returns integer language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  n := nextval('public.order_number_seq');
  insert into public.orders (number, customer_id, customer_name, business_id, total)
  values (
    n,
    auth.uid(),
    left(coalesce(p_customer_name, ''), 80),
    (select id from public.businesses where id = p_business_id),
    greatest(coalesce(p_total, 0), 0)
  );
  return n;
end $$;

-- Ranking del mes: los 5 clientes con más pedidos (solo nombre e inicial).
create or replace function public.monthly_ranking()
returns table (name text, orders bigint)
language sql stable security definer set search_path = public as $$
  select
    case
      when trim(p.full_name) = '' then 'Cliente'
      else split_part(trim(p.full_name), ' ', 1)
        || coalesce(' ' || nullif(left(split_part(trim(p.full_name), ' ', 2), 1), '') || '.', '')
    end as name,
    count(*) as orders
  from public.orders o
  join public.profiles p on p.id = o.customer_id
  where o.created_at >= (date_trunc('month', now() at time zone 'America/Guayaquil') at time zone 'America/Guayaquil')
  group by p.id, p.full_name
  order by count(*) desc, min(o.created_at) asc
  limit 5;
$$;

grant execute on function public.create_order(text, text, numeric) to anon, authenticated;
grant execute on function public.monthly_ranking() to anon, authenticated;

-- ---------------------- REGLAS DE SEGURIDAD (RLS) ---------------------

alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.dishes enable row level security;
alter table public.promotions enable row level security;
alter table public.orders enable row level security;

drop policy if exists "ver perfil" on public.profiles;
create policy "ver perfil" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
drop policy if exists "editar perfil" on public.profiles;
create policy "editar perfil" on public.profiles
  for update using (id = auth.uid() or public.is_admin());

drop policy if exists "ver negocios" on public.businesses;
create policy "ver negocios" on public.businesses
  for select using (status = 'aprobado' or owner_id = auth.uid() or public.is_admin());
drop policy if exists "editar negocio" on public.businesses;
create policy "editar negocio" on public.businesses
  for update using (owner_id = auth.uid() or public.is_admin());
drop policy if exists "admin crea negocios" on public.businesses;
create policy "admin crea negocios" on public.businesses
  for insert with check (public.is_admin());
drop policy if exists "admin borra negocios" on public.businesses;
create policy "admin borra negocios" on public.businesses
  for delete using (public.is_admin());

drop policy if exists "ver platos" on public.dishes;
create policy "ver platos" on public.dishes
  for select using (
    exists (select 1 from public.businesses b where b.id = business_id and b.status = 'aprobado')
    or public.owns_business(business_id) or public.is_admin()
  );
drop policy if exists "gestionar platos" on public.dishes;
create policy "gestionar platos" on public.dishes
  for all using (public.owns_business(business_id) or public.is_admin())
  with check (public.owns_business(business_id) or public.is_admin());

drop policy if exists "ver beneficios" on public.promotions;
create policy "ver beneficios" on public.promotions
  for select using (
    exists (select 1 from public.businesses b where b.id = business_id and b.status = 'aprobado')
    or public.owns_business(business_id) or public.is_admin()
  );
drop policy if exists "gestionar beneficios" on public.promotions;
create policy "gestionar beneficios" on public.promotions
  for all using (public.owns_business(business_id) or public.is_admin())
  with check (public.owns_business(business_id) or public.is_admin());

drop policy if exists "ver pedidos" on public.orders;
create policy "ver pedidos" on public.orders
  for select using (customer_id = auth.uid() or public.is_admin());
drop policy if exists "admin borra pedidos" on public.orders;
create policy "admin borra pedidos" on public.orders
  for delete using (public.is_admin());

-- ------------------------------ IMÁGENES ------------------------------
-- Carpeta pública "imagenes". Cada negocio solo sube a su carpeta: <id-del-negocio>/...

insert into storage.buckets (id, name, public)
values ('imagenes', 'imagenes', true)
on conflict (id) do nothing;

drop policy if exists "subir imagenes propias" on storage.objects;
create policy "subir imagenes propias" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'imagenes' and (public.owns_business((storage.foldername(name))[1]) or public.is_admin()));
drop policy if exists "cambiar imagenes propias" on storage.objects;
create policy "cambiar imagenes propias" on storage.objects
  for update to authenticated
  using (bucket_id = 'imagenes' and (public.owns_business((storage.foldername(name))[1]) or public.is_admin()));
drop policy if exists "borrar imagenes propias" on storage.objects;
create policy "borrar imagenes propias" on storage.objects
  for delete to authenticated
  using (bucket_id = 'imagenes' and (public.owns_business((storage.foldername(name))[1]) or public.is_admin()));

-- ---------------------------- PERMISOS DE LA API ----------------------------
-- (RLS sigue protegiendo cada fila)
grant usage on schema public to anon, authenticated;
grant select on public.businesses, public.dishes, public.promotions to anon;
grant select, insert, update, delete on public.profiles, public.businesses, public.dishes, public.promotions, public.orders to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;

-- ---------------------- ALERTAS DE PEDIDOS (003) ----------------------
create table if not exists public.store_orders (
  id bigint generated always as identity primary key,
  order_number integer not null,
  business_id text not null references public.businesses (id) on delete cascade on update cascade,
  customer_name text not null default '',
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(10, 2) not null default 0,
  status text not null default 'nuevo' check (status in ('nuevo', 'recibido', 'listo')),
  created_at timestamptz not null default now()
);
create index if not exists store_orders_business_idx on public.store_orders (business_id, created_at desc);

alter table public.store_orders enable row level security;

drop policy if exists "ver pedidos de mi tienda" on public.store_orders;
create policy "ver pedidos de mi tienda" on public.store_orders
  for select using (public.owns_business(business_id) or public.is_admin());
drop policy if exists "marcar pedidos de mi tienda" on public.store_orders;
create policy "marcar pedidos de mi tienda" on public.store_orders
  for update using (public.owns_business(business_id) or public.is_admin())
  with check (public.owns_business(business_id) or public.is_admin());

-- El negocio solo puede cambiar el estado (recibido / listo), nada más.
revoke all on public.store_orders from anon, authenticated;
grant select on public.store_orders to authenticated;
grant update (status) on public.store_orders to authenticated;

-- Nuevo pedido: guarda el pedido general y una copia para cada tienda.
-- p_stores = [{"store_id": "...", "subtotal": 5.5, "items": [{"name": "...", "quantity": 2, "price": 2.75}]}]
create or replace function public.create_order_v2(p_customer_name text, p_total numeric, p_stores jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare
  n integer;
  s jsonb;
  stores jsonb := case when jsonb_typeof(p_stores) = 'array' then p_stores else '[]'::jsonb end;
  cname text := left(coalesce(p_customer_name, ''), 80);
begin
  n := nextval('public.order_number_seq');
  insert into public.orders (number, customer_id, customer_name, business_id, total)
  values (
    n,
    auth.uid(),
    cname,
    case when jsonb_array_length(stores) = 1
      then (select id from public.businesses where id = stores -> 0 ->> 'store_id') end,
    greatest(coalesce(p_total, 0), 0)
  );

  for s in select value from jsonb_array_elements(stores) limit 20 loop
    if exists (select 1 from public.businesses b where b.id = s ->> 'store_id' and b.status = 'aprobado') then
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

  return n;
end $$;

grant execute on function public.create_order_v2(text, numeric, jsonb) to anon, authenticated;
