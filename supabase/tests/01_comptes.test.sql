-- =====================================================================
-- Tests des droits sur les comptes (Phase 1)
-- Lancer avec : npm run test:db   (Supabase local démarré : npx supabase start)
-- Tout est annulé à la fin (rollback) : la base n'est pas modifiée.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- ---------- Préparation : 4 personnes ----------
-- On part d'une base sans membres (annulé à la fin du test).
delete from public.profiles;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@test.fr'),
  ('00000000-0000-0000-0000-0000000000b1', 'societaire@test.fr'),
  ('00000000-0000-0000-0000-0000000000c1', 'licencie@test.fr'),
  ('00000000-0000-0000-0000-0000000000d1', 'desactive@test.fr');

insert into public.profiles (id, auth_user_id, email, nom, prenom, role, n_licence, categorie, telephone) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'admin@test.fr', 'ADMIN', 'Alice', 'admin', null, null, '0600000001'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'societaire@test.fr', 'SOCIETAIRE', 'Bob', 'societaire', null, null, '0600000002'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'licencie@test.fr', 'LICENCIE', 'Chloé', 'licencie', '0712345', 'M3', '0600000003'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'desactive@test.fr', 'DESACTIVE', 'Dan', 'licencie', '0799999', 'M4', null);
update public.profiles set actif = false where id = '10000000-0000-0000-0000-0000000000d1';

-- Fiche SANS connexion
insert into public.profiles (id, nom, prenom, role, peut_se_connecter)
values ('10000000-0000-0000-0000-0000000000e1', 'SANSMAIL', 'Eve', 'societaire', false);

-- ---------- Règles de cohérence des fiches ----------
select throws_ok(
  $$ insert into public.profiles (nom, prenom, role, peut_se_connecter) values ('X', 'Y', 'licencie', false) $$,
  '23514', null, 'Un licencié sans n° de licence ni catégorie est refusé');

select throws_ok(
  $$ insert into public.profiles (nom, prenom, role, n_licence, categorie, peut_se_connecter) values ('X', 'Y', 'societaire', '123', 'M3', false) $$,
  '23514', null, 'Un sociétaire avec un n° de licence est refusé');

select throws_ok(
  $$ insert into public.profiles (nom, prenom, role, peut_se_connecter) values ('X', 'Y', 'admin', false) $$,
  '23505', null, 'Un deuxième administrateur est refusé');

select throws_ok(
  $$ insert into public.profiles (nom, prenom, role, peut_se_connecter, email) values ('X', 'Y', 'societaire', false, 'ADMIN@test.fr') $$,
  '23505', null, 'Une adresse e-mail déjà utilisée est refusée (majuscules ignorées)');

-- ---------- INVITÉ (non connecté) ----------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok($$ select * from public.profiles $$, '42501', null,
  'Invité : ne peut pas lire les fiches membres');
select throws_ok($$ insert into public.profiles (nom, prenom) values ('Pirate', 'Jean') $$, '42501', null,
  'Invité : ne peut pas créer de fiche');
select throws_ok($$ select * from public.liste_membres() $$, '42501', null,
  'Invité : ne peut pas obtenir la liste des membres');

-- ---------- SOCIÉTAIRE ----------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select results_eq($$ select email from public.profiles $$, $$ values ('societaire@test.fr') $$,
  'Sociétaire : ne lit que sa propre fiche');
select is(public.mon_role()::text, 'societaire', 'Sociétaire : son rôle est bien reconnu');

update public.profiles set role = 'admin' where id = '10000000-0000-0000-0000-0000000000b1';
select is((select role::text from public.profiles where id = '10000000-0000-0000-0000-0000000000b1'), 'societaire',
  'Sociétaire : ne peut pas se donner le rôle admin');

select is((select count(*)::int from public.liste_membres()), 4,
  'Membre : la liste des membres contient les membres actifs (dont fiche sans connexion)');
select ok((select not (proargnames && array['email', 'telephone']) from pg_proc where proname = 'liste_membres'),
  'La liste des membres ne contient ni e-mail ni téléphone');

-- ---------- COMPTE DÉSACTIVÉ ----------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
select is(public.mon_role(), null, 'Compte désactivé : plus aucun rôle');
select is((select count(*)::int from public.liste_membres()), 0, 'Compte désactivé : ne voit plus la liste des membres');

-- ---------- ADMIN ----------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select count(*)::int from public.profiles), 5, 'Admin : lit toutes les fiches');
update public.profiles set telephone = '0611111111' where id = '10000000-0000-0000-0000-0000000000b1';
select is((select telephone from public.profiles where id = '10000000-0000-0000-0000-0000000000b1'), '0611111111',
  'Admin : peut modifier une fiche');

-- ---------- Changement de mot de passe obligatoire ----------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select public.mot_de_passe_change();
select is((select doit_changer_mdp from public.profiles where auth_user_id = auth.uid()), false,
  'Après changement du mot de passe, l''obligation est levée');

select * from finish();
rollback;
