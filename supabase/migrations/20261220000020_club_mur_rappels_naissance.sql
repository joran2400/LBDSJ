-- =====================================================================
-- 1) Date de naissance des licenciés et vétéran automatique
--    (vétéran à partir de la saison — 1er septembre — qui suit ses 60 ans)
-- 2) Événements « Club » : visibles par tous, les licenciés, les sociétaires, les deux
--    ou une liste de personnes ; réponse « présent / absent » si l'admin la demande
-- 3) Programme et tirage des concours (secteurs, fédéraux, championnats de France)
-- 4) Mur des photos : déposées par les membres, validées par l'admin, visibles par tous
-- 5) Visites de l'application (tableau de bord de l'admin)
-- 6) Tâches automatiques : rappel la veille des concours (18 h), vétérans recalculés chaque nuit
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Date de naissance et vétéran automatique
-- ---------------------------------------------------------------------
alter table public.profiles add column date_naissance date
  check (date_naissance is null or date_naissance between '1900-01-01' and '2030-12-31');
comment on column public.profiles.date_naissance is
  'Date de naissance (licenciés). Si elle est connue, la case Vétéran est calculée automatiquement.';

-- Début de la saison en cours (1er septembre).
create function public.debut_saison(p_jour date default public.aujourdhui_paris()) returns date
language sql stable as $$
  select make_date(extract(year from p_jour)::int - case when extract(month from p_jour) >= 9 then 0 else 1 end, 9, 1)
$$;

-- Vétéran : ses 60 ans sont tombés AVANT le début de la saison en cours.
-- Ex. né le 15/03/1966 : 60 ans le 15/03/2026 (saison 2025-26) => vétéran dès le 01/09/2026.
create function public.veteran_selon_age(p_naissance date, p_jour date default public.aujourdhui_paris()) returns boolean
language sql stable as $$
  select (p_naissance + interval '60 years')::date < public.debut_saison(p_jour)
$$;

create function public.profiles_veteran_auto() returns trigger
language plpgsql as $$
begin
  if new.role = 'societaire' then
    new.date_naissance := null;   -- seulement pour les licenciés (et l'admin)
  elsif new.date_naissance is not null then
    new.veteran := public.veteran_selon_age(new.date_naissance);
  end if;
  return new;
end $$;

create trigger profiles_veteran_auto before insert or update on public.profiles
  for each row execute function public.profiles_veteran_auto();

-- Chaque nuit (et au 1er septembre) : mise à jour des vétérans.
create function public.recalculer_veterans() returns int
language sql security definer set search_path = public as $$
  with maj as (
    update public.profiles set veteran = public.veteran_selon_age(date_naissance)
    where date_naissance is not null and role <> 'societaire'
      and veteran is distinct from public.veteran_selon_age(date_naissance)
    returning 1
  )
  select count(*)::int from maj
$$;
revoke execute on function public.recalculer_veterans() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2) Événements « Club »
-- ---------------------------------------------------------------------
insert into public.event_types (code, rubrique, libelle, reserve_licencies, format, ordre, choix_admin)
values ('club', 'club', 'Club', false, 'aucune', 10, true)
on conflict (code) do nothing;

alter table public.events
  add column visibilite text not null default 'tous'
    check (visibilite in ('tous', 'membres', 'licencies', 'societaires', 'choix')),
  add column presence_demandee boolean not null default false,
  -- 3) Programme et tirage (fichiers du stockage « concours »)
  add column programme_chemin text,
  add column programme_type   text,
  add column tirage_chemin    text,
  add column tirage_type      text;
comment on column public.events.visibilite is
  'Événement Club : qui le voit (tous = visiteurs compris ; membres = licenciés et sociétaires ; choix = liste event_invites).';
comment on column public.events.presence_demandee is 'Événement Club : les invités répondent présent ou absent.';

-- Personnes conviées (visibilité « choix »).
create table public.event_invites (
  event_id   uuid not null references public.events (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  primary key (event_id, profile_id)
);
comment on table public.event_invites is 'Événement Club réservé à des personnes choisies par l''admin.';

-- Puis-je voir cet événement ?
create function public.peut_voir_evenement(p_id uuid, p_visibilite text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_visibilite = 'tous' or public.est_admin() or case p_visibilite
    when 'membres'     then public.est_membre()
    when 'licencies'   then public.mon_role() = 'licencie'
    when 'societaires' then public.mon_role() = 'societaire'
    when 'choix'       then exists (select 1 from public.event_invites i
                                    where i.event_id = p_id and i.profile_id = public.mon_profil_id())
    else false end
$$;
revoke execute on function public.peut_voir_evenement(uuid, text) from public;
grant execute on function public.peut_voir_evenement(uuid, text) to anon, authenticated;

drop policy "lecture publique" on public.events;
create policy "lecture selon la visibilité" on public.events for select to anon, authenticated
  using (public.peut_voir_evenement(id, visibilite));

alter table public.event_invites enable row level security;
create policy "invités : lecture admin ou soi-même" on public.event_invites for select to authenticated
  using (public.est_admin() or profile_id = public.mon_profil_id());
create policy "invités : admin ajoute" on public.event_invites for insert to authenticated with check (public.est_admin());
create policy "invités : admin retire" on public.event_invites for delete to authenticated using (public.est_admin());
revoke all on public.event_invites from anon;
grant select, insert, delete on public.event_invites to authenticated;
grant select, insert, update, delete on public.event_invites to service_role;

-- Seule la rubrique Club a une visibilité restreinte et des réponses de présence.
create or replace function public.events_coherence() returns trigger
language plpgsql as $$
declare
  t public.event_types;
begin
  select * into t from public.event_types where code = new.type_code;
  new.rubrique := t.rubrique;
  if t.format = 'aucune' then
    new.inscriptions_ouvertes := false;
    new.date_limite := null;
  end if;
  if new.rubrique <> 'club' then
    new.visibilite := 'tous';
    new.presence_demandee := false;
  end if;
  return new;
end $$;

-- Le journal (lisible par tous, visiteurs compris) ne parle pas des événements privés.
create or replace function public.journal_events() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  autre boolean := false;
begin
  if tg_op = 'DELETE' then
    -- L'événement supprimé n'est plus mis en avant sur l'accueil.
    update public.actualite set journal_id = null
      where journal_id in (select id from public.journal where ref_id = old.id);
    update public.journal set ref_id = null where ref_id = old.id;
    if old.visibilite = 'tous' then
      perform public.noter('evenement', null, 'Événement annulé', old.titre, 'Prévu le ' || public.jour_fr(old.date_debut));
    end if;
    return old;
  end if;
  if new.visibilite <> 'tous' then
    if tg_op = 'UPDATE' and old.visibilite = 'tous' then
      update public.actualite set journal_id = null
        where journal_id in (select id from public.journal where ref_id = new.id);
      delete from public.journal where ref_id = new.id;   -- devenu privé : on retire ses traces
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' or old.visibilite <> 'tous' then
    perform public.noter('evenement', new.id, 'Nouvel événement', new.titre,
      'Le ' || public.jour_fr(new.date_debut) || coalesce(' · ' || new.lieu, ''));
    return new;
  end if;
  -- Modification : une ligne par changement important.
  if new.inscriptions_ouvertes and not old.inscriptions_ouvertes then
    perform public.noter('evenement', new.id, 'Inscriptions ouvertes', new.titre,
      case when new.date_limite is not null then 'Jusqu''au ' || public.jour_fr(new.date_limite) end);
  elsif old.inscriptions_ouvertes and not new.inscriptions_ouvertes then
    -- « Inscriptions ouvertes » n'est plus vrai : on le retire de l'accueil.
    update public.actualite set journal_id = null
      where journal_id in (select id from public.journal where ref_id = new.id and quoi = 'Inscriptions ouvertes');
    perform public.noter('evenement', new.id, 'Inscriptions fermées', new.titre);
  end if;
  if new.date_debut is distinct from old.date_debut or new.date_fin is distinct from old.date_fin
     or new.heure is distinct from old.heure then
    perform public.noter('evenement', new.id, 'Date modifiée', new.titre,
      'Nouvelle date : ' || public.jour_fr(new.date_debut)
      || coalesce(' au ' || public.jour_fr(new.date_fin), '')
      || coalesce(' à ' || replace(to_char(new.heure, 'HH24:MI'), ':', 'h'), ''));
  end if;
  if new.date_limite is distinct from old.date_limite and new.date_limite is not null then
    perform public.noter('evenement', new.id, 'Date limite d''inscription', new.titre,
      'Jusqu''au ' || public.jour_fr(new.date_limite));
  end if;
  if new.lieu is distinct from old.lieu then
    perform public.noter('evenement', new.id, 'Lieu modifié', new.titre, coalesce('Nouveau lieu : ' || new.lieu, 'Lieu à préciser'));
  end if;
  if new.besoin_benevoles and not old.besoin_benevoles then
    perform public.noter('evenement', new.id, 'Besoin de bénévoles', new.titre);
  elsif old.besoin_benevoles and not new.besoin_benevoles then
    update public.actualite set journal_id = null
      where journal_id in (select id from public.journal where ref_id = new.id and quoi = 'Besoin de bénévoles');
  end if;
  if new.programme_chemin is distinct from old.programme_chemin and new.programme_chemin is not null then
    perform public.noter('evenement', new.id, 'Programme publié', new.titre);
  end if;
  if new.tirage_chemin is distinct from old.tirage_chemin and new.tirage_chemin is not null then
    perform public.noter('evenement', new.id, 'Tirage publié', new.titre);
  end if;
  if new.titre is distinct from old.titre or new.description is distinct from old.description
     or new.type_code is distinct from old.type_code then
    autre := true;
  end if;
  if autre then
    perform public.noter('evenement', new.id, 'Informations modifiées', new.titre);
  end if;
  return new;
end $$;

-- Réponses « présent / absent »
create table public.presences (
  event_id   uuid not null references public.events (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  present    boolean not null,
  updated_at timestamptz not null default now(),
  primary key (event_id, profile_id)
);
comment on table public.presences is 'Événement Club : réponse présent / absent de chaque invité.';

alter table public.presences enable row level security;
create policy "présences : lecture admin ou soi-même" on public.presences for select to authenticated
  using (public.est_admin() or profile_id = public.mon_profil_id());
revoke all on public.presences from anon, authenticated;
grant select on public.presences to authenticated;
grant select, insert, update, delete on public.presences to service_role;

-- Répondre (ou changer sa réponse) tant que l'événement n'est pas passé.
create function public.repondre_presence(p_event uuid, p_present boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  moi uuid := public.mon_profil_id();
  ev  public.events;
begin
  if moi is null then raise exception 'Connectez-vous pour répondre.'; end if;
  select * into ev from public.events where id = p_event;
  if not found or not public.peut_voir_evenement(ev.id, ev.visibilite) then
    raise exception 'Cet événement n''existe plus.';
  end if;
  if not ev.presence_demandee then raise exception 'Aucune réponse n''est demandée pour cet événement.'; end if;
  if coalesce(ev.date_fin, ev.date_debut) < public.aujourdhui_paris() then
    raise exception 'Cet événement est passé.';
  end if;
  if p_present is null then raise exception 'Choisissez présent ou absent.'; end if;
  insert into public.presences (event_id, profile_id, present) values (p_event, moi, p_present)
  on conflict (event_id, profile_id) do update set present = excluded.present, updated_at = now();
end $$;
revoke execute on function public.repondre_presence(uuid, boolean) from public, anon;
grant execute on function public.repondre_presence(uuid, boolean) to authenticated;

-- Admin : qui est convié à un événement Club (membres actifs).
create function public.convies_evenement(p_event uuid)
returns table (profile_id uuid, nom text, prenom text, role public.role_membre, auth_user_id uuid)
language sql stable security definer set search_path = public as $$
  select p.id, p.nom, p.prenom, p.role, p.auth_user_id
  from public.events e
  join public.profiles p on p.actif and (
       e.visibilite in ('tous', 'membres')
    or (e.visibilite = 'licencies' and p.role in ('licencie', 'admin'))
    or (e.visibilite = 'societaires' and p.role in ('societaire', 'admin'))
    or (e.visibilite = 'choix' and (p.role = 'admin'
          or exists (select 1 from public.event_invites i where i.event_id = e.id and i.profile_id = p.id))))
  where e.id = p_event
$$;
revoke execute on function public.convies_evenement(uuid) from public, anon, authenticated;
grant execute on function public.convies_evenement(uuid) to service_role;

-- Admin : réponses de présence (avec ceux qui n'ont pas encore répondu).
create function public.presences_evenement(p_event uuid)
returns table (profile_id uuid, nom text, prenom text, present boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_admin() then raise exception 'Réservé à l''administrateur.'; end if;
  return query
    select c.profile_id, c.nom, c.prenom, pr.present
    from public.convies_evenement(p_event) c
    left join public.presences pr on pr.event_id = p_event and pr.profile_id = c.profile_id
    union
    -- une personne retirée de la liste mais qui avait répondu reste visible
    select pr.profile_id, p.nom, p.prenom, pr.present
    from public.presences pr join public.profiles p on p.id = pr.profile_id
    where pr.event_id = p_event
    order by 2, 3;
end $$;
revoke execute on function public.presences_evenement(uuid) from public, anon;
grant execute on function public.presences_evenement(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3) Programme et tirage : stockage privé, lisible par les membres connectés
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('concours', 'concours', false, 20971520, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "concours : lecture par les membres" on storage.objects for select to authenticated
  using (bucket_id = 'concours' and public.est_membre());
create policy "concours : admin ajoute" on storage.objects for insert to authenticated
  with check (bucket_id = 'concours' and public.est_admin());
create policy "concours : admin supprime" on storage.objects for delete to authenticated
  using (bucket_id = 'concours' and public.est_admin());

-- ---------------------------------------------------------------------
-- 4) Mur des photos
-- ---------------------------------------------------------------------
create table public.mur_photos (
  id          uuid primary key default gen_random_uuid(),
  auteur_id   uuid not null references public.profiles (id) on delete cascade,
  auteur_nom  text not null,               -- « Prénom N. » (lisible par les visiteurs)
  legende     text not null check (length(trim(legende)) between 1 and 500),
  photos      text[] not null check (cardinality(photos) between 1 and 10),  -- chemins du stockage « mur »
  statut      text not null default 'attente' check (statut in ('attente', 'validee')),
  created_at  timestamptz not null default now(),
  valide_at   timestamptz
);
comment on table public.mur_photos is
  'Mur des photos : déposées par les membres, visibles par tous après validation (un refus efface le dépôt).';
create index mur_photos_recentes on public.mur_photos (statut, created_at desc);

-- À l'envoi : auteur = moi, en attente de validation.
create function public.mur_photos_depot() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = public.mon_profil_id();
  if not found then raise exception 'Connectez-vous pour déposer une photo.'; end if;
  new.auteur_id := p.id;
  new.auteur_nom := p.prenom || ' ' || left(p.nom, 1) || '.';
  new.legende := trim(new.legende);
  new.statut := 'attente';
  new.created_at := now();
  new.valide_at := null;
  -- Les fichiers doivent être dans MON dossier du stockage.
  if exists (select 1 from unnest(new.photos) c where c not like auth.uid()::text || '/%') then
    raise exception 'Photo invalide.';
  end if;
  return new;
end $$;

create trigger mur_photos_depot before insert on public.mur_photos
  for each row execute function public.mur_photos_depot();

alter table public.mur_photos enable row level security;
create policy "mur : photos validées pour tous, les miennes, tout pour l'admin" on public.mur_photos
  for select to anon, authenticated
  using (statut = 'validee' or public.est_admin() or auteur_id = public.mon_profil_id());
create policy "mur : un membre dépose" on public.mur_photos for insert to authenticated
  with check (public.est_membre());
create policy "mur : l'auteur ou l'admin retire" on public.mur_photos for delete to authenticated
  using (public.est_admin() or auteur_id = public.mon_profil_id());
revoke all on public.mur_photos from anon, authenticated;
grant select on public.mur_photos to anon;
grant select, insert, delete on public.mur_photos to authenticated;
grant select, insert, update, delete on public.mur_photos to service_role;
alter publication supabase_realtime add table public.mur_photos;

-- Stockage public (photos réduites par l'application). Chaque membre écrit dans son dossier.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mur', 'mur', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy "mur : un membre envoie dans son dossier" on storage.objects for insert to authenticated
  with check (bucket_id = 'mur' and public.est_membre() and (storage.foldername(name))[1] = auth.uid()::text);
create policy "mur : l'auteur ou l'admin efface" on storage.objects for delete to authenticated
  using (bucket_id = 'mur' and (public.est_admin() or (storage.foldername(name))[1] = auth.uid()::text));

-- ---------------------------------------------------------------------
-- 5) Visites de l'application (une ligne par téléphone et par jour)
-- ---------------------------------------------------------------------
create table public.visites (
  jour       date not null default public.aujourdhui_paris(),
  appareil   uuid not null,                      -- numéro au hasard gardé sur le téléphone
  profile_id uuid references public.profiles (id) on delete set null,  -- vide = visiteur
  primary key (jour, appareil)
);
comment on table public.visites is 'Ouvertures de l''application, pour les statistiques de l''admin (aucune donnée lisible par les membres).';
create index visites_membres on public.visites (jour, profile_id);
alter table public.visites enable row level security;   -- aucune règle : accès par les fonctions seulement
revoke all on public.visites from anon, authenticated;
grant select, insert, update, delete on public.visites to service_role;

create function public.noter_visite(p_appareil uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.visites (jour, appareil, profile_id)
  values (public.aujourdhui_paris(), p_appareil, public.mon_profil_id())
  on conflict (jour, appareil) do update set profile_id = coalesce(excluded.profile_id, public.visites.profile_id)
$$;
revoke execute on function public.noter_visite(uuid) from public;
grant execute on function public.noter_visite(uuid) to anon, authenticated;

-- Tableau de bord de l'admin : tout en un seul appel.
create function public.tableau_de_bord() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  j      date := public.aujourdhui_paris();
  saison date := public.debut_saison();
  r      jsonb;
begin
  if not public.est_admin() then raise exception 'Réservé à l''administrateur.'; end if;

  select jsonb_build_object(
    'membres', (select jsonb_build_object(
        'licencies',   count(*) filter (where role in ('licencie', 'admin')),
        'societaires', count(*) filter (where role = 'societaire'),
        'avec_compte', count(*) filter (where auth_user_id is not null),
        'veterans',    count(*) filter (where veteran and role <> 'societaire'),
        'sans_naissance', count(*) filter (where role = 'licencie' and date_naissance is null),
        'jamais_connectes', count(*) filter (where auth_user_id is not null and not exists (
            select 1 from auth.users u where u.id = profiles.auth_user_id and u.last_sign_in_at is not null)))
      from public.profiles where actif),
    'periodes', (select jsonb_agg(jsonb_build_object(
          'code', p.code,
          'membres',   (select count(distinct v.profile_id) from public.visites v where v.jour >= p.debut and v.profile_id is not null),
          'visiteurs', (select count(*) from public.visites v where v.jour >= p.debut and v.profile_id is null)) order by p.ordre)
      from (values (1, 'jour', j), (2, 'semaine', j - 6), (3, 'mois', j - 29), (4, 'saison', saison)) as p(ordre, code, debut)),
    'semaines', (select jsonb_agg(jsonb_build_object(
          'debut', s.debut,
          'membres',   (select count(distinct v.profile_id) from public.visites v where v.jour between s.debut and s.debut + 6 and v.profile_id is not null),
          'visiteurs', (select count(*) from public.visites v where v.jour between s.debut and s.debut + 6 and v.profile_id is null)) order by s.debut)
      from (select (date_trunc('week', j)::date - 7 * g) as debut from generate_series(0, 11) g) s),
    'activite', jsonb_build_object(
        'evenements_a_venir', (select count(*) from public.events where coalesce(date_fin, date_debut) >= j),
        'inscriptions_saison', (select count(*) from public.registrations r join public.events e on e.id = r.event_id where e.date_debut >= saison),
        'joueurs_saison', (select count(*) from public.registration_players rp join public.events e on e.id = rp.event_id where e.date_debut >= saison),
        'photos_attente', (select count(*) from public.mur_photos where statut = 'attente'),
        'photos_validees', (select count(*) from public.mur_photos where statut = 'validee'),
        'telephones_notifies', (select count(*) from public.abonnements_push),
        'membres_notifies', (select count(distinct auth_user_id) from public.abonnements_push where auth_user_id is not null)),
    'prochains', (select coalesce(jsonb_agg(x order by x->>'date_debut'), '[]') from (
        select jsonb_build_object('id', e.id, 'titre', e.titre, 'date_debut', e.date_debut,
                 'inscrits', (select count(*) from public.registrations r where r.event_id = e.id),
                 'joueurs', (select count(*) from public.registration_players rp where rp.event_id = e.id)) x
        from public.events e join public.event_types t on t.code = e.type_code
        where t.format <> 'aucune' and e.date_debut >= j
        order by e.date_debut limit 5) q)
  ) into r;
  return r;
end $$;
revoke execute on function public.tableau_de_bord() from public, anon;
grant execute on function public.tableau_de_bord() to authenticated;

-- ---------------------------------------------------------------------
-- 6) Rappels : la veille d'un concours, à 18 h, pour ceux qui sont inscrits
--    (et ceux qui ont répondu « présent » à un événement Club)
-- ---------------------------------------------------------------------
create table public.rappels_envoyes (
  event_id  uuid primary key references public.events (id) on delete cascade,
  envoye_le timestamptz not null default now()
);
comment on table public.rappels_envoyes is 'Rappels déjà envoyés (un seul par événement).';
alter table public.rappels_envoyes enable row level security;
revoke all on public.rappels_envoyes from anon, authenticated;
grant select, insert, update, delete on public.rappels_envoyes to service_role;

-- Tâches automatiques (pg_cron) ; l'envoi des notifications passe par la fonction « rappels ».
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  perform cron.unschedule(jobname) from cron.job where jobname in ('lbdsj-rappels', 'lbdsj-veterans');
  -- Toutes les heures : la fonction n'envoie qu'à partir de 18 h (heure de Mauves), une seule fois.
  perform cron.schedule('lbdsj-rappels', '5 * * * *', $job$
    select net.http_post(
      url := 'https://ketnvrsflepdfddximws.supabase.co/functions/v1/rappels',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := '{}'::jsonb,
      timeout_milliseconds := 30000)
  $job$);
  -- Chaque nuit à 3 h (UTC) : vétérans de la nouvelle saison.
  perform cron.schedule('lbdsj-veterans', '0 3 * * *', 'select public.recalculer_veterans()');
end $$;
