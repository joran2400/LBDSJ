-- =====================================================================
-- 1) Mot de passe provisoire : dès que le membre choisit son propre mot de passe,
--    l'obligation de le changer est levée PAR LA BASE (avant, l'application devait
--    appeler une fonction juste après ; si cet appel échouait, le membre retombait
--    sur l'écran « Choisir mon mot de passe » à chaque ouverture).
--    L'admin qui donne un mot de passe provisoire remet l'obligation juste après
--    (fonction admin-comptes), donc rien ne change pour lui.
-- 2) Page 12 Heures : tombola, et date de publication du tirage, du repas et de
--    la tombola (pour les points rouges « nouveau » de l'application), avec une
--    image facultative pour chacun.
-- =====================================================================

-- ---------- 1) Mot de passe changé ----------
create or replace function public.mot_de_passe_modifie() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set doit_changer_mdp = false where auth_user_id = new.id and doit_changer_mdp;
  return new;
end $$;
revoke execute on function public.mot_de_passe_modifie() from public, anon, authenticated;

drop trigger if exists lbdsj_mot_de_passe_modifie on auth.users;
create trigger lbdsj_mot_de_passe_modifie
  after update of encrypted_password on auth.users
  for each row
  when (old.encrypted_password is distinct from new.encrypted_password)
  execute function public.mot_de_passe_modifie();

-- ---------- 2) 12 Heures : tirage, repas, tombola ----------
alter table public.twelve_hours_page
  add column tombola        text,
  add column tirage_image   text,   -- chemins dans le stockage « affiches »
  add column repas_image    text,
  add column tombola_image  text,
  add column tirage_maj     timestamptz,  -- dernière publication (points rouges)
  add column repas_maj      timestamptz,
  add column tombola_maj    timestamptz;

-- Chaque fois que le tirage, le repas ou la tombola est rempli ou modifié, on note l'heure.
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
  return new;
end $$;

create trigger douze_heures_publication before update on public.twelve_hours_page
  for each row execute function public.douze_heures_publication();

-- Journal (actualité de l'accueil) : une ligne pour chacun.
create or replace function public.journal_douze_heures() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.affiche_path is distinct from old.affiche_path and new.affiche_path is not null then
    perform public.noter('douze_heures', null, 'Nouvelle affiche', '12 Heures Boulistes');
  end if;
  if new.tirage_maj is distinct from old.tirage_maj then
    perform public.noter('douze_heures', null, 'Tirage publié', '12 Heures Boulistes');
  end if;
  if new.repas_maj is distinct from old.repas_maj then
    perform public.noter('douze_heures', null, 'Repas annoncé', '12 Heures Boulistes');
  end if;
  if new.tombola_maj is distinct from old.tombola_maj then
    perform public.noter('douze_heures', null, 'Tombola annoncée', '12 Heures Boulistes');
  end if;
  if new.date_evenement is distinct from old.date_evenement and new.date_evenement is not null then
    perform public.noter('douze_heures', null, 'Date annoncée', '12 Heures Boulistes', 'Le ' || public.jour_fr(new.date_evenement));
  end if;
  if new.horaires is distinct from old.horaires or new.blocs is distinct from old.blocs then
    perform public.noter('douze_heures', null, 'Informations mises à jour', '12 Heures Boulistes');
  end if;
  return new;
end $$;

-- ---------- 3) Boulodrome : date de chaque annonce (point rouge « Nouveau ») ----------
drop function if exists public.liste_annonces();
create function public.liste_annonces()
returns table (id uuid, profile_id uuid, nom text, prenom text, jour date, heure_debut time, heure_fin time, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.id, a.profile_id, p.nom, p.prenom, a.jour, a.heure_debut, a.heure_fin, a.created_at
  from public.court_announcements a join public.profiles p on p.id = a.profile_id
  where public.est_membre() and a.jour >= public.aujourdhui_paris()
  order by a.jour, a.heure_debut
$$;
revoke execute on function public.liste_annonces() from public, anon;
grant execute on function public.liste_annonces() to authenticated;
