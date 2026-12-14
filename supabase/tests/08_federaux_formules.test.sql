-- =====================================================================
-- Tests : fédéraux sans catégorie côté admin ; le licencié choisit sa formule
-- (Simple F3 / Simple F4, Double F3 / Double F4, Quadrette M3 / Triple féminin).
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

delete from public.events;
delete from public.profiles;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a9', 'admin9@test.fr'),
  ('00000000-0000-0000-0000-0000000000c9', 'lic9@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role, n_licence, categorie) values
  ('90000000-0000-0000-0000-0000000000a9', '00000000-0000-0000-0000-0000000000a9', 'admin9@test.fr', 'ADMIN', 'N', 'admin', null, null),
  ('90000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-0000000000c9', 'lic9@test.fr', 'LIC', 'Lea', 'licencie', 'L9', 'F4');

insert into public.events (id, type_code, rubrique, titre, date_debut, inscriptions_ouvertes) values
  ('91000000-0000-0000-0000-000000000001', 'fed_evt_simple', 'federaux', 'Fédéral simple', current_date + 10, true),
  ('91000000-0000-0000-0000-000000000002', 'fed_evt_double', 'federaux', 'Fédéral double', current_date + 10, true),
  ('91000000-0000-0000-0000-000000000003', 'fed_evt_mixte', 'federaux', 'Double mixte', current_date + 10, true),
  ('91000000-0000-0000-0000-000000000004', 'fed_evt_quadrette', 'federaux', 'Quadrette / Triple', current_date + 10, true);

-- ---------- Configuration ----------
select is((select formules from public.event_types where code = 'fed_evt_simple'), '{fed_simple,fed_simple_f4}'::text[],
  'Fédéral simple : choix Simple F3 ou Simple F4');
select is((select formules from public.event_types where code = 'fed_evt_quadrette'), '{fed_quadrette_m3,fed_triple}'::text[],
  'Quadrette / Triple féminin : choix Quadrette M3 ou Triple féminin');
select is((select count(*)::int from public.event_types where rubrique = 'federaux' and choix_admin), 5,
  'Admin : 5 types fédéraux proposés, sans catégorie');
select is((select veterans_seulement from public.event_types where code = 'fed_evt_veterans'), true, 'Fédéral vétérans : avec inscription, réservé aux vétérans');

-- ---------- Licencié ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c9","role":"authenticated"}';

select throws_ok($$ select public.inscrire('91000000-0000-0000-0000-000000000001',
  '[{"profile_id":"90000000-0000-0000-0000-0000000000c9"}]') $$,
  'P0001', null, 'Sans choisir de catégorie : refusé');
select throws_ok($$ select public.inscrire('91000000-0000-0000-0000-000000000001',
  '[{"profile_id":"90000000-0000-0000-0000-0000000000c9"}]', true, 0, 'fed_double') $$,
  'P0001', null, 'Une formule d''un autre événement : refusée');
select lives_ok($$ select public.inscrire('91000000-0000-0000-0000-000000000001',
  '[{"profile_id":"90000000-0000-0000-0000-0000000000c9"}]', true, 0, 'fed_simple_f4') $$,
  'Inscription en Simple F4 acceptée');
select throws_ok($$ select public.inscrire('91000000-0000-0000-0000-000000000002',
  '[{"profile_id":"90000000-0000-0000-0000-0000000000c9"}]', true, 0, 'fed_double_f4') $$,
  'P0001', null, 'Double F4 avec un seul joueur : refusé (règles de la formule)');
select lives_ok($$ select public.inscrire('91000000-0000-0000-0000-000000000002',
  '[{"profile_id":"90000000-0000-0000-0000-0000000000c9","capitaine":true},{"nom":"B","prenom":"C","n_licence":"7","club":"Autre club","categorie":"F4"}]', true, 0, 'fed_double_f4') $$,
  'Inscription en Double F4 à deux acceptée');
select throws_ok($$ select public.inscrire('91000000-0000-0000-0000-000000000003',
  '[{"profile_id":"90000000-0000-0000-0000-0000000000c9"}]') $$,
  'P0001', null, 'Double mixte : pas d''inscription dans l''application');

reset role;
select is((select type_code from public.registrations where event_id = '91000000-0000-0000-0000-000000000001'), 'fed_simple_f4',
  'La formule choisie est enregistrée avec l''inscription');

-- Modification sans repréciser la formule : elle est gardée.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c9","role":"authenticated"}';
select lives_ok($$ select public.modifier_inscription(
  (select id from public.registrations where event_id = '91000000-0000-0000-0000-000000000001'),
  '[{"profile_id":"90000000-0000-0000-0000-0000000000c9"}]') $$,
  'Modification sans repréciser la catégorie : acceptée (la formule est gardée)');

select * from finish();
rollback;
