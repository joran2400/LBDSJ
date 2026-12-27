-- =====================================================================
-- Tests : désinscriptions signalées à l'administrateur.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

delete from public.desinscriptions;
delete from public.registrations;
delete from public.events;
delete from public.profiles;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a160', 'admin16@test.fr'),
  ('00000000-0000-0000-0000-00000000b160', 'soc16@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role) values
  ('b1600000-0000-0000-0000-00000000a160', '00000000-0000-0000-0000-00000000a160', 'admin16@test.fr', 'ADMIN', 'Anne', 'admin'),
  ('b1600000-0000-0000-0000-00000000b160', '00000000-0000-0000-0000-00000000b160', 'soc16@test.fr', 'MARTIN', 'Sam', 'societaire');
insert into public.events (id, type_code, titre, date_debut, inscriptions_ouvertes)
  select 'e1600000-0000-0000-0000-000000000001', code, 'Concours sociétaires', public.aujourdhui_paris() + 10, true
  from public.event_types where format = 'societaire' limit 1;
insert into public.events (id, type_code, titre, date_debut, visibilite, presence_demandee)
  select 'e1600000-0000-0000-0000-000000000002', code, 'Repas du club', public.aujourdhui_paris() + 10, 'membres', true
  from public.event_types where rubrique = 'club' limit 1;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b160","role":"authenticated"}';
select lives_ok($$ select public.inscrire('e1600000-0000-0000-0000-000000000001', '[{"profile_id":"b1600000-0000-0000-0000-00000000b160"}]'::jsonb, true, 1) $$, 'Sociétaire : s''inscrit');
select lives_ok($$ select public.annuler_inscription((select id from public.registrations limit 1)) $$, 'Sociétaire : annule');
select is((select count(*)::int from public.desinscriptions), 0, 'Un membre ne voit pas les désinscriptions');
select public.repondre_presence('e1600000-0000-0000-0000-000000000002', true);
select public.repondre_presence('e1600000-0000-0000-0000-000000000002', false);

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a160","role":"authenticated"}';
select is((select string_agg(quoi || ':' || qui || ':' || titre, ' | ' order by quoi) from public.desinscriptions),
  'club:Sam MARTIN:Repas du club | concours:Sam MARTIN:Concours sociétaires', 'Admin : voit les deux désinscriptions');
select is((select count(*)::int from public.desinscriptions where not vue), 2, 'En rouge tant que pas vues');
-- L'admin qui supprime une inscription : pas de désinscription notée.
select public.inscrire('e1600000-0000-0000-0000-000000000001', '[{"profile_id":"b1600000-0000-0000-0000-00000000b160"}]'::jsonb, true, 0);
select public.annuler_inscription((select id from public.registrations limit 1));
select is((select count(*)::int from public.desinscriptions), 2, 'Ce que fait l''admin ne compte pas');
update public.desinscriptions set vue = true;
select is((select count(*)::int from public.desinscriptions where not vue), 0, 'Admin : marque comme vues');

select * from finish();
rollback;
