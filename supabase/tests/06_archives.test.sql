-- =====================================================================
-- Tests : archives (lecture publique, écriture réservée à l'admin).
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

delete from public.profiles;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a7', 'admin7@test.fr'),
  ('00000000-0000-0000-0000-0000000000b7', 'lic7@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role, n_licence, categorie) values
  ('70000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000a7', 'admin7@test.fr', 'ADMIN', 'N', 'admin', null, null),
  ('70000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000b7', 'lic7@test.fr', 'LIC', 'L', 'licencie', '0700007', 'M3');
insert into public.archives (id, titre, categorie, publie_le, texte) values
  ('90000000-0000-0000-0000-000000000001', 'Championnes de France !', 'championnats_france', '2013-07-07', 'Bravo !');

select throws_ok($$ insert into public.archives (titre, categorie) values ('X', 'inconnue') $$, '23514', null,
  'Catégorie inconnue refusée');

-- ---------- INVITÉ ----------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.archives where id = '90000000-0000-0000-0000-000000000001'), 1,
  'Invité : lit les archives');
select throws_ok($$ insert into public.archives (titre) values ('Pirate') $$, '42501', null, 'Invité : n''ajoute pas d''article');
select throws_ok($$ delete from public.archives $$, '42501', null, 'Invité : ne supprime pas');

-- ---------- LICENCIÉ ----------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b7","role":"authenticated"}';
select is((select count(*)::int from public.archives where id = '90000000-0000-0000-0000-000000000001'), 1,
  'Licencié : lit les archives');
select throws_ok($$ insert into public.archives (titre) values ('Moi') $$, '42501', null, 'Licencié : n''ajoute pas d''article');
update public.archives set titre = 'Modifié' where id = '90000000-0000-0000-0000-000000000001';
select is((select titre from public.archives where id = '90000000-0000-0000-0000-000000000001'), 'Championnes de France !',
  'Licencié : ne modifie pas');

-- ---------- ADMIN ----------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a7","role":"authenticated"}';
select lives_ok($$ insert into public.archives (titre, categorie, texte) values ('Nouvel article', 'actualites', 'Texte') $$,
  'Admin : ajoute un article');
update public.archives set titre = 'Championnes de France 2013 !' where id = '90000000-0000-0000-0000-000000000001';
select is((select titre from public.archives where id = '90000000-0000-0000-0000-000000000001'), 'Championnes de France 2013 !',
  'Admin : modifie un article');
delete from public.archives where id = '90000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.archives where id = '90000000-0000-0000-0000-000000000001'), 0,
  'Admin : supprime un article');

select * from finish();
rollback;
