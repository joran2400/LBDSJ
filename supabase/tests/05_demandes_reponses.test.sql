-- =====================================================================
-- Tests : demandes de compte des sociétaires, réponses aux messages,
--         nouveaux types séparés par catégorie.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

delete from public.profiles;
delete from public.demandes_compte;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a6', 'admin6@test.fr'),
  ('00000000-0000-0000-0000-0000000000b6', 'soc6@test.fr'),
  ('00000000-0000-0000-0000-0000000000d6', 'demande6@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role) values
  ('70000000-0000-0000-0000-0000000000a6', '00000000-0000-0000-0000-0000000000a6', 'admin6@test.fr', 'ADMIN', 'N', 'admin'),
  ('70000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000b6', 'soc6@test.fr', 'SOC', 'S', 'societaire');
insert into public.demandes_compte (auth_user_id, nom, prenom, email) values
  ('00000000-0000-0000-0000-0000000000d6', 'NOUVEAU', 'Jean', 'demande6@test.fr');
insert into public.contact_messages (id, nom, prenom, contact, message) values
  ('80000000-0000-0000-0000-000000000001', 'MSG', 'Paul', 'p@test.fr', 'Bonjour');

-- ---------- Types séparés ----------
select is((select libelle from public.event_types where code = 'sect_simple'), 'Simple M3', 'Secteur simple M3');
select is((select libelle from public.event_types where code = 'sect_simple_m4'), 'Simple M4', 'Secteur simple M4 distinct');
select is((select libelle from public.event_types where code = 'fed_double_f4'), 'Double F4', 'Fédéral double F4 distinct');
select is((select libelle from public.event_types where code = 'fed_triple'), 'Triple féminin F3/F4', 'Triple féminin F3/F4 (formule de la quadrette)');

-- ---------- INVITÉ ----------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select * from public.demandes_compte $$, '42501', null, 'Invité : ne lit pas les demandes de compte');
select throws_ok($$ insert into public.demandes_compte (auth_user_id, nom, prenom, email)
  values ('00000000-0000-0000-0000-0000000000b6', 'X', 'Y', 'x@y.fr') $$, '42501', null,
  'Invité : ne crée pas de demande directement (passage obligé par le formulaire anti-spam)');

-- ---------- SOCIÉTAIRE ----------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b6","role":"authenticated"}';
select is((select count(*)::int from public.demandes_compte), 0, 'Sociétaire : ne voit aucune demande');
select throws_ok($$ delete from public.demandes_compte $$, '42501', null, 'Sociétaire : ne supprime pas les demandes');
select is((select count(*)::int from public.contact_messages), 0, 'Sociétaire : ne voit pas les messages');

-- ---------- ADMIN ----------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a6","role":"authenticated"}';
select is((select count(*)::int from public.demandes_compte), 1, 'Admin : voit la demande en attente');
update public.contact_messages set repondu_le = now(), reponse = 'Merci, à bientôt', lu = true
  where id = '80000000-0000-0000-0000-000000000001';
select isnt((select repondu_le from public.contact_messages where id = '80000000-0000-0000-0000-000000000001'), null,
  'Admin : enregistre sa réponse à un message');
select throws_ok($$ insert into public.demandes_compte (auth_user_id, nom, prenom, email)
  values ('00000000-0000-0000-0000-0000000000a6', 'X', 'Y', 'x@y.fr') $$, '42501', null,
  'Admin : la validation passe par la fonction serveur, pas par une écriture directe');

select * from finish();
rollback;
