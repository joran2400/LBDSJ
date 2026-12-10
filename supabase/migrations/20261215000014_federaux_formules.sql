-- =====================================================================
-- Fédéraux : l'administrateur crée l'événement SANS catégorie, et le licencié
-- choisit sa catégorie (sa « formule ») en s'inscrivant :
--   Fédéral simple              -> Simple F3  ou Simple F4
--   Fédéral double              -> Double F3  ou Double F4
--   Quadrette / Triple féminin  -> Quadrette M3 ou Triple féminin F3/F4
--   Fédéral double mixte        -> sans inscription
--   Vétérans                    -> sans inscription
-- Les types « formules » (Simple F3…) restent dans la table : ils portent les
-- règles (nombre de joueurs, catégorie demandée) mais ne sont plus proposés
-- à l'administrateur lors de la création d'un événement.
-- Les secteurs ne changent pas.
-- =====================================================================

-- ---------- 1) Types ----------
alter table public.event_types
  add column formules   text[]  not null default '{}',   -- choix proposés à l'inscription (codes de types)
  add column choix_admin boolean not null default true;  -- proposé dans le formulaire « Nouvel événement »
comment on column public.event_types.formules is
  'Si non vide : à l''inscription, on choisit une de ces formules (codes de types), qui donne les règles de l''équipe.';

-- Formules (non proposées à l'admin)
update public.event_types set choix_admin = false
  where code in ('fed_simple', 'fed_simple_f4', 'fed_double', 'fed_double_f4', 'fed_triple');
update public.event_types set libelle = 'Triple féminin F3/F4' where code = 'fed_triple';
insert into public.event_types
  (code, rubrique, libelle, reserve_licencies, format, joueurs_min, joueurs_max, demande_categorie, ordre, choix_admin) values
  ('fed_quadrette_m3', 'federaux', 'Quadrette M3', true, 'equipe', 4, 5, false, 35, false)
on conflict (code) do nothing;

-- Événements fédéraux (proposés à l'admin)
insert into public.event_types
  (code, rubrique, libelle, reserve_licencies, format, joueurs_min, joueurs_max, demande_categorie, ordre, formules) values
  ('fed_evt_simple',    'federaux', 'Fédéral simple',             true,  'equipe', 1, 1, true, 10, '{fed_simple,fed_simple_f4}'),
  ('fed_evt_double',    'federaux', 'Fédéral double',             true,  'equipe', 2, 3, true, 20, '{fed_double,fed_double_f4}'),
  ('fed_evt_mixte',     'federaux', 'Fédéral double mixte',       false, 'aucune', null, null, false, 30, '{}'),
  ('fed_evt_quadrette', 'federaux', 'Quadrette / Triple féminin', true,  'equipe', 3, 5, false, 40, '{fed_quadrette_m3,fed_triple}'),
  ('fed_evt_veterans',  'federaux', 'Vétérans',                   false, 'aucune', null, null, false, 50, '{}')
on conflict (code) do nothing;

-- ---------- 2) Inscription : formule choisie ----------
alter table public.registrations
  add column type_code text references public.event_types (code);  -- formule choisie (fédéraux)
comment on column public.registrations.type_code is 'Formule choisie à l''inscription (ex. Simple F4), si l''événement en propose.';

-- ---------- 3) Événements fédéraux déjà créés : rangés dans les nouveaux types ----------
-- (sans passer par le journal de l'accueil : ce n'est pas une vraie modification)
alter table public.events disable trigger events_journal;
update public.registrations r set type_code = e.type_code
  from public.events e
  where r.event_id = e.id and e.type_code in ('fed_simple', 'fed_simple_f4', 'fed_double', 'fed_double_f4', 'fed_triple');
update public.events set type_code = 'fed_evt_simple'    where type_code in ('fed_simple', 'fed_simple_f4');
update public.events set type_code = 'fed_evt_double'    where type_code in ('fed_double', 'fed_double_f4');
update public.events set type_code = 'fed_evt_quadrette' where type_code = 'fed_triple';
alter table public.events enable trigger events_journal;

-- ---------- 4) Règles d'inscription avec formule ----------
drop function public.inscrire(uuid, jsonb, boolean, int);
drop function public.modifier_inscription(uuid, jsonb, boolean, int);
drop function public.enregistrer_inscription(uuid, uuid, jsonb, boolean, int);

create function public.enregistrer_inscription(
  p_id uuid, p_event uuid, p_joueurs jsonb, p_joue boolean, p_nb_repas int, p_formule text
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
  formule   text;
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

  -- Formule (fédéraux) : on choisit parmi celles de l'événement ; ses règles s'appliquent.
  if cardinality(t.formules) > 0 then
    formule := coalesce(nullif(p_formule, ''), reg.type_code);
    if formule is null or not (formule = any(t.formules)) then
      raise exception 'Choisissez votre catégorie pour vous inscrire (ex. Simple F3 ou Simple F4).';
    end if;
    select * into t from public.event_types where code = formule;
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
    insert into public.registrations (event_id, cree_par, joue, nb_repas, type_code)
    values (p_event, moi, coalesce(p_joue, true), p_nb_repas, formule) returning * into reg;
  else
    update public.registrations set joue = coalesce(p_joue, true), nb_repas = p_nb_repas, type_code = formule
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
create function public.inscrire(p_event uuid, p_joueurs jsonb, p_joue boolean default true,
                                p_nb_repas int default 0, p_formule text default null)
returns uuid language sql security definer set search_path = public as $$
  select public.enregistrer_inscription(null, p_event, p_joueurs, p_joue, p_nb_repas, p_formule)
$$;

-- Modification d'une inscription existante
create function public.modifier_inscription(p_id uuid, p_joueurs jsonb, p_joue boolean default true,
                                            p_nb_repas int default 0, p_formule text default null)
returns uuid language sql security definer set search_path = public as $$
  select public.enregistrer_inscription(
    p_id, (select event_id from public.registrations where id = p_id), p_joueurs, p_joue, p_nb_repas, p_formule)
$$;

revoke execute on function public.enregistrer_inscription(uuid, uuid, jsonb, boolean, int, text) from public, anon, authenticated;
revoke execute on function public.inscrire(uuid, jsonb, boolean, int, text) from public, anon;
revoke execute on function public.modifier_inscription(uuid, jsonb, boolean, int, text) from public, anon;
grant execute on function public.inscrire(uuid, jsonb, boolean, int, text) to authenticated;
grant execute on function public.modifier_inscription(uuid, jsonb, boolean, int, text) to authenticated;
