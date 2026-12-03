-- =====================================================================
--  AL TOQUE · Abierto / Cerrado y configuración de notificaciones
--  Pegar en Supabase → SQL Editor → Run (se puede correr varias veces).
-- =====================================================================

-- El negocio decide si está abierto: 'auto' (según su horario), 'abierto' o 'cerrado'
alter table public.businesses add column if not exists open_mode text not null default 'auto';
do $$ begin
  alter table public.businesses add constraint businesses_open_mode_check check (open_mode in ('auto', 'abierto', 'cerrado'));
exception when duplicate_object then null; end $$;

-- El negocio puede pausar las notificaciones de pedidos en todos sus teléfonos
alter table public.businesses add column if not exists notify_enabled boolean not null default true;

-- Nombre del teléfono/computadora para reconocerlo en la lista de avisos
alter table public.push_subscriptions add column if not exists device_label text not null default '';

-- Un pedido a una tienda cerrada no se le pasa (la app tampoco deja pedir)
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

  return n;
end $$;

grant execute on function public.create_order_v2(text, numeric, jsonb) to anon, authenticated;

-- La función del servidor revisa negocios y perfiles (notificación de prueba)
grant select on public.businesses, public.profiles to service_role;
