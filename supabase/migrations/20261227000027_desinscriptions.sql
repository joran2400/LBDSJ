-- =====================================================================
-- Désinscriptions : l'administrateur est prévenu (notification + rouge dans l'application)
-- dès qu'un membre :
--   - annule son inscription à un concours (où que ce soit dans l'application) ;
--   - passe de « présent » à « absent » sur un événement Club.
-- Ce que fait l'administrateur lui-même (refuser une demande, supprimer un événement…) ne compte pas.
-- La notification part de la base (pg_net → fonction « notifications », action « desinscription »),
-- donc même si la personne ferme l'application juste après.
-- =====================================================================

create table public.desinscriptions (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  quoi       text not null check (quoi in ('concours', 'club')),
  event_id   uuid references public.events (id) on delete set null,
  titre      text not null,          -- titre de l'événement au moment de la désinscription
  date_evenement date,
  qui        text not null,          -- noms (équipe, ou la personne)
  vue        boolean not null default false,
  notifie    boolean not null default false
);
comment on table public.desinscriptions is
  'Désinscriptions faites par les membres (concours annulé, « présent » devenu « absent ») : en rouge pour l''admin.';
create index desinscriptions_non_vues on public.desinscriptions (vue) where not vue;

alter table public.desinscriptions enable row level security;
create policy "admin lit" on public.desinscriptions for select to authenticated using (public.est_admin());
create policy "admin modifie" on public.desinscriptions for update to authenticated using (public.est_admin()) with check (public.est_admin());
create policy "admin supprime" on public.desinscriptions for delete to authenticated using (public.est_admin());
revoke all on public.desinscriptions from anon, authenticated;
grant select, update, delete on public.desinscriptions to authenticated;
grant select, insert, update, delete on public.desinscriptions to service_role;
alter publication supabase_realtime add table public.desinscriptions;

-- Notification à l'administrateur (sans bloquer la désinscription si l'envoi échoue).
create function public.desinscription_prevenir() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url := 'https://ketnvrsflepdfddximws.supabase.co/functions/v1/notifications',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('action', 'desinscription', 'id', new.id),
    timeout_milliseconds := 30000);
  return new;
exception when others then
  return new;
end $$;
create trigger desinscription_prevenir after insert on public.desinscriptions
  for each row execute function public.desinscription_prevenir();

-- Concours : avant l'effacement (les joueurs de l'équipe sont encore là).
create function public.noter_desinscription_concours() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ev  public.events;
  v_noms text;
begin
  -- Seulement un membre connecté qui n'est pas l'administrateur.
  if public.mon_profil_id() is null or public.est_admin() then return old; end if;
  select * into ev from public.events where id = old.event_id;
  if not found then return old; end if;
  select string_agg(trim(coalesce(p.prenom, '') || ' ' || p.nom), ', ' order by p.ordre)
    into v_noms from public.registration_players p where p.registration_id = old.id;
  insert into public.desinscriptions (quoi, event_id, titre, date_evenement, qui)
  values ('concours', ev.id, ev.titre, ev.date_debut, coalesce(v_noms, 'Inscription'));
  return old;
end $$;
create trigger noter_desinscription_concours before delete on public.registrations
  for each row execute function public.noter_desinscription_concours();

-- Événement Club : « présent » devient « absent ».
create function public.noter_desinscription_club() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ev public.events;
  v_nom text;
begin
  if not (old.present and not new.present) or public.est_admin() then return new; end if;
  select * into ev from public.events where id = new.event_id;
  select trim(p.prenom || ' ' || p.nom) into v_nom from public.profiles p where p.id = new.profile_id;
  insert into public.desinscriptions (quoi, event_id, titre, date_evenement, qui)
  values ('club', ev.id, ev.titre, ev.date_debut, coalesce(v_nom, 'Un membre'));
  return new;
end $$;
create trigger noter_desinscription_club after update on public.presences
  for each row execute function public.noter_desinscription_club();
