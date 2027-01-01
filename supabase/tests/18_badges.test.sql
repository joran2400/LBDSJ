-- =====================================================================
-- Tests : badges (mes compteurs seulement).
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

delete from public.registrations;
delete from public.events;
delete from public.profiles;
delete from public.visites;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000b180', 'lic18@test.fr'),
  ('00000000-0000-0000-0000-00000000c180', 'soc18@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role, n_licence, categorie) values
  ('b1800000-0000-0000-0000-00000000b180', '00000000-0000-0000-0000-00000000b180', 'lic18@test.fr', 'BERNARD', 'Lucie', 'licencie', '0700018', 'F3'),
  ('b1800000-0000-0000-0000-00000000c180', '00000000-0000-0000-0000-00000000c180', 'soc18@test.fr', 'MARTIN', 'Sam', 'societaire', null, null);
-- Un concours aujourd'hui, un dans 10 jours (pas encore joué), un en attente, deux il y a deux ans.
insert into public.events (id, type_code, titre, date_debut) values
  ('e1800000-0000-0000-0000-000000000001', 'sect_double', 'Auj', public.aujourdhui_paris()),
  ('e1800000-0000-0000-0000-000000000002', 'sect_double', 'Futur', public.aujourdhui_paris() + 10),
  ('e1800000-0000-0000-0000-000000000003', 'sect_double', 'Attente', public.aujourdhui_paris()),
  ('e1800000-0000-0000-0000-000000000004', 'sect_double', 'Ancien 1', public.debut_saison() - 400),
  ('e1800000-0000-0000-0000-000000000005', 'sect_double', 'Ancien 2', public.debut_saison() - 401);
insert into public.registrations (id, event_id, cree_par, statut)
  select replace(id::text, 'e18', 'a18')::uuid, id, 'b1800000-0000-0000-0000-00000000b180',
         case when titre = 'Attente' then 'attente' else 'confirmee' end from public.events;
insert into public.registration_players (registration_id, event_id, profile_id, nom)
  select id, event_id, 'b1800000-0000-0000-0000-00000000b180', 'BERNARD' from public.registrations;
-- Boulodrome : deux créneaux le même jour = un jour. Application : deux téléphones le même jour = un jour.
insert into public.reservations_boulodrome (profile_id, jour, heure, minute) values
  ('b1800000-0000-0000-0000-00000000b180', public.aujourdhui_paris(), 10, 0),
  ('b1800000-0000-0000-0000-00000000b180', public.aujourdhui_paris(), 10, 30);
insert into public.visites (jour, appareil, profile_id) values
  (public.aujourdhui_paris(), gen_random_uuid(), 'b1800000-0000-0000-0000-00000000b180'),
  (public.aujourdhui_paris(), gen_random_uuid(), 'b1800000-0000-0000-0000-00000000b180'),
  (public.aujourdhui_paris() - 1, gen_random_uuid(), 'b1800000-0000-0000-0000-00000000b180');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b180","role":"authenticated"}';
select is((select concours_saison from public.mes_badges()), 1, 'Saison : ni le futur, ni la demande en attente');
select is((select concours_record from public.mes_badges()), 2, 'Record : la meilleure saison');
select is((select boulodrome_saison from public.mes_badges()), 1, 'Boulodrome : des jours, pas des créneaux');
select is((select visites from public.mes_badges()), 2, 'Application : des jours, pas des téléphones');
select lives_ok($$ select public.noter_quiz(5), public.noter_quiz(3) $$, 'Quiz : deux parties notées');
select is((select quiz || '/' || quiz_parfaits from public.mes_badges()), '2/1', 'Quiz : 2 parties, 1 sans faute');
select throws_ok($$ select public.noter_quiz(6) $$, 'P0001', 'Score incorrect.', 'Quiz : score impossible refusé');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000c180","role":"authenticated"}';
select is((select quiz + visites + concours_record + boulodrome_record from public.mes_badges()), 0, 'Un autre membre : seulement les siens');
select is((select count(*)::int from public.mes_badges()), 1, 'Toujours une ligne pour un membre');
set local role anon;
select throws_ok($$ select * from public.mes_badges() $$, '42501', null, 'Visiteur : refusé');

select throws_ok($$ select public.noter_quiz(5) $$, '42501', null, 'Visiteur : quiz non noté');

select * from finish();
rollback;
