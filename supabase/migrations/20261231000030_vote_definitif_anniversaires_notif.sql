-- =====================================================================
-- 1) Sondages : le vote est définitif (on ne peut plus le changer).
-- 2) Anniversaires : notification aux licenciés le jour J (une fois par jour,
--    envoyée par la fonction « rappels » appelée toutes les heures).
-- =====================================================================

create or replace function public.voter_sondage(p_sondage uuid, p_choix smallint[]) returns void
language plpgsql security definer set search_path = public as $$
declare s public.sondages; v_moi uuid := public.mon_profil_id();
begin
  select * into s from public.sondages where id = p_sondage;
  if s.id is null or v_moi is null or not public.peut_voir_sondage(p_sondage) then
    raise exception 'Sondage introuvable.';
  end if;
  if not public.sondage_ouvert(s) then raise exception 'Ce sondage est fermé.'; end if;
  if exists (select 1 from public.sondage_votes where sondage_id = p_sondage and profile_id = v_moi) then
    raise exception 'Vous avez déjà voté.';
  end if;
  if p_choix is null or cardinality(p_choix) = 0 then raise exception 'Choisissez une réponse.'; end if;
  if not s.multiple and cardinality(p_choix) > 1 then raise exception 'Une seule réponse possible.'; end if;
  if exists (select 1 from unnest(p_choix) c where c < 0 or c >= cardinality(s.choix)) then
    raise exception 'Réponse inconnue.';
  end if;
  insert into public.sondage_votes (sondage_id, profile_id, choix)
  values (p_sondage, v_moi, (select array_agg(distinct c order by c) from unnest(p_choix) c));
end $$;

-- Licenciés (et admin) dont c'est l'anniversaire tel jour (nés un 29 février : fêtés le 28 les années non bissextiles).
create function public.anniversaires_licencies(p_jour date)
returns table (profile_id uuid, prenom text, nom text, auth_user_id uuid)
language sql stable security definer set search_path = public as $$
  select p.id, p.prenom, p.nom, p.auth_user_id
  from public.profiles p
  where p.actif and p.role in ('licencie', 'admin') and p.date_naissance is not null
    and (
      (extract(month from p.date_naissance) = extract(month from p_jour) and extract(day from p.date_naissance) = extract(day from p_jour))
      or (extract(month from p.date_naissance) = 2 and extract(day from p.date_naissance) = 29
          and extract(month from p_jour) = 2 and extract(day from p_jour) = 28
          and extract(day from (make_date(extract(year from p_jour)::int, 3, 1) - 1)) = 28)
    )
  order by p.prenom, p.nom
$$;
revoke execute on function public.anniversaires_licencies(date) from public, anon, authenticated;
grant execute on function public.anniversaires_licencies(date) to service_role;

-- L'accueil reprend la même règle.
create or replace function public.anniversaires_du_jour()
returns table (prenom text, nom text)
language sql stable security definer set search_path = public as $$
  select a.prenom, a.nom from public.anniversaires_licencies(public.aujourdhui_paris()) a where public.est_membre()
$$;

-- Notification d'anniversaire déjà envoyée ce jour-là.
create table public.anniversaires_envoyes (
  jour      date primary key,
  envoye_le timestamptz not null default now()
);
comment on table public.anniversaires_envoyes is 'Jours où la notification d''anniversaire a déjà été envoyée.';
alter table public.anniversaires_envoyes enable row level security;
revoke all on public.anniversaires_envoyes from anon, authenticated;
grant select, insert, update, delete on public.anniversaires_envoyes to service_role;
