# Base de datos (Supabase)

Proyecto: al-toque (hkcnxtlmkimfzfedurox)

1. SQL Editor → pegar schema.sql → Run
2. SQL Editor → pegar seed.sql → Run (restaurantes de ejemplo)
3. Authentication → Sign In / Providers → "Confirm email" desactivado
4. Netlify → variables NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY

Para volverte administrador (después de registrarte en la app):

    update public.profiles set role = 'admin'
    where id = (select id from auth.users where email = 'TU_CORREO');
