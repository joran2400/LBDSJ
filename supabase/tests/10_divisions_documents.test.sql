-- =====================================================================
-- Tests : divisions, vétérans, capitaine, repas du midi, documents privés,
-- quantité facultative des prêts.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

delete from public.events;
delete from public.profiles;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a110', 'admin11@test.fr'),
  ('00000000-0000-0000-0000-00000000b110', 'm3@test.fr'),
  ('00000000-0000-0000-0000-00000000c110', 'm4@test.fr'),
  ('00000000-0000-0000-0000-00000000d110', 'vet@test.fr'),
  ('00000000-0000-0000-0000-00000000e110', 'soc11@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role, n_licence, categorie, veteran) values
  ('b1100000-0000-0000-0000-00000000a110', '00000000-0000-0000-0000-00000000a110', 'admin11@test.fr', 'ADMIN', 'N', 'admin', null, null, false),
  ('b1100000-0000-0000-0000-00000000b110', '00000000-0000-0000-0000-00000000b110', 'm3@test.fr', 'TROIS', 'Marc', 'licencie', 'L1', 'M3', false),
  ('b1100000-0000-0000-0000-00000000c110', '00000000-0000-0000-0000-00000000c110', 'm4@test.fr', 'QUATRE', 'Max', 'licencie', 'L2', 'M4', false),
  ('b1100000-0000-0000-0000-00000000d110', '00000000-0000-0000-0000-00000000d110', 'vet@test.fr', 'VIEUX', 'Victor', 'licencie', 'L3', 'M4', true),
  ('b1100000-0000-0000-0000-00000000e110', '00000000-0000-0000-0000-00000000e110', 'soc11@test.fr', 'SOC', 'Sam', 'societaire', null, null, false);

insert into public.events (id, type_code, rubrique, titre, date_debut, inscriptions_ouvertes, repas_midi) values
  ('e1100000-0000-0000-0000-000000000001', 'sect_simple_m4', 'secteurs', 'Simple M4', current_date + 10, true, false),
  ('e1100000-0000-0000-0000-000000000002', 'sect_double', 'secteurs', 'Double M3', current_date + 10, true, true),
  ('e1100000-0000-0000-0000-000000000003', 'sect_veterans', 'secteurs', 'Vétérans M4', current_date + 10, true, false),
  ('e1100000-0000-0000-0000-000000000004', 'sect_double_m4', 'secteurs', 'Double M4', current_date + 10, true, false);

-- ---------- Divisions ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b110","role":"authenticated"}';
select throws_ok($$ select public.inscrire('e1100000-0000-0000-0000-000000000001',
  '[{"profile_id":"b1100000-0000-0000-0000-00000000b110"}]') $$,
  'P0001', 'Marc TROIS (M3) ne peut pas jouer dans ce concours : réservé aux M4.', 'Simple M4 : un M3 est refusé');
select throws_ok($$ select public.inscrire('e1100000-0000-0000-0000-000000000001',
  '[{"profile_id":"b1100000-0000-0000-0000-00000000b110","categorie":"M4"}]') $$,
  'P0001', null, 'La division d''un membre vient de sa fiche (pas modifiable à l''inscription)');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000c110","role":"authenticated"}';
select lives_ok($$ select public.inscrire('e1100000-0000-0000-0000-000000000001',
  '[{"profile_id":"b1100000-0000-0000-0000-00000000c110"}]') $$, 'Simple M4 : un M4 est accepté');
select throws_ok($$ select public.inscrire('e1100000-0000-0000-0000-000000000002',
  '[{"profile_id":"b1100000-0000-0000-0000-00000000c110","capitaine":true},{"nom":"X","prenom":"Y","n_licence":"9","club":"Autre club","categorie":"M4"}]') $$,
  'P0001', 'Il faut au moins un joueur M3 dans l''équipe.', 'Double M3 : deux M4 refusés (il faut au moins un M3)');
select throws_ok($$ select public.inscrire('e1100000-0000-0000-0000-000000000002',
  '[{"profile_id":"b1100000-0000-0000-0000-00000000c110","capitaine":true},{"nom":"X","prenom":"Y","n_licence":"9","club":"Autre club","categorie":"F3"}]') $$,
  'P0001', null, 'Double M3 : un joueur extérieur F3 est refusé');

-- ---------- Club d'un joueur extérieur ----------
select throws_ok($$ select public.inscrire('e1100000-0000-0000-0000-000000000002',
  '[{"profile_id":"b1100000-0000-0000-0000-00000000c110","capitaine":true},{"nom":"X","prenom":"Y","n_licence":"9","categorie":"M3"}]') $$,
  'P0001', null, 'Joueur d''un autre club sans club : refusé');

-- ---------- Capitaine ----------
select throws_ok($$ select public.inscrire('e1100000-0000-0000-0000-000000000002',
  '[{"profile_id":"b1100000-0000-0000-0000-00000000c110"},{"nom":"X","prenom":"Y","n_licence":"9","club":"Autre club","categorie":"M3"}]') $$,
  'P0001', 'Cochez le capitaine de l''équipe (un seul).', 'Sans capitaine : refusé');
select throws_ok($$ select public.inscrire('e1100000-0000-0000-0000-000000000002',
  '[{"profile_id":"b1100000-0000-0000-0000-00000000c110","capitaine":true},{"nom":"X","prenom":"Y","n_licence":"9","club":"Autre club","categorie":"M3","capitaine":true}]') $$,
  'P0001', null, 'Deux capitaines : refusé');
select lives_ok($$ select public.inscrire('e1100000-0000-0000-0000-000000000002',
  '[{"profile_id":"b1100000-0000-0000-0000-00000000c110","capitaine":true},{"nom":"X","prenom":"Y","n_licence":"9","club":"Autre club","categorie":"M3"}]', true, 2) $$,
  'Double M3 : un M4 (capitaine) et un M3 extérieur, avec 2 repas : accepté');
reset role;
select is((select capitaine from public.registration_players where profile_id = 'b1100000-0000-0000-0000-00000000c110'
           and event_id = 'e1100000-0000-0000-0000-000000000002'), true, 'Le capitaine est enregistré');
select is((select club from public.registration_players where event_id = 'e1100000-0000-0000-0000-000000000002' and profile_id is null), 'Autre club',
  'Le club du joueur extérieur est enregistré');
select is((select nb_repas from public.registrations where event_id = 'e1100000-0000-0000-0000-000000000002'), 2,
  'Repas du midi activé : le nombre de repas est enregistré');
select is((select capitaine from public.registration_players where event_id = 'e1100000-0000-0000-0000-000000000001'), true,
  'Seul dans son équipe : capitaine d''office');

-- Repas non activé sur l'événement : ignoré
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000d110","role":"authenticated"}';
select lives_ok($$ select public.inscrire('e1100000-0000-0000-0000-000000000004',
  '[{"profile_id":"b1100000-0000-0000-0000-00000000d110","capitaine":true},{"nom":"A","prenom":"B","n_licence":"8","club":"Autre club","categorie":"M4"}]', true, 3) $$,
  'Double M4 : un vétéran M4 peut jouer dans un concours non vétéran');
reset role;
select is((select nb_repas from public.registrations where event_id = 'e1100000-0000-0000-0000-000000000004'), 0,
  'Repas non activé : aucun repas enregistré');

-- ---------- Vétérans ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000d110","role":"authenticated"}';
select throws_ok($$ select public.inscrire('e1100000-0000-0000-0000-000000000003',
  '[{"profile_id":"b1100000-0000-0000-0000-00000000d110","capitaine":true},{"profile_id":"b1100000-0000-0000-0000-00000000c110"},
    {"nom":"A","prenom":"B","n_licence":"8","club":"Autre club","categorie":"M4","veteran":true},{"nom":"C","prenom":"D","n_licence":"7","club":"Autre club","categorie":"M4","veteran":true}]') $$,
  'P0001', 'Max QUATRE n''est pas vétéran : ce concours est réservé aux vétérans.', 'Vétérans M4 : un non-vétéran est refusé');
select lives_ok($$ select public.inscrire('e1100000-0000-0000-0000-000000000003',
  '[{"profile_id":"b1100000-0000-0000-0000-00000000d110","capitaine":true},{"nom":"E","prenom":"F","n_licence":"6","club":"Autre club","categorie":"M4","veteran":true},
    {"nom":"A","prenom":"B","n_licence":"8","club":"Autre club","categorie":"M4","veteran":true},{"nom":"C","prenom":"D","n_licence":"7","club":"Autre club","categorie":"M4","veteran":true}]') $$,
  'Vétérans M4 : quatre vétérans M4 acceptés');
reset role;
select is((select count(*)::int from public.liste_membres() where veteran), 1, 'liste_membres : indique qui est vétéran');

-- ---------- Prêt de matériel : quantité facultative ----------
insert into public.materiel_responsables (profile_id) values ('b1100000-0000-0000-0000-00000000b110');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b110","role":"authenticated"}';
select lives_ok($$ insert into public.prets_materiel (materiel, emprunteur_prenom, cree_par)
  values ('Tables', 'Jean', 'b1100000-0000-0000-0000-00000000b110') $$, 'Prêt sans quantité : accepté');

-- ---------- Documents ----------
reset role;
delete from public.documents; -- (les fichiers sans fiche restent invisibles)
insert into public.documents (titre, chemin, type_mime, visible_licencies, visible_societaires, cle) values
  ('RIB', 'rib.pdf', 'application/pdf', true, true, null),
  ('Remboursements', 'remb.pdf', 'application/pdf', true, false, 'remboursements');
insert into storage.objects (bucket_id, name) values ('documents', 'rib.pdf'), ('documents', 'remb.pdf');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b110","role":"authenticated"}';
select is((select count(*)::int from public.documents), 2, 'Licencié : voit le RIB et le règlement des remboursements');
select is((select count(*)::int from storage.objects where bucket_id = 'documents'), 2, 'Licencié : peut ouvrir les deux fichiers');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000e110","role":"authenticated"}';
select is((select count(*)::int from public.documents), 1, 'Sociétaire : voit seulement le RIB');
select is((select count(*)::int from storage.objects where bucket_id = 'documents'), 1, 'Sociétaire : ne peut pas ouvrir le règlement des remboursements');
select throws_ok($$ insert into public.documents (titre, chemin, type_mime) values ('X', 'x.pdf', 'application/pdf') $$,
  '42501', null, 'Sociétaire : ne peut pas ajouter de document');

set local role anon;
select throws_ok($$ select count(*) from public.documents $$, '42501', null, 'Invité : aucun accès aux documents');
select is((select count(*)::int from storage.objects where bucket_id = 'documents'), 0, 'Invité : aucun fichier');

select * from finish();
rollback;
