-- =====================================================================
-- 1) Boulodrome : RÉSERVATIONS par créneau d'une heure (remplacent « Je vais jouer »).
--    Nombre illimité de personnes par créneau : on voit qui a réservé.
--    Un créneau n'est pas réservable s'il est passé, si l'admin a fermé le boulodrome,
--    ou si un concours a lieu à Mauves ce jour-là (lieu contenant « Mauves », toutes
--    rubriques sauf Club, et les 12 Heures). L'admin peut rouvrir un jour de concours.
-- 2) Concours officiels : nombre de places (équipes) et affichage « 9/32 équipes inscrites »
--    pour tout le monde quand l'admin le coche. Places toutes prises = complet automatique.
-- 3) Événements Club : en plus de « présent / absent », l'admin peut demander
--    « Avec conjoint ? » et le nombre d'accompagnants.
-- 4) Comptes : alerte « cotisation à mettre à jour » envoyée par l'admin à un sociétaire.
-- =====================================================================

-- ---------- 2) Concours officiels : places et affichage du nombre d'équipes ----------
alter table public.events
  add column places_max int check (places_max between 1 and 999),
  add column afficher_equipes boolean not null default false,
  add column presence_conjoint boolean not null default false,
  add column presence_accompagnants boolean not null default false;
comment on column public.events.places_max is 'Concours officiel : nombre maximum d''équipes (complet automatique une fois atteint).';
comment on column public.events.afficher_equipes is 'Concours officiel : tout le monde voit « x/x équipes inscrites » (équipes confirmées).';
comment on column public.events.presence_conjoint is 'Événement Club : la personne présente indique si elle vient avec son conjoint.';
comment on column public.events.presence_accompagnants is 'Événement Club : la personne présente indique son nombre d''accompagnants.';

-- Équipes confirmées par l'admin (concours officiels).
create function public.nb_equipes_confirmees(p_event uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.registrations where event_id = p_event and statut = 'confirmee'
$$;
revoke execute on function public.nb_equipes_confirmees(uuid) from public, anon, authenticated;

-- Colonnes calculées (lues avec l'événement, visiteurs compris) :
--   equipes_validees : nombre d'équipes confirmées, seulement si l'admin a choisi de l'afficher
--   plein            : toutes les places sont prises
create function public.equipes_validees(e public.events) returns int
language sql stable security definer set search_path = public as $$
  select case when e.rubrique = 'concours_officiels' and e.afficher_equipes
    then public.nb_equipes_confirmees(e.id) end
$$;
create function public.plein(e public.events) returns boolean
language sql stable security definer set search_path = public as $$
  select e.rubrique = 'concours_officiels' and e.places_max is not null
     and public.nb_equipes_confirmees(e.id) >= e.places_max
$$;
revoke execute on function public.equipes_validees(public.events) from public;
revoke execute on function public.plein(public.events) from public;
grant execute on function public.equipes_validees(public.events) to anon, authenticated, service_role;
grant execute on function public.plein(public.events) to anon, authenticated, service_role;

create or replace function public.inscriptions_possibles(e public.events) returns boolean
language sql stable as $$
  select e.inscriptions_ouvertes
     and not e.complet
     and not coalesce(public.plein(e), false)
     and (e.inscription_officiel <> 'aucune'
          or exists (select 1 from public.event_types t where t.code = e.type_code and t.format <> 'aucune'))
     and (e.date_limite is null or e.date_limite >= public.aujourdhui_paris())
     and coalesce(e.date_fin, e.date_debut) >= public.aujourdhui_paris()
$$;

create or replace function public.events_coherence() returns trigger
language plpgsql as $$
declare
  t public.event_types;
begin
  select * into t from public.event_types where code = new.type_code;
  new.rubrique := t.rubrique;
  if new.rubrique <> 'concours_officiels' then
    new.inscription_officiel := 'aucune';
    new.formation := null;
  end if;
  if new.inscription_officiel = 'aucune' then
    new.places_max := null;
    new.afficher_equipes := false;
  end if;
  if t.format = 'aucune' and new.inscription_officiel = 'aucune' then
    new.inscriptions_ouvertes := false;
    new.date_limite := null;
    new.complet := false;
  end if;
  if new.rubrique <> 'club' then
    new.visibilite := 'tous';
    new.presence_demandee := false;
  end if;
  if not new.presence_demandee then
    new.presence_conjoint := false;
    new.presence_accompagnants := false;
  end if;
  return new;
end $$;

-- ---------- 3) Événements Club : conjoint et accompagnants ----------
alter table public.presences
  add column avec_conjoint boolean,
  add column nb_accompagnants int check (nb_accompagnants between 0 and 30);
comment on column public.presences.avec_conjoint is 'Présent : vient avec son conjoint (si l''admin le demande).';
comment on column public.presences.nb_accompagnants is 'Présent : nombre d''accompagnants, la personne non comprise (si l''admin le demande).';

drop function public.repondre_presence(uuid, boolean);
create function public.repondre_presence(p_event uuid, p_present boolean,
                                         p_conjoint boolean default null, p_accompagnants int default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  moi uuid := public.mon_profil_id();
  ev  public.events;
  conjoint boolean;
  accomp int;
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
  conjoint := case when p_present and ev.presence_conjoint then coalesce(p_conjoint, false) end;
  accomp := case when p_present and ev.presence_accompagnants then coalesce(p_accompagnants, 0) end;
  if accomp is not null and (accomp < 0 or accomp > 30) then
    raise exception 'Nombre d''accompagnants incorrect (entre 0 et 30).';
  end if;
  insert into public.presences (event_id, profile_id, present, avec_conjoint, nb_accompagnants)
  values (p_event, moi, p_present, conjoint, accomp)
  on conflict (event_id, profile_id) do update
    set present = excluded.present, avec_conjoint = excluded.avec_conjoint,
        nb_accompagnants = excluded.nb_accompagnants, updated_at = now();
end $$;
revoke execute on function public.repondre_presence(uuid, boolean, boolean, int) from public, anon;
grant execute on function public.repondre_presence(uuid, boolean, boolean, int) to authenticated;

drop function public.presences_evenement(uuid);
create function public.presences_evenement(p_event uuid)
returns table (profile_id uuid, nom text, prenom text, present boolean, avec_conjoint boolean, nb_accompagnants int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_admin() then raise exception 'Réservé à l''administrateur.'; end if;
  return query
    select c.profile_id, c.nom, c.prenom, pr.present, pr.avec_conjoint, pr.nb_accompagnants
    from public.convies_evenement(p_event) c
    left join public.presences pr on pr.event_id = p_event and pr.profile_id = c.profile_id
    union
    -- une personne retirée de la liste mais qui avait répondu reste visible
    select pr.profile_id, p.nom, p.prenom, pr.present, pr.avec_conjoint, pr.nb_accompagnants
    from public.presences pr join public.profiles p on p.id = pr.profile_id
    where pr.event_id = p_event
    order by 2, 3;
end $$;
revoke execute on function public.presences_evenement(uuid) from public, anon;
grant execute on function public.presences_evenement(uuid) to authenticated;

-- ---------- 1) Boulodrome : réservations ----------
-- Jours de concours à Mauves que l'admin a malgré tout rouverts.
create table public.ouvertures_boulodrome (
  jour       date primary key,
  created_at timestamptz not null default now()
);
comment on table public.ouvertures_boulodrome is
  'Jours de concours à Mauves où l''admin laisse quand même le boulodrome ouvert aux réservations.';
alter table public.ouvertures_boulodrome enable row level security;
create policy "membres lisent" on public.ouvertures_boulodrome for select to authenticated using (public.est_membre());
create policy "admin ajoute" on public.ouvertures_boulodrome for insert to authenticated with check (public.est_admin());
create policy "admin supprime" on public.ouvertures_boulodrome for delete to authenticated using (public.est_admin());
revoke all on public.ouvertures_boulodrome from anon, authenticated;
grant select, insert, delete on public.ouvertures_boulodrome to authenticated;
grant select, insert, update, delete on public.ouvertures_boulodrome to service_role;

-- Un concours a-t-il lieu à Mauves ce jour-là (et l'admin n'a pas rouvert) ?
create function public.concours_a_mauves(p_jour date) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.ouvertures_boulodrome o where o.jour = p_jour)
     and (exists (select 1 from public.events e
                  where e.rubrique <> 'club' and e.lieu ilike '%mauves%'
                    and p_jour between e.date_debut and coalesce(e.date_fin, e.date_debut))
          or exists (select 1 from public.twelve_hours_page d
                     where d.date_evenement is not null
                       and p_jour between d.date_evenement and coalesce(d.date_fin, d.date_evenement)))
$$;

-- Le créneau (jour, heure de début 0-23) est-il fermé ?
create function public.creneau_ferme(p_jour date, p_heure int) returns boolean
language sql stable security definer set search_path = public as $$
  select public.concours_a_mauves(p_jour)
      or exists (select 1 from public.fermetures_boulodrome f
                 where p_jour between f.jour_debut and f.jour_fin
                   and (f.moment = 'journee'
                        or (f.moment = 'matin' and p_heure < 12)
                        or (f.moment = 'apres_midi' and p_heure >= 12)))
$$;
revoke execute on function public.concours_a_mauves(date) from public, anon;
revoke execute on function public.creneau_ferme(date, int) from public, anon;
grant execute on function public.concours_a_mauves(date) to authenticated, service_role;
grant execute on function public.creneau_ferme(date, int) to authenticated, service_role;

create table public.reservations_boulodrome (
  id         uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  jour       date not null,
  heure      smallint not null check (heure between 0 and 23),
  created_at timestamptz not null default now(),
  unique (profile_id, jour, heure)
);
comment on table public.reservations_boulodrome is
  'Boulodrome : réservation d''un créneau d''une heure (heure = heure de début). Plusieurs personnes par créneau.';
create index reservations_boulodrome_jour on public.reservations_boulodrome (jour);

alter table public.reservations_boulodrome enable row level security;
create policy "membres lisent" on public.reservations_boulodrome for select to authenticated using (public.est_membre());
create policy "je réserve" on public.reservations_boulodrome for insert to authenticated
  with check (
    public.est_membre() and profile_id = public.mon_profil_id()
    and (jour > public.aujourdhui_paris()
         or (jour = public.aujourdhui_paris() and heure >= extract(hour from now() at time zone 'Europe/Paris')))
    and not public.creneau_ferme(jour, heure));
create policy "j'annule la mienne (ou admin)" on public.reservations_boulodrome for delete to authenticated
  using (profile_id = public.mon_profil_id() or public.est_admin());
revoke all on public.reservations_boulodrome from anon, authenticated;
grant select, insert, delete on public.reservations_boulodrome to authenticated;
grant select, insert, update, delete on public.reservations_boulodrome to service_role;

-- Réservations d'une période, avec le nom de chacun.
create function public.liste_reservations(p_du date, p_au date)
returns table (id uuid, profile_id uuid, nom text, prenom text, jour date, heure smallint, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.profile_id, p.nom, p.prenom, r.jour, r.heure, r.created_at
  from public.reservations_boulodrome r join public.profiles p on p.id = r.profile_id
  where public.est_membre() and r.jour between p_du and p_au
  order by r.jour, r.heure, r.created_at
$$;
revoke execute on function public.liste_reservations(date, date) from public, anon;
grant execute on function public.liste_reservations(date, date) to authenticated;

alter publication supabase_realtime add table public.reservations_boulodrome, public.ouvertures_boulodrome;

-- ---------- 4) Alerte cotisation ----------
alter table public.profiles add column alerte_cotisation timestamptz;
comment on column public.profiles.alerte_cotisation is
  'Date de l''alerte « cotisation à mettre à jour » envoyée par l''admin (vide = pas d''alerte). '
  'La personne voit une fenêtre à chaque ouverture de l''application tant que l''admin ne la retire pas.';
