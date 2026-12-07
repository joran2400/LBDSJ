-- =====================================================================
-- PHASE 1 : comptes, rôles et règles de sécurité de base
-- =====================================================================
-- Rappel des rôles :
--   invité      = personne non connectée (aucune ligne ici)
--   societaire  = membre non licencié
--   licencie    = membre licencié (n° de licence + catégorie obligatoires)
--   admin       = l'administrateur (un seul)
-- =====================================================================

create type public.role_membre as enum ('societaire', 'licencie', 'admin');
create type public.categorie_joueur as enum ('M3', 'M4', 'F3', 'F4', 'Veteran');

-- ---------------------------------------------------------------------
-- Table des membres. Elle est indépendante des comptes de connexion
-- (auth.users) : une fiche peut exister SANS connexion (auth_user_id vide).
-- ---------------------------------------------------------------------
create table public.profiles (
  id                uuid primary key default gen_random_uuid(),
  auth_user_id      uuid unique references auth.users (id) on delete set null,
  email             text,
  nom               text not null check (length(trim(nom)) > 0),
  prenom            text not null check (length(trim(prenom)) > 0),
  n_licence         text,
  categorie         public.categorie_joueur,
  telephone         text,
  role              public.role_membre not null default 'societaire',
  peut_se_connecter boolean not null default true,
  actif             boolean not null default true,
  doit_changer_mdp  boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  -- Un licencié a obligatoirement un n° de licence et une catégorie.
  constraint licencie_complet check (role <> 'licencie' or (n_licence is not null and categorie is not null)),
  -- Un sociétaire n'a ni n° de licence ni catégorie.
  constraint societaire_sans_licence check (role <> 'societaire' or (n_licence is null and categorie is null)),
  -- Une personne qui peut se connecter a forcément un e-mail.
  constraint connexion_avec_email check (not peut_se_connecter or email is not null)
);

comment on table public.profiles is 'Membres du club (avec ou sans compte de connexion).';

-- Une adresse e-mail ne peut servir qu'à une seule fiche (sans tenir compte des majuscules).
create unique index profiles_email_unique on public.profiles (lower(email)) where email is not null;
-- Il n'y a qu'un seul administrateur.
create unique index profiles_un_seul_admin on public.profiles ((true)) where role = 'admin';

-- Mise à jour automatique de la date de modification.
create function public.maj_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.maj_updated_at();

-- ---------------------------------------------------------------------
-- Fonctions d'aide utilisées par toutes les règles de sécurité (RLS).
-- "security definer" : elles lisent la table profiles sans être
-- elles-mêmes bloquées par la RLS. Elles ne renvoient rien de sensible.
-- ---------------------------------------------------------------------

-- Identifiant de ma fiche membre (NULL si invité ou compte désactivé).
create function public.mon_profil_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.profiles
  where auth_user_id = auth.uid() and actif and peut_se_connecter
$$;

-- Mon rôle (NULL si invité ou compte désactivé).
create function public.mon_role() returns public.role_membre
language sql stable security definer set search_path = public as $$
  select role from public.profiles
  where auth_user_id = auth.uid() and actif and peut_se_connecter
$$;

-- Suis-je l'administrateur ?
create function public.est_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mon_role() = 'admin', false)
$$;

-- Suis-je un membre connecté (sociétaire, licencié ou admin) ?
create function public.est_membre() returns boolean
language sql stable security definer set search_path = public as $$
  select public.mon_role() is not null
$$;

-- Suis-je licencié (ou admin, qui a tous les droits) ?
create function public.est_licencie() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mon_role() in ('licencie', 'admin'), false)
$$;

-- ---------------------------------------------------------------------
-- Règles de sécurité de la table profiles
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;

-- Chacun peut lire SA fiche ; l'admin lit toutes les fiches.
create policy "lire sa fiche ou admin" on public.profiles
  for select to authenticated
  using (auth_user_id = auth.uid() or public.est_admin());

-- Seul l'admin crée, modifie ou supprime des fiches.
-- (En pratique cela passe par l'Edge Function "admin-comptes".)
create policy "admin crée" on public.profiles
  for insert to authenticated with check (public.est_admin());
create policy "admin modifie" on public.profiles
  for update to authenticated using (public.est_admin()) with check (public.est_admin());
create policy "admin supprime" on public.profiles
  for delete to authenticated using (public.est_admin());

-- Les invités (rôle "anon") n'ont aucun droit sur cette table.
revoke all on public.profiles from anon;

-- ---------------------------------------------------------------------
-- Liste des membres pour choisir un coéquipier.
-- Ne renvoie JAMAIS l'e-mail ni le téléphone.
-- ---------------------------------------------------------------------
create function public.liste_membres()
returns table (id uuid, nom text, prenom text, categorie public.categorie_joueur,
               n_licence text, role public.role_membre)
language sql stable security definer set search_path = public as $$
  select p.id, p.nom, p.prenom, p.categorie, p.n_licence, p.role
  from public.profiles p
  where public.est_membre() and p.actif
  order by p.nom, p.prenom
$$;

-- ---------------------------------------------------------------------
-- Après le changement obligatoire du mot de passe (1re connexion),
-- l'application appelle cette fonction pour lever l'obligation.
-- ---------------------------------------------------------------------
create function public.mot_de_passe_change() returns void
language sql volatile security definer set search_path = public as $$
  update public.profiles set doit_changer_mdp = false
  where auth_user_id = auth.uid()
$$;

-- Les fonctions ne sont pas utilisables par les invités, sauf mention contraire.
revoke execute on function public.liste_membres() from public, anon;
revoke execute on function public.mot_de_passe_change() from public, anon;
grant execute on function public.liste_membres() to authenticated;
grant execute on function public.mot_de_passe_change() to authenticated;
