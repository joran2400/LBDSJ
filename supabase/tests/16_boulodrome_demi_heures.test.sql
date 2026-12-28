-- Tests : occupation du boulodrome par demi-heure.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

delete from public.reservations_boulodrome;
delete from public.profiles;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000c170', 'soc17@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role) values
  ('b1700000-0000-0000-0000-00000000c170', '00000000-0000-0000-0000-00000000c170', 'soc17@test.fr', 'MARTIN', 'Sam', 'societaire');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000c170","role":"authenticated"}';
select lives_ok($$ insert into public.reservations_boulodrome (profile_id, jour, heure, minute) values
  ('b1700000-0000-0000-0000-00000000c170', public.aujourdhui_paris() + 1, 14, 0),
  ('b1700000-0000-0000-0000-00000000c170', public.aujourdhui_paris() + 1, 14, 30) $$, 'Deux demi-heures d''affilée');
select throws_ok($$ insert into public.reservations_boulodrome (profile_id, jour, heure, minute)
  values ('b1700000-0000-0000-0000-00000000c170', public.aujourdhui_paris() + 1, 14, 30) $$, '23505', null, 'Pas deux fois la même demi-heure');
select throws_ok($$ insert into public.reservations_boulodrome (profile_id, jour, heure, minute)
  values ('b1700000-0000-0000-0000-00000000c170', public.aujourdhui_paris() + 1, 15, 15) $$, '23514', null, 'Seulement :00 ou :30');
select is((select string_agg(heure || ':' || minute, ' ' order by heure, minute)
  from public.liste_reservations(public.aujourdhui_paris(), public.aujourdhui_paris() + 7)), '14:0 14:30', 'La liste donne les minutes');
select throws_ok($$ insert into public.reservations_boulodrome (profile_id, jour, heure, minute)
  values ('b1700000-0000-0000-0000-00000000c170', public.aujourdhui_paris() - 1, 20, 30) $$, '42501', null, 'Passé : refusé');

select * from finish();
rollback;
