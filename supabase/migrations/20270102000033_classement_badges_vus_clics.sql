-- =====================================================================
-- Classement du quiz, fenêtres déjà vues (badges gagnés, visite guidée), clics sur les partenaires.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Classement du quiz : bonnes réponses sur nombre de questions posées.
--    (Les parties d'avant ce changement comptent pour les badges, pas pour le classement.)
-- ---------------------------------------------------------------------
alter table public.quiz_membres
  add column bonnes    int not null default 0,
  add column questions int not null default 0;

create or replace function public.noter_quiz(p_score int) returns void
language plpgsql security definer set search_path = public as $$
declare v_moi uuid := public.mon_profil_id();
begin
  if v_moi is null then raise exception 'Connectez-vous pour gagner des badges.'; end if;
  if p_score is null or p_score not between 0 and 5 then raise exception 'Score incorrect.'; end if;
  insert into public.quiz_membres as q (profile_id, parties, parfaits, bonnes, questions)
  values (v_moi, 1, (p_score = 5)::int, p_score, 5)
  on conflict (profile_id) do update set
    parties = q.parties + 1, parfaits = q.parfaits + excluded.parfaits,
    bonnes = q.bonnes + excluded.bonnes, questions = q.questions + excluded.questions;
end $$;

-- Tous les membres actifs y figurent d'office (0 / 0 tant qu'ils n'ont pas joué). Membres seulement.
create function public.classement_quiz()
returns table (prenom text, nom text, bonnes int, questions int, moi boolean)
language sql stable security definer set search_path = public as $$
  select p.prenom, p.nom, coalesce(q.bonnes, 0), coalesce(q.questions, 0), p.id = public.mon_profil_id()
  from public.profiles p left join public.quiz_membres q on q.profile_id = p.id
  where p.actif and public.mon_profil_id() is not null
  order by coalesce(q.bonnes::numeric / nullif(q.questions, 0), -1) desc, coalesce(q.bonnes, 0) desc, p.nom, p.prenom
$$;
revoke execute on function public.classement_quiz() from public, anon;
grant execute on function public.classement_quiz() to authenticated;

-- ---------------------------------------------------------------------
-- 2) Fenêtres déjà vues par chaque membre : « badge:Curieux », « visite-guidee ».
--    Gardé sur le compte : rien ne se réaffiche en changeant de téléphone.
-- ---------------------------------------------------------------------
create table public.deja_vus (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  cle        text not null check (length(cle) between 1 and 80),
  vu_le      timestamptz not null default now(),
  primary key (profile_id, cle)
);
comment on table public.deja_vus is 'Fenêtres déjà montrées à chaque membre (badges gagnés, visite guidée).';
alter table public.deja_vus enable row level security;
revoke all on public.deja_vus from anon, authenticated;
grant select, insert on public.deja_vus to authenticated;
grant select, insert, update, delete on public.deja_vus to service_role;
create policy "deja_vus : je lis les miens" on public.deja_vus for select to authenticated
  using (profile_id = public.mon_profil_id());
create policy "deja_vus : j'ajoute les miens" on public.deja_vus for insert to authenticated
  with check (profile_id = public.mon_profil_id());

-- La visite guidée est pour la première connexion : ceux qui utilisent déjà l'application ne l'ont pas.
insert into public.deja_vus (profile_id, cle)
  select distinct v.profile_id, 'visite-guidee' from public.visites v where v.profile_id is not null;

-- ---------------------------------------------------------------------
-- 3) Clics sur les partenaires : un simple compteur par jour, sans savoir qui a cliqué.
-- ---------------------------------------------------------------------
create table public.partenaires_clics (
  partenaire_id uuid not null references public.partenaires (id) on delete cascade,
  jour          date not null default public.aujourdhui_paris(),
  n             int  not null default 0,
  primary key (partenaire_id, jour)
);
comment on table public.partenaires_clics is 'Visites envoyées à chaque partenaire, par jour (compteur anonyme).';
alter table public.partenaires_clics enable row level security;   -- aucune règle : accès par les fonctions seulement
revoke all on public.partenaires_clics from anon, authenticated;
grant select, insert, update, delete on public.partenaires_clics to service_role;

create function public.noter_clic_partenaire(p_id uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.partenaires_clics as c (partenaire_id, n)
  select p.id, 1 from public.partenaires p where p.id = p_id and p.lien is not null
  on conflict (partenaire_id, jour) do update set n = c.n + 1
$$;
revoke execute on function public.noter_clic_partenaire(uuid) from public;
grant execute on function public.noter_clic_partenaire(uuid) to anon, authenticated;

-- Admin seulement (personne d'autre ne reçoit de ligne).
create function public.clics_partenaires()
returns table (partenaire_id uuid, total int, trente_jours int)
language sql stable security definer set search_path = public as $$
  select c.partenaire_id, sum(c.n)::int,
         coalesce(sum(c.n) filter (where c.jour > public.aujourdhui_paris() - 30), 0)::int
  from public.partenaires_clics c where public.est_admin() group by 1
$$;
revoke execute on function public.clics_partenaires() from public, anon;
grant execute on function public.clics_partenaires() to authenticated;
