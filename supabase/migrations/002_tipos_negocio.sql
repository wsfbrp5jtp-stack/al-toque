-- =====================================================================
--  AL TOQUE · Migración 2: tipos de negocio
--  Restaurantes, supermercados, licorerías y ferreterías.
--  Pegar en Supabase → SQL Editor → Run (se puede correr más de una vez).
-- =====================================================================

alter table public.businesses add column if not exists kind text not null default 'restaurante';

do $$ begin
  alter table public.businesses add constraint businesses_kind_check
    check (kind in ('restaurante', 'supermercado', 'licoreria', 'ferreteria'));
exception when duplicate_object then null;
end $$;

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

