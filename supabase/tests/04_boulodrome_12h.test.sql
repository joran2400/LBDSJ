-- =====================================================================
-- Tests Phase 4 : boulodrome, 12 Heures, liste d'attente, contact
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

delete from public.events;
delete from public.profiles;
delete from public.contact_messages;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a4', 'admin4@test.fr'),
  ('00000000-0000-0000-0000-0000000000b4', 'soc4@test.fr'),
  ('00000000-0000-0000-0000-0000000000c4', 'lic5@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role, n_licence, categorie) values
  ('50000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a4', 'admin4@test.fr', 'ADMIN', 'N', 'admin', null, null),
  ('50000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000b4', 'soc4@test.fr', 'SOC', 'Sophie', 'societaire', null, null),
  ('50000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000c4', 'lic5@test.fr', 'LIC', 'Louis', 'licencie', 'L9', 'M3');
insert into public.twelve_hours_waitlist (nom, prenom, email) values ('ATTENTE', 'Jean', 'j@test.fr');
insert into public.contact_messages (nom, prenom, contact, message) values ('MSG', 'Paul', 'p@test.fr', 'Bonjour');

-- ---------- INVITÉ ----------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select * from public.court_announcements $$, '42501', null, 'Invité : pas d''accès au boulodrome');
select throws_ok($$ select * from public.twelve_hours_waitlist $$, '42501', null, 'Invité : ne lit pas la liste d''attente');
select throws_ok($$ insert into public.twelve_hours_waitlist (nom, prenom) values ('X', 'Y') $$, '42501', null,
  'Invité : n''écrit pas directement dans la liste d''attente (passage obligé par le formulaire anti-spam)');
select throws_ok($$ select * from public.contact_messages $$, '42501', null, 'Invité : ne lit pas les messages');
select throws_ok($$ select * from public.rate_limits $$, '42501', null, 'Invité : ne lit pas l''anti-spam');
select is((select count(*)::int from public.twelve_hours_page), 1, 'Invité : lit la page 12 Heures');
select throws_ok($$ update public.twelve_hours_page set horaires = 'piraté' $$, '42501', null, 'Invité : ne modifie pas la page 12 Heures');

-- ---------- SOCIÉTAIRE ----------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated"}';
select lives_ok($$ insert into public.court_announcements (profile_id, jour, heure_debut, heure_fin)
  values ('50000000-0000-0000-0000-0000000000b4', current_date + 1, '14:00', '17:00') $$, 'Sociétaire : annonce une partie au boulodrome');
select throws_ok($$ insert into public.court_announcements (profile_id, jour, heure_debut, heure_fin)
  values ('50000000-0000-0000-0000-0000000000b4', current_date + 1, '17:00', '14:00') $$, '23514', null, 'Heure de fin avant l''heure de début : refusée');

select is((select count(*)::int from public.twelve_hours_waitlist), 0, 'Sociétaire : ne voit aucune ligne de la liste d''attente');
select is((select count(*)::int from public.contact_messages), 0, 'Sociétaire : ne voit aucun message de contact');

-- ---------- LICENCIÉ : voit les annonces, ne touche pas à celles des autres ----------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select is((select prenom from public.liste_annonces() limit 1), 'Sophie', 'Licencié : voit qui a annoncé une partie');
delete from public.court_announcements;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select is((select count(*)::int from public.court_announcements), 1, 'Licencié : ne peut pas supprimer l''annonce d''un autre');

-- ---------- ADMIN ----------
select is((select count(*)::int from public.twelve_hours_waitlist), 1, 'Admin : lit la liste d''attente');
select is((select count(*)::int from public.contact_messages), 1, 'Admin : lit les messages de contact');
update public.twelve_hours_page set horaires = '8h - 20h';
select is((select horaires from public.twelve_hours_page), '8h - 20h', 'Admin : modifie la page 12 Heures');
delete from public.court_announcements;
select is((select count(*)::int from public.court_announcements), 0, 'Admin : supprime n''importe quelle annonce');

select * from finish();
rollback;
