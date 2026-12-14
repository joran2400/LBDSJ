-- =====================================================================
-- Tests des inscriptions (Phase 3)
-- Dont les 3 exigences du cahier des charges :
--   - un invité ne peut rien lire/écrire de non public ;
--   - un sociétaire ne peut pas s'inscrire à un secteur ;
--   - personne sauf l'admin ne peut lire les noms des inscrits.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- On part d'une base vide (tout est annulé à la fin du test).
delete from public.events;
delete from public.profiles;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a3', 'admin3@test.fr'),
  ('00000000-0000-0000-0000-0000000000b3', 'soc3@test.fr'),
  ('00000000-0000-0000-0000-0000000000c3', 'lic3@test.fr'),
  ('00000000-0000-0000-0000-0000000000d3', 'lic4@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role, n_licence, categorie) values
  ('30000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a3', 'admin3@test.fr', 'ADMIN', 'Nicolas', 'admin', null, null),
  ('30000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000b3', 'soc3@test.fr', 'SOCIETAIRE', 'Sophie', 'societaire', null, null),
  ('30000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c3', 'lic3@test.fr', 'LICENCIE', 'Louis', 'licencie', 'L1', 'M3'),
  ('30000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000d3', 'lic4@test.fr', 'AUTRE', 'Lucie', 'licencie', 'L2', 'F3');
-- Fiche sans connexion (licencié sans e-mail)
insert into public.profiles (id, nom, prenom, role, n_licence, categorie, peut_se_connecter) values
  ('30000000-0000-0000-0000-0000000000e3', 'SANSMAIL', 'Marcel', 'licencie', 'L3', 'M4', false),
  ('30000000-0000-0000-0000-0000000000f3', 'QUATRE', 'Paul', 'licencie', 'L4', 'M4', false);

insert into public.events (id, type_code, rubrique, titre, date_debut, inscriptions_ouvertes) values
  ('40000000-0000-0000-0000-000000000001', 'sect_double', 'secteurs', 'Double', current_date + 10, true),
  ('40000000-0000-0000-0000-000000000002', 'sect_quadrette', 'secteurs', 'Quadrette', current_date + 10, true),
  ('40000000-0000-0000-0000-000000000003', 'soc_but_honneur', 'concours_societaires', 'But d''honneur', current_date + 10, true),
  ('40000000-0000-0000-0000-000000000004', 'sect_simple', 'secteurs', 'Simple fermé', current_date + 10, false),
  ('40000000-0000-0000-0000-000000000005', 'cdf', 'championnats_france', 'France', current_date + 10, false);

-- =====================================================================
-- SOCIÉTAIRE
-- =====================================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated"}';

select throws_ok(
  $$ select public.inscrire('40000000-0000-0000-0000-000000000001',
       '[{"profile_id":"30000000-0000-0000-0000-0000000000b3"},{"nom":"X","prenom":"Y","n_licence":"9","club":"Autre club","categorie":"M3"}]') $$,
  'P0001', 'Ce concours est réservé aux licenciés.', 'Sociétaire : ne peut pas s''inscrire à un secteur');

select throws_ok(
  $$ select public.inscrire('40000000-0000-0000-0000-000000000003', '[{"profile_id":"30000000-0000-0000-0000-0000000000b3"}]', false, 0) $$,
  'P0001', 'Cochez « Je joue » ou indiquez au moins un repas.', 'Concours sociétaires : ni jeu ni repas refusé');

select lives_ok(
  $$ select public.inscrire('40000000-0000-0000-0000-000000000003', '[{"profile_id":"30000000-0000-0000-0000-0000000000b3"}]', false, 2) $$,
  'Sociétaire : s''inscrit à un concours sociétaires pour le repas seulement');

select is(public.nb_equipes('40000000-0000-0000-0000-000000000003'), null,
  'Sociétaire : aucun nombre d''inscrits pour un concours sociétaires');

select throws_ok($$ insert into public.registrations (event_id) values ('40000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'Sociétaire : ne peut pas écrire directement dans les inscriptions');

-- =====================================================================
-- LICENCIÉ (Louis)
-- =====================================================================
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}';

select throws_ok(
  $$ select public.inscrire('40000000-0000-0000-0000-000000000002',
       '[{"profile_id":"30000000-0000-0000-0000-0000000000c3"},{"profile_id":"30000000-0000-0000-0000-0000000000e3"},{"nom":"EXT","prenom":"Jean","n_licence":"99","club":"Autre club"}]') $$,
  'P0001', 'Il faut 4 ou 5 joueurs pour ce concours (vous compris). Vous en avez indiqué 3.',
  'Quadrette à 3 joueurs : refusée avec un message clair');

select throws_ok(
  $$ select public.inscrire('40000000-0000-0000-0000-000000000001',
       '[{"profile_id":"30000000-0000-0000-0000-0000000000d3","capitaine":true},{"profile_id":"30000000-0000-0000-0000-0000000000e3"}]') $$,
  'P0001', 'Vous devez faire partie de l''équipe que vous inscrivez.', 'Un licencié doit faire partie de son équipe');

select throws_ok(
  $$ select public.inscrire('40000000-0000-0000-0000-000000000004', '[{"profile_id":"30000000-0000-0000-0000-0000000000c3"}]') $$,
  'P0001', 'Les inscriptions à cet événement sont fermées.', 'Inscriptions fermées : refusé');

select throws_ok(
  $$ select public.inscrire('40000000-0000-0000-0000-000000000005', '[{"profile_id":"30000000-0000-0000-0000-0000000000c3"}]') $$,
  'P0001', null, 'Championnat de France : pas d''inscription dans l''application');

select throws_ok(
  $$ select public.inscrire('40000000-0000-0000-0000-000000000001',
       '[{"profile_id":"30000000-0000-0000-0000-0000000000c3"},{"nom":"EXT","prenom":"Jean"}]') $$,
  'P0001', null, 'Joueur d''un autre club sans n° de licence : refusé');

select throws_ok(
  $$ select public.inscrire('40000000-0000-0000-0000-000000000001',
       '[{"profile_id":"30000000-0000-0000-0000-0000000000c3","capitaine":true},{"nom":"EXT","prenom":"Jean","n_licence":"99","club":"Autre club"}]') $$,
  'P0001', 'Indiquez la division de Jean EXT.', 'Double : la division est demandée');

-- Inscription valide : Louis (M3, capitaine) + Marcel (M4, fiche sans connexion) + un joueur d'un autre club (M4).
select lives_ok(
  $$ select public.inscrire('40000000-0000-0000-0000-000000000001',
       '[{"profile_id":"30000000-0000-0000-0000-0000000000c3","capitaine":true},{"profile_id":"30000000-0000-0000-0000-0000000000e3"},{"nom":"EXT","prenom":"Jean","n_licence":"99","club":"Autre club","categorie":"M4"}]') $$,
  'Double à 3 avec un membre sans connexion et un joueur d''un autre club : accepté');

select is((select categorie::text from public.registration_players where profile_id = '30000000-0000-0000-0000-0000000000e3'), 'M4',
  'La catégorie d''un membre du club vient de son compte');

select is(public.nb_equipes('40000000-0000-0000-0000-000000000001'), 1, 'Licencié : voit le nombre d''équipes d''un secteur');

-- =====================================================================
-- LICENCIÉE (Lucie) : ne doit voir AUCUN nom d'inscrit
-- =====================================================================
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d3","role":"authenticated"}';

select is((select count(*)::int from public.registrations), 0, 'Autre licenciée : ne voit pas les inscriptions des autres');
select is((select count(*)::int from public.registration_players), 0, 'Autre licenciée : ne lit aucun nom d''inscrit');
select is(public.nb_equipes('40000000-0000-0000-0000-000000000001'), 1, 'Autre licenciée : voit seulement le nombre');

select throws_ok(
  $$ select public.inscrire('40000000-0000-0000-0000-000000000001',
       '[{"profile_id":"30000000-0000-0000-0000-0000000000e3","capitaine":true},{"profile_id":"30000000-0000-0000-0000-0000000000d3"}]') $$,
  'P0001', 'Marcel SANSMAIL est déjà inscrit(e) à ce concours.', 'Un membre ne peut pas être inscrit deux fois au même concours');

select throws_ok(
  $$ select public.annuler_inscription((select id from public.registrations limit 1)) $$,
  'P0001', null, 'Autre licenciée : ne peut pas annuler l''inscription de quelqu''un d''autre');

-- =====================================================================
-- Retour à Louis : « Mes inscriptions », modification, annulation
-- =====================================================================
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}';
select is((select count(*)::int from public.registration_players), 3, 'Louis : voit les 3 joueurs de sa propre équipe');

-- =====================================================================
-- Marcel (fiche sans connexion) apparaît dans les inscriptions : vérifié par l'admin plus bas.
-- INVITÉ
-- =====================================================================
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select * from public.registrations $$, '42501', null, 'Invité : ne lit pas les inscriptions');
select throws_ok($$ select * from public.registration_players $$, '42501', null, 'Invité : ne lit aucun nom d''inscrit');
select throws_ok($$ select public.nb_equipes('40000000-0000-0000-0000-000000000001') $$, '42501', null, 'Invité : ne voit pas le nombre d''inscrits');
select throws_ok($$ select public.inscrire('40000000-0000-0000-0000-000000000003', '[]') $$, '42501', null, 'Invité : ne peut pas s''inscrire');

-- =====================================================================
-- ADMIN
-- =====================================================================
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';

select is((select count(*)::int from public.registration_players where profile_id = '30000000-0000-0000-0000-0000000000e3'), 1,
  'Admin : voit le membre sans connexion dans les inscriptions');
select is(public.nb_equipes('40000000-0000-0000-0000-000000000003'), 1, 'Admin : voit le nombre d''un concours sociétaires');

select lives_ok(
  $$ select public.inscrire('40000000-0000-0000-0000-000000000004', '[{"profile_id":"30000000-0000-0000-0000-0000000000c3"}]') $$,
  'Admin : inscrit n''importe qui, même quand c''est fermé');

select lives_ok(
  $$ select public.modifier_inscription(
       (select r.id from public.registrations r where r.event_id = '40000000-0000-0000-0000-000000000003'),
       '[{"profile_id":"30000000-0000-0000-0000-0000000000b3"}]', true, 0) $$,
  'Admin : modifie une inscription (joue, sans repas)');

-- Suppression d'un membre : ses inscriptions sont anonymisées
delete from public.profiles where id = '30000000-0000-0000-0000-0000000000e3';
select is((select count(*)::int from public.registration_players where nom = 'Membre supprimé' and profile_id is null and n_licence is null), 1,
  'Suppression d''un membre : il devient « Membre supprimé » dans ses inscriptions');

select lives_ok($$ select public.annuler_inscription((select id from public.registrations where event_id = '40000000-0000-0000-0000-000000000004')) $$,
  'Admin : désinscrit quelqu''un');
select is((select count(*)::int from public.registrations where event_id = '40000000-0000-0000-0000-000000000004'), 0,
  'L''inscription est bien supprimée');

select * from finish();
rollback;
