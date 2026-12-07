-- =====================================================================
-- Droits d'accès aux tables, donnés explicitement.
--
-- Pourquoi ? Les anciens projets Supabase donnaient automatiquement accès à
-- toutes les tables aux rôles "anon" (invité), "authenticated" (membre connecté)
-- et "service_role" (serveur). Les projets récents ne le font plus : sans ce
-- fichier, même le serveur reçoit « permission denied ».
--
-- Ces droits ne changent RIEN à la sécurité : ils reproduisent exactement ceux
-- des migrations précédentes. Ce sont toujours les règles RLS (dans chaque table)
-- qui décident ligne par ligne qui peut lire ou modifier quoi.
-- =====================================================================

grant usage on schema public to anon, authenticated, service_role;

-- Le serveur (Edge Functions, script du premier admin) : accès complet.
grant select, insert, update, delete on all tables in schema public to service_role;

-- Lecture publique (invités) : calendrier, types d'événements, page 12 Heures.
grant select on public.events, public.event_types, public.twelve_hours_page to anon;

-- Membres connectés (les règles RLS limitent ensuite à « mes lignes » ou à l'admin).
grant select on public.event_types, public.registrations, public.registration_players to authenticated;
grant select, insert, update, delete on
  public.profiles, public.events, public.twelve_hours_page,
  public.volunteer_slots, public.court_announcements
  to authenticated;
-- Liste d'attente et messages : lecture / suppression par l'admin seulement
-- (les ajouts passent par la fonction serveur "formulaire-public").
grant select, delete on public.twelve_hours_waitlist to authenticated;
grant select, update, delete on public.contact_messages to authenticated;

-- Fonctions d'aide utilisées par les règles RLS (elles doivent pouvoir s'exécuter
-- pour tout le monde, sinon même la lecture du calendrier échouerait).
grant execute on function
  public.aujourdhui_paris(), public.est_admin(), public.est_licencie(), public.est_membre(),
  public.mon_profil_id(), public.mon_role(), public.mon_inscription(uuid),
  public.evenement_cherche_benevoles(uuid), public.inscriptions_possibles(public.events)
  to anon, authenticated, service_role;

-- Toutes les fonctions restent utilisables par le serveur.
grant execute on all functions in schema public to service_role;
