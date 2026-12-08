-- =====================================================================
-- Qui s'est connecté ? Pour l'administrateur : date de la dernière connexion
-- de chaque membre, et si son mot de passe provisoire a été changé.
-- (La date vient des comptes de connexion Supabase, illisibles directement.)
-- =====================================================================
create function public.dernieres_connexions()
returns table (profile_id uuid, derniere_connexion timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, u.last_sign_in_at
  from public.profiles p join auth.users u on u.id = p.auth_user_id
  where public.est_admin()
$$;
revoke execute on function public.dernieres_connexions() from public, anon;
grant execute on function public.dernieres_connexions() to authenticated;
