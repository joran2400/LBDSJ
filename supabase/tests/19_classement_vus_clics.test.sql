-- =====================================================================
-- Tests : classement du quiz, fenêtres déjà vues, clics sur les partenaires.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

delete from public.partenaires;
delete from public.registrations;
delete from public.events;
delete from public.profiles;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a190', 'admin19@test.fr'),
  ('00000000-0000-0000-0000-00000000b190', 'lic19@test.fr'),
  ('00000000-0000-0000-0000-00000000c190', 'soc19@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role, n_licence, categorie, actif, peut_se_connecter) values
  ('b1900000-0000-0000-0000-00000000a190', '00000000-0000-0000-0000-00000000a190', 'admin19@test.fr', 'ADMIN', 'Anne', 'admin', null, null, true, true),
  ('b1900000-0000-0000-0000-00000000b190', '00000000-0000-0000-0000-00000000b190', 'lic19@test.fr', 'BERNARD', 'Lucie', 'licencie', '0700019', 'F3', true, true),
  ('b1900000-0000-0000-0000-00000000c190', '00000000-0000-0000-0000-00000000c190', 'soc19@test.fr', 'MARTIN', 'Sam', 'societaire', null, null, true, true),
  ('b1900000-0000-0000-0000-00000000d190', null, null, 'PARTI', 'Paul', 'societaire', null, null, false, false);
insert into public.partenaires (id, nom, lien) values
  ('51900000-0000-0000-0000-000000000001', 'Avec lien', 'https://exemple.fr'),
  ('51900000-0000-0000-0000-000000000002', 'Sans lien', null);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b190","role":"authenticated"}';
select public.noter_quiz(3), public.noter_quiz(4);
select lives_ok($$ insert into public.deja_vus (profile_id, cle) values ('b1900000-0000-0000-0000-00000000b190', 'badge:Curieux') $$, 'Déjà vu : je note le mien');
select throws_ok($$ insert into public.deja_vus (profile_id, cle) values ('b1900000-0000-0000-0000-00000000c190', 'visite-guidee') $$, '42501', null, 'Déjà vu : pas pour un autre');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000c190","role":"authenticated"}';
select public.noter_quiz(5);
select is((select string_agg(nom || ' ' || bonnes || '/' || questions, ', ') from public.classement_quiz()),
  'MARTIN 5/5, BERNARD 7/10, ADMIN 0/0', 'Classement : par réussite, tout le monde y est d''office, sauf les comptes désactivés');
select is((select nom from public.classement_quiz() where moi), 'MARTIN', 'Classement : ma ligne est repérée');
select is((select count(*)::int from public.deja_vus), 0, 'Déjà vu : je ne vois pas ceux des autres');
select throws_ok($$ select * from public.partenaires_clics $$, '42501', null, 'Clics : table fermée aux membres');
select lives_ok($$ select public.noter_clic_partenaire('51900000-0000-0000-0000-000000000001') $$, 'Clics : un membre est compté');
select is((select count(*)::int from public.clics_partenaires()), 0, 'Clics : un membre ne voit pas les nombres');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select lives_ok($$ select public.noter_clic_partenaire('51900000-0000-0000-0000-000000000001') $$, 'Clics : un visiteur est compté');
select lives_ok($$ select public.noter_clic_partenaire('51900000-0000-0000-0000-000000000002') $$, 'Clics : sans lien, ignoré sans erreur');
select lives_ok($$ select public.noter_clic_partenaire('51900000-0000-0000-0000-00000000ffff') $$, 'Clics : partenaire inconnu, ignoré sans erreur');
select throws_ok($$ select * from public.classement_quiz() $$, '42501', null, 'Visiteur : pas de classement');
select throws_ok($$ select * from public.clics_partenaires() $$, '42501', null, 'Visiteur : pas de nombres de clics');
select throws_ok($$ select * from public.deja_vus $$, '42501', null, 'Visiteur : pas de fenêtres vues');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a190","role":"authenticated"}';
select is((select total || '/' || trente_jours from public.clics_partenaires()), '2/2', 'Admin : voit les clics');
select is((select count(*)::int from public.clics_partenaires()), 1, 'Admin : rien pour le partenaire sans lien');

select * from finish();
rollback;
