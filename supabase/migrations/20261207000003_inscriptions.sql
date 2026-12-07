-- =====================================================================
-- PHASE 3 : inscriptions aux concours
-- =====================================================================
-- Une inscription (registrations) = une équipe pour les secteurs / fédéraux,
-- ou une personne (joue et/ou prend des repas) pour les concours sociétaires.
-- Ses joueurs sont dans registration_players.
--
-- SÉCURITÉ : personne n'écrit directement dans ces tables. Tout passe par
-- les fonctions inscrire(), modifier_inscription() et annuler_inscription(),
-- qui vérifient toutes les règles et renvoient des messages en français.
-- =====================================================================

create table public.registrations (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events (id) on delete cascade,
  cree_par   uuid references public.profiles (id) on delete set null, -- qui a fait l'inscription
  joue       boolean not null default true,                            -- concours sociétaires
  nb_repas   int not null default 0 check (nb_repas between 0 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint joue_ou_repas check (joue or nb_repas >= 1)
);

create table public.registration_players (
  id              uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.registrations (id) on delete cascade,
  event_id        uuid not null references public.events (id) on delete cascade, -- recopié pour l'unicité
  profile_id      uuid references public.profiles (id) on delete set null,       -- NULL = autre club (ou membre supprimé)
  -- Identité au moment de l'inscription (recopiée du compte pour un membre du club,
  -- saisie pour un joueur d'un autre club).
  nom             text not null,
  prenom          text,
  n_licence       text,
  categorie       public.categorie_joueur,
  ordre           int not null default 0
);

create index registrations_par_evenement on public.registrations (event_id);
create index joueurs_par_inscription on public.registration_players (registration_id);
create index joueurs_par_membre on public.registration_players (profile_id);
-- Un membre ne peut pas être inscrit deux fois au même événement.
create unique index joueur_unique_par_evenement
  on public.registration_players (event_id, profile_id) where profile_id is not null;

create trigger registrations_updated_at before update on public.registrations
  for each row execute function public.maj_updated_at();

-- ---------------------------------------------------------------------
-- RGPD : quand un membre est supprimé, il devient « Membre supprimé »
-- dans toutes ses inscriptions (passées et à venir).
-- ---------------------------------------------------------------------
create function public.anonymiser_membre() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.registration_players
     set nom = 'Membre supprimé', prenom = null, n_licence = null, profile_id = null
   where profile_id = old.id;
  return old;
end $$;

create trigger profiles_anonymiser before delete on public.profiles
  for each row execute function public.anonymiser_membre();

-- ---------------------------------------------------------------------
-- Suis-je concerné par cette inscription ? (je l'ai faite, ou j'y suis joueur)
-- ---------------------------------------------------------------------
create function public.mon_inscription(p_registration uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.registrations r
    where r.id = p_registration
      and (r.cree_par = public.mon_profil_id()
           or exists (select 1 from public.registration_players p
                      where p.registration_id = r.id and p.profile_id = public.mon_profil_id()))
  )
$$;

-- ---------------------------------------------------------------------
-- Lecture : l'admin voit tout ; un membre ne voit que SES inscriptions.
-- Personne d'autre ne voit de noms.
-- ---------------------------------------------------------------------
alter table public.registrations enable row level security;
alter table public.registration_players enable row level security;

create policy "admin ou les miennes" on public.registrations for select to authenticated
  using (public.est_admin() or (public.mon_profil_id() is not null and public.mon_inscription(id)));
create policy "admin ou les miennes" on public.registration_players for select to authenticated
  using (public.est_admin() or (public.mon_profil_id() is not null and public.mon_inscription(registration_id)));

revoke all on public.registrations, public.registration_players from anon;
revoke insert, update, delete on public.registrations, public.registration_players from authenticated;

-- ---------------------------------------------------------------------
-- Nombre d'équipes inscrites (jamais les noms).
--   - admin : toujours ;
--   - sociétaires et licenciés : seulement pour les secteurs et fédéraux ;
--   - invités, concours sociétaires : rien (NULL).
-- ---------------------------------------------------------------------
create function public.nb_equipes(p_event uuid) returns int
language sql stable security definer set search_path = public as $$
  select case
    when public.est_admin()
      or (public.est_membre() and e.rubrique in ('secteurs', 'federaux'))
    then (select count(*)::int from public.registrations r where r.event_id = e.id)
    else null
  end
  from public.events e where e.id = p_event
$$;

-- ---------------------------------------------------------------------
-- Cœur des inscriptions : vérifie TOUTES les règles puis enregistre.
-- p_joueurs : liste JSON, un élément par joueur :
--   membre du club   : {"profile_id": "...", "categorie": "M3"}   (catégorie facultative)
--   autre club       : {"nom": "...", "prenom": "...", "n_licence": "...", "categorie": "M4"}
-- p_id : NULL pour une nouvelle inscription, sinon l'inscription à modifier.
-- ---------------------------------------------------------------------
create function public.enregistrer_inscription(
  p_id uuid, p_event uuid, p_joueurs jsonb, p_joue boolean, p_nb_repas int
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  moi       uuid := public.mon_profil_id();
  mon_role  public.role_membre := public.mon_role();
  admin     boolean := public.est_admin();
  ev        public.events;
  t         public.event_types;
  reg       public.registrations;
  j         jsonb;
  p         public.profiles;
  nb        int;
  i         int := 0;
  ids       uuid[] := '{}';
  v_nom     text; v_prenom text; v_licence text; v_cat public.categorie_joueur;
begin
  if moi is null then
    raise exception 'Vous devez être connecté pour vous inscrire.';
  end if;

  select * into ev from public.events where id = p_event;
  if not found then raise exception 'Cet événement n''existe plus.'; end if;
  select * into t from public.event_types where code = ev.type_code;

  if t.format = 'aucune' then
    raise exception 'Il n''y a pas d''inscription dans l''application pour cet événement.';
  end if;
  if not admin and t.reserve_licencies and mon_role <> 'licencie' then
    raise exception 'Ce concours est réservé aux licenciés.';
  end if;
  if not admin and not public.inscriptions_possibles(ev) then
    raise exception 'Les inscriptions à cet événement sont fermées.';
  end if;

  -- Modification : seule la personne qui a fait l'inscription (ou l'admin) peut la changer.
  if p_id is not null then
    select * into reg from public.registrations where id = p_id and event_id = p_event;
    if not found then raise exception 'Inscription introuvable.'; end if;
    if not admin and reg.cree_par is distinct from moi then
      raise exception 'Seule la personne qui a fait l''inscription peut la modifier.';
    end if;
  end if;

  if p_joueurs is null or jsonb_typeof(p_joueurs) <> 'array' then
    raise exception 'Liste des joueurs manquante.';
  end if;
  nb := jsonb_array_length(p_joueurs);

  -- Règles propres au format
  if t.format = 'equipe' then
    if nb < t.joueurs_min or nb > t.joueurs_max then
      if t.joueurs_min = t.joueurs_max then
        raise exception 'Il faut % joueur(s) pour ce concours (vous compris).', t.joueurs_min;
      else
        raise exception 'Il faut % ou % joueurs pour ce concours (vous compris). Vous en avez indiqué %.',
          t.joueurs_min, t.joueurs_max, nb;
      end if;
    end if;
    p_joue := true;
    p_nb_repas := 0;
  else -- concours sociétaires : une seule personne, membre du club
    if nb <> 1 or (p_joueurs -> 0 ->> 'profile_id') is null then
      raise exception 'Une inscription à un concours sociétaires concerne une seule personne du club.';
    end if;
    p_nb_repas := coalesce(p_nb_repas, 0);
    if p_nb_repas < 0 then raise exception 'Le nombre de repas ne peut pas être négatif.'; end if;
    if not coalesce(p_joue, false) and p_nb_repas < 1 then
      raise exception 'Cochez « Je joue » ou indiquez au moins un repas.';
    end if;
  end if;

  -- Un non-admin doit faire partie des inscrits (il s'inscrit lui-même avec son équipe).
  if not admin and not exists (
    select 1 from jsonb_array_elements(p_joueurs) x where (x ->> 'profile_id')::uuid = moi
  ) then
    raise exception 'Vous devez faire partie de l''équipe que vous inscrivez.';
  end if;

  -- Enregistrement de l'inscription
  if p_id is null then
    insert into public.registrations (event_id, cree_par, joue, nb_repas)
    values (p_event, moi, coalesce(p_joue, true), p_nb_repas) returning * into reg;
  else
    update public.registrations set joue = coalesce(p_joue, true), nb_repas = p_nb_repas
     where id = p_id returning * into reg;
    delete from public.registration_players where registration_id = p_id;
  end if;

  -- Enregistrement des joueurs
  for j in select value from jsonb_array_elements(p_joueurs) loop
    i := i + 1;
    v_cat := nullif(j ->> 'categorie', '')::public.categorie_joueur;
    if (j ->> 'profile_id') is not null then
      -- Membre du club : identité et licence viennent de son compte.
      select * into p from public.profiles where id = (j ->> 'profile_id')::uuid and actif;
      if not found then raise exception 'Un des joueurs choisis n''est plus membre du club.'; end if;
      if p.id = any(ids) then
        raise exception '% % est indiqué(e) deux fois dans l''équipe.', p.prenom, p.nom;
      end if;
      if exists (select 1 from public.registration_players rp
                 where rp.event_id = p_event and rp.profile_id = p.id) then
        raise exception '% % est déjà inscrit(e) à ce concours.', p.prenom, p.nom;
      end if;
      ids := ids || p.id;
      v_nom := p.nom; v_prenom := p.prenom; v_licence := p.n_licence;
      v_cat := coalesce(v_cat, p.categorie);
    else
      -- Joueur d'un autre club : tout est saisi.
      v_nom := nullif(trim(j ->> 'nom'), '');
      v_prenom := nullif(trim(j ->> 'prenom'), '');
      v_licence := nullif(trim(j ->> 'n_licence'), '');
      if v_nom is null or v_prenom is null or v_licence is null then
        raise exception 'Pour un joueur d''un autre club, indiquez son nom, son prénom et son n° de licence.';
      end if;
    end if;
    if t.demande_categorie and v_cat is null then
      raise exception 'Indiquez la catégorie de %.', coalesce(v_prenom || ' ', '') || v_nom;
    end if;
    insert into public.registration_players
      (registration_id, event_id, profile_id, nom, prenom, n_licence, categorie, ordre)
    values (reg.id, p_event, case when (j ->> 'profile_id') is not null then p.id end,
            v_nom, v_prenom, v_licence, v_cat, i);
  end loop;

  return reg.id;
end $$;

-- Nouvelle inscription
create function public.inscrire(p_event uuid, p_joueurs jsonb, p_joue boolean default true, p_nb_repas int default 0)
returns uuid language sql security definer set search_path = public as $$
  select public.enregistrer_inscription(null, p_event, p_joueurs, p_joue, p_nb_repas)
$$;

-- Modification d'une inscription existante
create function public.modifier_inscription(p_id uuid, p_joueurs jsonb, p_joue boolean default true, p_nb_repas int default 0)
returns uuid language sql security definer set search_path = public as $$
  select public.enregistrer_inscription(
    p_id, (select event_id from public.registrations where id = p_id), p_joueurs, p_joue, p_nb_repas)
$$;

-- Annulation (désinscription)
create function public.annuler_inscription(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  reg public.registrations;
  ev  public.events;
begin
  select * into reg from public.registrations where id = p_id;
  if not found then raise exception 'Inscription introuvable.'; end if;
  if not public.est_admin() then
    if public.mon_profil_id() is null or reg.cree_par is distinct from public.mon_profil_id() then
      raise exception 'Seule la personne qui a fait l''inscription peut l''annuler.';
    end if;
    select * into ev from public.events where id = reg.event_id;
    if not public.inscriptions_possibles(ev) then
      raise exception 'Les inscriptions sont fermées : contactez l''administrateur pour annuler.';
    end if;
  end if;
  delete from public.registrations where id = p_id;
end $$;

-- Droits d'exécution : membres connectés uniquement (les fonctions vérifient le reste).
revoke execute on function public.enregistrer_inscription(uuid, uuid, jsonb, boolean, int) from public, anon, authenticated;
revoke execute on function public.inscrire(uuid, jsonb, boolean, int) from public, anon;
revoke execute on function public.modifier_inscription(uuid, jsonb, boolean, int) from public, anon;
revoke execute on function public.annuler_inscription(uuid) from public, anon;
revoke execute on function public.nb_equipes(uuid) from public, anon;
grant execute on function public.inscrire(uuid, jsonb, boolean, int) to authenticated;
grant execute on function public.modifier_inscription(uuid, jsonb, boolean, int) to authenticated;
grant execute on function public.annuler_inscription(uuid) to authenticated;
grant execute on function public.nb_equipes(uuid) to authenticated;
