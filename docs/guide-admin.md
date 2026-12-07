# Guide de l'administrateur – Application de La Boule du St Joseph

Tout se fait depuis le bouton **Admin** (dans la barre du bas sur téléphone, en haut sur ordinateur, et aussi dans le menu ☰).
L'ordinateur est plus confortable pour les listes et les exports.

## Comptes des membres
- **+ Nouveau membre** : prénom, nom, statut (**Sociétaire** ou **Licencié** — n° de licence
  et catégorie obligatoires pour un licencié), téléphone.
  - **Peut se connecter** coché : e-mail + **mot de passe provisoire** (proposé automatiquement).
    Le communiquer au membre : il le changera à sa première connexion.
  - Décoché : **fiche sans connexion** (membre sans e-mail). Il peut quand même être mis dans
    une équipe et apparaît dans les inscriptions.
- Toucher un membre pour : tout **modifier** (rôle, licence…), **nouveau mot de passe provisoire**,
  **désactiver** (ne peut plus se connecter, tout est conservé) ou **supprimer** (définitif :
  il devient « Membre supprimé » dans ses inscriptions).
- **Importer un fichier (CSV)** : créer beaucoup de membres d'un coup. La liste des colonnes est
  indiquée à l'écran. Imprimer ensuite la liste des mots de passe provisoires.

## Événements
- **Événements → + Nouvel événement** (ou depuis le calendrier) : choisir la **rubrique** puis le
  **type**, puis titre, dates, heure, lieu, description.
- Les **droits d'inscription viennent du type** (ex. secteurs : licenciés seulement ; quadrette :
  4 ou 5 joueurs). Il n'y a rien à régler.
- **Inscriptions ouvertes** : à cocher pour ouvrir, décocher pour fermer. La **date limite**
  (facultative) ferme les inscriptions automatiquement.
- **Besoin de bénévoles** : l'événement apparaît dans le Coin des bénévoles.
- Dans le détail d'un événement : **Modifier**, **Dupliquer** (pratique d'une année sur l'autre :
  penser à changer la date) ou **Supprimer**.

## Inscriptions et exports
- **Inscriptions et exports** → choisir l'événement : liste des équipes (ou onglets **Joueurs**
  et **Repas** avec les totaux pour un concours sociétaires).
- **+ Inscrire quelqu'un**, **Modifier**, **Désinscrire** : possible même quand c'est fermé.
- **Télécharger (Excel)**, **CSV** ou **Imprimer** : une ligne par joueur avec le numéro d'équipe ;
  pour un concours sociétaires, les listes Joueurs et Repas (avec le total des repas).
- Les membres ne voient que le **nombre d'équipes** (secteurs, fédéraux) ; jamais les noms ;
  rien pour les concours sociétaires.

## 12 Heures Boulistes
- **Page 12 Heures** : téléverser l'**affiche** (photo ou image), date, horaires, repas, tirage,
  et ajouter des **blocs** libres (titre + texte) : règlement, lots… Puis **Enregistrer la page**.
- **Liste d'attente 12 Heures** : les personnes dans l'ordre d'arrivée, export Excel/CSV, impression.

## Messages reçus
Les messages du formulaire **Contact** arrivent par e-mail sur monneronnicolas@orange.fr
(**vérifier le courrier indésirable** au début) et restent toujours visibles dans
**Messages reçus** (marquer comme lu, supprimer). « Répondre » dans la messagerie répond
directement à la personne.

## Bénévoles et boulodrome
**Coin des bénévoles** et **Annonces du boulodrome** : l'administrateur voit tout et peut
supprimer n'importe quelle proposition ou annonce.

## Changer une règle (nombre de joueurs, type réservé…)
Dans Supabase → **Table Editor** → table **event_types** (une ligne par type). Demander de l'aide
si besoin : c'est le seul endroit à modifier.
