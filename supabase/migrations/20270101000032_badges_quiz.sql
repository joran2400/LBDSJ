-- =====================================================================
-- Badges du quiz : nombre de parties terminées et de parties sans faute (5 / 5).
-- =====================================================================
create table public.quiz_membres (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  parties    int not null default 0,
  parfaits   int not null default 0
);
comment on table public.quiz_membres is 'Quiz du club : parties terminées par chaque membre (pour ses badges).';
alter table public.quiz_membres enable row level security;   -- aucune règle : accès par les fonctions seulement
revoke all on public.quiz_membres from anon, authenticated;
grant select, insert, update, delete on public.quiz_membres to service_role;

create function public.noter_quiz(p_score int) returns void
language plpgsql security definer set search_path = public as $$
declare v_moi uuid := public.mon_profil_id();
begin
  if v_moi is null then raise exception 'Connectez-vous pour gagner des badges.'; end if;
  if p_score is null or p_score not between 0 and 5 then raise exception 'Score incorrect.'; end if;
  insert into public.quiz_membres as q (profile_id, parties, parfaits)
  values (v_moi, 1, (p_score = 5)::int)
  on conflict (profile_id) do update set parties = q.parties + 1, parfaits = q.parfaits + excluded.parfaits;
end $$;
revoke execute on function public.noter_quiz(int) from public, anon;
grant execute on function public.noter_quiz(int) to authenticated;

-- Mêmes compteurs qu'avant, plus ceux du quiz.
drop function public.mes_badges();
create function public.mes_badges()
returns table (
  concours_saison int, concours_record int, boulodrome_saison int, boulodrome_record int,
  club int, visites int, veteran boolean,
  quiz int, quiz_parfaits int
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
    moi.veteran,
    coalesce((select q.parties from public.quiz_membres q where q.profile_id = moi.id), 0),
    coalesce((select q.parfaits from public.quiz_membres q where q.profile_id = moi.id), 0)
  from moi, j
$$;
revoke execute on function public.mes_badges() from public, anon;
grant execute on function public.mes_badges() to authenticated;
