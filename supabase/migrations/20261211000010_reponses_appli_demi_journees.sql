-- =====================================================================
-- 1) Contact : l'administrateur répond DANS l'application.
--    La personne retrouve la réponse sur la page Contact (« Mes messages ») et
--    reçoit une notification. Un membre connecté est reconnu par son compte ;
--    un visiteur par un jeton secret gardé sur son téléphone (seule son
--    empreinte est enregistrée).
-- 2) Fermetures du boulodrome à la demi-journée (matin / après-midi / journée).
-- =====================================================================

-- ---------- 1) Réponses dans l'application ----------
alter table public.contact_messages
  add column auth_user_id uuid references auth.users (id) on delete set null, -- membre connecté qui a écrit
  add column jeton_hash   text,  -- empreinte du jeton du téléphone qui a écrit
  add column endpoint     text;  -- téléphone à prévenir de la réponse (notification)
create index contact_messages_auteur on public.contact_messages (auth_user_id);
create index contact_messages_jeton on public.contact_messages (jeton_hash);

create table public.reponses_messages (
  id          uuid primary key default gen_random_uuid(),
  message_id  uuid not null references public.contact_messages (id) on delete cascade,
  texte       text not null check (length(texte) between 1 and 3000),
  created_at  timestamptz not null default now()
);
create index reponses_messages_message on public.reponses_messages (message_id, created_at);
comment on table public.reponses_messages is 'Réponses de l''administrateur, lues par l''auteur du message dans l''application.';

alter table public.reponses_messages enable row level security;
create policy "admin lit" on public.reponses_messages for select to authenticated using (public.est_admin());
create policy "admin répond" on public.reponses_messages for insert to authenticated with check (public.est_admin());
create policy "admin supprime" on public.reponses_messages for delete to authenticated using (public.est_admin());
revoke all on public.reponses_messages from anon, authenticated;
grant select, insert, delete on public.reponses_messages to authenticated;
grant select, insert, update, delete on public.reponses_messages to service_role;

-- ---------- 2) Demi-journées ----------
alter table public.fermetures_boulodrome
  add column moment text not null default 'journee' check (moment in ('journee', 'matin', 'apres_midi'));
comment on column public.fermetures_boulodrome.moment is
  'journee = toute la journée ; matin = avant 12h ; apres_midi = à partir de 12h (pour chaque jour de la période).';

-- Le boulodrome est-il fermé ce jour-là, pendant ce créneau ?
create function public.boulodrome_ferme(p_jour date, p_debut time, p_fin time) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.fermetures_boulodrome
    where p_jour between jour_debut and jour_fin
      and (moment = 'journee'
           or (moment = 'matin' and p_debut < time '12:00')
           or (moment = 'apres_midi' and p_fin > time '12:00'))
  )
$$;
revoke execute on function public.boulodrome_ferme(date, time, time) from public, anon;
grant execute on function public.boulodrome_ferme(date, time, time) to authenticated, service_role;

drop policy "j'annonce" on public.court_announcements;
create policy "j'annonce" on public.court_announcements for insert to authenticated
  with check (public.est_membre() and profile_id = public.mon_profil_id()
              and not public.boulodrome_ferme(jour, heure_debut, heure_fin));
drop policy "je modifie la mienne (ou admin)" on public.court_announcements;
create policy "je modifie la mienne (ou admin)" on public.court_announcements for update to authenticated
  using (profile_id = public.mon_profil_id() or public.est_admin())
  with check (public.est_admin()
              or (profile_id = public.mon_profil_id() and not public.boulodrome_ferme(jour, heure_debut, heure_fin)));

drop function public.boulodrome_ferme(date);
