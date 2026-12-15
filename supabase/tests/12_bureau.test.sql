-- =====================================================================
-- Tests : discussion du bureau (accès choisi par l'admin, messages, non lus).
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

delete from public.bureau_messages;
delete from public.bureau_membres;
delete from public.profiles;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a130', 'admin13@test.fr'),
  ('00000000-0000-0000-0000-00000000b130', 'bureau13@test.fr'),
  ('00000000-0000-0000-0000-00000000c130', 'autre13@test.fr');
insert into public.profiles (id, auth_user_id, email, nom, prenom, role, n_licence, categorie, date_naissance) values
  ('b1300000-0000-0000-0000-00000000a130', '00000000-0000-0000-0000-00000000a130', 'admin13@test.fr', 'ADMIN', 'Anne', 'admin', null, null, null),
  ('b1300000-0000-0000-0000-00000000b130', '00000000-0000-0000-0000-00000000b130', 'bureau13@test.fr', 'TRESOR', 'Bruno', 'licencie', 'L1', 'M4', '1960-01-01'),
  ('b1300000-0000-0000-0000-00000000c130', '00000000-0000-0000-0000-00000000c130', 'autre13@test.fr', 'AUTRE', 'Carl', 'societaire', null, null, null);

-- ---------- L'admin choisit qui a accès ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a130","role":"authenticated"}';
select is(public.est_bureau(), true, 'L''admin a toujours accès');
select lives_ok($$ insert into public.bureau_membres (profile_id) values ('b1300000-0000-0000-0000-00000000b130') $$,
  'L''admin donne l''accès à un membre');
select lives_ok($$ insert into public.bureau_messages (texte) values ('  Réunion jeudi 20 h  ') $$, 'L''admin écrit');
select is((select auteur_nom || '|' || texte || '|' || notifie from public.bureau_messages), 'Anne ADMIN|Réunion jeudi 20 h|false',
  'Auteur imposé, texte nettoyé, notification à envoyer');

-- ---------- Membre du bureau ----------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b130","role":"authenticated"}';
select is(public.est_bureau(), true, 'Le membre choisi a accès');
select is(public.bureau_non_lus(), 1, 'Un message non lu');
select is((select count(*)::int from public.bureau_liste()), 2, 'Le groupe : l''admin et le membre');
select lives_ok($$ select public.bureau_marquer_lu() $$, 'Marquer comme lu');
select is(public.bureau_non_lus(), 0, 'Plus de message non lu');
select lives_ok($$ insert into public.bureau_messages (texte, photo) values (null, '00000000-0000-0000-0000-00000000b130/x.jpg') $$,
  'Envoi d''une photo seule (dans son dossier)');
select throws_ok($$ insert into public.bureau_messages (texte, photo) values ('x', 'autre/x.jpg') $$, 'P0001', 'Photo invalide.',
  'Photo dans le dossier de quelqu''un d''autre : refusée');
select throws_ok($$ insert into public.bureau_messages (texte) values ('   ') $$, '23514', null, 'Message vide : refusé');
select is((select count(*)::int from public.bureau_messages where auteur_id = 'b1300000-0000-0000-0000-00000000b130'), 1,
  'Ses propres messages ne comptent pas comme non lus… et sont bien enregistrés');

-- ---------- Personne sans accès ----------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000c130","role":"authenticated"}';
select is((select count(*)::int from public.bureau_messages), 0, 'Sans accès : ne voit aucun message');
select throws_ok($$ insert into public.bureau_messages (texte) values ('coucou') $$, 'P0001', null, 'Sans accès : ne peut pas écrire');
select is(public.bureau_non_lus(), 0, 'Sans accès : aucun compteur');

-- ---------- Réactions ----------
select throws_ok($$ insert into public.bureau_reactions (message_id, emoji) values (gen_random_uuid(), '👍') $$,
  'P0001', null, 'Sans accès : ne peut pas réagir');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b130","role":"authenticated"}';
select lives_ok($$ insert into public.bureau_reactions (message_id, emoji)
  select id, '👍' from public.bureau_messages where texte = 'Réunion jeudi 20 h' $$, 'Membre du bureau : réagit avec 👍');
select is((select profile_id from public.bureau_reactions), 'b1300000-0000-0000-0000-00000000b130'::uuid, 'Réaction au nom de la personne connectée');
select lives_ok($$ insert into public.bureau_reactions (message_id, emoji)
  select id, '❤️' from public.bureau_messages where texte = 'Réunion jeudi 20 h'
  on conflict (message_id, profile_id) do update set emoji = excluded.emoji $$, 'Changer sa réaction');
select is((select string_agg(emoji, ',') from public.bureau_reactions), '❤️', 'Une seule réaction par personne et par message');

select * from finish();
rollback;
