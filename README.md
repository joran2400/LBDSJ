# Application de La Boule du St Joseph (Mauves)

Application installable sur téléphone (PWA) : calendriers, inscriptions aux concours,
coin des bénévoles, occupation du boulodrome, 12 Heures Boulistes, contact.

- Plan technique : [PLAN.md](PLAN.md)
- Besoin d'origine : [docs/cahier-des-charges.md](docs/cahier-des-charges.md)

> Le guide de mise en ligne pas à pas (Supabase + Cloudflare Pages + Resend) sera complété
> à la phase 5. Ci-dessous : l'essentiel déjà disponible.

## État d'avancement

| Phase | Contenu | État |
|---|---|---|
| 1 | Projet, PWA, connexion, rôles, comptes (admin), sécurité + tests | ✅ |
| 2 | Calendriers et événements | à venir |
| 3 | Inscriptions et exports | à venir |
| 4 | Bénévoles, boulodrome, 12 Heures, contact | à venir |
| 5 | Finitions, hors-ligne, guides | à venir |

## Créer le compte administrateur (une seule fois)

Le premier compte (Nicolas MONNERON, monneronnicolas@orange.fr) se crée avec un script.
Il faut l'adresse du projet Supabase et sa clé **secrète** `service_role`
(Supabase > Project Settings > API). Cette clé ne doit **jamais** être enregistrée dans un fichier du projet.

Dans un terminal, dans le dossier du projet (Git Bash ou Mac/Linux) :

```bash
npm install
SUPABASE_URL=https://VOTRE-PROJET.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=VOTRE-CLE-SECRETE \
node scripts/create-first-admin.mjs "UnMotDePasseProvisoire"
```

Sous Windows PowerShell :

```powershell
$env:SUPABASE_URL="https://VOTRE-PROJET.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY="VOTRE-CLE-SECRETE"
node scripts/create-first-admin.mjs "UnMotDePasseProvisoire"
```

À la première connexion, l'application demande de choisir un nouveau mot de passe.
Si un administrateur existe déjà, le script ne fait rien.

## Travailler sur l'application (développeur)

Prérequis : Node.js 22, Docker Desktop.

```bash
npm install
npx supabase start                 # base de données locale (Docker)
npx supabase functions serve       # Edge Functions locales (dans un autre terminal)
npx supabase status -o env         # affiche API_URL et ANON_KEY
# copier .env.example en .env.local et y mettre API_URL et ANON_KEY
npm run dev                        # http://localhost:5173
```

### Tests

| Commande | Ce qui est testé |
|---|---|
| `npm test` | écrans et règles côté application (Vitest) |
| `npm run test:db` | **droits d'accès dans la base** (pgTAP) : invité, sociétaire, licencié, admin |
| `node scripts/tester-comptes-local.mjs` | gestion des comptes de bout en bout (base **locale** uniquement) |

### Icônes de l'application

Générées à partir de `logo.jpg` (jamais redessiné ni déformé) : `npm run icones`.

## Sécurité

- Aucun secret dans le dépôt : seulement `.env.example`.
- L'application n'utilise que la clé publique « anon ». Les droits sont vérifiés **dans la base**
  (règles RLS), et les opérations sensibles passent par des Edge Functions qui vérifient que
  l'appelant est l'administrateur.
- Pas d'auto-inscription : seul l'administrateur crée les comptes.
