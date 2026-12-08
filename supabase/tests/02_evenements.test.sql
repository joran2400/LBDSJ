-- =====================================================================
-- Tests des droits sur les événements (Phase 2)
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a2', 'admin2@test.fr'),
  ('00000000-0000-0000-0000-0000000000b2', 'soc2@test.fr');
-- On part d'une base sans membres (annulé à la fin du test).
delete from public.profiles;
insert into public.profiles (auth_user_id, email, nom, prenom, role) values
  ('00000000-0000-0000-0000-0000000000a2', 'admin2@test.fr', 'ADMIN', 'A', 'admin'),
  ('00000000-0000-0000-0000-0000000000b2', 'soc2@test.fr', 'SOC', 'B', 'societaire');

-- Un événement de chaque sorte, créé en tant que propriétaire de la base.
insert into public.events (id, type_code, rubrique, titre, date_debut, inscriptions_ouvertes) values
  ('20000000-0000-0000-0000-000000000001', 'sect_quadrette', 'federaux', 'Quadrette test', current_date + 30, true),
  ('20000000-0000-0000-0000-000000000002', 'cdf', 'secteurs', 'France test', current_date + 60, true);
insert into public.events (id, type_code, rubrique, titre, date_debut, inscriptions_ouvertes, date_limite) values
  ('20000000-0000-0000-0000-000000000003', 'soc_soupe_lard', 'secteurs', 'Soupe limite passée', current_date + 10, true, current_date - 1),
  ('20000000-0000-0000-0000-000000000004', 'sect_simple', 'secteurs', 'Simple passé', current_date - 10, true, null);

-- ---------- Cohérence ----------
select is((select rubrique::text from public.events where id = '20000000-0000-0000-0000-000000000001'), 'secteurs',
  'La rubrique est toujours celle du type (corrigée automatiquement)');
select is((select inscriptions_ouvertes from public.events where id = '20000000-0000-0000-0000-000000000002'), false,
  'Un championnat de France ne peut pas avoir d''inscriptions ouvertes');
select throws_ok(
  $$ insert into public.events (type_code, rubrique, titre, date_debut, date_fin) values ('officiel', 'concours_officiels', 'X', '2027-05-10', '2027-05-09') $$,
  '23514', null, 'Une date de fin avant la date de début est refusée');
select is(
  (select public.inscriptions_possibles(e) from public.events e where id = '20000000-0000-0000-0000-000000000001'), true,
  'Inscriptions possibles : ouvert, sans date limite, à venir');
select is(
  (select public.inscriptions_possibles(e) from public.events e where id = '20000000-0000-0000-0000-000000000003'), false,
  'Date limite dépassée : inscriptions fermées automatiquement');
select is(
  (select public.inscriptions_possibles(e) from public.events e where id = '20000000-0000-0000-0000-000000000004'), false,
  'Événement passé : inscriptions fermées');
select is((select count(*)::int from public.event_types), 17, 'La table de configuration contient les 17 types');

-- ---------- INVITÉ ----------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.events where id::text like '20000000%'), 4, 'Invité : lit les événements');
select is((select count(*)::int from public.event_types), 17, 'Invité : lit les types d''événements');
select throws_ok($$ insert into public.events (type_code, rubrique, titre, date_debut) values ('officiel', 'concours_officiels', 'Pirate', current_date) $$,
  '42501', null, 'Invité : ne peut pas créer d''événement');

-- ---------- SOCIÉTAIRE ----------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_ok($$ insert into public.events (type_code, rubrique, titre, date_debut) values ('officiel', 'concours_officiels', 'Pirate', current_date) $$,
  '42501', null, 'Sociétaire : ne peut pas créer d''événement');
update public.events set titre = 'Piraté' where id = '20000000-0000-0000-0000-000000000001';
delete from public.events where id = '20000000-0000-0000-0000-000000000001';
select is((select titre from public.events where id = '20000000-0000-0000-0000-000000000001'), 'Quadrette test',
  'Sociétaire : ne peut ni modifier ni supprimer un événement');
select throws_ok($$ update public.event_types set joueurs_max = 9 $$, '42501', null,
  'Sociétaire : ne peut pas modifier la configuration des types');

-- ---------- ADMIN ----------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select lives_ok($$ insert into public.events (type_code, rubrique, titre, date_debut) values ('officiel', 'concours_officiels', 'Officiel admin', current_date + 5) $$,
  'Admin : crée un événement');
update public.events set titre = 'Quadrette modifiée' where id = '20000000-0000-0000-0000-000000000001';
select is((select titre from public.events where id = '20000000-0000-0000-0000-000000000001'), 'Quadrette modifiée',
  'Admin : modifie un événement');
delete from public.events where id = '20000000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.events where id = '20000000-0000-0000-0000-000000000002'), 0,
  'Admin : supprime un événement');

select * from finish();
rollback;
