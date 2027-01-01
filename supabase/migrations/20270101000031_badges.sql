-- =====================================================================
-- Badges du profil : mes propres compteurs (personne ne voit ceux des autres).
-- Saison : du 1er septembre au 31 août (voir debut_saison).
-- =====================================================================
create function public.mes_badges()
returns table (
  concours_saison int, concours_record int, boulodrome_saison int, boulodrome_record int,
  club int, visites int, veteran boolean
)
language sql stable security definer set search_path = public as $$
  with moi as (select p.id, p.veteran from public.profiles p where p.id = public.mon_profil_id()),
  j as (select public.aujourdhui_paris() as d, public.debut_saison() as s),
  -- Concours déjà commencés où je joue (inscription confirmée), par saison.
  c as (
    select public.debut_saison(e.date_debut) as saison, count(distinct e.id)::int as n
    from public.registration_players rp
    join public.registrations r on r.id = rp.registration_id and r.statut = 'confirmee'
    join public.events e on e.id = rp.event_id and e.rubrique <> 'club'
    where rp.profile_id = (select id from moi) and e.date_debut <= (select d from j)
    group by 1),
  -- Jours (pas créneaux) réservés au boulodrome, par saison.
  b as (
    select public.debut_saison(r.jour) as saison, count(distinct r.jour)::int as n
    from public.reservations_boulodrome r
    where r.profile_id = (select id from moi) and r.jour <= (select d from j)
    group by 1)
  select
    coalesce((select n from c where saison = j.s), 0),
    coalesce((select max(n) from c), 0),
    coalesce((select n from b where saison = j.s), 0),
    coalesce((select max(n) from b), 0),
    (select count(*)::int from public.presences pr join public.events e on e.id = pr.event_id
      where pr.profile_id = moi.id and pr.present and e.date_debut <= j.d),
    (select count(distinct v.jour)::int from public.visites v where v.profile_id = moi.id),
    moi.veteran
  from moi, j
$$;
revoke execute on function public.mes_badges() from public, anon;
grant execute on function public.mes_badges() to authenticated;
