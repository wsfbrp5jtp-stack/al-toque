-- =====================================================================
--  AL TOQUE · Alertas de pedidos para los negocios
--  Cada pedido guarda una copia por tienda (store_orders) para que
--  cada negocio vea y escuche solo lo que le pidieron a él.
--  Pegar en Supabase → SQL Editor → Run (se puede correr varias veces).
-- =====================================================================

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
