-- =====================================================================
-- 1) Types d'événements séparés par catégorie (demande du club)
--    Secteurs : simple M3 / simple M4, double M3 / double M4 distincts ;
--               double mixte, quadrette (M4) et vétérans inchangés.
--    Fédéraux : simple F3 / simple F4, double F3 / double F4 distincts ;
--               triplette F3/F4 groupée.
--    Les anciens codes sont gardés (ils deviennent la version M3 / F3) :
--    les événements déjà créés ne sont donc pas perdus.
-- 2) Demandes de compte des sociétaires (validées par l'admin).
-- 3) Suivi des réponses aux messages du formulaire de contact.
-- =====================================================================

-- ---------- 1) Types ----------
update public.event_types set libelle = 'Simple M3', ordre = 10 where code = 'sect_simple';
update public.event_types set libelle = 'Double M3', ordre = 20 where code = 'sect_double';
update public.event_types set ordre = 30 where code = 'sect_double_mixte';
update public.event_types set ordre = 40 where code = 'sect_quadrette';
update public.event_types set ordre = 50 where code = 'sect_veterans';
update public.event_types set libelle = 'Simple F3', ordre = 10 where code = 'fed_simple';
update public.event_types set libelle = 'Double F3', ordre = 20 where code = 'fed_double';
update public.event_types set libelle = 'Triplette F3/F4', ordre = 30 where code = 'fed_triple';

insert into public.event_types
  (code, rubrique, libelle, reserve_licencies, format, joueurs_min, joueurs_max, demande_categorie, ordre) values
  ('sect_simple_m4', 'secteurs', 'Simple M4', true, 'equipe', 1, 1, true, 15),
  ('sect_double_m4', 'secteurs', 'Double M4', true, 'equipe', 2, 3, true, 25),
  ('fed_simple_f4',  'federaux', 'Simple F4', true, 'equipe', 1, 1, true, 15),
  ('fed_double_f4',  'federaux', 'Double F4', true, 'equipe', 2, 3, true, 25)
on conflict (code) do nothing;

-- ---------- 2) Demandes de compte ----------
-- Un sociétaire remplit le formulaire « Demander un compte » : son compte de connexion
-- est créé BLOQUÉ (il ne peut pas se connecter) et une demande apparaît chez l'admin.
-- L'admin valide (la fiche est créée et le compte débloqué) ou refuse (tout est effacé).
-- Le mot de passe n'est jamais enregistré ici : seul Supabase Auth le garde, chiffré.
create table public.demandes_compte (
  id           uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users (id) on delete cascade,
  nom          text not null check (length(trim(nom)) > 0),
  prenom       text not null check (length(trim(prenom)) > 0),
  email        text not null,
  telephone    text,
  created_at   timestamptz not null default now()
);
comment on table public.demandes_compte is
  'Demandes de compte sociétaire en attente de validation par l''administrateur.';

alter table public.demandes_compte enable row level security;
-- Lecture par l'admin seulement ; ajout / validation / refus par les fonctions serveur.
create policy "demandes : lecture admin" on public.demandes_compte
  for select to authenticated using (public.est_admin());

revoke all on public.demandes_compte from anon;
revoke insert, update, delete on public.demandes_compte from authenticated;
grant select on public.demandes_compte to authenticated;
grant select, insert, update, delete on public.demandes_compte to service_role;

-- ---------- 3) Réponses aux messages ----------
alter table public.contact_messages
  add column repondu_le timestamptz,   -- date de la réponse de l'admin
  add column reponse    text;          -- texte de la réponse (mémoire pour l'admin)
