-- =====================================================================
-- PHASE 4 : bénévoles, boulodrome, 12 Heures (+ liste d'attente), contact
-- =====================================================================

-- ---------------------------------------------------------------------
-- COIN DES BÉNÉVOLES
-- « Je viens aider le … de ..h à ..h » pour un événement où l'admin a coché
-- « besoin de bénévoles ». Membres seulement (pas les invités).
-- ---------------------------------------------------------------------
create table public.volunteer_slots (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  jour        date not null,
  heure_debut time not null,
  heure_fin   time not null,
  commentaire text check (length(commentaire) <= 500),
  created_at  timestamptz not null default now(),
  constraint fin_apres_debut check (heure_fin > heure_debut)
);

-- Ne peut se proposer que pour un événement qui a besoin de bénévoles.
create function public.evenement_cherche_benevoles(p_event uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select besoin_benevoles from public.events where id = p_event), false)
$$;

alter table public.volunteer_slots enable row level security;
create policy "membres lisent" on public.volunteer_slots for select to authenticated
  using (public.est_membre());
create policy "je me propose" on public.volunteer_slots for insert to authenticated
  with check (public.est_membre() and profile_id = public.mon_profil_id()
              and public.evenement_cherche_benevoles(event_id));
create policy "je modifie la mienne (ou admin)" on public.volunteer_slots for update to authenticated
  using (profile_id = public.mon_profil_id() or public.est_admin())
  with check (profile_id = public.mon_profil_id() or public.est_admin());
create policy "je supprime la mienne (ou admin)" on public.volunteer_slots for delete to authenticated
  using (profile_id = public.mon_profil_id() or public.est_admin());
revoke all on public.volunteer_slots from anon;

-- Liste des bénévoles avec leurs noms (les membres ne lisent pas la table des profils).
create function public.liste_benevoles()
returns table (id uuid, event_id uuid, profile_id uuid, nom text, prenom text,
               jour date, heure_debut time, heure_fin time, commentaire text)
language sql stable security definer set search_path = public as $$
  select v.id, v.event_id, v.profile_id, p.nom, p.prenom, v.jour, v.heure_debut, v.heure_fin, v.commentaire
  from public.volunteer_slots v join public.profiles p on p.id = v.profile_id
  where public.est_membre()
  order by v.jour, v.heure_debut
$$;

-- ---------------------------------------------------------------------
-- OCCUPATION DU BOULODROME
-- Simple annonce : « Je vais jouer le jj/mm de hh à hh ». Membres seulement.
-- ---------------------------------------------------------------------
create table public.court_announcements (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  jour        date not null,
  heure_debut time not null,
  heure_fin   time not null,
  created_at  timestamptz not null default now(),
  constraint fin_apres_debut check (heure_fin > heure_debut)
);

alter table public.court_announcements enable row level security;
create policy "membres lisent" on public.court_announcements for select to authenticated
  using (public.est_membre());
create policy "j'annonce" on public.court_announcements for insert to authenticated
  with check (public.est_membre() and profile_id = public.mon_profil_id());
create policy "je modifie la mienne (ou admin)" on public.court_announcements for update to authenticated
  using (profile_id = public.mon_profil_id() or public.est_admin())
  with check (profile_id = public.mon_profil_id() or public.est_admin());
create policy "je supprime la mienne (ou admin)" on public.court_announcements for delete to authenticated
  using (profile_id = public.mon_profil_id() or public.est_admin());
revoke all on public.court_announcements from anon;

-- Annonces à venir avec les noms.
create function public.liste_annonces()
returns table (id uuid, profile_id uuid, nom text, prenom text, jour date, heure_debut time, heure_fin time)
language sql stable security definer set search_path = public as $$
  select a.id, a.profile_id, p.nom, p.prenom, a.jour, a.heure_debut, a.heure_fin
  from public.court_announcements a join public.profiles p on p.id = a.profile_id
  where public.est_membre() and a.jour >= public.aujourdhui_paris()
  order by a.jour, a.heure_debut
$$;

revoke execute on function public.liste_benevoles() from public, anon;
revoke execute on function public.liste_annonces() from public, anon;
grant execute on function public.liste_benevoles() to authenticated;
grant execute on function public.liste_annonces() to authenticated;

-- ---------------------------------------------------------------------
-- PAGE 12 HEURES BOULISTES (une seule ligne, vide au départ)
-- ---------------------------------------------------------------------
create table public.twelve_hours_page (
  id             int primary key default 1 check (id = 1),
  affiche_path   text,        -- chemin de l'image dans le stockage "affiches"
  date_evenement date,
  date_fin       date,
  horaires       text,
  repas          text,
  tirage         text,
  blocs          jsonb not null default '[]'::jsonb, -- [{ "titre": "...", "texte": "..." }]
  updated_at     timestamptz not null default now(),
  check (jsonb_typeof(blocs) = 'array')
);
insert into public.twelve_hours_page (id) values (1); -- ligne vide : l'admin remplit tout

create trigger twelve_hours_updated_at before update on public.twelve_hours_page
  for each row execute function public.maj_updated_at();

alter table public.twelve_hours_page enable row level security;
create policy "lecture publique" on public.twelve_hours_page for select to anon, authenticated using (true);
create policy "admin modifie" on public.twelve_hours_page for update to authenticated
  using (public.est_admin()) with check (public.est_admin());
revoke insert, update, delete on public.twelve_hours_page from anon;

-- ---------------------------------------------------------------------
-- LISTE D'ATTENTE DU 12 HEURES (formulaire ouvert à tous)
-- Les inscriptions arrivent UNIQUEMENT par l'Edge Function "formulaire-public"
-- (anti-spam). Seul l'admin peut lire la liste.
-- ---------------------------------------------------------------------
create table public.twelve_hours_waitlist (
  id         uuid primary key default gen_random_uuid(),
  nom        text not null,
  prenom     text not null,
  categorie  text,
  email      text,
  club       text,
  telephone  text,
  created_at timestamptz not null default now()
);
alter table public.twelve_hours_waitlist enable row level security;
create policy "admin lit" on public.twelve_hours_waitlist for select to authenticated using (public.est_admin());
create policy "admin supprime" on public.twelve_hours_waitlist for delete to authenticated using (public.est_admin());
revoke all on public.twelve_hours_waitlist from anon;
revoke insert, update on public.twelve_hours_waitlist from authenticated;

-- ---------------------------------------------------------------------
-- MESSAGES DE CONTACT (toujours enregistrés, même si l'e-mail échoue)
-- ---------------------------------------------------------------------
create table public.contact_messages (
  id           uuid primary key default gen_random_uuid(),
  nom          text not null,
  prenom       text not null,
  contact      text not null,  -- e-mail ou téléphone pour la réponse
  message      text not null,
  email_envoye boolean not null default false,
  lu           boolean not null default false,
  created_at   timestamptz not null default now()
);
alter table public.contact_messages enable row level security;
create policy "admin lit" on public.contact_messages for select to authenticated using (public.est_admin());
create policy "admin marque lu" on public.contact_messages for update to authenticated
  using (public.est_admin()) with check (public.est_admin());
create policy "admin supprime" on public.contact_messages for delete to authenticated using (public.est_admin());
revoke all on public.contact_messages from anon;
revoke insert on public.contact_messages from authenticated;

-- ---------------------------------------------------------------------
-- ANTI-SPAM : traces des envois (adresse IP hachée, jamais en clair).
-- Utilisée seulement par l'Edge Function ; personne ne peut la lire.
-- ---------------------------------------------------------------------
create table public.rate_limits (
  id         bigint generated always as identity primary key,
  ip_hash    text not null,
  formulaire text not null,
  created_at timestamptz not null default now()
);
create index rate_limits_recherche on public.rate_limits (ip_hash, formulaire, created_at);
alter table public.rate_limits enable row level security; -- aucune règle = aucun accès
revoke all on public.rate_limits from anon, authenticated;

-- ---------------------------------------------------------------------
-- STOCKAGE DE L'AFFICHE (image publique, téléversée par l'admin)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('affiches', 'affiches', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "affiches : admin ajoute" on storage.objects for insert to authenticated
  with check (bucket_id = 'affiches' and public.est_admin());
create policy "affiches : admin modifie" on storage.objects for update to authenticated
  using (bucket_id = 'affiches' and public.est_admin());
create policy "affiches : admin supprime" on storage.objects for delete to authenticated
  using (bucket_id = 'affiches' and public.est_admin());
create policy "affiches : admin liste" on storage.objects for select to authenticated
  using (bucket_id = 'affiches' and public.est_admin());
