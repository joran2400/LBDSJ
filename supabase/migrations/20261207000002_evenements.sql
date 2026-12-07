-- =====================================================================
-- PHASE 2 : types d'événements et événements (calendriers)
-- =====================================================================

create type public.rubrique_cal as enum (
  'secteurs', 'federaux', 'championnats_france', 'concours_officiels', 'concours_societaires'
);

-- Comment on s'inscrit à un type d'événement :
--   equipe     : licenciés, une équipe de joueurs (min/max ci-dessous)
--   societaire : licenciés et sociétaires, « je joue » et/ou nombre de repas
--   aucune     : pas d'inscription dans l'application (calendrier seulement)
create type public.format_inscription as enum ('equipe', 'societaire', 'aucune');

-- Date du jour à Mauves (fuseau Europe/Paris).
create function public.aujourdhui_paris() returns date
language sql stable as $$
  select (now() at time zone 'Europe/Paris')::date
$$;

-- =====================================================================
-- TABLE UNIQUE DE CONFIGURATION DES TYPES D'ÉVÉNEMENTS
-- ---------------------------------------------------------------------
-- C'est ICI que sont définis les droits d'inscription de chaque type.
-- Pour changer une règle (ex. nombre de joueurs), modifier la ligne
-- correspondante dans Supabase (Table Editor > event_types).
-- =====================================================================
create table public.event_types (
  code              text primary key,
  rubrique          public.rubrique_cal not null,
  libelle           text not null,
  reserve_licencies boolean not null,          -- true : les sociétaires ne peuvent pas s'inscrire
  format            public.format_inscription not null,
  joueurs_min       int,                       -- inscripteur compris
  joueurs_max       int,
  demande_categorie boolean not null default false, -- la catégorie des joueurs est demandée
  ordre             int not null default 0,     -- ordre d'affichage dans les listes
  check (format <> 'equipe' or (joueurs_min >= 1 and joueurs_max >= joueurs_min))
);

comment on table public.event_types is
  'Configuration unique : rubrique, droits et nombre de joueurs de chaque type d''événement.';

insert into public.event_types
  (code, rubrique, libelle, reserve_licencies, format, joueurs_min, joueurs_max, demande_categorie, ordre) values
  -- Secteurs (réservés aux licenciés)
  ('sect_simple',       'secteurs', 'Simple M3/M4',               true, 'equipe', 1, 1, true,  10),
  ('sect_double',       'secteurs', 'Double M3/M4',               true, 'equipe', 2, 3, true,  20),
  ('sect_double_mixte', 'secteurs', 'Double mixte M3/F3 – M4/F4', true, 'equipe', 2, 3, true,  30),
  ('sect_quadrette',    'secteurs', 'Quadrette M4',               true, 'equipe', 4, 5, false, 40),
  ('sect_veterans',     'secteurs', 'Vétérans',                   true, 'equipe', 4, 5, true,  50),
  -- Fédéraux (réservés aux licenciés)
  ('fed_simple',        'federaux', 'Simple F3/F4',               true, 'equipe', 1, 1, true,  10),
  ('fed_double',        'federaux', 'Double F3/F4',               true, 'equipe', 2, 3, true,  20),
  ('fed_triple',        'federaux', 'Triple féminin F3/F4',       true, 'equipe', 3, 4, true,  30),
  -- Concours sociétaires (licenciés ET sociétaires)
  ('soc_but_honneur',   'concours_societaires', 'But d''honneur', false, 'societaire', null, null, false, 10),
  ('soc_soupe_lard',    'concours_societaires', 'Soupe au lard',  false, 'societaire', null, null, false, 20),
  ('soc_mauves_plats',  'concours_societaires', 'Mauves / Plats', false, 'societaire', null, null, false, 30),
  -- Sans inscription dans l'application
  ('cdf',               'championnats_france', 'Championnat de France', false, 'aucune', null, null, false, 10),
  ('officiel',          'concours_officiels',  'Concours officiel',     false, 'aucune', null, null, false, 10);

alter table public.event_types enable row level security;
-- Tout le monde (invités compris) peut lire la configuration.
create policy "lecture publique" on public.event_types for select to anon, authenticated using (true);
-- Aucune écriture depuis l'application : on modifie dans Supabase directement.

-- =====================================================================
-- ÉVÉNEMENTS
-- =====================================================================
create table public.events (
  id                    uuid primary key default gen_random_uuid(),
  type_code             text not null references public.event_types (code),
  rubrique              public.rubrique_cal not null, -- recopiée automatiquement depuis le type
  titre                 text not null check (length(trim(titre)) > 0),
  date_debut            date not null,
  date_fin              date,                          -- facultative
  heure                 time,
  lieu                  text,
  description           text,
  inscriptions_ouvertes boolean not null default false, -- ouverture / fermeture à la main
  date_limite           date,                          -- après ce jour, fermeture automatique
  besoin_benevoles      boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint fin_apres_debut check (date_fin is null or date_fin >= date_debut)
);

create index events_par_date on public.events (rubrique, date_debut);

-- Avant chaque enregistrement : la rubrique est celle du type, et un type
-- « sans inscription » ne peut pas avoir d'inscriptions ouvertes.
create function public.events_coherence() returns trigger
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
  return new;
end $$;

create trigger events_coherence before insert or update on public.events
  for each row execute function public.events_coherence();
create trigger events_updated_at before update on public.events
  for each row execute function public.maj_updated_at();

-- Les inscriptions sont-elles possibles en ce moment ?
-- (type avec inscription + ouvertes + date limite non dépassée + événement pas encore passé)
-- Utilisable depuis l'application comme une colonne : select=*,inscriptions_possibles
create function public.inscriptions_possibles(e public.events) returns boolean
language sql stable as $$
  select e.inscriptions_ouvertes
     and exists (select 1 from public.event_types t where t.code = e.type_code and t.format <> 'aucune')
     and (e.date_limite is null or e.date_limite >= public.aujourdhui_paris())
     and coalesce(e.date_fin, e.date_debut) >= public.aujourdhui_paris()
$$;

alter table public.events enable row level security;
-- Lecture pour tout le monde, invités compris.
create policy "lecture publique" on public.events for select to anon, authenticated using (true);
-- Création, modification, suppression : administrateur uniquement.
create policy "admin crée" on public.events for insert to authenticated with check (public.est_admin());
create policy "admin modifie" on public.events for update to authenticated using (public.est_admin()) with check (public.est_admin());
create policy "admin supprime" on public.events for delete to authenticated using (public.est_admin());
revoke insert, update, delete on public.events from anon;
revoke insert, update, delete on public.event_types from anon, authenticated;
