-- =====================================================================
-- Tests : abonnements aux notifications (fonctions serveur uniquement),
--         journal des modifications (automatique), actualité de l'accueil.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

delete from public.profiles;
delete from public.journal;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a8', 'admin8@test.fr'),
  ('00000000-0000-0000-0000-0000000000b8', 'soc8@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role) values
  ('70000000-0000-0000-0000-0000000000a8', '00000000-0000-0000-0000-0000000000a8', 'admin8@test.fr', 'ADMIN', 'N', 'admin'),
  ('70000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-0000000000b8', 'soc8@test.fr', 'SOC', 'S', 'societaire');
insert into public.abonnements_push (endpoint, p256dh, auth, auth_user_id) values
  ('https://push.exemple/1', 'cle', 'secret', '00000000-0000-0000-0000-0000000000b8');
update public.actualite set journal_id = null;

-- ---------- Journal automatique ----------
insert into public.events (id, type_code, titre, date_debut, lieu) values
  ('88000000-0000-0000-0000-000000000001', 'soc_soupe_lard', 'Concours test', '2027-05-01', 'Mauves');
select is((select quoi from public.journal where ref_id = '88000000-0000-0000-0000-000000000001'), 'Nouvel événement',
  'Journal : nouvel événement noté');
update public.events set inscriptions_ouvertes = true, date_limite = '2027-04-25'
  where id = '88000000-0000-0000-0000-000000000001';
select ok(exists(select 1 from public.journal where quoi = 'Inscriptions ouvertes' and detail = 'Jusqu''au 25/04/2027'),
  'Journal : ouverture des inscriptions notée, avec la date limite');
update public.events set date_debut = '2027-05-08' where id = '88000000-0000-0000-0000-000000000001';
select ok(exists(select 1 from public.journal where quoi = 'Date modifiée' and detail like '%08/05/2027%'),
  'Journal : changement de date noté');
update public.events set lieu = 'Tournon' where id = '88000000-0000-0000-0000-000000000001';
select ok(exists(select 1 from public.journal where quoi = 'Lieu modifié'), 'Journal : changement de lieu noté');
insert into public.archives (titre, ancien_lien) values ('Vieil article', 'vieux-lien-test');
select ok(not exists(select 1 from public.journal where titre = 'Vieil article'), 'Journal : les articles importés ne sont pas des nouveautés');
insert into public.archives (id, titre) values ('99000000-0000-0000-0000-000000000001', 'Article neuf');
select ok(exists(select 1 from public.journal where quoi = 'Nouvel article' and titre = 'Article neuf'), 'Journal : nouvel article noté');
update public.twelve_hours_page set tirage = 'Poule A : …' where id = 1;
select ok(exists(select 1 from public.journal where objet = 'douze_heures' and quoi = 'Tirage publié'), 'Journal : tirage des 12 Heures noté');
delete from public.events where id = '88000000-0000-0000-0000-000000000001';
select ok(exists(select 1 from public.journal where quoi = 'Événement annulé' and titre = 'Concours test'), 'Journal : annulation notée');

-- ---------- INVITÉ ----------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select ok((select count(*) from public.journal) > 0, 'Invité : lit le journal (pour l''accueil)');
select throws_ok($$ select * from public.abonnements_push $$, '42501', null, 'Invité : ne lit pas les abonnements');
select throws_ok($$ insert into public.journal (objet, quoi, titre) values ('archive', 'Faux', 'Faux') $$, '42501', null,
  'Invité : n''écrit pas dans le journal');

-- ---------- SOCIÉTAIRE ----------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated"}';
select throws_ok($$ select * from public.abonnements_push $$, '42501', null, 'Sociétaire : ne lit pas les abonnements (même le sien)');
update public.actualite set journal_id = (select id from public.journal limit 1);
select is((select journal_id from public.actualite), null, 'Sociétaire : ne change pas l''actualité');

-- ---------- ADMIN ----------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a8","role":"authenticated"}';
select throws_ok($$ select * from public.abonnements_push $$, '42501', null, 'Admin : les abonnements restent côté serveur');
update public.actualite set journal_id = (select id from public.journal where quoi = 'Inscriptions ouvertes');
select isnt((select journal_id from public.actualite), null, 'Admin : met une modification en actualité');
select throws_ok($$ delete from public.journal $$, '42501', null, 'Admin : le journal ne s''efface pas à la main');

select * from finish();
rollback;
