-- =====================================================================
-- Tests : abonnements aux notifications (fonctions serveur uniquement),
--         journal des modifications (automatique), actualité de l'accueil.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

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
delete from public.journal where id = (select journal_id from public.actualite);
select is((select journal_id from public.actualite), null, 'Admin : effacer la ligne à la une vide l''actualité');

-- Suppression d'un événement à la une : l'actualité disparaît.
insert into public.events (id, type_code, titre, date_debut) values
  ('88000000-0000-0000-0000-000000000002', 'soc_soupe_lard', 'Concours à la une', '2027-06-01');
update public.actualite set journal_id = (select id from public.journal where ref_id = '88000000-0000-0000-0000-000000000002');
delete from public.events where id = '88000000-0000-0000-0000-000000000002';
select is((select journal_id from public.actualite), null, 'Événement supprimé : retiré de l''actualité');

-- Inscriptions fermées : « Inscriptions ouvertes » quitte l'accueil.
insert into public.events (id, type_code, titre, date_debut) values
  ('88000000-0000-0000-0000-000000000003', 'soc_soupe_lard', 'Concours ouvert', '2027-06-02');
update public.events set inscriptions_ouvertes = true where id = '88000000-0000-0000-0000-000000000003';
update public.actualite set journal_id = (select id from public.journal
  where ref_id = '88000000-0000-0000-0000-000000000003' and quoi = 'Inscriptions ouvertes');
update public.events set inscriptions_ouvertes = false where id = '88000000-0000-0000-0000-000000000003';
select is((select journal_id from public.actualite), null, 'Inscriptions fermées : retiré de l''actualité');

-- Fermetures du boulodrome
insert into public.fermetures_boulodrome (jour_debut, jour_fin, motif) values ('2027-07-01', '2027-07-03', 'Travaux');
select ok(public.boulodrome_ferme('2027-07-02', '14:00', '16:00'), 'Fermeture : le 2 juillet est fermé');
select ok(not public.boulodrome_ferme('2027-07-04', '14:00', '16:00'), 'Fermeture : le 4 juillet est ouvert');
insert into public.fermetures_boulodrome (jour_debut, jour_fin, moment) values ('2027-07-10', '2027-07-10', 'matin');
select ok(public.boulodrome_ferme('2027-07-10', '09:00', '11:00'), 'Fermé le matin : partie à 9h refusée');
select ok(not public.boulodrome_ferme('2027-07-10', '14:00', '16:00'), 'Fermé le matin : l''après-midi reste ouvert');

-- ---------- SOCIÉTAIRE face aux fermetures ----------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated"}';
select is((select count(*)::int from public.fermetures_boulodrome where jour_debut >= '2027-01-01'), 2, 'Sociétaire : voit les fermetures');
select lives_ok($$ insert into public.court_announcements (profile_id, jour, heure_debut, heure_fin)
  values ('70000000-0000-0000-0000-0000000000b8', '2027-07-10', '14:00', '16:00') $$,
  'Sociétaire : peut jouer l''après-midi quand seul le matin est fermé');
select is((select count(*)::int from public.reponses_messages), 0, 'Sociétaire : ne lit pas les réponses de l''admin (passe par le serveur)');
select throws_ok($$ insert into public.reponses_messages (message_id, texte)
  values (gen_random_uuid(), 'x') $$, '42501', null, 'Sociétaire : ne peut pas écrire une réponse');
select throws_ok($$ insert into public.court_announcements (profile_id, jour, heure_debut, heure_fin)
  values ('70000000-0000-0000-0000-0000000000b8', '2027-07-02', '14:00', '16:00') $$, '42501', null,
  'Sociétaire : ne peut pas annoncer une partie un jour de fermeture');
select throws_ok($$ insert into public.fermetures_boulodrome (jour_debut, jour_fin) values ('2027-08-01', '2027-08-01') $$,
  '42501', null, 'Sociétaire : ne ferme pas le boulodrome');

-- ---------- Dernières connexions : réservées à l'admin ----------
select is((select count(*)::int from public.dernieres_connexions()), 0, 'Sociétaire : ne voit pas les connexions des autres');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a8","role":"authenticated"}';
select is((select count(*)::int from public.dernieres_connexions()), 2, 'Admin : voit la dernière connexion de chaque compte');

-- ---------- Conversation de contact ----------
reset role;
insert into public.contact_messages (id, nom, prenom, contact, message, created_at, dernier_echange) values
  ('99000000-0000-0000-0000-000000000001', 'X', 'Y', 'x@y.fr', 'Question', now() - interval '1 day', now() - interval '1 day');
insert into public.reponses_messages (message_id, texte) values ('99000000-0000-0000-0000-000000000001', 'Réponse');
select ok((select de_admin from public.reponses_messages where message_id = '99000000-0000-0000-0000-000000000001'),
  'Conversation : une réponse de l''admin est marquée comme telle');
select ok((select dernier_echange > now() - interval '1 minute' from public.contact_messages where id = '99000000-0000-0000-0000-000000000001'),
  'Conversation : la date du dernier échange suit la réponse');

-- ---------- Liste d'attente : « vue » par l'admin seulement ----------
insert into public.twelve_hours_waitlist (id, nom, prenom) values ('99000000-0000-0000-0000-000000000002', 'ATT', 'Z');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated"}';
update public.twelve_hours_waitlist set vue = true where id = '99000000-0000-0000-0000-000000000002';
reset role;
select ok(not (select vue from public.twelve_hours_waitlist where id = '99000000-0000-0000-0000-000000000002'),
  'Liste d''attente : un sociétaire ne peut pas marquer une inscription comme vue');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a8","role":"authenticated"}';
update public.twelve_hours_waitlist set vue = true where id = '99000000-0000-0000-0000-000000000002';
reset role;
select ok((select vue from public.twelve_hours_waitlist where id = '99000000-0000-0000-0000-000000000002'),
  'Liste d''attente : l''admin marque une inscription comme vue');

select * from finish();
rollback;
