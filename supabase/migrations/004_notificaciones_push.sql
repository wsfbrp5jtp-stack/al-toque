-- =====================================================================
--  AL TOQUE · Notificaciones push para los negocios
--  El teléfono del negocio suena y vibra con cada pedido, aunque la
--  página esté cerrada. Pegar en Supabase → SQL Editor → Run.
-- =====================================================================

-- Teléfonos / computadoras que activaron las alertas de un negocio
create table if not exists public.push_subscriptions (
  id bigint generated always as identity primary key,
  business_id text not null references public.businesses (id) on delete cascade on update cascade,
  user_id uuid references auth.users (id) on delete cascade default auth.uid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_business_idx on public.push_subscriptions (business_id);

alter table public.push_subscriptions enable row level security;
drop policy if exists "ver mis alertas" on public.push_subscriptions;
create policy "ver mis alertas" on public.push_subscriptions
  for select using (public.owns_business(business_id) or public.is_admin());
drop policy if exists "activar alertas" on public.push_subscriptions;
create policy "activar alertas" on public.push_subscriptions
  for insert with check (public.owns_business(business_id) or public.is_admin());
drop policy if exists "cambiar alertas" on public.push_subscriptions;
create policy "cambiar alertas" on public.push_subscriptions
  for update using (public.owns_business(business_id) or public.is_admin() or user_id = auth.uid())
  with check (public.owns_business(business_id) or public.is_admin());
drop policy if exists "quitar alertas" on public.push_subscriptions;
create policy "quitar alertas" on public.push_subscriptions
  for delete using (public.owns_business(business_id) or public.is_admin() or user_id = auth.uid());

revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- Claves internas (solo las lee la función del servidor, nadie desde la app)
create table if not exists public.app_secrets (
  name text primary key,
  value text not null,
  created_at timestamptz not null default now()
);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;

-- Para no avisar dos veces el mismo pedido
alter table public.store_orders add column if not exists notified_at timestamptz;

-- La función del servidor (service_role) necesita leer/escribir estas tablas
grant all on public.app_secrets, public.push_subscriptions, public.store_orders to service_role;
