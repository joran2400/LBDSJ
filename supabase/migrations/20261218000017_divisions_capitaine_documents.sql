-- =====================================================================
-- 1) Divisions : chaque concours (ou formule) dit quelles divisions peuvent jouer,
--    s'il faut au moins un joueur d'une division donnée (ex. au moins un M3)
--    et s'il est réservé aux vétérans. La division d'un membre du club est celle de sa fiche.
-- 2) Vétéran : case de la fiche (cumulable avec M3 / M4…).
-- 3) Capitaine obligatoire dans une équipe de plusieurs joueurs.
-- 4) Repas du midi (secteurs) : l'admin l'active sur l'événement, l'équipe indique le nombre.
-- 5) Prêt de matériel : quantité facultative.
-- 6) Documents (RIB, règlement des remboursements…) : fichiers privés, visibles selon le rôle.
-- =====================================================================

-- ---------- 2) Vétéran ----------
alter table public.profiles add column veteran boolean not null default false;
comment on column public.profiles.veteran is 'Joueur vétéran (cumulable avec sa division M3, M4…).';
-- L'ancienne catégorie « Vétéran » devient la case Vétéran (la division est à préciser par l'admin).
update public.profiles set veteran = true where categorie = 'Veteran';

drop function public.liste_membres();
create function public.liste_membres()
returns table (id uuid, nom text, prenom text, categorie public.categorie_joueur,
               n_licence text, role public.role_membre, veteran boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.nom, p.prenom, p.categorie, p.n_licence, p.role, p.veteran
  from public.profiles p
  where public.est_membre() and p.actif
  order by p.nom, p.prenom
$$;
revoke execute on function public.liste_membres() from public, anon;
grant execute on function public.liste_membres() to authenticated;

-- ---------- 1) Divisions ----------
alter table public.event_types
  add column categories_autorisees public.categorie_joueur[] not null default '{}',
  add column categorie_requise     public.categorie_joueur,
  add column veterans_seulement    boolean not null default false;
comment on column public.event_types.categories_autorisees is 'Divisions qui peuvent jouer (vide = pas de règle).';
comment on column public.event_types.categorie_requise is 'Au moins un joueur de cette division dans l''équipe.';
comment on column public.event_types.veterans_seulement is 'Tous les joueurs doivent être vétérans.';

update public.event_types set categories_autorisees = '{M3}'                    where code = 'sect_simple';
update public.event_types set categories_autorisees = '{M4}'                    where code = 'sect_simple_m4';
update public.event_types set categories_autorisees = '{M3,M4}', categorie_requise = 'M3' where code = 'sect_double';
update public.event_types set categories_autorisees = '{M4}'                    where code = 'sect_double_m4';
update public.event_types set categories_autorisees = '{M4}'                    where code = 'sect_quadrette';
update public.event_types set categories_autorisees = '{M4}', veterans_seulement = true, libelle = 'Vétérans M4'
  where code = 'sect_veterans';
update public.event_types set categories_autorisees = '{M3,F3,M4,F4}'           where code = 'sect_double_mixte';
update public.event_types set categories_autorisees = '{F3}'                    where code = 'fed_simple';
update public.event_types set categories_autorisees = '{F4}'                    where code = 'fed_simple_f4';
update public.event_types set categories_autorisees = '{F3,F4}', categorie_requise = 'F3' where code = 'fed_double';
update public.event_types set categories_autorisees = '{F4}'                    where code = 'fed_double_f4';
update public.event_types set categories_autorisees = '{M3,M4}', categorie_requise = 'M3' where code = 'fed_quadrette_m3';
update public.event_types set categories_autorisees = '{F3,F4}'                 where code = 'fed_triple';
-- Fédéral vétérans : désormais avec inscription (quadrette de vétérans M3 / M4, au moins un M3).
update public.event_types set
  libelle = 'Vétérans (toutes divisions)', format = 'equipe', reserve_licencies = true,
  joueurs_min = 4, joueurs_max = 5, categories_autorisees = '{M3,M4}', categorie_requise = 'M3', veterans_seulement = true
  where code = 'fed_evt_veterans';

-- ---------- 3) Capitaine (et vétéran des joueurs d'un autre club) ----------
alter table public.registration_players
  add column capitaine boolean not null default false,
  add column veteran   boolean not null default false;

-- ---------- 4) Repas du midi ----------
alter table public.events add column repas_midi boolean not null default false;
comment on column public.events.repas_midi is 'Secteurs : demander le nombre de repas du midi de l''équipe à l''inscription.';

-- ---------- 5) Prêt de matériel ----------
alter table public.prets_materiel alter column quantite drop not null, alter column quantite drop default;

-- ---------- 6) Documents ----------
create table public.documents (
  id                  uuid primary key default gen_random_uuid(),
  titre               text not null check (length(trim(titre)) between 1 and 200),
  chemin              text not null unique,           -- fichier dans le stockage « documents »
  type_mime           text not null,
  visible_licencies   boolean not null default true,
  visible_societaires boolean not null default true,
  cle                 text unique,                    -- 'remboursements' : bouton de « Mes inscriptions »
  created_at          timestamptz not null default now(),
  constraint document_visible check (visible_licencies or visible_societaires)
);
comment on table public.documents is 'Documents du club (RIB, règlements…), visibles selon le rôle.';

-- Puis-je voir ce document ? (l'admin voit tout)
create function public.peut_voir_document(d public.documents) returns boolean
language sql stable security definer set search_path = public as $$
  select public.est_admin()
      or (public.mon_role() = 'licencie' and d.visible_licencies)
      or (public.mon_role() = 'societaire' and d.visible_societaires)
$$;
revoke execute on function public.peut_voir_document(public.documents) from public, anon;
grant execute on function public.peut_voir_document(public.documents) to authenticated;

alter table public.documents enable row level security;
create policy "documents : lecture selon le rôle" on public.documents
  for select to authenticated using (public.peut_voir_document(documents));
create policy "documents : admin ajoute" on public.documents
  for insert to authenticated with check (public.est_admin());
create policy "documents : admin modifie" on public.documents
  for update to authenticated using (public.est_admin()) with check (public.est_admin());
create policy "documents : admin supprime" on public.documents
  for delete to authenticated using (public.est_admin());
revoke all on public.documents from anon;
grant select, insert, update, delete on public.documents to authenticated;

-- Stockage privé : on ne peut lire un fichier que si on peut voir sa fiche document.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 20971520, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "documents : lecture du fichier selon le rôle" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and exists (
    select 1 from public.documents d where d.chemin = storage.objects.name and public.peut_voir_document(d)));
create policy "documents : admin ajoute un fichier" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.est_admin());
create policy "documents : admin supprime un fichier" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and public.est_admin());

alter publication supabase_realtime add table public.documents;

-- ---------- Règles d'inscription : divisions, vétérans, capitaine, repas ----------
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
    else
      -- Joueur d'un autre club : tout est saisi.
      v_nom := nullif(trim(j ->> 'nom'), '');
      v_prenom := nullif(trim(j ->> 'prenom'), '');
      v_licence := nullif(trim(j ->> 'n_licence'), '');
      v_cat := nullif(j ->> 'categorie', '')::public.categorie_joueur;
      v_vet := coalesce((j ->> 'veteran')::boolean, false);
      if v_nom is null or v_prenom is null or v_licence is null then
        raise exception 'Pour un joueur d''un autre club, indiquez son nom, son prénom et son n° de licence.';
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
      (registration_id, event_id, profile_id, nom, prenom, n_licence, categorie, ordre, capitaine, veteran)
    values (reg.id, p_event, case when (j ->> 'profile_id') is not null then p.id end,
            v_nom, v_prenom, v_licence, v_cat, i, v_cap, v_vet);
  end loop;

  if t.categorie_requise is not null and not requise_ok then
    raise exception 'Il faut au moins un joueur % dans l''équipe.', t.categorie_requise;
  end if;

  return reg.id;
end $$;
