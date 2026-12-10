-- =====================================================================
-- Prêt de matériel (onglet de « Occupation du boulodrome »).
-- Seules les personnes choisies par l'administrateur (et l'admin) y ont accès.
-- Elles notent : quoi, combien, à qui (personne extérieure, ou « pour nous-mêmes »)
-- et la date du prêt. Le matériel est marqué « rendu » par la personne qui a
-- créé le prêt ou par l'admin.
-- =====================================================================

-- ---------- Personnes autorisées (choisies par l'admin) ----------
create table public.materiel_responsables (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
comment on table public.materiel_responsables is
  'Membres autorisés à gérer le prêt de matériel (choisis par l''administrateur).';

-- Ai-je accès au prêt de matériel ?
create function public.peut_gerer_materiel() returns boolean
language sql stable security definer set search_path = public as $$
  select public.est_admin()
      or exists (select 1 from public.materiel_responsables r where r.profile_id = public.mon_profil_id())
$$;
revoke execute on function public.peut_gerer_materiel() from public, anon;
grant execute on function public.peut_gerer_materiel() to authenticated;

alter table public.materiel_responsables enable row level security;
create policy "responsables matériel : lecture" on public.materiel_responsables
  for select to authenticated using (public.peut_gerer_materiel());
create policy "responsables matériel : ajout admin" on public.materiel_responsables
  for insert to authenticated with check (public.est_admin());
create policy "responsables matériel : retrait admin" on public.materiel_responsables
  for delete to authenticated using (public.est_admin());
revoke all on public.materiel_responsables from anon;
revoke update on public.materiel_responsables from authenticated;
grant select, insert, delete on public.materiel_responsables to authenticated;

-- ---------- Prêts ----------
create table public.prets_materiel (
  id                uuid primary key default gen_random_uuid(),
  materiel          text not null check (length(trim(materiel)) between 1 and 200),
  quantite          int  not null default 1 check (quantite between 1 and 1000),
  pour_nous         boolean not null default false,  -- emprunté par la personne elle-même
  emprunteur_prenom text check (emprunteur_prenom is null or length(emprunteur_prenom) <= 100),
  emprunteur_nom    text check (emprunteur_nom is null or length(emprunteur_nom) <= 100),
  date_pret         date not null default current_date,
  cree_par          uuid references public.profiles (id) on delete set null,
  rendu             boolean not null default false,
  rendu_le          timestamptz,
  rendu_par         uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  -- À qui : soit « pour nous-mêmes », soit le prénom ET le nom de l'emprunteur.
  constraint pret_emprunteur check (
    pour_nous or (length(trim(coalesce(emprunteur_prenom, ''))) > 0 and length(trim(coalesce(emprunteur_nom, ''))) > 0)
  )
);
comment on table public.prets_materiel is 'Prêts de matériel du club (onglet Matériel du boulodrome).';
create index prets_materiel_en_cours on public.prets_materiel (rendu, date_pret);

-- Marquer « rendu » : la date et l'auteur sont remplis par la base.
create function public.prets_materiel_rendu() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.rendu and not old.rendu then
    new.rendu_le := now(); new.rendu_par := public.mon_profil_id();
  elsif not new.rendu then
    new.rendu_le := null; new.rendu_par := null;
  end if;
  return new;
end $$;
create trigger prets_materiel_rendu before update on public.prets_materiel
  for each row execute function public.prets_materiel_rendu();

alter table public.prets_materiel enable row level security;
create policy "prêts : lecture" on public.prets_materiel
  for select to authenticated using (public.peut_gerer_materiel());
create policy "prêts : ajout" on public.prets_materiel
  for insert to authenticated
  with check (public.peut_gerer_materiel() and cree_par = public.mon_profil_id() and not rendu);
-- « Rendu » : seulement la personne qui a créé le prêt, ou l'admin.
create policy "prêts : rendu par le créateur ou l'admin" on public.prets_materiel
  for update to authenticated
  using (public.peut_gerer_materiel() and (cree_par = public.mon_profil_id() or public.est_admin()))
  with check (public.peut_gerer_materiel() and (cree_par = public.mon_profil_id() or public.est_admin()));
create policy "prêts : suppression par le créateur ou l'admin" on public.prets_materiel
  for delete to authenticated
  using (public.peut_gerer_materiel() and (cree_par = public.mon_profil_id() or public.est_admin()));

revoke all on public.prets_materiel from anon;
revoke update on public.prets_materiel from authenticated;
grant select, insert, delete on public.prets_materiel to authenticated;
grant update (rendu) on public.prets_materiel to authenticated;

-- Mise à jour en direct de l'écran.
alter publication supabase_realtime add table public.prets_materiel, public.materiel_responsables;
