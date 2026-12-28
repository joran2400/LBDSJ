-- =====================================================================
-- Boulodrome : occupation par DEMI-HEURE (7h – minuit côté écran).
-- Une ligne = un créneau de 30 minutes : heure (0-23) + minute (0 ou 30).
-- Les réservations d'une heure déjà faites deviennent deux demi-heures.
-- =====================================================================

alter table public.reservations_boulodrome
  add column minute smallint not null default 0 check (minute in (0, 30));
alter table public.reservations_boulodrome drop constraint reservations_boulodrome_profile_id_jour_heure_key;
alter table public.reservations_boulodrome
  add constraint reservations_boulodrome_creneau_unique unique (profile_id, jour, heure, minute);
comment on table public.reservations_boulodrome is
  'Boulodrome : occupation d''un créneau de 30 minutes (heure + minute de début). Plusieurs personnes par créneau.';

-- Une heure réservée avant = deux demi-heures.
insert into public.reservations_boulodrome (profile_id, jour, heure, minute, created_at)
  select profile_id, jour, heure, 30, created_at from public.reservations_boulodrome where minute = 0
  on conflict do nothing;

-- Pas de créneau déjà terminé (la demi-heure en cours reste possible).
drop policy "je réserve" on public.reservations_boulodrome;
create policy "je réserve" on public.reservations_boulodrome for insert to authenticated
  with check (
    public.est_membre() and profile_id = public.mon_profil_id()
    and (jour > public.aujourdhui_paris()
         or (jour = public.aujourdhui_paris()
             and heure * 60 + minute + 30 > extract(hour from now() at time zone 'Europe/Paris') * 60
                                           + extract(minute from now() at time zone 'Europe/Paris')))
    and not public.creneau_ferme(jour, heure));

drop function public.liste_reservations(date, date);
create function public.liste_reservations(p_du date, p_au date)
returns table (id uuid, profile_id uuid, nom text, prenom text, jour date, heure smallint, minute smallint, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.profile_id, p.nom, p.prenom, r.jour, r.heure, r.minute, r.created_at
  from public.reservations_boulodrome r join public.profiles p on p.id = r.profile_id
  where public.est_membre() and r.jour between p_du and p_au
  order by r.jour, r.heure, r.minute, r.created_at
$$;
revoke execute on function public.liste_reservations(date, date) from public, anon;
grant execute on function public.liste_reservations(date, date) to authenticated;
