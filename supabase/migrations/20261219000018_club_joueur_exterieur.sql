-- Joueur d'un autre club : on demande aussi son club.
alter table public.registration_players add column club text check (length(club) <= 100);
comment on column public.registration_players.club is 'Club d''un joueur extérieur (vide pour un membre du club).';

create or replace function public.enregistrer_inscription(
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
  nb_cap    int := 0;
  requise_ok boolean := false;
  qui       text;
  v_nom     text; v_prenom text; v_licence text; v_cat public.categorie_joueur; v_vet boolean; v_cap boolean;
  v_club    text;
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
    -- Repas du midi : seulement si l'admin l'a activé sur l'événement.
    if ev.repas_midi then
      p_nb_repas := coalesce(p_nb_repas, 0);
      if p_nb_repas < 0 or p_nb_repas > 50 then raise exception 'Nombre de repas incorrect.'; end if;
    else
      p_nb_repas := 0;
    end if;
    -- Capitaine : obligatoire (un seul) dès qu'il y a plusieurs joueurs.
    if nb > 1 then
      select count(*) into nb_cap from jsonb_array_elements(p_joueurs) x where coalesce((x ->> 'capitaine')::boolean, false);
      if nb_cap <> 1 then raise exception 'Cochez le capitaine de l''équipe (un seul).'; end if;
    end if;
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
    v_cap := t.format = 'equipe' and (nb = 1 or coalesce((j ->> 'capitaine')::boolean, false));
    if (j ->> 'profile_id') is not null then
      -- Membre du club : identité, licence, division et vétéran viennent de sa fiche (non modifiables).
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
      v_cat := coalesce(p.categorie, nullif(j ->> 'categorie', '')::public.categorie_joueur);
      v_vet := p.veteran;
      v_club := null;
    else
      -- Joueur d'un autre club : tout est saisi.
      v_nom := nullif(trim(j ->> 'nom'), '');
      v_prenom := nullif(trim(j ->> 'prenom'), '');
      v_licence := nullif(trim(j ->> 'n_licence'), '');
      v_cat := nullif(j ->> 'categorie', '')::public.categorie_joueur;
      v_vet := coalesce((j ->> 'veteran')::boolean, false);
      v_club := nullif(left(trim(j ->> 'club'), 100), '');
      if v_nom is null or v_prenom is null or v_licence is null or v_club is null then
        raise exception 'Pour un joueur d''un autre club, indiquez son nom, son prénom, son n° de licence et son club.';
      end if;
    end if;
    qui := coalesce(v_prenom || ' ', '') || v_nom;
    if (t.demande_categorie or cardinality(t.categories_autorisees) > 0) and v_cat is null then
      raise exception 'Indiquez la division de %.', qui;
    end if;
    if cardinality(t.categories_autorisees) > 0 and not (v_cat = any(t.categories_autorisees)) then
      raise exception '% (%) ne peut pas jouer dans ce concours : réservé aux %.',
        qui, v_cat, array_to_string(t.categories_autorisees, ', ');
    end if;
    if t.veterans_seulement and not v_vet then
      raise exception '% n''est pas vétéran : ce concours est réservé aux vétérans.', qui;
    end if;
    if t.categorie_requise is not null and v_cat = t.categorie_requise then requise_ok := true; end if;
    insert into public.registration_players
      (registration_id, event_id, profile_id, nom, prenom, n_licence, categorie, ordre, capitaine, veteran, club)
    values (reg.id, p_event, case when (j ->> 'profile_id') is not null then p.id end,
            v_nom, v_prenom, v_licence, v_cat, i, v_cap, v_vet, v_club);
  end loop;

  if t.categorie_requise is not null and not requise_ok then
    raise exception 'Il faut au moins un joueur % dans l''équipe.', t.categorie_requise;
  end if;

  return reg.id;
end $$;
