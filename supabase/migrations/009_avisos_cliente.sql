-- =====================================================================
--  AL TOQUE · Avisos al cliente sobre su motorizado
--  El cliente puede activar notificaciones en la página de su pedido:
--  le llega "va a recoger tu pedido", "va en camino" (con el mapa) y
--  "entregado", aunque haya cerrado la página.
--  Pegar en Supabase → SQL Editor → Run (se puede correr más de una vez).
-- =====================================================================

create table if not exists public.order_push (
  id bigint generated always as identity primary key,
  track_token uuid not null,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  unique (track_token, endpoint)
);
create index if not exists order_push_token_idx on public.order_push (track_token);

-- Nadie la lee desde la app: solo la función del servidor
alter table public.order_push enable row level security;
revoke all on public.order_push from anon, authenticated;
grant all on public.order_push to service_role;

-- Último estado avisado al cliente (para no repetir avisos)
alter table public.orders add column if not exists cust_notified text;

-- El cliente registra su teléfono con el código secreto de su pedido
create or replace function public.order_push_subscribe(p_token uuid, p_endpoint text, p_p256dh text, p_auth text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_endpoint is null or length(p_endpoint) < 10 or length(p_endpoint) > 1000 then
    return false;
  end if;
  if not exists (
    select 1 from public.orders o
    where o.track_token = p_token and o.created_at > now() - interval '1 day'
  ) then
    return false;
  end if;
  insert into public.order_push (track_token, endpoint, p256dh, auth)
  values (p_token, p_endpoint, left(p_p256dh, 300), left(p_auth, 300))
  on conflict (track_token, endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth;
  return true;
end $$;
grant execute on function public.order_push_subscribe(uuid, text, text, text) to anon, authenticated;

-- Limpieza: avisos de pedidos de hace más de 2 días ya no sirven
delete from public.order_push where created_at < now() - interval '2 days';
