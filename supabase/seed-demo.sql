-- =====================================================================
-- JEU DE DÉMONSTRATION — POUR TESTER UNIQUEMENT
-- =====================================================================
-- ⚠ Ce fichier n'est JAMAIS exécuté automatiquement.
-- ⚠ Ne pas l'exécuter sur la base réelle du club : il ajoute des événements
--   et des membres fictifs.
--
-- Pour l'utiliser sur un projet de TEST :
--   Supabase > SQL Editor > New query > coller ce fichier > Run.
--
-- Les dates sont calculées à partir d'aujourd'hui : la démonstration reste valable.
-- Les membres créés ici sont des fiches SANS connexion. Pour tester les rôles,
-- créez quelques comptes avec connexion depuis l'application (Admin > Comptes).
--
-- Pour tout effacer ensuite (sur un projet de test) :
--   delete from events where titre like '[DÉMO]%';
--   delete from profiles where nom like 'DEMO-%';
-- =====================================================================

-- Membres fictifs sans connexion
insert into public.profiles (nom, prenom, role, n_licence, categorie, peut_se_connecter, doit_changer_mdp) values
  ('DEMO-ROUX',   'Marcel', 'licencie',   '07990001', 'M4',      false, false),
  ('DEMO-FAURE',  'Jeanne', 'licencie',   '07990002', 'F3',      false, false),
  ('DEMO-BLANC',  'Henri',  'licencie',   '07990003', 'Veteran', false, false),
  ('DEMO-GIRARD', 'Paul',   'licencie',   '07990004', 'M3',      false, false),
  ('DEMO-MOREL',  'Odette', 'societaire', null,       null,      false, false);

-- Événements fictifs, dans chaque rubrique
insert into public.events (type_code, rubrique, titre, date_debut, date_fin, heure, lieu, description,
                           inscriptions_ouvertes, date_limite, besoin_benevoles) values
  ('sect_quadrette', 'secteurs', '[DÉMO] Secteur quadrette', current_date + 10, null, '13:30', 'Boulodrome de Mauves',
   E'Tirage à 13h30.\nBuvette sur place.', true, current_date + 7, true),
  ('sect_double', 'secteurs', '[DÉMO] Secteur double', current_date + 20, null, '08:00', 'Tournon-sur-Rhône',
   null, true, null, false),
  ('sect_simple', 'secteurs', '[DÉMO] Secteur simple (fermé)', current_date + 25, null, '08:00', 'Tain-l''Hermitage',
   null, false, null, false),
  ('fed_evt_quadrette', 'federaux', '[DÉMO] Quadrette / Triple féminin', current_date + 30, null, '08:30', 'Annonay',
   null, true, null, false),
  ('cdf', 'championnats_france', '[DÉMO] Championnat de France quadrettes', current_date + 60, current_date + 62, null, 'Saint-Étienne',
   'Pas d''inscription dans l''application.', false, null, false),
  ('officiel', 'concours_officiels', '[DÉMO] Concours officiel', current_date + 40, null, '08:00', 'Boulodrome de Mauves',
   null, false, null, true),
  ('soc_soupe_lard', 'concours_societaires', '[DÉMO] Soupe au lard', current_date + 14, null, '19:00', 'Salle des fêtes',
   'Concours suivi de la soupe au lard.', true, current_date + 12, false),
  ('soc_but_honneur', 'concours_societaires', '[DÉMO] But d''honneur', current_date - 30, null, '14:00', 'Boulodrome de Mauves',
   null, false, null, false);

-- Une équipe déjà inscrite au secteur quadrette (inscrite « par l'admin » : cree_par vide)
with ev as (select id from public.events where titre = '[DÉMO] Secteur quadrette'),
     reg as (insert into public.registrations (event_id) select id from ev returning id, event_id)
insert into public.registration_players (registration_id, event_id, profile_id, nom, prenom, n_licence, categorie, ordre)
select reg.id, reg.event_id, p.id, p.nom, p.prenom, p.n_licence, p.categorie, row_number() over (order by p.nom)
from reg, public.profiles p where p.nom in ('DEMO-ROUX', 'DEMO-BLANC', 'DEMO-GIRARD')
union all
select reg.id, reg.event_id, null, 'EXTÉRIEUR', 'Jean', '06990099', 'M4', 4 from reg;

-- Une inscription au repas seulement (soupe au lard)
with ev as (select id from public.events where titre = '[DÉMO] Soupe au lard'),
     reg as (insert into public.registrations (event_id, joue, nb_repas) select id, false, 2 from ev returning id, event_id)
insert into public.registration_players (registration_id, event_id, profile_id, nom, prenom, ordre)
select reg.id, reg.event_id, p.id, p.nom, p.prenom, 1 from reg, public.profiles p where p.nom = 'DEMO-MOREL';

-- Page 12 Heures (sans affiche : à téléverser depuis l'application)
update public.twelve_hours_page set
  date_evenement = current_date + 180,
  horaires = 'Jeu de 8h à 20h',
  repas = 'Repas de midi sur réservation',
  tirage = 'Tirage à 7h30',
  blocs = '[{"titre": "[DÉMO] Règlement", "texte": "Quadrettes, toutes catégories.\nInscription auprès du club."}]'::jsonb
where id = 1;
