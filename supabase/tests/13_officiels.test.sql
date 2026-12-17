-- =====================================================================
-- Tests : concours officiels (inscription sur demande), page 12 Heures (contenu_maj).
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

delete from public.registrations;
delete from public.events;
delete from public.profiles;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a140', 'admin14@test.fr'),
  ('00000000-0000-0000-0000-00000000b140', 'lic14@test.fr'),
  ('00000000-0000-0000-0000-00000000c140', 'soc14@test.fr'),
  ('00000000-0000-0000-0000-00000000d140', 'lic14m2@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role, n_licence, categorie, telephone) values
  ('b1400000-0000-0000-0000-00000000a140', '00000000-0000-0000-0000-00000000a140', 'admin14@test.fr', 'ADMIN', 'Anne', 'admin', null, null, null),
  ('b1400000-0000-0000-0000-00000000b140', '00000000-0000-0000-0000-00000000b140', 'lic14@test.fr', 'LICENCIE', 'Léo', 'licencie', 'L14', 'M3', '06 11 22 33 44'),
  ('b1400000-0000-0000-0000-00000000c140', '00000000-0000-0000-0000-00000000c140', 'soc14@test.fr', 'SOCIETAIRE', 'Sam', 'societaire', null, null, '0611223355'),
  ('b1400000-0000-0000-0000-00000000d140', '00000000-0000-0000-0000-00000000d140', 'lic14m2@test.fr', 'SANSDIV', 'Max', 'licencie', 'L15', 'Veteran', '0611223366');

-- ---------- L'événement : réglages forcés par la base ----------
insert into public.events (id, type_code, titre, date_debut, inscriptions_ouvertes, inscription_officiel, formation, repas_midi)
values ('e1400000-0000-0000-0000-000000000001', 'officiel', 'Officiel test', public.aujourdhui_paris() + 10, true, 'tous', 'quadrette', true);
select is((select public.inscriptions_possibles(e) from public.events e where id = 'e1400000-0000-0000-0000-000000000001'), true,
  'Concours officiel avec inscription : inscriptions possibles');
insert into public.events (id, type_code, titre, date_debut, inscriptions_ouvertes, inscription_officiel, formation)
values ('e1400000-0000-0000-0000-000000000002', 'officiel', 'Officiel sans inscription', public.aujourdhui_paris() + 10, true, 'aucune', 'double');
select is((select inscriptions_ouvertes::text || '|' || coalesce(formation, '-') from public.events where id = 'e1400000-0000-0000-0000-000000000002'),
  'false|double', 'Sans inscription : inscriptions forcées fermées');
insert into public.events (id, type_code, titre, date_debut, inscription_officiel, formation)
values ('e1400000-0000-0000-0000-000000000003', 'sect_simple', 'Secteur', public.aujourdhui_paris() + 10, 'tous', 'double');
select is((select inscription_officiel || '|' || coalesce(formation, '-') from public.events where id = 'e1400000-0000-0000-0000-000000000003'),
  'aucune|-', 'Hors concours officiels : pas de réglage « officiel »');

-- ---------- Demandes (appelées par la fonction serveur) ----------
select lives_ok($$ select public.demande_officiel('e1400000-0000-0000-0000-000000000001', 'b1400000-0000-0000-0000-00000000b140', false,
  null, null, null, null, '', null, null, 2, null) $$, 'Licencié : demande avec les infos de sa fiche');
select is((select r.statut || '|' || r.telephone || '|' || r.nb_repas || '|' || p.nom || '|' || p.categorie || '|' || p.capitaine
  from public.registrations r join public.registration_players p on p.registration_id = r.id
  where p.profile_id = 'b1400000-0000-0000-0000-00000000b140'), 'attente|06 11 22 33 44|2|LICENCIE|M3|true',
  'Demande en attente, téléphone et division de la fiche, capitaine');
select throws_ok($$ select public.demande_officiel('e1400000-0000-0000-0000-000000000001', 'b1400000-0000-0000-0000-00000000b140', false,
  null, null, null, null, '', null, null, 0, null) $$, 'P0001', 'Vous êtes déjà inscrit(e) à ce concours.', 'Pas deux fois');
select throws_ok($$ select public.demande_officiel('e1400000-0000-0000-0000-000000000001', 'b1400000-0000-0000-0000-00000000c140', false,
  null, null, null, null, '', null, null, 0, null) $$, 'P0001', 'Les sociétaires ne peuvent pas s''inscrire à ce concours.', 'Sociétaire refusé');
select throws_ok($$ select public.demande_officiel('e1400000-0000-0000-0000-000000000001', 'b1400000-0000-0000-0000-00000000d140', false,
  null, null, null, null, '', null, null, 0, null) $$, 'P0001', null, 'Licencié sans division M3/M4/F3/F4 : refusé');

select lives_ok($$ select public.demande_officiel('e1400000-0000-0000-0000-000000000001', null, false,
  'dupont', 'Jean', 'Boule de Lyon', 'F4', '07 00 00 00 01', 'jean@test.fr', '', 3, 'https://push.test/1') $$, 'Visiteur : demande');
select is((select r.statut || '|' || p.nom || '|' || p.club || '|' || p.categorie || '|' || r.nb_repas || '|' || r.endpoint
  from public.registrations r join public.registration_players p on p.registration_id = r.id where p.club = 'Boule de Lyon'),
  'attente|DUPONT|Boule de Lyon|F4|3|https://push.test/1', 'Visiteur : capitaine, club, division, repas, téléphone à prévenir');
select throws_ok($$ select public.demande_officiel('e1400000-0000-0000-0000-000000000001', null, false,
  'Dupont', 'Jean', 'Boule de Lyon', 'F4', '0700000001', null, null, 0, null) $$, 'P0001', null, 'Même numéro de téléphone : refusé');
select throws_ok($$ select public.demande_officiel('e1400000-0000-0000-0000-000000000001', null, false,
  'Martin', 'Paul', 'Club', 'M2', '0700000002', null, null, 0, null) $$, 'P0001', 'Choisissez la division : M3, M4, F3 ou F4.', 'Division hors liste');
select throws_ok($$ select public.demande_officiel('e1400000-0000-0000-0000-000000000001', null, false,
  'Martin', 'Paul', '', 'M4', '0700000002', null, null, 0, null) $$, 'P0001', 'Indiquez le club.', 'Club obligatoire');
select throws_ok($$ select public.demande_officiel('e1400000-0000-0000-0000-000000000001', null, false,
  'Martin', 'Paul', 'Club', 'M4', '12', null, null, 0, null) $$, 'P0001', null, 'Téléphone obligatoire');

-- Réservé aux licenciés : pas de visiteur.
update public.events set inscription_officiel = 'licencies' where id = 'e1400000-0000-0000-0000-000000000001';
select throws_ok($$ select public.demande_officiel('e1400000-0000-0000-0000-000000000001', null, false,
  'Martin', 'Paul', 'Club', 'M4', '0700000002', null, null, 0, null) $$, 'P0001', null, 'Réservé aux licenciés : visiteur refusé');
select lives_ok($$ select public.demande_officiel('e1400000-0000-0000-0000-000000000001', null, true,
  'Martin', 'Paul', 'Club', 'M4', '0700000002', null, null, 0, null) $$, 'L''admin inscrit quelqu''un quand même');
select is((select statut from public.registrations r join public.registration_players p on p.registration_id = r.id where p.nom = 'MARTIN'),
  'confirmee', 'Inscription de l''admin : directement confirmée');

-- Complet : plus de demande.
update public.events set complet = true, inscription_officiel = 'tous' where id = 'e1400000-0000-0000-0000-000000000001';
select is((select public.inscriptions_possibles(e) from public.events e where id = 'e1400000-0000-0000-0000-000000000001'), false, 'Complet : inscriptions fermées');
select throws_ok($$ select public.demande_officiel('e1400000-0000-0000-0000-000000000001', null, false,
  'Durand', 'Luc', 'Club', 'M4', '0700000003', null, null, 0, null) $$, 'P0001', 'Ce concours est complet.', 'Complet : demande refusée');

-- Personne d'autre que le serveur ne peut appeler la fonction.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b140","role":"authenticated"}';
select throws_ok($$ select public.demande_officiel('e1400000-0000-0000-0000-000000000001', 'b1400000-0000-0000-0000-00000000b140', true,
  'X', 'Y', 'Z', 'M4', '0700000009', null, null, 0, null) $$, '42501', null, 'Un membre ne peut pas appeler la fonction directement');
reset role;

-- ---------- 12 Heures : contenu modifié ----------
update public.twelve_hours_page set contenu_maj = null, blocs = '[]'::jsonb where id = 1;
update public.twelve_hours_page set blocs = '[{"titre":"Rétro","texte":"Voir @[Archives du club]"}]'::jsonb where id = 1;
select isnt((select contenu_maj from public.twelve_hours_page), null, 'Nouveau bloc : heure de modification notée');
update public.twelve_hours_page set contenu_maj = null, repas = 'Paella' where id = 1;
select is((select contenu_maj from public.twelve_hours_page), null, 'Repas modifié : ce n''est pas le contenu de la page');

select * from finish();
rollback;
