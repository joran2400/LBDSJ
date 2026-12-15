-- =====================================================================
-- Suppression du Coin des bénévoles (demande du club) :
--  - table des propositions d'aide (volunteer_slots) et ses fonctions ;
--  - case « Besoin de bénévoles » des événements ;
--  - traces « Besoin de bénévoles » dans le journal et l'actualité.
-- La fonction du journal des événements est réécrite sans ce cas.
-- =====================================================================

delete from public.actualite
  where journal_id in (select id from public.journal where quoi = 'Besoin de bénévoles');
delete from public.journal where quoi = 'Besoin de bénévoles';

create or replace function public.journal_events() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  autre boolean := false;
begin
  if tg_op = 'DELETE' then
    -- L'événement supprimé n'est plus mis en avant sur l'accueil.
    update public.actualite set journal_id = null
      where journal_id in (select id from public.journal where ref_id = old.id);
    update public.journal set ref_id = null where ref_id = old.id;
    if old.visibilite = 'tous' then
      perform public.noter('evenement', null, 'Événement annulé', old.titre, 'Prévu le ' || public.jour_fr(old.date_debut));
    end if;
    return old;
  end if;
  if new.visibilite <> 'tous' then
    if tg_op = 'UPDATE' and old.visibilite = 'tous' then
      update public.actualite set journal_id = null
        where journal_id in (select id from public.journal where ref_id = new.id);
      delete from public.journal where ref_id = new.id;   -- devenu privé : on retire ses traces
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' or old.visibilite <> 'tous' then
    perform public.noter('evenement', new.id, 'Nouvel événement', new.titre,
      'Le ' || public.jour_fr(new.date_debut) || coalesce(' · ' || new.lieu, ''));
    return new;
  end if;
  -- Modification : une ligne par changement important.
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
  if new.programme_chemin is distinct from old.programme_chemin and new.programme_chemin is not null then
    perform public.noter('evenement', new.id, 'Programme publié', new.titre);
  end if;
  if new.tirage_chemin is distinct from old.tirage_chemin and new.tirage_chemin is not null then
    perform public.noter('evenement', new.id, 'Tirage publié', new.titre);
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

drop function if exists public.liste_benevoles();
drop table if exists public.volunteer_slots;
drop function if exists public.evenement_cherche_benevoles(uuid);
alter table public.events drop column if exists besoin_benevoles;
