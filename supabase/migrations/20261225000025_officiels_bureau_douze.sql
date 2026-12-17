-- =====================================================================
-- 1) Discussion du bureau : remise à zéro (tous les messages effacés) ; ils sont désormais
--    gardés 15 mois (effacement par la fonction « bureau », action « entretien »). Les photos
--    des messages effacés sont retirées du stockage par cette même fonction (photos orphelines).
-- 2) 12 Heures : heure de la dernière modification du contenu (blocs, affiche, dates,
--    horaires) pour le point rouge « nouveau ».
-- 3) Concours officiels : inscription dans l'application, au choix de l'admin
--    (personne / licenciés / tout le monde), formation (simple, double, quadrette),
--    repas, bouton « Complet ». Les inscriptions sont des DEMANDES : l'admin les confirme.
--    Un visiteur (invité, joueur d'un autre club) peut faire une demande si c'est ouvert à tous.
--    Seules les infos du capitaine sont demandées.
-- 4) Concours officiels : menu du repas et affiche (fichiers du stockage « concours »),
--    lisibles par tout le monde (le tirage aussi), comme l'événement lui-même.
-- =====================================================================

-- ---------- 1) Bureau ----------
delete from public.bureau_messages;
comment on table public.bureau_messages is 'Discussion du bureau (effacée au bout de 15 mois).';

-- ---------- 2) 12 Heures ----------
alter table public.twelve_hours_page add column contenu_maj timestamptz;
comment on column public.twelve_hours_page.contenu_maj is
  'Dernière modification des blocs, de l''affiche, des dates ou des horaires (points rouges).';

create or replace function public.douze_heures_publication() returns trigger
language plpgsql as $$
begin
  if (new.tirage, new.tirage_image) is distinct from (old.tirage, old.tirage_image)
     and (coalesce(new.tirage, '') <> '' or new.tirage_image is not null) then
    new.tirage_maj := now();
  end if;
  if (new.repas, new.repas_image) is distinct from (old.repas, old.repas_image)
     and (coalesce(new.repas, '') <> '' or new.repas_image is not null) then
    new.repas_maj := now();
  end if;
  if (new.tombola, new.tombola_image) is distinct from (old.tombola, old.tombola_image)
     and (coalesce(new.tombola, '') <> '' or new.tombola_image is not null) then
    new.tombola_maj := now();
  end if;
  -- Contenu de la page ajouté ou modifié (un bloc vidé ou une affiche retirée ne compte pas).
  if (new.blocs::text, new.affiche_path, new.date_evenement, new.date_fin, new.horaires)
     is distinct from (old.blocs::text, old.affiche_path, old.date_evenement, old.date_fin, old.horaires)
     and (jsonb_array_length(coalesce(new.blocs, '[]'::jsonb)) > 0 or new.affiche_path is not null
          or new.date_evenement is not null or coalesce(new.horaires, '') <> '') then
    new.contenu_maj := now();
  end if;
  return new;
end $$;

-- ---------- 3) Concours officiels : réglages de l'événement ----------
alter table public.events
  add column inscription_officiel text not null default 'aucune'
    check (inscription_officiel in ('aucune', 'licencies', 'tous')),
  add column formation text check (formation in ('simple', 'double', 'quadrette')),
  add column complet boolean not null default false,
  add column menu_chemin    text,
  add column menu_type      text,
  add column affiche_chemin text,
  add column affiche_type   text;
comment on column public.events.inscription_officiel is
  'Concours officiel : qui peut s''inscrire dans l''application (aucune, licencies, tous = licenciés et visiteurs).';
comment on column public.events.formation is 'Concours officiel : simple, double ou quadrette.';
comment on column public.events.complet is 'L''admin a indiqué « Complet » : plus d''inscription possible.';

create or replace function public.events_coherence() returns trigger
language plpgsql as $$
declare
  t public.event_types;
begin
  select * into t from public.event_types where code = new.type_code;
  new.rubrique := t.rubrique;
  if new.rubrique <> 'concours_officiels' then
    new.inscription_officiel := 'aucune';
    new.formation := null;
  end if;
  if t.format = 'aucune' and new.inscription_officiel = 'aucune' then
    new.inscriptions_ouvertes := false;
    new.date_limite := null;
    new.complet := false;
  end if;
  if new.rubrique <> 'club' then
    new.visibilite := 'tous';
    new.presence_demandee := false;
  end if;
  return new;
end $$;

create or replace function public.inscriptions_possibles(e public.events) returns boolean
language sql stable as $$
  select e.inscriptions_ouvertes
     and not e.complet
     and (e.inscription_officiel <> 'aucune'
          or exists (select 1 from public.event_types t where t.code = e.type_code and t.format <> 'aucune'))
     and (e.date_limite is null or e.date_limite >= public.aujourdhui_paris())
     and coalesce(e.date_fin, e.date_debut) >= public.aujourdhui_paris()
$$;

-- ---------- 3) Concours officiels : les demandes ----------
alter table public.registrations
  add column statut    text not null default 'confirmee' check (statut in ('attente', 'confirmee')),
  add column telephone text check (length(telephone) <= 30),
  add column email     text check (length(email) <= 200),
  add column endpoint  text;  -- téléphone d'un visiteur à prévenir (notifications)
comment on column public.registrations.statut is
  'attente = demande à confirmer par l''admin (concours officiels) ; confirmee = inscrit.';
comment on column public.registrations.endpoint is
  'Visiteur sans compte : adresse de notification de son téléphone (confirmation, tirage…).';

-- Enregistre une demande d'inscription à un concours officiel. Appelée par la fonction serveur
-- « formulaire-public » (anti-spam), qui sait qui envoie :
--   p_profile : licencié connecté (ses informations viennent de sa fiche)
--   p_admin   : l'administrateur inscrit quelqu'un (directement confirmé, même si c'est fermé)
--   sinon     : visiteur (seulement si le concours est ouvert à tous)
create function public.demande_officiel(
  p_event uuid, p_profile uuid, p_admin boolean,
  p_nom text, p_prenom text, p_club text, p_division text, p_telephone text, p_email text, p_licence text,
  p_nb_repas int, p_endpoint text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  ev      public.events;
  p       public.profiles;
  reg     uuid;
  statut  text := case when p_admin then 'confirmee' else 'attente' end;
  tel     text := nullif(left(trim(coalesce(p_telephone, '')), 30), '');
begin
  select * into ev from public.events where id = p_event;
  if not found then raise exception 'Cet événement n''existe plus.'; end if;
  if ev.rubrique <> 'concours_officiels' or ev.inscription_officiel = 'aucune' then
    raise exception 'Il n''y a pas d''inscription dans l''application pour ce concours.';
  end if;
  if not p_admin and not public.inscriptions_possibles(ev) then
    raise exception '%', case when ev.complet then 'Ce concours est complet.' else 'Les inscriptions à ce concours sont fermées.' end;
  end if;
  p_nb_repas := case when ev.repas_midi then coalesce(p_nb_repas, 0) else 0 end;
  if p_nb_repas < 0 or p_nb_repas > 50 then raise exception 'Nombre de repas incorrect (entre 0 et 50).'; end if;

  if p_profile is not null and not p_admin then
    -- Licencié connecté : tout vient de sa fiche (le téléphone peut être complété).
    select * into p from public.profiles where id = p_profile and actif;
    if not found then raise exception 'Compte introuvable.'; end if;
    if p.role = 'societaire' then raise exception 'Les sociétaires ne peuvent pas s''inscrire à ce concours.'; end if;
    if p.categorie is null or p.categorie::text not in ('M3', 'M4', 'F3', 'F4') then
      raise exception 'Ce concours est ouvert aux divisions M3, M4, F3 et F4. Votre fiche indique : %. Contactez l''administrateur si c''est une erreur.',
        coalesce(p.categorie::text, 'aucune division');
    end if;
    if exists (select 1 from public.registration_players where event_id = p_event and profile_id = p.id) then
      raise exception 'Vous êtes déjà inscrit(e) à ce concours.';
    end if;
    tel := coalesce(tel, p.telephone);
    if tel is null or length(regexp_replace(tel, '[^0-9]', '', 'g')) < 10 then
      raise exception 'Indiquez votre numéro de téléphone (pour la confirmation).';
    end if;
    insert into public.registrations (event_id, cree_par, joue, nb_repas, statut, telephone, email)
    values (p_event, p.id, true, p_nb_repas, statut, tel, p.email) returning id into reg;
    insert into public.registration_players
      (registration_id, event_id, profile_id, nom, prenom, n_licence, categorie, ordre, capitaine, veteran, club)
    values (reg, p_event, p.id, p.nom, p.prenom, p.n_licence, p.categorie, 1, true, p.veteran, null);
    return reg;
  end if;

  -- Visiteur (ou admin qui inscrit quelqu'un) : capitaine de l'équipe seulement.
  if not p_admin and ev.inscription_officiel <> 'tous' then
    raise exception 'Ce concours est réservé aux licenciés du club : connectez-vous pour vous inscrire.';
  end if;
  p_nom := nullif(left(trim(coalesce(p_nom, '')), 100), '');
  p_prenom := nullif(left(trim(coalesce(p_prenom, '')), 100), '');
  p_club := nullif(left(trim(coalesce(p_club, '')), 100), '');
  if p_nom is null or p_prenom is null then raise exception 'Indiquez le nom et le prénom du capitaine.'; end if;
  if p_club is null then raise exception 'Indiquez le club.'; end if;
  if coalesce(p_division, '') not in ('M3', 'M4', 'F3', 'F4') then
    raise exception 'Choisissez la division : M3, M4, F3 ou F4.';
  end if;
  if tel is null or length(regexp_replace(tel, '[^0-9]', '', 'g')) < 10 then
    raise exception 'Indiquez un numéro de téléphone (10 chiffres).';
  end if;
  if exists (select 1 from public.registrations r where r.event_id = p_event
             and regexp_replace(coalesce(r.telephone, ''), '[^0-9]', '', 'g') = regexp_replace(tel, '[^0-9]', '', 'g')
             and r.cree_par is null) and not p_admin then
    raise exception 'Une demande a déjà été envoyée pour ce concours avec ce numéro de téléphone.';
  end if;
  insert into public.registrations (event_id, cree_par, joue, nb_repas, statut, telephone, email, endpoint)
  values (p_event, null, true, p_nb_repas, statut, tel, nullif(left(trim(coalesce(p_email, '')), 200), ''), p_endpoint)
  returning id into reg;
  insert into public.registration_players
    (registration_id, event_id, profile_id, nom, prenom, n_licence, categorie, ordre, capitaine, veteran, club)
  values (reg, p_event, null, upper(p_nom), p_prenom, nullif(left(trim(coalesce(p_licence, '')), 30), ''),
          p_division::public.categorie_joueur, 1, true, false, p_club);
  return reg;
end $$;
revoke execute on function public.demande_officiel(uuid, uuid, boolean, text, text, text, text, text, text, text, int, text)
  from public, anon, authenticated;
grant execute on function public.demande_officiel(uuid, uuid, boolean, text, text, text, text, text, text, text, int, text)
  to service_role;

-- ---------- 4) Tirage, menu et affiche des concours officiels : lisibles par tous ----------
create policy "concours : pièces des concours officiels pour tous" on storage.objects for select to anon, authenticated
  using (bucket_id = 'concours' and exists (
    select 1 from public.events e
    where e.id::text = (storage.foldername(name))[1] and e.rubrique = 'concours_officiels'));
