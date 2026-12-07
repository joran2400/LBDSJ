# Plan technique – Application LBDSJ (Boule du St Joseph)

> Statut : **validé le 07/12/2026 — réalisé (phases 1 à 5)**.
>
> Décisions prises lors de la validation :
> - le fichier « PROG 2027.docx » n'est pas versionné (aucune donnée pré-enregistrée) ;
> - le compteur affiché aux membres (secteurs, fédéraux) est le **nombre d'équipes** seulement ;
> - à la suppression d'un membre, il devient « Membre supprimé » dans **toutes** ses inscriptions (passées et à venir).
> Besoin d'origine : [docs/cahier-des-charges.md](docs/cahier-des-charges.md).

---

## 1. Architecture

```
 Téléphone / ordinateur
 ┌───────────────────────────────┐
 │  PWA (React + Tailwind)        │  hébergée gratuitement sur Cloudflare Pages
 │  - service worker (hors-ligne) │
 │  - clé "anon" Supabase SEULE   │
 └──────────────┬────────────────┘
                │ HTTPS
 ┌──────────────▼──────────────────────────────────────────┐
 │ Supabase (offre gratuite)                                │
 │  Auth (e-mail + mot de passe)                            │
 │  Postgres + RLS  ← toutes les règles de droits ici       │
 │  Fonctions SQL (RPC) ← inscriptions, compteurs, listes   │
 │  Storage "affiches" ← affiche du 12 Heures               │
 │  Edge Functions :                                        │
 │    admin-comptes     (créer/modifier/supprimer comptes)  │
 │    formulaire-public (contact + liste d'attente, anti-spam)│
 └──────────────┬──────────────────────────────────────────┘
                │
        Resend (gratuit, 100 e-mails/jour) → monneronnicolas@orange.fr
```

### Principes

- **La sécurité est dans la base, pas dans l'écran.** Les écrans cachent les boutons inutiles,
  mais c'est Postgres (RLS + fonctions SQL) qui refuse réellement une action interdite.
  Un utilisateur malin qui appelle l'API directement est bloqué de la même façon.
- **Les inscriptions passent par des fonctions SQL** (`inscrire`, `modifier_inscription`,
  `annuler_inscription`) qui vérifient en un seul endroit : rôle, ouverture, date limite,
  nombre de joueurs, doublons. Personne (sauf l'admin) n'écrit directement dans les tables.
- **La clé `service_role` n'existe que dans les Edge Functions** (secret Supabase), jamais
  dans le front ni dans le dépôt.
- **Invité = non connecté** (pas d'authentification anonyme) : plus simple, aucun faux compte
  qui s'accumule. L'invité utilise la clé publique « anon » et la RLS ne lui ouvre que le public.
- **Dates** : stockées en `date` + `time` (heure locale de Mauves). Tous les calculs « aujourd'hui »
  se font en `Europe/Paris` côté SQL (`now() at time zone 'Europe/Paris'`) et l'affichage utilise
  `Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris' })`.

### Arborescence du dépôt

```
/                      config Vite, Tailwind, TS, .env.example, README.md
public/                logo.jpg, icônes générées (pwa-192.png, pwa-512.png, maskable-512.png)
scripts/
  generate-icons.mjs   génère les icônes PWA depuis logo.jpg (fond blanc, sans déformation)
  create-first-admin.mjs  crée le compte de Nicolas MONNERON (à lancer une fois)
src/
  lib/                 supabase.ts, dates.ts (format FR), export.ts (CSV/Excel), roles.ts
  config/typesEvenements.ts   ← miroir lecture seule de la table event_types (libellés)
  components/          Bouton, Champ, Carte, BarreNavigation, EnTete, Message…
  pages/               un fichier par écran (voir §3)
  pages/admin/         écrans administrateur
supabase/
  migrations/          schéma SQL numéroté (une migration par phase)
  functions/           admin-comptes/, formulaire-public/
  tests/               tests pgTAP des droits (RLS) – lancés par `supabase test db`
  seed-demo.sql        jeu de démonstration, JAMAIS exécuté automatiquement
docs/                  cahier des charges, guide membres (1 page), guide admin (1 page)
```

### Bibliothèques (toutes gratuites / open source)

| Usage | Choix |
|---|---|
| Navigation | react-router |
| Accès données | @supabase/supabase-js |
| PWA | vite-plugin-pwa (Workbox) |
| Icônes PWA | sharp (script, une seule fois) |
| Export Excel | write-excel-file (plusieurs onglets) + CSV (séparateur `;`, compatible Excel FR) |
| Tests front | Vitest + Testing Library |
| Tests droits | pgTAP via Supabase CLI (Docker local) |

---

## 2. Schéma SQL

### Types énumérés

```sql
create type role_membre       as enum ('societaire', 'licencie', 'admin');
create type categorie_joueur  as enum ('M3', 'M4', 'F3', 'F4', 'Veteran');
create type rubrique_cal      as enum ('secteurs', 'federaux', 'championnats_france',
                                       'concours_officiels', 'concours_societaires');
create type format_inscription as enum ('equipe', 'societaire', 'aucune');
```

### `profiles` – membres (indépendant de auth.users)

```sql
create table profiles (
  id               uuid primary key default gen_random_uuid(),
  auth_user_id     uuid unique references auth.users on delete set null, -- NULL = fiche sans connexion
  email            text unique,
  nom              text not null,
  prenom           text not null,
  n_licence        text,
  categorie        categorie_joueur,
  telephone        text,
  role             role_membre not null default 'societaire',
  peut_se_connecter boolean not null default true,
  actif            boolean not null default true,
  doit_changer_mdp boolean not null default true,
  created_at       timestamptz not null default now(),
  -- licencié : n° de licence ET catégorie obligatoires
  check (role <> 'licencie' or (n_licence is not null and categorie is not null)),
  -- sociétaire : ni n° de licence ni catégorie
  check (role <> 'societaire' or (n_licence is null and categorie is null)),
  -- un compte qui se connecte a forcément un e-mail
  check (not peut_se_connecter or email is not null)
);
-- un seul administrateur
create unique index un_seul_admin on profiles ((true)) where role = 'admin';
```

Fonctions d'aide utilisées par toutes les règles RLS :
`mon_profil_id()`, `mon_role()` (NULL si invité ou compte désactivé), `est_admin()`, `est_membre()`
(sociétaire, licencié ou admin actif).

Lecture : chacun lit **sa** fiche complète ; l'admin lit tout. Pour choisir un coéquipier,
les licenciés appellent `liste_membres()` qui ne renvoie que `id, nom, prénom, catégorie, n° de licence`
des membres actifs (jamais e-mail ni téléphone).

### `event_types` – **la table unique de configuration** (facile à modifier)

```sql
create table event_types (
  code               text primary key,
  rubrique           rubrique_cal not null,
  libelle            text not null,
  reserve_licencies  boolean not null,
  format             format_inscription not null,
  joueurs_min        int,      -- inscripteur compris
  joueurs_max        int,
  demande_categorie  boolean not null default false,
  ordre              int not null default 0
);
```

Contenu inséré par la migration (c'est de la **configuration**, pas des données de démonstration) :

| code | rubrique | libellé | licenciés | format | min | max | catégorie |
|---|---|---|---|---|---|---|---|
| sect_simple | secteurs | Simple M3/M4 | oui | equipe | 1 | 1 | oui |
| sect_double | secteurs | Double M3/M4 | oui | equipe | 2 | 3 | oui |
| sect_double_mixte | secteurs | Double mixte M3/F3 – M4/F4 | oui | equipe | 2 | 3 | oui |
| sect_quadrette | secteurs | Quadrette M4 | oui | equipe | 4 | 5 | non |
| sect_veterans | secteurs | Vétérans | oui | equipe | 4 | 5 | oui |
| fed_simple | federaux | Simple F3/F4 | oui | equipe | 1 | 1 | oui |
| fed_double | federaux | Double F3/F4 | oui | equipe | 2 | 3 | oui |
| fed_triple | federaux | Triple féminin F3/F4 | oui | equipe | 3 | 4 | oui |
| soc_but_honneur | concours_societaires | But d'honneur | non | societaire | – | – | non |
| soc_soupe_lard | concours_societaires | Soupe au lard | non | societaire | – | – | non |
| soc_mauves_plats | concours_societaires | Mauves / Plats | non | societaire | – | – | non |
| cdf | championnats_france | Championnat de France | – | aucune | – | – | – |
| officiel | concours_officiels | Concours officiel | – | aucune | – | – | – |

### `events`

```sql
create table events (
  id                    uuid primary key default gen_random_uuid(),
  type_code             text not null references event_types,
  rubrique              rubrique_cal not null,   -- recopiée du type (contrôlée par trigger)
  titre                 text not null,
  date_debut            date not null,
  date_fin              date,                    -- facultative, >= date_debut
  heure                 time,
  lieu                  text,
  description           text,
  inscriptions_ouvertes boolean not null default false,
  date_limite           date,                    -- après ce jour : fermé automatiquement
  besoin_benevoles      boolean not null default false,
  created_at            timestamptz not null default now()
);
```

Lecture publique (invités compris). Écriture : admin uniquement.
Fonction `inscriptions_possibles(event)` = type avec inscription **et** ouvert **et**
(pas de date limite ou date limite ≥ aujourd'hui à Paris).

### `registrations` et `registration_players`

```sql
create table registrations (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references events on delete cascade,
  cree_par    uuid references profiles on delete set null,
  joue        boolean not null default true,     -- concours sociétaires
  nb_repas    int not null default 0 check (nb_repas >= 0),
  created_at  timestamptz not null default now(),
  check (joue or nb_repas >= 1)                  -- repas seul : au moins 1 repas
);

create table registration_players (
  id              uuid primary key default gen_random_uuid(),
  registration_id uuid not null references registrations on delete cascade,
  event_id        uuid not null references events on delete cascade, -- recopié, pour l'unicité
  profile_id      uuid references profiles on delete set null,  -- membre du club
  n_licence_ext   text,   -- joueur d'un autre club
  nom_ext         text,
  prenom_ext      text,
  categorie       categorie_joueur,
  ordre           int not null default 0
);
-- un membre ne peut pas être inscrit deux fois au même événement
create unique index joueur_unique_par_evenement
  on registration_players (event_id, profile_id) where profile_id is not null;
```

Pour un concours sociétaires, l'inscription a 0 ou 1 joueur (l'inscrit, si « je joue »)
et un nombre de repas. On en déduit les deux listes « Joueurs » et « Repas ».
(Pour éviter les doublons sur un repas seul, une unicité `(event_id, cree_par)` s'applique aussi
aux concours sociétaires.)

Droits :
- **Lecture** : l'admin lit tout. Un membre ne lit que les inscriptions **où il figure**
  (créées par lui ou dont il est joueur) → « Mes inscriptions ». Personne d'autre ne lit de noms.
- **Écriture** : uniquement par les fonctions `inscrire()`, `modifier_inscription()`,
  `annuler_inscription()` (qui contrôlent rôle, ouverture, date limite, min/max, doublons et
  renvoient des messages d'erreur en français). L'admin peut inscrire n'importe qui, même fermé.
- **Compteur** : `nb_inscrits(event_id)` renvoie un nombre seulement si l'appelant est membre
  **et** que l'événement est un secteur ou un fédéral ; jamais pour un concours sociétaires
  (sauf admin).

### Autres tables

```sql
create table volunteer_slots (          -- Coin des bénévoles
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  profile_id uuid not null references profiles on delete cascade,
  jour date not null, heure_debut time not null, heure_fin time not null,
  commentaire text, created_at timestamptz default now()
);  -- seulement si events.besoin_benevoles ; lecture/écriture membres ; suppression créateur/admin

create table court_announcements (      -- Occupation du boulodrome
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles on delete cascade,
  jour date not null, heure_debut time not null, heure_fin time not null,
  created_at timestamptz default now()
);  -- lecture membres ; modification/suppression créateur ou admin

create table twelve_hours_page (        -- page 12 Heures (une seule ligne)
  id int primary key default 1 check (id = 1),
  affiche_path text,                    -- image dans Storage "affiches"
  date_evenement date, horaires text, repas text, tirage text,
  blocs jsonb not null default '[]'     -- [{ "titre": "...", "texte": "..." }, ...]
);  -- lecture publique, écriture admin. La ligne est vide au départ.

create table twelve_hours_waitlist (    -- liste d'attente 12 Heures
  id uuid primary key default gen_random_uuid(),
  nom text not null, prenom text not null, categorie text, email text,
  club text, telephone text, created_at timestamptz default now()
);  -- insertion via Edge Function seulement ; lecture admin seulement

create table contact_messages (
  id uuid primary key default gen_random_uuid(),
  nom text not null, prenom text not null, contact text not null, message text not null,
  email_envoye boolean not null default false, lu boolean not null default false,
  created_at timestamptz default now()
);  -- insertion via Edge Function seulement ; lecture admin seulement

create table rate_limits (               -- anti-spam (adresse IP hachée, jamais en clair)
  ip_hash text not null, formulaire text not null, created_at timestamptz default now()
);
```

Les noms affichés dans les listes bénévoles et boulodrome passent par des fonctions
(`liste_benevoles(event)`, `liste_annonces()`) qui ne renvoient que prénom + nom.

### Suppression d'un compte (RGPD)

Fonction `supprimer_membre(profile_id)` (admin, appelée par l'Edge Function après confirmation) :
1. dans toutes ses inscriptions, sa ligne joueur devient « Membre supprimé » (plus de lien, plus de
   licence) → les équipes et totaux restent cohérents ;
2. ses propositions de bénévolat et annonces boulodrome sont supprimées ;
3. sa fiche `profiles` est supprimée, puis son compte de connexion `auth.users`.

### Compte désactivé

`actif = false` : l'Edge Function bloque la connexion (ban Supabase Auth) et `mon_role()`
renvoie NULL, donc la RLS le traite comme un invité.

---

## 3. Écrans

Navigation (refonte visuelle demandée après la phase 5) : en-tête mauve avec un bouton ☰ qui ouvre
un menu latéral listant toutes les rubriques ; sur téléphone, une barre fine sur une seule ligne
avec 4 raccourcis + « Menu ». Tableau d'origine (les rubriques restent les mêmes) :

| Invité | Membre | Admin |
|---|---|---|
| Accueil | Accueil | Accueil |
| Calendrier | Calendrier | Calendrier |
| 12 Heures | Mes inscriptions | Mes inscriptions |
| Contact | 12 Heures | 12 Heures |
| Se connecter | Plus… | Admin |

« Plus… » ouvre une page de gros boutons : Coin des bénévoles, Boulodrome, Contact,
Mon compte (changer mot de passe, déconnexion). Sur ordinateur, la barre passe en haut.

| Écran | Contenu |
|---|---|
| Connexion | Logo, e-mail, mot de passe, « Se connecter », gros bouton « Entrer en invité ». |
| Changer le mot de passe | Obligatoire à la 1re connexion (impossible d'aller ailleurs avant). |
| Accueil | Prochain événement (toutes rubriques) ; « Mes inscriptions à venir » (membres). |
| Calendrier | 5 onglets (Secteurs, Fédéraux, Championnats de France, Concours officiels, Concours sociétaires) ; bascule Liste / Mois ; « Aucun événement pour le moment » si vide. Consultable hors-ligne. |
| Détail événement | Toutes les infos ; état « Inscriptions ouvertes / fermées » ; bouton « S'inscrire » si autorisé ; nombre d'inscrits (secteurs/fédéraux, membres) ; lien bénévoles si besoin. |
| Inscription équipe | Moi (prérempli : nom, catégorie) + « Ajouter un joueur » → « Du club » (liste) ou « Autre club » (licence, nom, prénom, catégorie). Rappel « 4 ou 5 joueurs ». |
| Inscription concours sociétaires | Case « Je joue » + compteur repas (– / +). |
| Mes inscriptions | Liste ; Modifier / Annuler tant que c'est ouvert. |
| Coin des bénévoles | Événements « besoin de bénévoles » ; liste des volontaires ; formulaire « Je viens aider le … de ..h à ..h » + commentaire. |
| Boulodrome | Liste des annonces à venir ; « Je vais jouer le jj/mm de hh à hh ». |
| 12 Heures | Affiche, date, horaires, repas, tirage, blocs libres ; formulaire liste d'attente. |
| Contact | Nom, prénom, e-mail ou téléphone, message. |
| **Admin – Comptes** | Liste + recherche ; créer (avec ou sans connexion) ; modifier ; désactiver ; réinitialiser le mot de passe ; supprimer (confirmation) ; import CSV. |
| **Admin – Événements** | Formulaire simple (rubrique → type → champs) ; modifier, dupliquer, supprimer. |
| **Admin – Inscriptions** | Par événement : liste des équipes/joueurs (ou onglets Joueurs / Repas + totaux) ; inscrire/désinscrire quelqu'un ; export CSV/Excel ; impression. |
| **Admin – Bénévoles / Boulodrome** | Tout voir, supprimer. |
| **Admin – 12 Heures** | Téléverser l'affiche, champs, blocs titrés (ajout/suppression) ; liste d'attente + export. |
| **Admin – Messages** | Messages de contact reçus (marquer lu). |

### Design

- Mauve principal tiré de la grappe du logo : **#7B2D8E** (contraste ≈ 8:1 sur blanc, AA/AAA : pas besoin de l'assombrir),
  variante claire #F3EAF6 pour les fonds de cartes. Blanc. Rouge #B3261E / vert #1E6B34 discrets
  uniquement pour erreurs/confirmations.
- Police système, **16 px** (le 18 px d'origine a été jugé trop gros à l'usage), titres 24 px ; zones à toucher ≥ 44 px.
- Messages simples : « Ce concours est réservé aux licenciés. », « Il faut 4 ou 5 joueurs. »,
  « Cette personne est déjà inscrite à ce concours. »
- Logo `logo.jpg` utilisé tel quel (redimensionné proportionnellement, jamais déformé).

---

## 4. Points techniques et contraintes de l'offre gratuite

| Sujet | Décision |
|---|---|
| **E-mail de contact** | **Resend** (gratuit : 3 000 e-mails/mois, 100/jour). Sans nom de domaine, Resend n'autorise l'envoi **qu'à l'adresse du titulaire du compte** : le compte Resend sera donc créé **avec monneronnicolas@orange.fr**, ce qui permet justement d'y envoyer les messages. Le message est toujours enregistré en base d'abord ; si l'envoi échoue, il reste visible dans « Admin – Messages ». |
| **Anti-spam** | Champ piège invisible + limitation : 3 envois / 10 min et 10 / jour par adresse IP (hachée), dans l'Edge Function. |
| **Hors-ligne** | Service worker : application en cache ; données des calendriers et de la page 12 Heures en « réseau d'abord, sinon cache ». Bandeau « Vous êtes hors connexion ». |
| **Mise en veille Supabase** | L'offre gratuite met le projet en pause après 7 jours sans activité. Un petit GitHub Action gratuit (« keep-alive ») interroge la base 2 fois par semaine. Documenté dans le README. |
| **Hébergement** | Cloudflare Pages (bande passante illimitée, gratuit), déploiement automatique à chaque push. |
| **Secrets** | `.env.example` uniquement ; clés réelles dans Cloudflare et dans les secrets Supabase. |
| **Premier admin** | `node scripts/create-first-admin.mjs` (lit l'URL et la clé service_role depuis l'environnement local, jamais committées). |

---

## 5. Tests

- **Droits (pgTAP, `supabase test db`)**, au minimum :
  - un invité ne lit ni profils, ni inscriptions, ni bénévoles, ni annonces, ni liste d'attente,
    ni messages ; ne peut écrire nulle part ; lit les événements et la page 12 Heures ;
  - un sociétaire ne peut pas s'inscrire à un secteur/fédéral, peut s'inscrire à un concours sociétaires ;
  - un licencié ne peut pas lire les noms des inscrits d'un événement (seulement le nombre),
    et ne voit aucun nombre pour un concours sociétaires ;
  - personne sauf l'admin ne lit les noms des inscrits ;
  - nombre de joueurs hors min/max refusé ; doublon refusé ; inscription après date limite refusée ;
  - un membre ne modifie/supprime que ses annonces ; un compte désactivé n'a plus de droits.
- **Front (Vitest)** : format des dates FR, règles d'affichage par rôle, export CSV.
- Après chaque phase : tests lancés + 3-4 vérifications à faire à la main sur téléphone.

---

## 6. Phases (un commit à la fin de chacune)

1. **Socle** : projet Vite/React/TS/Tailwind, PWA installable (icônes depuis logo.jpg), Supabase
   (migration profils + rôles), connexion e-mail/mot de passe, mode invité, changement de mot de
   passe obligatoire, Edge Function `admin-comptes`, écran Admin – Comptes (dont fiches sans
   connexion, import CSV), `create-first-admin`, RLS + tests.
2. **Événements** : table `event_types`, calendriers (5 onglets, liste + mois) vides, saisie /
   édition / duplication / suppression admin, détail d'un événement.
3. **Inscriptions** : fonctions d'inscription, formulaires équipe et sociétaires, « Mes inscriptions »,
   compteurs, écran admin + exports CSV/Excel + impression.
4. **Bénévoles, boulodrome, 12 Heures + liste d'attente, contact** (Edge Function + Resend).
5. **Finitions** : accessibilité, hors-ligne, README de déploiement pas à pas, guide membres
   (1 page) et guide admin (1 page), `seed-demo.sql`.
