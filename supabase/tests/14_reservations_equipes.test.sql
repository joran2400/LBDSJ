-- =====================================================================
-- Tests : réservations du boulodrome, places des concours officiels, présence (conjoint,
-- accompagnants), alerte cotisation.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

delete from public.reservations_boulodrome;
delete from public.ouvertures_boulodrome;
delete from public.fermetures_boulodrome;
delete from public.registrations;
delete from public.events;
delete from public.profiles;
update public.twelve_hours_page set date_evenement = null, date_fin = null;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a150', 'admin15@test.fr'),
  ('00000000-0000-0000-0000-00000000b150', 'lic15@test.fr'),
  ('00000000-0000-0000-0000-00000000c150', 'soc15@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role, n_licence, categorie) values
  ('b1500000-0000-0000-0000-00000000a150', '00000000-0000-0000-0000-00000000a150', 'admin15@test.fr', 'ADMIN', 'Anne', 'admin', null, null),
  ('b1500000-0000-0000-0000-00000000b150', '00000000-0000-0000-0000-00000000b150', 'lic15@test.fr', 'LICENCIE', 'Léo', 'licencie', 'L15', 'M3'),
  ('b1500000-0000-0000-0000-00000000c150', '00000000-0000-0000-0000-00000000c150', 'soc15@test.fr', 'SOCIETAIRE', 'Sam', 'societaire', null, null);

-- Concours à Mauves dans 5 jours, concours ailleurs dans 6 jours, événement Club « à Mauves » dans 7 jours.
insert into public.events (id, type_code, titre, date_debut, lieu) values
  ('e1500000-0000-0000-0000-000000000001', 'sect_simple', 'Secteur à Mauves', public.aujourdhui_paris() + 5, 'Boulodrome de MAUVES'),
  ('e1500000-0000-0000-0000-000000000002', 'sect_simple', 'Secteur à Tournon', public.aujourdhui_paris() + 6, 'Tournon');
insert into public.events (id, type_code, titre, date_debut, lieu)
  select 'e1500000-0000-0000-0000-000000000003', code, 'Repas', public.aujourdhui_paris() + 7, 'Mauves'
  from public.event_types where rubrique = 'club' limit 1;
insert into public.fermetures_boulodrome (jour_debut, jour_fin, moment) values (public.aujourdhui_paris() + 3, public.aujourdhui_paris() + 3, 'matin');

select is(public.concours_a_mauves(public.aujourdhui_paris() + 5), true, 'Concours à Mauves : boulodrome fermé ce jour-là');
select is(public.concours_a_mauves(public.aujourdhui_paris() + 6), false, 'Concours ailleurs : boulodrome ouvert');
select is(public.concours_a_mauves(public.aujourdhui_paris() + 7), false, 'Événement Club à Mauves : boulodrome ouvert');
select is(public.creneau_ferme(public.aujourdhui_paris() + 3, 9), true, 'Fermé le matin : 9h fermé');
select is(public.creneau_ferme(public.aujourdhui_paris() + 3, 14), false, 'Fermé le matin : 14h ouvert');
update public.twelve_hours_page set date_evenement = public.aujourdhui_paris() + 8, date_fin = public.aujourdhui_paris() + 9;
select is(public.concours_a_mauves(public.aujourdhui_paris() + 9), true, '12 Heures : boulodrome fermé');

-- ---------- VISITEUR ----------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select * from public.reservations_boulodrome $$, '42501', null, 'Visiteur : ne voit pas les réservations');

-- ---------- SOCIÉTAIRE ----------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000c150","role":"authenticated"}';
select lives_ok($$ insert into public.reservations_boulodrome (profile_id, jour, heure)
  values ('b1500000-0000-0000-0000-00000000c150', public.aujourdhui_paris() + 1, 14) $$, 'Sociétaire : réserve un créneau');
select throws_ok($$ insert into public.reservations_boulodrome (profile_id, jour, heure)
  values ('b1500000-0000-0000-0000-00000000c150', public.aujourdhui_paris() + 1, 14) $$, '23505', null, 'Pas deux fois le même créneau');
select throws_ok($$ insert into public.reservations_boulodrome (profile_id, jour, heure)
  values ('b1500000-0000-0000-0000-00000000c150', public.aujourdhui_paris() + 5, 14) $$, '42501', null, 'Jour de concours à Mauves : refusé');
select throws_ok($$ insert into public.reservations_boulodrome (profile_id, jour, heure)
  values ('b1500000-0000-0000-0000-00000000c150', public.aujourdhui_paris() + 3, 10) $$, '42501', null, 'Créneau fermé par l''admin : refusé');
select throws_ok($$ insert into public.reservations_boulodrome (profile_id, jour, heure)
  values ('b1500000-0000-0000-0000-00000000c150', public.aujourdhui_paris() - 1, 10) $$, '42501', null, 'Jour passé : refusé');
select throws_ok($$ insert into public.reservations_boulodrome (profile_id, jour, heure)
  values ('b1500000-0000-0000-0000-00000000b150', public.aujourdhui_paris() + 2, 10) $$, '42501', null, 'Ne réserve pas au nom d''un autre');
select throws_ok($$ insert into public.ouvertures_boulodrome (jour) values (public.aujourdhui_paris() + 5) $$, '42501', null,
  'Sociétaire : ne rouvre pas un jour de concours');

-- ---------- LICENCIÉ : même créneau, voit qui vient ----------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b150","role":"authenticated"}';
select lives_ok($$ insert into public.reservations_boulodrome (profile_id, jour, heure)
  values ('b1500000-0000-0000-0000-00000000b150', public.aujourdhui_paris() + 1, 14) $$, 'Plusieurs personnes sur le même créneau');
select is((select string_agg(prenom, ',' order by prenom) from public.liste_reservations(public.aujourdhui_paris(), public.aujourdhui_paris() + 14)),
  'Léo,Sam', 'Licencié : voit qui a réservé');
delete from public.reservations_boulodrome where profile_id = 'b1500000-0000-0000-0000-00000000c150';
select is((select count(*)::int from public.reservations_boulodrome), 2, 'Ne supprime pas la réservation d''un autre');

-- ---------- ADMIN ----------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a150","role":"authenticated"}';
insert into public.ouvertures_boulodrome (jour) values (public.aujourdhui_paris() + 5);
select is(public.creneau_ferme(public.aujourdhui_paris() + 5, 14), false, 'Admin rouvre un jour de concours : réservable');
delete from public.reservations_boulodrome where profile_id = 'b1500000-0000-0000-0000-00000000c150';
select is((select count(*)::int from public.reservations_boulodrome), 1, 'Admin : retire n''importe quelle réservation');

-- ---------- Concours officiels : places et affichage ----------
reset role;
insert into public.events (id, type_code, titre, date_debut, inscriptions_ouvertes, inscription_officiel, formation, places_max, afficher_equipes)
values ('e1500000-0000-0000-0000-000000000010', 'officiel', 'Officiel', public.aujourdhui_paris() + 20, true, 'tous', 'double', 2, true);
insert into public.registrations (event_id, joue, nb_repas, statut) values
  ('e1500000-0000-0000-0000-000000000010', true, 0, 'confirmee'),
  ('e1500000-0000-0000-0000-000000000010', true, 0, 'attente');
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select public.equipes_validees(e) from public.events e where id = 'e1500000-0000-0000-0000-000000000010'), 1,
  'Visiteur : voit le nombre d''équipes confirmées');
reset role;
insert into public.registrations (event_id, joue, nb_repas, statut) values ('e1500000-0000-0000-0000-000000000010', true, 0, 'confirmee');
select is((select public.inscriptions_possibles(e)::text || '|' || public.plein(e)::text from public.events e where id = 'e1500000-0000-0000-0000-000000000010'),
  'false|true', 'Toutes les places confirmées : complet automatique');
update public.events set afficher_equipes = false where id = 'e1500000-0000-0000-0000-000000000010';
select is((select public.equipes_validees(e) from public.events e where id = 'e1500000-0000-0000-0000-000000000010'), null,
  'Affichage décoché : nombre caché');

-- ---------- Club : conjoint et accompagnants ----------
update public.events set visibilite = 'membres', presence_demandee = true, presence_conjoint = true, presence_accompagnants = true,
  date_debut = public.aujourdhui_paris() + 7 where id = 'e1500000-0000-0000-0000-000000000003';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b150","role":"authenticated"}';
select public.repondre_presence('e1500000-0000-0000-0000-000000000003', true, true, 2);
select is((select avec_conjoint::text || '|' || nb_accompagnants from public.presences where event_id = 'e1500000-0000-0000-0000-000000000003'),
  'true|2', 'Présent avec conjoint et 2 accompagnants');
select public.repondre_presence('e1500000-0000-0000-0000-000000000003', false, true, 2);
select is((select coalesce(avec_conjoint::text, '-') || '|' || coalesce(nb_accompagnants::text, '-') from public.presences
  where event_id = 'e1500000-0000-0000-0000-000000000003'), '-|-', 'Absent : ni conjoint ni accompagnants');

select * from finish();
rollback;
