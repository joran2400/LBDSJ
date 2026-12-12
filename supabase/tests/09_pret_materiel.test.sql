-- =====================================================================
-- Tests : prêt de matériel (réservé aux personnes choisies par l'admin).
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

delete from public.profiles;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000aa', 'admin10@test.fr'),
  ('00000000-0000-0000-0000-0000000000bb', 'resp1@test.fr'),
  ('00000000-0000-0000-0000-0000000000cc', 'resp2@test.fr'),
  ('00000000-0000-0000-0000-0000000000dd', 'autre@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role, n_licence, categorie) values
  ('a0000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000aa', 'admin10@test.fr', 'ADMIN', 'N', 'admin', null, null),
  ('a0000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000000bb', 'resp1@test.fr', 'UN', 'Resp', 'societaire', null, null),
  ('a0000000-0000-0000-0000-0000000000cc', '00000000-0000-0000-0000-0000000000cc', 'resp2@test.fr', 'DEUX', 'Resp', 'licencie', 'L1', 'M3'),
  ('a0000000-0000-0000-0000-0000000000dd', '00000000-0000-0000-0000-0000000000dd', 'autre@test.fr', 'AUTRE', 'Membre', 'licencie', 'L2', 'M4');

-- ---------- Admin : choisit les responsables ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000aa","role":"authenticated"}';
select lives_ok($$ insert into public.materiel_responsables (profile_id) values
  ('a0000000-0000-0000-0000-0000000000bb'), ('a0000000-0000-0000-0000-0000000000cc') $$,
  'Admin : choisit les personnes autorisées');

-- ---------- Membre non choisi ----------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000dd","role":"authenticated"}';
select is(public.peut_gerer_materiel(), false, 'Membre non choisi : pas d''accès');
select throws_ok($$ insert into public.prets_materiel (materiel, emprunteur_prenom, emprunteur_nom, cree_par)
  values ('Boules', 'A', 'B', 'a0000000-0000-0000-0000-0000000000dd') $$, '42501', null,
  'Membre non choisi : ne peut pas créer de prêt');
select throws_ok($$ insert into public.materiel_responsables (profile_id) values ('a0000000-0000-0000-0000-0000000000dd') $$,
  '42501', null, 'Membre non choisi : ne peut pas s''ajouter lui-même');

-- ---------- Responsable 1 ----------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000bb","role":"authenticated"}';
select is(public.peut_gerer_materiel(), true, 'Personne choisie : a accès');
select lives_ok($$ insert into public.prets_materiel (materiel, quantite, emprunteur_prenom, emprunteur_nom, date_pret, cree_par)
  values ('Jeu de boules', 2, 'Jean', 'DUPONT', current_date, 'a0000000-0000-0000-0000-0000000000bb') $$,
  'Personne choisie : prête du matériel à une personne extérieure');
select lives_ok($$ insert into public.prets_materiel (materiel, pour_nous, cree_par)
  values ('Mètre', true, 'a0000000-0000-0000-0000-0000000000bb') $$,
  'Personne choisie : emprunte pour elle-même (sans nom)');
select lives_ok($$ insert into public.prets_materiel (materiel, emprunteur_prenom, date_retour_prevue, cree_par)
  values ('Chaises', 'Jean', current_date + 7, 'a0000000-0000-0000-0000-0000000000bb') $$,
  'Club facultatif, date de retour prévue : accepté');
select throws_ok($$ insert into public.prets_materiel (materiel, emprunteur_nom, cree_par)
  values ('Tables', 'Annonay', 'a0000000-0000-0000-0000-0000000000bb') $$,
  '23514', null, 'Sans « Prêté à » : refusé');
select throws_ok($$ insert into public.prets_materiel (materiel, emprunteur_prenom, date_pret, date_retour_prevue, cree_par)
  values ('Tables', 'Jean', current_date, current_date - 1, 'a0000000-0000-0000-0000-0000000000bb') $$,
  '23514', null, 'Retour prévu avant la date du prêt : refusé');

-- ---------- Responsable 2 : ne peut pas déclarer « rendu » (supprimer) le prêt d'un autre ----------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000cc","role":"authenticated"}';
select is((select count(*)::int from public.prets_materiel), 3, 'Personne choisie : voit tous les prêts');
delete from public.prets_materiel where materiel = 'Jeu de boules';
reset role;
select is((select count(*)::int from public.prets_materiel where materiel = 'Jeu de boules'), 1,
  'Une autre personne choisie ne peut pas déclarer rendu le prêt d''un autre');

-- ---------- Créateur : rendu = prêt supprimé ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000bb","role":"authenticated"}';
delete from public.prets_materiel where materiel = 'Jeu de boules';
select throws_ok($$ update public.prets_materiel set materiel = 'Autre' where materiel = 'Mètre' $$,
  '42501', null, 'Un prêt ne peut pas être modifié');
reset role;
select is((select count(*)::int from public.prets_materiel where materiel = 'Jeu de boules'), 0,
  'Le créateur déclare le matériel rendu : le prêt disparaît');

-- ---------- Admin : déclare rendu n'importe quel prêt ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000aa","role":"authenticated"}';
delete from public.prets_materiel where materiel = 'Mètre';
reset role;
select is((select count(*)::int from public.prets_materiel where materiel = 'Mètre'), 0, 'Admin : déclare rendu n''importe quel prêt');

-- ---------- Invité ----------
set local role anon;
select throws_ok($$ select count(*) from public.prets_materiel $$, '42501', null, 'Invité : aucun accès');

select * from finish();
rollback;
