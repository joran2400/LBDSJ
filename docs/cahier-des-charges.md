# Cahier des charges – Application LBDSJ (Boule du St Joseph, Mauves)

> Copie de référence du besoin exprimé. Le plan technique est dans [PLAN.md](../PLAN.md).
> Note : le logo fourni est `logo.jpg` (et non logo.png).

## Contexte

Application mobile de la société de boules LBDSJ – Boule du St Joseph (Mauves, Ardèche). Elle doit fonctionner sur Android et iPhone, gratuitement, sans passer par les stores : c'est une PWA (application web installable depuis le navigateur). Beaucoup d'utilisateurs sont âgés : interface très simple, lisible, gros boutons.

Aucune donnée n'est pré-enregistrée : ni événement, ni date, ni lieu, ni texte. L'application démarre vide et l'administrateur saisit tout. Aucun jeu de démonstration dans la version livrée (pour tester, un `seed-demo.sql` séparé, jamais exécuté par défaut).

Hors périmètre : forum, notifications, classements/résultats.

## Stack imposée (100 % gratuite)

- Front : Vite + React + TypeScript + Tailwind, vite-plugin-pwa (manifest, service worker, icônes 192/512 et maskable générées depuis le logo, mode standalone, thème mauve et blanc). Calendriers consultables hors-ligne (cache).
- Back : Supabase offre gratuite : Auth, Postgres, Row Level Security (RLS), Storage (affiche 12 Heures), Edge Functions.
- Hébergement : Cloudflare Pages ou Netlify (gratuit). README de déploiement pas à pas pour un non-développeur.
- Envoi du formulaire de contact par e-mail : Edge Function + service gratuit (Resend, Brevo ou équivalent), vers monneronnicolas@orange.fr ; le message est aussi toujours enregistré en base.
- Interface entièrement en français, dates au format français, fuseau Europe/Paris.

## Rôles

| Rôle | Description |
|---|---|
| Invité | Entre sans compte avec le bouton « Entrer en visiteur ». |
| Sociétaire | Membre de la société, non licencié. |
| Licencié | Membre licencié (n° de licence). Droits d'un sociétaire + concours réservés aux licenciés. |
| Administrateur | Un seul : Nicolas MONNERON. |

| Fonctionnalité | Invité | Sociétaire | Licencié | Admin |
|---|---|---|---|---|
| Calendriers (lecture) | oui | oui | oui | oui |
| Page 12 Heures (lecture) + liste d'attente | oui | oui | oui | oui |
| Contact (envoyer un message) | oui | oui | oui | oui |
| Inscription aux concours sociétaires | non | oui | oui | oui |
| Inscription aux secteurs / fédéraux | non | non | oui | oui (pour n'importe qui) |
| Voir le nombre d'inscrits (secteurs et fédéraux uniquement) | non | oui | oui | oui |
| Voir qui est inscrit + tout sur les concours sociétaires | non | non | non | oui |
| Coin des bénévoles | non | oui | oui | oui |
| Occupation du boulodrome | non | oui | oui | oui |
| Créer/modifier/supprimer événements | non | non | non | oui |
| Créer/modifier/supprimer comptes | non | non | non | oui |
| Liste d'attente 12 Heures, export des inscrits | non | non | non | oui |

Tests obligatoires : un invité ne peut rien lire/écrire de non public ; un sociétaire ne peut pas s'inscrire à un secteur ; personne sauf l'admin ne peut lire les noms des inscrits.

## Comptes

Champs : e-mail, mot de passe provisoire, nom, prénom, n° de licence et division (M3, M4, F3, F4) — obligatoires pour un licencié, absents pour un sociétaire —, case Vétéran (cumulable), téléphone, rôle. Mot de passe provisoire à changer obligatoirement à la première connexion. Connexion e-mail + mot de passe. Comptes gérés uniquement par l'admin. Fiches « sans connexion » possibles (auth_user_id nullable). Création/suppression via Edge Function (clé service_role jamais dans le front). Suppression : données personnelles effacées, inscriptions passées anonymisées. Script `create-first-admin`.

## Événements et types

Réservés aux licenciés :

| Rubrique | Type | Joueurs/équipe | Informations |
|---|---|---|---|
| Secteurs | Simple M3/M4 | 1 | nom/prénom – catégorie |
| Secteurs | Double M3/M4 | 2 ou 3 | nom/prénom – catégorie – équipe |
| Secteurs | Double mixte M3/F3 – M4/F4 | 2 ou 3 | nom/prénom – catégorie – équipe |
| Secteurs | Quadrette M4 | 4 ou 5 | nom/prénom – équipe |
| Secteurs | Vétérans M4 | 4 ou 5 | nom/prénom – catégorie – équipe |
| Fédéraux | Simple F3/F4 | 1 | nom/prénom – catégorie |
| Fédéraux | Double F3/F4 | 2 ou 3 | nom/prénom – catégorie – équipe |
| Fédéraux | Triple féminin F3/F4 | 3 ou 4 | nom/prénom – catégorie – équipe |
| Fédéraux | Quadrette M3 | 4 ou 5 | nom/prénom – catégorie – équipe |
| Fédéraux | Vétérans (toutes divisions) | 4 ou 5 | nom/prénom – catégorie – équipe |

Contrôle des divisions (colonnes `categories_autorisees`, `categorie_requise`, `veterans_seulement` de `event_types`) : la division d'un membre du club vient de sa fiche (non modifiable à l'inscription) ; pour un joueur d'un autre club, seules les divisions autorisées sont proposées. Simple M3 : M3 · Simple M4, Double M4, Quadrette M4 : M4 · Double M3 : M3/M4 avec au moins un M3 · Vétérans M4 : M4 vétérans · Double mixte : M3, F3, M4, F4 · Simple F3 : F3 · Simple F4, Double F4 : F4 · Double F3 : F3/F4 avec au moins un F3 · Quadrette M3 : M3/M4 avec au moins un M3 · Triple féminin : F3/F4 · Fédéral vétérans : vétérans M3/M4 avec au moins un M3. Les vétérans peuvent aussi jouer dans les concours non vétérans. Capitaine obligatoire (un seul) dans une équipe de plusieurs joueurs. Secteurs : option admin « repas du midi » (nombre de repas de l'équipe, remboursé seulement si le joueur a joué le matin).

Ouverts aux licenciés et sociétaires (Concours sociétaires) : But d'honneur, Soupe au lard, Mauves / Plats — « je joue » et/ou nombre de repas.

Sans inscription : Championnats de France, Concours officiels.

Champs : titre, rubrique, type, date de début, date de fin (facultative), heure, lieu, description, inscriptions ouvertes oui/non, date limite (facultative, fermeture automatique), « besoin de bénévoles », repas du midi (secteurs).

## Documents

Rubrique « Documents » (menu ☰ > Pour moi, pas sur l'accueil) : documents du club dans un stockage privé (`documents`), visibles par les licenciés, les sociétaires ou les deux au choix de l'admin (RLS sur la table et sur les fichiers). Lecture dans l'application (pdf.js), sans bouton de téléchargement. Le document marqué « règlement des remboursements » s'ouvre depuis « Mes inscriptions » (licenciés). Notification facultative à l'ajout.

## Calendriers

Cinq onglets : Secteurs, Fédéraux, Championnats de France, Concours officiels, Concours sociétaires. Vue liste chronologique + vue mois. Lecture pour tous. Création, modification, suppression et duplication par l'admin uniquement. Message clair quand il n'y a aucun événement.

Détail d'un événement : toutes les informations, bouton « S'inscrire » (si droit et ouvert), et pour licenciés et sociétaires le nombre d'inscrits pour secteurs et fédéraux (jamais les noms). Pour les concours sociétaires, aucun nombre affiché sauf à l'admin.

## Inscriptions

- Depuis le détail de l'événement, avec le formulaire du type.
- Équipe : chaque coéquipier est soit du club (choisi dans la liste des membres, relié à son compte ou sa fiche, apparaît dans ses « Mes inscriptions »), soit d'un autre club (n° de licence, nom, prénom, catégorie).
- Taille d'équipe dans le min/max du type, sinon message clair. Aucune autre vérification.
- Un membre ne peut pas être inscrit deux fois au même événement.
- « Mes inscriptions » : celles où je figure ; modifier/annuler les miennes tant que c'est ouvert.
- L'admin peut inscrire/désinscrire n'importe qui.
- Concours sociétaires : « je joue » et nombre de repas (0 repas en jouant, ou repas sans jouer). Pas de coéquipiers.
- Export admin (CSV/Excel) : nom, prénom, n° de licence, catégorie, repas ; une ligne par joueur avec colonne « équipe ». Concours sociétaires : onglets « Joueurs » et « Repas » (total des repas en pied). Impression propre.

## Coin des bénévoles

Pour les événements « besoin de bénévoles » : licenciés et sociétaires se proposent (« je viens aider le … de ..h à ..h » + commentaire) et voient la liste. Invités : pas d'accès. Admin : tout voir/supprimer.

## Occupation du boulodrome

Licenciés et sociétaires : « Je vais jouer le jj/mm de hh à hh ». Liste visible par les membres. Simple annonce. Créateur ou admin peut modifier/supprimer.

## 12 Heures Boulistes

Page visible par tous. Formulaire de liste d'attente ouvert à tous : nom, prénom, catégorie, e-mail, club, téléphone. Liste visible par l'admin seul (export). Anti-spam (champ piège + limitation de débit). L'admin renseigne l'affiche (image), date, horaires, repas, tirage, et des blocs de texte titrés libres.

## Contact

Pas de coordonnées affichées. Formulaire (nom, prénom, e-mail, message) envoyé à monneronnicolas@orange.fr et enregistré en base. Accessible à tous (anti-spam).

## Espace administrateur

Comptes (créer, modifier, désactiver, supprimer, mot de passe, fiche sans connexion, import CSV), événements, inscriptions + exports, bénévoles, annonces boulodrome, liste d'attente 12 Heures, page 12 Heures, messages de contact. Interface pensée aussi pour ordinateur.

## Design

Mauve (≈ #7B2D8E ajusté AA) et blanc uniquement (rouge/vert discrets pour erreurs/confirmations). Logo non redessiné. Texte ≥ 18 px, boutons ≥ 48 px, navigation du bas ≤ 5 entrées. Mobile d'abord. Accueil : prochain événement + mes inscriptions à venir.

## Méthode

Plan puis accord ; 5 phases avec un commit chacune ; tests + 3-4 vérifications manuelles sur téléphone après chaque phase. Aucun secret dans le dépôt. Aucun service payant. Code simple et commenté.
