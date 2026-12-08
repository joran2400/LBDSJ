-- =====================================================================
-- 1) Notifications sur le téléphone (Web Push, gratuit).
--    Chaque téléphone qui accepte les notifications laisse ici son « adresse
--    d'abonnement ». Seules les fonctions serveur lisent et écrivent cette table.
-- 2) Journal des modifications : tout ce qui change dans le calendrier, les
--    archives et la page 12 Heures y est noté automatiquement.
-- 3) Actualité de l'accueil : l'admin choisit une ligne du journal à mettre en avant.
-- =====================================================================

create table public.abonnements_push (
  id            uuid primary key default gen_random_uuid(),
  endpoint      text not null unique,
  p256dh        text not null,
  auth          text not null,
  auth_user_id  uuid references auth.users (id) on delete cascade,   -- vide = visiteur (mode invité)
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.abonnements_push is
  'Téléphones abonnés aux notifications. Accès réservé aux fonctions serveur.';
create index abonnements_push_par_compte on public.abonnements_push (auth_user_id);
alter table public.abonnements_push enable row level security;  -- aucune règle = aucun accès depuis l'application
revoke all on public.abonnements_push from anon, authenticated;
grant select, insert, update, delete on public.abonnements_push to service_role;

-- ---------------------------------------------------------------------
-- Journal des modifications (rempli par des déclencheurs, jamais à la main)
-- ---------------------------------------------------------------------
create table public.journal (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default clock_timestamp(),  -- heure exacte (ordre fiable)
  objet       text not null check (objet in ('evenement', 'archive', 'douze_heures')),
  ref_id      uuid,            -- l'événement ou l'article concerné (vide s'il a été supprimé)
  quoi        text not null,   -- ce qui s'est passé : « Inscriptions ouvertes », « Date modifiée »…
  titre       text not null,   -- le titre de l'événement / de l'article à ce moment-là
  detail      text             -- précision : nouvelle date, nouveau lieu…
);
comment on table public.journal is
  'Historique des changements visibles par tous (calendrier, archives, 12 Heures), proposé à l''admin pour l''actualité.';
create index journal_recent on public.journal (created_at desc);

alter table public.journal enable row level security;
create policy "journal : lecture pour tous" on public.journal
  for select to anon, authenticated using (true);
revoke all on public.journal from anon, authenticated;
grant select on public.journal to anon, authenticated;
grant select, insert, update, delete on public.journal to service_role;

create function public.noter(p_objet text, p_ref uuid, p_quoi text, p_titre text, p_detail text default null)
returns void language sql security definer set search_path = public as $$
  insert into public.journal (objet, ref_id, quoi, titre, detail) values (p_objet, p_ref, p_quoi, p_titre, p_detail);
$$;
revoke execute on function public.noter(text, uuid, text, text, text) from public, anon, authenticated;

create function public.jour_fr(d date) returns text language sql immutable as $$
  select to_char(d, 'DD/MM/YYYY')
$$;

-- ---------- Événements ----------
create function public.journal_events() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  autre boolean := false;
begin
  if tg_op = 'INSERT' then
    perform public.noter('evenement', new.id, 'Nouvel événement', new.titre,
      'Le ' || public.jour_fr(new.date_debut) || coalesce(' · ' || new.lieu, ''));
    return new;
  end if;
  if tg_op = 'DELETE' then
    perform public.noter('evenement', null, 'Événement annulé', old.titre, 'Prévu le ' || public.jour_fr(old.date_debut));
    update public.journal set ref_id = null where ref_id = old.id;
    return old;
  end if;
  -- Modification : une ligne par changement important.
  if new.inscriptions_ouvertes and not old.inscriptions_ouvertes then
    perform public.noter('evenement', new.id, 'Inscriptions ouvertes', new.titre,
      case when new.date_limite is not null then 'Jusqu''au ' || public.jour_fr(new.date_limite) end);
  elsif old.inscriptions_ouvertes and not new.inscriptions_ouvertes then
    perform public.noter('evenement', new.id, 'Inscriptions fermées', new.titre);
  end if;
  if new.date_debut is distinct from old.date_debut or new.date_fin is distinct from old.date_fin
     or new.heure is distinct from old.heure then
    perform public.noter('evenement', new.id, 'Date modifiée', new.titre,
      'Nouvelle date : ' || public.jour_fr(new.date_debut)
      || coalesce(' au ' || public.jour_fr(new.date_fin), '')
      || coalesce(' à ' || replace(to_char(new.heure, 'HH24:MI'), ':', 'h'), ''));
  end if;
  if new.date_limite is distinct from old.date_limite and new.date_limite is not null then
    perform public.noter('evenement', new.id, 'Date limite d''inscription', new.titre,
      'Jusqu''au ' || public.jour_fr(new.date_limite));
  end if;
  if new.lieu is distinct from old.lieu then
    perform public.noter('evenement', new.id, 'Lieu modifié', new.titre, coalesce('Nouveau lieu : ' || new.lieu, 'Lieu à préciser'));
  end if;
  if new.besoin_benevoles and not old.besoin_benevoles then
    perform public.noter('evenement', new.id, 'Besoin de bénévoles', new.titre);
  end if;
  if new.titre is distinct from old.titre or new.description is distinct from old.description
     or new.type_code is distinct from old.type_code then
    autre := true;
  end if;
  if autre then
    perform public.noter('evenement', new.id, 'Informations modifiées', new.titre);
  end if;
  return new;
end $$;

create trigger events_journal after insert or update or delete on public.events
  for each row execute function public.journal_events();

-- ---------- Archives ----------
create function public.journal_archives() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    -- Les articles importés de l'ancien blog ne sont pas des nouveautés.
    if new.ancien_lien is null then
      perform public.noter('archive', new.id, 'Nouvel article', new.titre);
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    update public.journal set ref_id = null where ref_id = old.id;
    return old;
  end if;
  if new.titre is distinct from old.titre or new.texte is distinct from old.texte
     or new.photos is distinct from old.photos or new.documents is distinct from old.documents
     or new.videos is distinct from old.videos then
    perform public.noter('archive', new.id,
      case when cardinality(new.photos) > cardinality(old.photos) then 'Nouvelles photos' else 'Article mis à jour' end,
      new.titre);
  end if;
  return new;
end $$;

create trigger archives_journal after insert or update or delete on public.archives
  for each row execute function public.journal_archives();

-- ---------- Page 12 Heures ----------
create function public.journal_douze_heures() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.affiche_path is distinct from old.affiche_path and new.affiche_path is not null then
    perform public.noter('douze_heures', null, 'Nouvelle affiche', '12 Heures Boulistes');
  end if;
  if new.tirage is distinct from old.tirage and coalesce(new.tirage, '') <> '' then
    perform public.noter('douze_heures', null, 'Tirage publié', '12 Heures Boulistes');
  end if;
  if new.date_evenement is distinct from old.date_evenement and new.date_evenement is not null then
    perform public.noter('douze_heures', null, 'Date annoncée', '12 Heures Boulistes', 'Le ' || public.jour_fr(new.date_evenement));
  end if;
  if new.horaires is distinct from old.horaires or new.repas is distinct from old.repas or new.blocs is distinct from old.blocs then
    perform public.noter('douze_heures', null, 'Informations mises à jour', '12 Heures Boulistes');
  end if;
  return new;
end $$;

create trigger douze_heures_journal after update on public.twelve_hours_page
  for each row execute function public.journal_douze_heures();

-- ---------------------------------------------------------------------
-- Actualité de l'accueil : une ligne du journal choisie par l'admin (ou rien).
-- ---------------------------------------------------------------------
create table public.actualite (
  id          smallint primary key default 1 check (id = 1),     -- une seule ligne
  journal_id  uuid references public.journal (id) on delete set null,
  updated_at  timestamptz not null default now()
);
comment on table public.actualite is 'Ce que l''accueil met en avant (choisi par l''administrateur dans le journal).';
insert into public.actualite (id) values (1) on conflict do nothing;

create trigger actualite_updated_at before update on public.actualite
  for each row execute function public.maj_updated_at();

alter table public.actualite enable row level security;
create policy "actualite : lecture pour tous" on public.actualite
  for select to anon, authenticated using (true);
create policy "actualite : admin modifie" on public.actualite
  for update to authenticated using (public.est_admin()) with check (public.est_admin());

revoke all on public.actualite from anon, authenticated;
grant select on public.actualite to anon;
grant select, update on public.actualite to authenticated;
grant select, insert, update, delete on public.actualite to service_role;
