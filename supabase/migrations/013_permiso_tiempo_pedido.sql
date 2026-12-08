-- 013: el local puede guardar el tiempo de su pedido (la hora límite la pone la base de datos).
grant update (prep_minutes) on public.store_orders to authenticated;
