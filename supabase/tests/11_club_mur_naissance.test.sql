-- =====================================================================
-- Tests : vétéran selon la date de naissance, événements Club (visibilité,
-- présences), mur des photos, visites et tableau de bord.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

delete from public.events;
delete from public.profiles;
delete from public.visites;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a120', 'admin12@test.fr'),
  ('00000000-0000-0000-0000-00000000b120', 'lic12@test.fr'),
  ('00000000-0000-0000-0000-00000000c120', 'lic12b@test.fr'),
  ('00000000-0000-0000-0000-00000000e120', 'soc12@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role, n_licence, categorie, veteran, date_naissance) values
  ('b1200000-0000-0000-0000-00000000a120', '00000000-0000-0000-0000-00000000a120', 'admin12@test.fr', 'ADMIN', 'N', 'admin', null, null, false, null),
  ('b1200000-0000-0000-0000-00000000b120', '00000000-0000-0000-0000-00000000b120', 'lic12@test.fr', 'LICENCIE', 'Luc', 'licencie', 'L1', 'M4', false, '1950-05-01'),
  ('b1200000-0000-0000-0000-00000000c120', '00000000-0000-0000-0000-00000000c120', 'lic12b@test.fr', 'JEUNE', 'Jules', 'licencie', 'L2', 'M3', true, '1990-05-01'),
  ('b1200000-0000-0000-0000-00000000e120', '00000000-0000-0000-0000-00000000e120', 'soc12@test.fr', 'SOC', 'Sam', 'societaire', null, null, false, '1950-01-01');

-- ---------- Vétéran selon l'âge (saison au 1er septembre) ----------
select is(public.debut_saison('2026-12-15'), '2026-09-01'::date, 'Saison 2026-27 : commence le 01/09/2026');
select is(public.debut_saison('2027-03-01'), '2026-09-01'::date, 'En mars, la saison a commencé en septembre de l''année d''avant');
select is(public.veteran_selon_age('1966-03-15', '2026-08-31'), false, '60 ans en mars 2026 : pas encore vétéran en août 2026');
select is(public.veteran_selon_age('1966-03-15', '2026-09-01'), true, '60 ans en mars 2026 : vétéran dès le 01/09/2026');
select is(public.veteran_selon_age('1966-09-10', '2026-12-01'), false, '60 ans le 10/09/2026 (saison en cours) : pas vétéran');
select is(public.veteran_selon_age('1966-09-10', '2027-09-01'), true, '… vétéran à la saison suivante');
select is((select veteran from public.profiles where id = 'b1200000-0000-0000-0000-00000000b120'), true,
  'Fiche : vétéran calculé automatiquement (né en 1950)');
select is((select veteran from public.profiles where id = 'b1200000-0000-0000-0000-00000000c120'), false,
  'Fiche : la case cochée à tort est corrigée par la date de naissance');
select is((select date_naissance from public.profiles where id = 'b1200000-0000-0000-0000-00000000e120'), null,
  'Sociétaire : pas de date de naissance enregistrée');

-- ---------- Événements Club : visibilité ----------
insert into public.events (id, type_code, rubrique, titre, date_debut, visibilite, presence_demandee) values
  ('e1200000-0000-0000-0000-000000000001', 'club', 'club', 'Repas des licenciés', current_date + 5, 'licencies', true),
  ('e1200000-0000-0000-0000-000000000002', 'club', 'club', 'Réunion du bureau', current_date + 5, 'choix', true),
  ('e1200000-0000-0000-0000-000000000003', 'club', 'club', 'Fête du club', current_date + 5, 'tous', false),
  ('e1200000-0000-0000-0000-000000000004', 'sect_simple', 'secteurs', 'Secteur', current_date + 5, 'licencies', true);
insert into public.event_invites (event_id, profile_id) values
  ('e1200000-0000-0000-0000-000000000002', 'b1200000-0000-0000-0000-00000000e120');

select is((select visibilite || '/' || presence_demandee from public.events where id = 'e1200000-0000-0000-0000-000000000004'),
  'tous/false', 'Hors rubrique Club : toujours visible par tous, sans réponse de présence');
select is((select count(*)::int from public.journal where titre in ('Repas des licenciés', 'Réunion du bureau')), 0,
  'Événement privé : absent du journal (lisible par les visiteurs)');
select is((select count(*)::int from public.journal where titre = 'Fête du club'), 1, 'Événement pour tous : dans le journal');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.events where rubrique = 'club'), 1, 'Visiteur : voit seulement l''événement Club pour tous');

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b120","role":"authenticated"}';
select is((select string_agg(titre, ',' order by titre) from public.events where rubrique = 'club'),
  'Fête du club,Repas des licenciés', 'Licencié : voit l''événement des licenciés, pas la réunion sur invitation');
select lives_ok($$ select public.repondre_presence('e1200000-0000-0000-0000-000000000001', true) $$, 'Licencié : répond présent');
select lives_ok($$ select public.repondre_presence('e1200000-0000-0000-0000-000000000001', false) $$, 'Licencié : change d''avis');
select is((select present from public.presences where event_id = 'e1200000-0000-0000-0000-000000000001'), false, 'La réponse est mise à jour');
select throws_ok($$ select public.repondre_presence('e1200000-0000-0000-0000-000000000002', true) $$,
  'P0001', 'Cet événement n''existe plus.', 'Licencié : ne peut pas répondre à une réunion où il n''est pas convié');
select throws_ok($$ select public.repondre_presence('e1200000-0000-0000-0000-000000000003', true) $$,
  'P0001', null, 'Pas de réponse quand l''admin ne l''a pas demandée');
select throws_ok($$ select * from public.presences_evenement('e1200000-0000-0000-0000-000000000001') $$,
  'P0001', null, 'Licencié : ne voit pas la liste des réponses');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000e120","role":"authenticated"}';
select is((select string_agg(titre, ',' order by titre) from public.events where rubrique = 'club'),
  'Fête du club,Réunion du bureau', 'Sociétaire convié : voit la réunion, pas le repas des licenciés');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a120","role":"authenticated"}';
select is((select count(*)::int from public.presences_evenement('e1200000-0000-0000-0000-000000000001')), 3,
  'Admin : liste des conviés (2 licenciés + admin), avec ou sans réponse');
select is((select count(*)::int from public.presences_evenement('e1200000-0000-0000-0000-000000000001') where present is not null), 1,
  'Admin : une réponse reçue');

-- ---------- Mur des photos ----------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b120","role":"authenticated"}';
select lives_ok($$ insert into public.mur_photos (legende, photos, statut)
  values ('Belle partie', array['00000000-0000-0000-0000-00000000b120/a.jpg'], 'validee') $$, 'Licencié : dépose une photo');
select is((select statut || '/' || auteur_nom from public.mur_photos), 'attente/Luc L.', 'Le dépôt attend la validation (statut forcé)');
select throws_ok($$ insert into public.mur_photos (legende, photos) values ('X', array['autre/a.jpg']) $$,
  'P0001', 'Photo invalide.', 'On ne peut déposer que ses propres fichiers');

reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.mur_photos), 0, 'Visiteur : ne voit pas les photos en attente');
reset role;
update public.mur_photos set statut = 'validee';
set local role anon;
select is((select count(*)::int from public.mur_photos), 1, 'Visiteur : voit les photos validées');

-- ---------- Visites et tableau de bord ----------
select lives_ok($$ select public.noter_visite('11111111-1111-1111-1111-111111111111') $$, 'Visiteur : visite notée');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a120","role":"authenticated"}';
select is((public.tableau_de_bord() -> 'periodes' -> 0 ->> 'visiteurs')::int, 1, 'Admin : le tableau de bord compte la visite du jour');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b120","role":"authenticated"}';
select throws_ok($$ select public.tableau_de_bord() $$, 'P0001', null, 'Licencié : pas de tableau de bord');

select * from finish();
rollback;
