-- =====================================================================
--  AL TOQUE · Conectar pedidos con los motorizados
--  1. Los motorizados ven cada pedido apenas el cliente lo envía
--     (con el estado de cada local), no solo cuando todos lo aceptan.
--  2. Los locales que no tienen dueño con cuenta (los maneja Al Toque
--     por WhatsApp) quedan "recibidos" solos: ya no bloquean el pedido.
--  3. Notificaciones push para los motorizados: pedido nuevo y
--     "tu pedido está listo para recoger".
--  Pegar en Supabase → SQL Editor → Run (se puede correr más de una vez).
-- =====================================================================

-- ---------- 1. Locales sin dueño: el pedido entra como "recibido" ----------
create or replace function public.store_order_autoaccept()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'nuevo' and exists (
    select 1 from public.businesses b where b.id = new.business_id and b.owner_id is null
  ) then
    new.status := 'recibido';
  end if;
  return new;
end $$;

drop trigger if exists store_orders_autoaccept on public.store_orders;
create trigger store_orders_autoaccept
  before insert on public.store_orders
  for each row execute function public.store_order_autoaccept();

-- Pedidos de hoy que quedaron atascados en locales sin dueño
update public.store_orders so
   set status = 'recibido'
  from public.businesses b
 where b.id = so.business_id
   and b.owner_id is null
   and so.status = 'nuevo'
   and so.created_at > now() - interval '12 hours';

-- ---------- 2. Los motorizados ven los pedidos desde el inicio ----------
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
        -- al menos un local no lo rechazó
        and exists (
          select 1 from public.store_orders so
          where so.order_number = o.number and so.status <> 'rechazado'
        )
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

-- ---------- 3. Notificaciones push de los motorizados ----------
create table if not exists public.rider_push (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device_label text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists rider_push_user_idx on public.rider_push (user_id);

alter table public.rider_push enable row level security;
drop policy if exists "ver mis avisos de motorizado" on public.rider_push;
create policy "ver mis avisos de motorizado" on public.rider_push
  for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "activar avisos de motorizado" on public.rider_push;
create policy "activar avisos de motorizado" on public.rider_push
  for insert with check (user_id = auth.uid() and public.is_rider());
drop policy if exists "cambiar avisos de motorizado" on public.rider_push;
create policy "cambiar avisos de motorizado" on public.rider_push
  for update using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_rider());
drop policy if exists "quitar avisos de motorizado" on public.rider_push;
create policy "quitar avisos de motorizado" on public.rider_push
  for delete using (user_id = auth.uid() or public.is_admin());

revoke all on public.rider_push from anon;
grant select, insert, update, delete on public.rider_push to authenticated;
grant all on public.rider_push to service_role;

-- Para no avisar dos veces lo mismo
alter table public.orders add column if not exists riders_notified_at timestamptz;
alter table public.orders add column if not exists ready_notified_at timestamptz;
grant select, update on public.orders to service_role;
