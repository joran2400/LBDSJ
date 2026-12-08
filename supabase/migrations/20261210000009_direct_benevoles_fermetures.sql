-- =====================================================================
-- 1) Mise à jour en direct : l'application est prévenue dès qu'une donnée
--    publique change (Supabase Realtime) et se rafraîchit toute seule.
-- 2) Actualité : elle disparaît de l'accueil quand ce qu'elle annonce est
--    supprimé ou annulé ; l'admin peut effacer une ligne du journal.
-- 3) Bénévoles : seul l'administrateur voit qui s'est proposé
--    (chaque membre voit seulement ses propres propositions).
-- 4) Fermetures du boulodrome, décidées par l'administrateur.
-- 5) Liste d'attente des 12 Heures : adresse postale.
-- =====================================================================

-- ---------- 1) Temps réel ----------
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['events', 'actualite', 'journal', 'archives', 'twelve_hours_page'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- 2) Actualité qui suit les suppressions ----------
create or replace function public.journal_events() returns trigger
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
    -- L'événement supprimé n'est plus mis en avant sur l'accueil.
    update public.actualite set journal_id = null
      where journal_id in (select id from public.journal where ref_id = old.id);
    perform public.noter('evenement', null, 'Événement annulé', old.titre, 'Prévu le ' || public.jour_fr(old.date_debut));
    update public.journal set ref_id = null where ref_id = old.id;
    return old;
  end if;
  if new.inscriptions_ouvertes and not old.inscriptions_ouvertes then
    perform public.noter('evenement', new.id, 'Inscriptions ouvertes', new.titre,
      case when new.date_limite is not null then 'Jusqu''au ' || public.jour_fr(new.date_limite) end);
  elsif old.inscriptions_ouvertes and not new.inscriptions_ouvertes then
    -- « Inscriptions ouvertes » n'est plus vrai : on le retire de l'accueil.
    update public.actualite set journal_id = null
      where journal_id in (select id from public.journal where ref_id = new.id and quoi = 'Inscriptions ouvertes');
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
  elsif old.besoin_benevoles and not new.besoin_benevoles then
    update public.actualite set journal_id = null
      where journal_id in (select id from public.journal where ref_id = new.id and quoi = 'Besoin de bénévoles');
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

create or replace function public.journal_archives() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.ancien_lien is null then
      perform public.noter('archive', new.id, 'Nouvel article', new.titre);
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    -- L'article supprimé n'est plus mis en avant, et ses lignes du journal disparaissent.
    delete from public.journal where ref_id = old.id;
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

-- L'admin peut effacer une ligne du journal (si elle était à la une, l'accueil n'affiche plus rien).
create policy "journal : admin efface" on public.journal
  for delete to authenticated using (public.est_admin());
grant delete on public.journal to authenticated;

-- ---------- 3) Bénévoles : noms réservés à l'admin ----------
drop policy "membres lisent" on public.volunteer_slots;
create policy "je vois les miennes (admin : toutes)" on public.volunteer_slots for select to authenticated
  using (profile_id = public.mon_profil_id() or public.est_admin());

create or replace function public.liste_benevoles()
returns table (id uuid, event_id uuid, profile_id uuid, nom text, prenom text,
               jour date, heure_debut time, heure_fin time, commentaire text)
language sql stable security definer set search_path = public as $$
  select v.id, v.event_id, v.profile_id, p.nom, p.prenom, v.jour, v.heure_debut, v.heure_fin, v.commentaire
  from public.volunteer_slots v join public.profiles p on p.id = v.profile_id
  where public.est_membre() and (public.est_admin() or v.profile_id = public.mon_profil_id())
  order by v.jour, v.heure_debut
$$;

-- ---------- 4) Fermetures du boulodrome ----------
create table public.fermetures_boulodrome (
  id          uuid primary key default gen_random_uuid(),
  jour_debut  date not null,
  jour_fin    date not null,
  motif       text check (length(motif) <= 200),
  created_at  timestamptz not null default now(),
  constraint fin_apres_debut check (jour_fin >= jour_debut)
);
comment on table public.fermetures_boulodrome is 'Jours où le boulodrome est fermé (décidés par l''admin).';

alter table public.fermetures_boulodrome enable row level security;
create policy "membres lisent" on public.fermetures_boulodrome for select to authenticated using (public.est_membre());
create policy "admin ajoute" on public.fermetures_boulodrome for insert to authenticated with check (public.est_admin());
create policy "admin modifie" on public.fermetures_boulodrome for update to authenticated
  using (public.est_admin()) with check (public.est_admin());
create policy "admin supprime" on public.fermetures_boulodrome for delete to authenticated using (public.est_admin());
revoke all on public.fermetures_boulodrome from anon, authenticated;
grant select, insert, update, delete on public.fermetures_boulodrome to authenticated;
grant select, insert, update, delete on public.fermetures_boulodrome to service_role;

create function public.boulodrome_ferme(p_jour date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.fermetures_boulodrome where p_jour between jour_debut and jour_fin)
$$;
revoke execute on function public.boulodrome_ferme(date) from public, anon;
grant execute on function public.boulodrome_ferme(date) to authenticated, service_role;

-- On ne peut pas annoncer venir jouer un jour de fermeture.
drop policy "j'annonce" on public.court_announcements;
create policy "j'annonce" on public.court_announcements for insert to authenticated
  with check (public.est_membre() and profile_id = public.mon_profil_id() and not public.boulodrome_ferme(jour));

-- ---------- 5) Liste d'attente : adresse ----------
alter table public.twelve_hours_waitlist add column adresse text;
