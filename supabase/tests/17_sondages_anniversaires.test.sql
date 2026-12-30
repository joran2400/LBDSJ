-- =====================================================================
-- Tests : sondages, partenaires, anniversaires, bilan de saison.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

delete from public.sondages;
delete from public.partenaires;
delete from public.registrations;
delete from public.events;
delete from public.profiles;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a170', 'admin17@test.fr'),
  ('00000000-0000-0000-0000-00000000b170', 'lic17@test.fr'),
  ('00000000-0000-0000-0000-00000000c170', 'soc17@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role, date_naissance, n_licence, categorie) values
  ('b1700000-0000-0000-0000-00000000a170', '00000000-0000-0000-0000-00000000a170', 'admin17@test.fr', 'ADMIN', 'Anne', 'admin', null, null, null),
  ('b1700000-0000-0000-0000-00000000b170', '00000000-0000-0000-0000-00000000b170', 'lic17@test.fr', 'BERNARD', 'Lucie', 'licencie',
     (public.aujourdhui_paris() - interval '40 years')::date, '0700017', 'F3'),
  ('b1700000-0000-0000-0000-00000000c170', '00000000-0000-0000-0000-00000000c170', 'soc17@test.fr', 'MARTIN', 'Sam', 'societaire',
     (public.aujourdhui_paris() - interval '50 years')::date, null, null);
insert into public.sondages (id, question, choix, visibilite) values
  ('51700000-0000-0000-0000-000000000001', 'Quel menu ?', array['Paella', 'Choucroute', 'Couscous'], 'licencies'),
  ('51700000-0000-0000-0000-000000000002', 'Fermé ?', array['Oui', 'Non'], 'membres');
update public.sondages set ferme = true where id = '51700000-0000-0000-0000-000000000002';

-- Licenciée : voit le sondage des licenciés, vote, voit les résultats.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b170","role":"authenticated"}';
select is((select count(*)::int from public.sondages), 2, 'Licenciée : voit ses 2 sondages');
select throws_ok($$ select * from public.resultats_sondage('51700000-0000-0000-0000-000000000001') $$, 'P0001', 'Votez pour voir les résultats.', 'Pas de résultats avant de voter');
select throws_ok($$ select public.voter_sondage('51700000-0000-0000-0000-000000000001', array[0, 1]::smallint[]) $$, 'P0001', 'Une seule réponse possible.', 'Une seule réponse');
select throws_ok($$ select public.voter_sondage('51700000-0000-0000-0000-000000000001', array[5]::smallint[]) $$, 'P0001', 'Réponse inconnue.', 'Choix hors liste refusé');
select lives_ok($$ select public.voter_sondage('51700000-0000-0000-0000-000000000001', array[1]::smallint[]) $$, 'Licenciée : vote');
select throws_ok($$ select public.voter_sondage('51700000-0000-0000-0000-000000000001', array[2]::smallint[]) $$, 'P0001', 'Vous avez déjà voté.', 'Vote définitif : pas de changement');
select is((select string_agg(voix::text, ',' order by choix) from public.resultats_sondage('51700000-0000-0000-0000-000000000001')), '0,1,0', 'Résultats : un seul vote, le premier');
select throws_ok($$ select public.voter_sondage('51700000-0000-0000-0000-000000000002', array[0]::smallint[]) $$, 'P0001', 'Ce sondage est fermé.', 'Sondage fermé');
select is((select count(*)::int from public.anniversaires_du_jour()), 1, 'Anniversaire du jour : la licenciée seulement (pas le sociétaire)');
select throws_ok($$ select * from public.bilan_saison(2026) $$, 'P0001', 'Réservé à l''administrateur.', 'Bilan : réservé à l''admin');

-- Sociétaire : ne voit pas le sondage des licenciés, ne peut pas y voter.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000c170","role":"authenticated"}';
select is((select count(*)::int from public.sondages), 1, 'Sociétaire : seulement le sondage des membres');
select throws_ok($$ select public.voter_sondage('51700000-0000-0000-0000-000000000001', array[0]::smallint[]) $$, 'P0001', 'Sondage introuvable.', 'Sociétaire : pas de vote hors public');
select throws_ok($$ insert into public.partenaires (nom) values ('Pirate') $$, '42501', null, 'Un membre ne peut pas ajouter de partenaire');

-- Admin : voit qui a voté quoi, ajoute un partenaire, a le bilan.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a170","role":"authenticated"}';
select is((select string_agg(prenom || ':' || coalesce(choix::text, '-'), ' ' order by prenom) from public.votes_sondage('51700000-0000-0000-0000-000000000001')),
  'Anne:- Lucie:{1}', 'Admin : qui a voté quoi (conviés + admin)');
select lives_ok($$ insert into public.partenaires (nom, lien) values ('Boulangerie', 'https://exemple.fr') $$, 'Admin : ajoute un partenaire');
select is((select count(*)::int from public.bilan_saison(2026)), 3, 'Admin : bilan avec chaque membre actif');

select * from finish();
rollback;
