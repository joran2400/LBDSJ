-- =====================================================================
-- 1) Sondages : l'admin pose une question avec des choix, à un public choisi
--    (comme les événements Club). Chacun vote une fois (et peut changer
--    d'avis tant que c'est ouvert) ; les résultats se voient après le vote.
-- 2) Partenaires et sponsors (page des 12 Heures).
-- 3) Anniversaires des licenciés du jour (accueil, membres connectés).
-- 4) Bilan de saison (1er novembre → 31 octobre) pour l'admin.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Sondages
-- ---------------------------------------------------------------------
create table public.sondages (
  id          uuid primary key default gen_random_uuid(),
  question    text not null check (length(trim(question)) between 1 and 200),
  choix       text[] not null check (cardinality(choix) between 2 and 8),
  multiple    boolean not null default false,          -- plusieurs réponses possibles
  visibilite  text not null default 'membres'
    check (visibilite in ('membres', 'licencies', 'societaires', 'choix')),
  date_fin    date,                                     -- facultative : fermé après ce jour
  ferme       boolean not null default false,           -- fermé à la main par l'admin
  created_at  timestamptz not null default now()
);
comment on table public.sondages is 'Sondages posés par l''admin (affichés sur l''accueil tant qu''ils sont ouverts).';

create table public.sondage_invites (
  sondage_id uuid not null references public.sondages (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  primary key (sondage_id, profile_id)
);

create table public.sondage_votes (
  sondage_id uuid not null references public.sondages (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  choix      smallint[] not null check (cardinality(choix) >= 1),
  updated_at timestamptz not null default now(),
  primary key (sondage_id, profile_id)
);

-- Suis-je convié à ce sondage ?
create function public.peut_voir_sondage(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.est_admin() or exists (
    select 1 from public.sondages s
    where s.id = p_id and public.est_membre() and case s.visibilite
      when 'membres'     then true
      when 'licencies'   then public.mon_role() = 'licencie'
      when 'societaires' then public.mon_role() = 'societaire'
      when 'choix'       then exists (select 1 from public.sondage_invites i
                                      where i.sondage_id = s.id and i.profile_id = public.mon_profil_id())
      else false end)
$$;
revoke execute on function public.peut_voir_sondage(uuid) from public, anon;
grant execute on function public.peut_voir_sondage(uuid) to authenticated;

-- Ouvert : pas fermé à la main, et la date de fin (si elle existe) n'est pas passée.
create function public.sondage_ouvert(s public.sondages) returns boolean
language sql stable as $$ select not s.ferme and (s.date_fin is null or s.date_fin >= public.aujourdhui_paris()) $$;

alter table public.sondages enable row level security;
alter table public.sondage_invites enable row level security;
alter table public.sondage_votes enable row level security;
revoke all on public.sondages, public.sondage_invites, public.sondage_votes from anon, authenticated;
grant select, insert, update, delete on public.sondages, public.sondage_invites to authenticated;
grant select on public.sondage_votes to authenticated;

create policy "sondages : lecture par les conviés" on public.sondages for select to authenticated
  using (public.peut_voir_sondage(id));
create policy "sondages : admin ajoute" on public.sondages for insert to authenticated with check (public.est_admin());
create policy "sondages : admin modifie" on public.sondages for update to authenticated using (public.est_admin());
create policy "sondages : admin supprime" on public.sondages for delete to authenticated using (public.est_admin());
create policy "sondages invités : admin" on public.sondage_invites for all to authenticated
  using (public.est_admin()) with check (public.est_admin());
create policy "sondages votes : le sien ou admin" on public.sondage_votes for select to authenticated
  using (public.est_admin() or profile_id = public.mon_profil_id());

-- Voter (ou changer son vote) tant que le sondage est ouvert.
create function public.voter_sondage(p_sondage uuid, p_choix smallint[]) returns void
language plpgsql security definer set search_path = public as $$
declare s public.sondages; v_moi uuid := public.mon_profil_id();
begin
  select * into s from public.sondages where id = p_sondage;
  if s.id is null or v_moi is null or not public.peut_voir_sondage(p_sondage) then
    raise exception 'Sondage introuvable.';
  end if;
  if not public.sondage_ouvert(s) then raise exception 'Ce sondage est fermé.'; end if;
  if p_choix is null or cardinality(p_choix) = 0 then raise exception 'Choisissez une réponse.'; end if;
  if not s.multiple and cardinality(p_choix) > 1 then raise exception 'Une seule réponse possible.'; end if;
  if exists (select 1 from unnest(p_choix) c where c < 0 or c >= cardinality(s.choix)) then
    raise exception 'Réponse inconnue.';
  end if;
  insert into public.sondage_votes (sondage_id, profile_id, choix)
  values (p_sondage, v_moi, (select array_agg(distinct c order by c) from unnest(p_choix) c))
  on conflict (sondage_id, profile_id) do update set choix = excluded.choix, updated_at = now();
end $$;
revoke execute on function public.voter_sondage(uuid, smallint[]) from public, anon;
grant execute on function public.voter_sondage(uuid, smallint[]) to authenticated;

-- Résultats (nombre de voix par choix) : pour l'admin, ou après avoir voté.
create function public.resultats_sondage(p_sondage uuid)
returns table (choix smallint, voix int, votants int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.est_admin() or exists (select 1 from public.sondage_votes
          where sondage_id = p_sondage and profile_id = public.mon_profil_id())) then
    raise exception 'Votez pour voir les résultats.';
  end if;
  return query
    select i::smallint,
           (select count(*)::int from public.sondage_votes v where v.sondage_id = p_sondage and i::smallint = any (v.choix)),
           (select count(*)::int from public.sondage_votes v where v.sondage_id = p_sondage)
    from public.sondages s, generate_series(0, cardinality(s.choix) - 1) i
    where s.id = p_sondage
    order by 1;
end $$;
revoke execute on function public.resultats_sondage(uuid) from public, anon;
grant execute on function public.resultats_sondage(uuid) to authenticated;

-- Admin : qui a voté quoi (et qui n'a pas encore voté).
create function public.votes_sondage(p_sondage uuid)
returns table (profile_id uuid, nom text, prenom text, choix smallint[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_admin() then raise exception 'Réservé à l''administrateur.'; end if;
  return query
    select c.profile_id, c.nom, c.prenom, v.choix
    from public.convies_sondage(p_sondage) c
    left join public.sondage_votes v on v.sondage_id = p_sondage and v.profile_id = c.profile_id
    order by 2, 3;
end $$;

-- Conviés d'un sondage (pour la notification et la liste de l'admin).
create function public.convies_sondage(p_sondage uuid)
returns table (profile_id uuid, nom text, prenom text, auth_user_id uuid)
language sql stable security definer set search_path = public as $$
  select p.id, p.nom, p.prenom, p.auth_user_id
  from public.sondages s
  join public.profiles p on p.actif and (
       s.visibilite = 'membres'
    or (s.visibilite = 'licencies' and p.role in ('licencie', 'admin'))
    or (s.visibilite = 'societaires' and p.role in ('societaire', 'admin'))
    or (s.visibilite = 'choix' and (p.role = 'admin'
          or exists (select 1 from public.sondage_invites i where i.sondage_id = s.id and i.profile_id = p.id))))
  where s.id = p_sondage
$$;
revoke execute on function public.convies_sondage(uuid) from public, anon, authenticated;
grant execute on function public.convies_sondage(uuid) to service_role;
revoke execute on function public.votes_sondage(uuid) from public, anon;
grant execute on function public.votes_sondage(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2) Partenaires et sponsors (logo dans le stockage public « affiches », dossier partenaires/)
-- ---------------------------------------------------------------------
create table public.partenaires (
  id          uuid primary key default gen_random_uuid(),
  nom         text not null check (length(trim(nom)) between 1 and 80),
  lien        text check (lien is null or lien ~* '^https?://'),
  texte       text not null default '' check (length(texte) <= 200),
  logo_chemin text,
  ordre       int not null default 0,
  created_at  timestamptz not null default now()
);
comment on table public.partenaires is 'Partenaires et sponsors du club (bloc « Nos partenaires » des 12 Heures).';
alter table public.partenaires enable row level security;
revoke all on public.partenaires from anon, authenticated;
grant select on public.partenaires to anon, authenticated;
grant insert, update, delete on public.partenaires to authenticated;
create policy "partenaires : lecture pour tous" on public.partenaires for select to anon, authenticated using (true);
create policy "partenaires : admin ajoute" on public.partenaires for insert to authenticated with check (public.est_admin());
create policy "partenaires : admin modifie" on public.partenaires for update to authenticated using (public.est_admin());
create policy "partenaires : admin supprime" on public.partenaires for delete to authenticated using (public.est_admin());

-- ---------------------------------------------------------------------
-- 3) Anniversaires du jour : licenciés (et admin) dont la date de naissance est connue.
--    Les nés un 29 février sont fêtés le 28 les années non bissextiles. Jamais l'âge.
-- ---------------------------------------------------------------------
create function public.anniversaires_du_jour()
returns table (prenom text, nom text)
language sql stable security definer set search_path = public as $$
  with j as (select public.aujourdhui_paris() as d)
  select p.prenom, p.nom
  from public.profiles p, j
  where public.est_membre() and p.actif and p.role in ('licencie', 'admin') and p.date_naissance is not null
    and (
      (extract(month from p.date_naissance) = extract(month from j.d) and extract(day from p.date_naissance) = extract(day from j.d))
      or (extract(month from p.date_naissance) = 2 and extract(day from p.date_naissance) = 29
          and extract(month from j.d) = 2 and extract(day from j.d) = 28
          and extract(day from (make_date(extract(year from j.d)::int, 3, 1) - 1)) = 28)
    )
  order by p.prenom, p.nom
$$;
revoke execute on function public.anniversaires_du_jour() from public, anon;
grant execute on function public.anniversaires_du_jour() to authenticated;

-- ---------------------------------------------------------------------
-- 4) Bilan de saison (admin) : du 1er novembre au 31 octobre.
--    p_annee = année du 1er novembre (ex. 2026 → saison 2026-2027).
-- ---------------------------------------------------------------------
create function public.bilan_saison(p_annee int)
returns table (
  profile_id uuid, nom text, prenom text, role public.role_membre, categorie text, veteran boolean,
  concours int, evenements_club int, absences_club int, heures_boulodrome numeric
)
language plpgsql stable security definer set search_path = public as $$
declare v_debut date := make_date(p_annee, 11, 1); v_fin date := make_date(p_annee + 1, 10, 31);
begin
  if not public.est_admin() then raise exception 'Réservé à l''administrateur.'; end if;
  return query
    select p.id, p.nom, p.prenom, p.role, p.categorie::text, p.veteran,
      (select count(distinct rp.event_id)::int from public.registration_players rp join public.events e on e.id = rp.event_id
        where rp.profile_id = p.id and e.date_debut between v_debut and v_fin),
      (select count(*)::int from public.presences pr join public.events e on e.id = pr.event_id
        where pr.profile_id = p.id and pr.present and e.date_debut between v_debut and v_fin),
      (select count(*)::int from public.presences pr join public.events e on e.id = pr.event_id
        where pr.profile_id = p.id and not pr.present and e.date_debut between v_debut and v_fin),
      (select (count(*) / 2.0)::numeric from public.reservations_boulodrome r
        where r.profile_id = p.id and r.jour between v_debut and v_fin)
    from public.profiles p
    where p.actif
    order by p.nom, p.prenom;
end $$;
revoke execute on function public.bilan_saison(int) from public, anon;
grant execute on function public.bilan_saison(int) to authenticated;
