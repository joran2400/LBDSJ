# Application de La Boule du St Joseph (Mauves)

Application de **boule lyonnaise** du club de Mauves (Ardèche), installable sur téléphone
Android et iPhone **sans passer par les stores** (c'est une « PWA » : une application web
qu'on ajoute à l'écran d'accueil). Tout est **gratuit**.

Ce qu'elle fait : calendriers (secteurs, fédéraux, championnats de France, concours officiels,
concours sociétaires), inscriptions aux concours, « Mes inscriptions », coin des bénévoles,
occupation du boulodrome, page des 12 Heures Boulistes avec liste d'attente, formulaire de contact,
et un espace administrateur.

- Guide d'utilisation des membres (1 page) : [docs/guide-membres.md](docs/guide-membres.md)
- Guide de l'administrateur (1 page) : [docs/guide-admin.md](docs/guide-admin.md)
- Plan technique : [PLAN.md](PLAN.md) · Besoin d'origine : [docs/cahier-des-charges.md](docs/cahier-des-charges.md)

---

## Sommaire

1. [Ce qu'il faut avant de commencer](#1-ce-quil-faut-avant-de-commencer)
2. [Créer la base de données (Supabase)](#2-créer-la-base-de-données-supabase)
3. [Envoyer le schéma de la base](#3-envoyer-le-schéma-de-la-base)
4. [Régler la connexion des membres](#4-régler-la-connexion-des-membres)
5. [Préparer l'envoi des e-mails (Resend)](#5-préparer-lenvoi-des-e-mails-resend)
6. [Installer les fonctions serveur](#6-installer-les-fonctions-serveur)
7. [Créer le compte administrateur](#7-créer-le-compte-administrateur)
8. [Mettre l'application en ligne (Cloudflare Pages)](#8-mettre-lapplication-en-ligne-cloudflare-pages)
9. [Empêcher la mise en veille de Supabase](#9-empêcher-la-mise-en-veille-de-supabase)
10. [Installer l'application sur un téléphone](#10-installer-lapplication-sur-un-téléphone)
11. [Mettre à jour l'application](#11-mettre-à-jour-lapplication)
12. [En cas de problème](#12-en-cas-de-problème)
13. [Pour le développeur](#13-pour-le-développeur)

Compter environ **1 heure** la première fois. Les étapes 2 à 9 ne se font **qu'une seule fois**.

---

## 1. Ce qu'il faut avant de commencer

- Un **ordinateur** (Windows, Mac ou Linux) avec une connexion internet.
- **Node.js** version 22 ou plus : <https://nodejs.org> → bouton « LTS » → installer avec les choix par défaut.
- **Git** : <https://git-scm.com/downloads> → installer avec les choix par défaut.
- Un compte **GitHub** (gratuit) ayant accès au dépôt du projet.
- Une adresse e-mail pour créer les comptes gratuits ci-dessous.

Ensuite, ouvrir un **terminal** (Windows : menu Démarrer → « Git Bash » ; Mac : « Terminal »)
et taper, ligne par ligne :

```bash
git clone https://github.com/joran2400/LBDSJ.git
cd LBDSJ
npm install
```

> Tous les comptes créés ci-dessous sont **gratuits**. Aucune carte bancaire n'est nécessaire.
> Si un site en demande une, c'est que vous n'êtes pas sur l'offre gratuite : revenez en arrière.

---

## 2. Créer la base de données (Supabase)

1. Aller sur <https://supabase.com> → **Start your project** → créer un compte.
2. **New project** :
   - *Name* : `lbdsj` ;
   - *Database Password* : cliquer sur **Generate a password**, puis **le noter précieusement** ;
   - *Region* : **West EU (Paris)** ;
   - *Plan* : **Free**.
3. Attendre 2 minutes que le projet soit prêt.
4. Noter ces informations (on en aura besoin plusieurs fois) :
   - **Project Settings → General** : le **Project ID** (une suite de lettres, ex. `abcdwxyz…`) ;
   - **Project Settings → API Keys** (ou **Data API**) :
     - l'**URL du projet** : `https://VOTRE-ID.supabase.co` ;
     - la clé **publique** : nommée *publishable* (commence par `sb_publishable_`) ou, sur un projet plus ancien, *anon* ;
     - la clé **secrète** : nommée *secret* (commence par `sb_secret_`) ou *service_role*.
       ⚠ **Ne jamais la donner à personne, ni la mettre dans un fichier du projet.**

---

## 3. Envoyer le schéma de la base

Dans le terminal, dans le dossier `LBDSJ` :

```bash
npx supabase login
```

Une page web s'ouvre : accepter. Puis (remplacer `VOTRE-ID` par le Project ID) :

```bash
npx supabase link --project-ref VOTRE-ID
npx supabase db push
```

Le mot de passe de la base (étape 2) est demandé. Répondre `Y` pour confirmer.
Cela crée toutes les tables, les règles de sécurité et la configuration des types d'événements.
**Aucune donnée n'est ajoutée** : l'application démarre vide.

> Pour vérifier : Supabase → **Table Editor** : on doit voir les tables `events`, `profiles`,
> `event_types` (13 lignes)…

---

## 4. Régler la connexion des membres

Dans Supabase, menu **Authentication** :

1. **Sign In / Providers** (ou *Providers*) :
   - désactiver **Allow new users to sign up** (personne ne doit pouvoir créer son propre compte :
     seul l'administrateur crée les comptes) ;
   - dans **Email**, désactiver **Confirm email**.
2. **Policies / Passwords** (si présent) : longueur minimale du mot de passe : **8**.
3. **URL Configuration** : on y reviendra à l'étape 8 pour mettre l'adresse de l'application.

---

## 5. Préparer l'envoi des e-mails (Resend)

Les messages du formulaire de contact sont envoyés par e-mail à l'administrateur grâce à
**Resend** (offre gratuite : 100 e-mails par jour, 3 000 par mois). Ils sont aussi **toujours
enregistrés** dans l'application (Admin → Messages reçus) : rien n'est perdu.

⚠ **Important** : sans nom de domaine, l'offre gratuite de Resend n'envoie qu'**à l'adresse
du titulaire du compte**. Il faut donc **créer le compte Resend avec l'adresse
monneronnicolas@orange.fr** (l'adresse qui doit recevoir les messages).

1. Aller sur <https://resend.com> → **Sign up** → s'inscrire **avec monneronnicolas@orange.fr**,
   confirmer l'adresse (e-mail reçu).
2. **API Keys** → **Create API Key** → *Name* : `lbdsj` ; *Permission* : **Sending access** → **Add**.
3. Copier la clé (elle commence par `re_`) : elle ne sera plus affichée ensuite.

> Les e-mails arriveront de `onboarding@resend.dev`. Pensez à vérifier le dossier **Courrier
> indésirable** la première fois, et à marquer l'expéditeur comme sûr.
> Le bouton « Répondre » de votre messagerie répond directement à la personne (si elle a laissé un e-mail).

---

## 6. Installer les fonctions serveur

Dans le terminal, remplacer `re_xxx` par la clé Resend et taper :

```bash
npx supabase secrets set RESEND_API_KEY=re_xxx CONTACT_EMAIL=monneronnicolas@orange.fr ANTI_SPAM_SEL=choisir-une-phrase-au-hasard
npx supabase functions deploy admin-comptes --no-verify-jwt
npx supabase functions deploy formulaire-public --no-verify-jwt
npx supabase functions deploy notifications --no-verify-jwt
npx supabase functions deploy rappels --no-verify-jwt
npx supabase functions deploy agenda --no-verify-jwt
npx supabase functions deploy bureau --no-verify-jwt
node scripts/configurer-notifications.mjs
```

> La dernière ligne crée les clés des **notifications sur téléphone** et les range dans les
> secrets Supabase (une seule fois : la relancer obligerait chacun à réactiver ses notifications).

> `--no-verify-jwt` est normal : chaque fonction fait elle-même ses vérifications
> (admin-comptes vérifie que l'appelant est bien l'administrateur ; formulaire-public
> est ouvert à tous mais protégé contre le spam).

---

## 7. Créer le compte administrateur

Le premier compte (Nicolas MONNERON, monneronnicolas@orange.fr) se crée avec un script.
Choisir un **mot de passe provisoire** (au moins 8 caractères) : il devra être changé à la
première connexion.

**Windows (Git Bash), Mac ou Linux** — remplacer les 3 valeurs :

```bash
SUPABASE_URL=https://VOTRE-ID.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=VOTRE-CLE-SECRETE \
node scripts/create-first-admin.mjs "MotDePasseProvisoire"
```

**Windows (PowerShell)** :

```powershell
$env:SUPABASE_URL="https://VOTRE-ID.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY="VOTRE-CLE-SECRETE"
node scripts/create-first-admin.mjs "MotDePasseProvisoire"
```

Message attendu : `Compte administrateur créé pour Nicolas MONNERON`.
Si un administrateur existe déjà, le script ne fait rien. Fermer ensuite le terminal
(la clé secrète n'est enregistrée nulle part).

---

## 8. Mettre l'application en ligne (Cloudflare Pages)

1. Aller sur <https://dash.cloudflare.com> → créer un compte gratuit.
2. Menu **Workers & Pages** → **Create** (ou *Create application*) → onglet **Pages** →
   **Connect to Git** → autoriser GitHub → choisir le dépôt **LBDSJ**.
3. Réglages de construction :
   - *Framework preset* : **React (Vite)** (ou *None*) ;
   - *Build command* : `npm run build` ;
   - *Build output directory* : `dist` ;
   - **Environment variables** (ajouter les 3) :

     | Nom | Valeur |
     |---|---|
     | `VITE_SUPABASE_URL` | `https://VOTRE-ID.supabase.co` |
     | `VITE_SUPABASE_ANON_KEY` | la clé **publique** (publishable / anon) — **jamais la secrète** |
     | `NODE_VERSION` | `22` |

4. **Save and Deploy**. Après 1 à 2 minutes, l'adresse de l'application s'affiche,
   par exemple `https://lbdsj.pages.dev`.
5. Retourner dans Supabase → **Authentication → URL Configuration** → *Site URL* :
   coller cette adresse → **Save**.

> **Netlify** fonctionne aussi (fichier `netlify.toml` déjà prêt) : « Add new site » →
> « Import from Git », et les mêmes variables `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`.

---

## 9. Empêcher la mise en veille de Supabase

L'offre gratuite de Supabase **met le projet en pause après 7 jours sans activité**
(par exemple en période creuse). Un petit robot GitHub gratuit, déjà prêt dans le dépôt,
consulte la base deux fois par semaine pour l'en empêcher. Il suffit de lui donner l'adresse :

1. GitHub → dépôt **LBDSJ** → **Settings** → **Secrets and variables** → **Actions** →
   **New repository secret**, deux fois :
   - `SUPABASE_URL` = `https://VOTRE-ID.supabase.co`
   - `SUPABASE_ANON_KEY` = la clé **publique**
2. Onglet **Actions** → « Garder Supabase éveillé » → **Run workflow** pour tester : la coche doit être verte.

> Si le projet est malgré tout en pause, Supabase envoie un e-mail : il suffit de cliquer
> sur **Restore project** dans le tableau de bord. Aucune donnée n'est perdue.

---

## 10. Installer l'application sur un téléphone

Ouvrir l'adresse de l'application (ex. `https://lbdsj.pages.dev`) :

- **Android (Chrome)** : menu **⋮** → **Installer l'application** (ou *Ajouter à l'écran d'accueil*).
- **iPhone (Safari obligatoirement)** : bouton **Partager** (carré avec une flèche) →
  **Sur l'écran d'accueil** → **Ajouter**.

L'icône du club apparaît sur l'écran d'accueil. L'application s'ouvre en plein écran et
se met à jour toute seule. Les calendriers restent consultables sans réseau.

---

## 11. Mettre à jour l'application

- **Modifier l'application** : chaque modification envoyée sur GitHub (branche `main`) est
  mise en ligne automatiquement par Cloudflare en 1 à 2 minutes.
- **Modifier la base** (nouveau fichier dans `supabase/migrations`) : `npx supabase db push`.
- **Modifier une fonction serveur** : `npx supabase functions deploy NOM --no-verify-jwt`.
- **Changer une règle d'inscription** (ex. nombre de joueurs d'un type) : Supabase →
  **Table Editor** → table **event_types** → modifier la ligne. C'est la **table unique**
  de configuration : aucun code à toucher.

---

## 12. En cas de problème

| Problème | Solution |
|---|---|
| « Configuration manquante » / page blanche | Vérifier les variables `VITE_…` dans Cloudflare (étape 8), puis **Retry deployment**. |
| Les e-mails de contact n'arrivent pas | Regarder le courrier indésirable. Vérifier que le compte Resend a été créé avec **monneronnicolas@orange.fr**. Les messages restent visibles dans Admin → Messages reçus (mention « E-mail non envoyé »). |
| Création de compte impossible (« Clé secrète du serveur introuvable ») | `npx supabase secrets set LBDSJ_CLE_SECRETE=VOTRE-CLE-SECRETE` puis redéployer les deux fonctions (étape 6). |
| Un membre a oublié son mot de passe | Sa demande arrive dans Messages (étiquette rouge « 🔑 Mot de passe oublié ») ; Admin → Comptes → le membre → « Nouveau mot de passe provisoire ». |
| L'application affiche d'anciennes informations | Le téléphone est hors connexion (un bandeau l'indique). Les données se mettent à jour dès le retour du réseau. |
| Supabase « paused » | Tableau de bord Supabase → **Restore project**. Vérifier l'étape 9. |

---

## 13. Pour le développeur

### Organisation du code

| Dossier | Contenu |
|---|---|
| `src/pages` | un fichier par écran (`admin/` pour l'espace administrateur) |
| `src/components` | éléments d'interface réutilisables (boutons, champs, formulaires) |
| `src/lib` | accès aux données, règles, exports, dates |
| `supabase/migrations` | schéma SQL **et toutes les règles de sécurité (RLS)**, une migration par phase |
| `supabase/functions` | Edge Functions `admin-comptes` et `formulaire-public` |
| `supabase/tests` | tests des droits d'accès (pgTAP) |
| `supabase/seed-demo.sql` | jeu de démonstration, **jamais exécuté automatiquement** |
| `scripts/` | création du premier admin, icônes, tests de bout en bout locaux |

Principe : **la sécurité est dans la base**. Les écrans masquent ce qui est interdit, mais
c'est Postgres (RLS + fonctions SQL `inscrire`, `modifier_inscription`, `annuler_inscription`,
`nb_equipes`, `liste_membres`…) qui refuse réellement. La clé secrète n'existe que dans les
Edge Functions.

### Lancer l'application sur son ordinateur

Prérequis : Node.js 22 et **Docker Desktop** (démarré).

```bash
npm install
npx supabase start                  # base locale complète (Docker) — long la 1re fois
npx supabase status -o env          # affiche API_URL, ANON_KEY, SERVICE_ROLE_KEY
cp .env.example .env.local          # puis y mettre API_URL et ANON_KEY
npx supabase functions serve        # dans un 2e terminal (fonctions serveur)
npm run dev                         # http://localhost:5173
```

Créer l'admin local : `SUPABASE_URL=<API_URL> SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY> node scripts/create-first-admin.mjs "Provisoire123"`.
Données de démonstration locales : `docker cp supabase/seed-demo.sql supabase_db_LBDSJ:/tmp/ && docker exec supabase_db_LBDSJ psql -U postgres -f /tmp/seed-demo.sql`.
Tout remettre à zéro : `npx supabase db reset`.

En local, les e-mails ne sont pas envoyés (pas de clé Resend) : les messages restent dans Admin → Messages reçus.

### Tests

| Commande | Ce qui est testé |
|---|---|
| `npm test` | règles et écrans côté application (Vitest) |
| `npm run test:db` | **droits d'accès dans la base** (pgTAP, 198 tests) : invité, sociétaire, licencié, admin |
| `node scripts/tester-comptes-local.mjs` | gestion des comptes de bout en bout (base **locale** uniquement) |
| `node scripts/tester-formulaires-local.mjs` | contact et liste d'attente, anti-spam (base **locale** uniquement) |
| `node scripts/tester-demandes-local.mjs` | demandes de compte sociétaire : blocage, validation, refus (base **locale** uniquement) |

### Icônes

Générées à partir de `logo.jpg` (jamais redessiné ni déformé) : `npm run icones`.

### Sécurité

- Aucun secret dans le dépôt : seulement `.env.example`.
- Pas d'auto-inscription : seul l'administrateur crée les comptes.
- Suppression d'un membre : ses données personnelles sont effacées et il devient
  « Membre supprimé » dans ses inscriptions (RGPD).
- Formulaires publics : champ piège + limitation par adresse IP (hachée, jamais stockée en clair).
