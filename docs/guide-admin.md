# Guide de l'administrateur – Application de La Boule du St Joseph

Tout se fait depuis le bouton **Admin** (dans la barre du bas sur téléphone, en haut sur ordinateur, et aussi dans le menu ☰).
L'ordinateur est plus confortable pour les listes et les exports.

## Ce qui vous attend (en rouge)
Dès qu'un sociétaire **demande un compte**, que quelqu'un **s'inscrit sur la liste d'attente des 12 Heures**
ou vous **écrit** : vous recevez une **notification**, et l'application l'affiche en **rouge** :
pastille sur le bouton **Admin**, encadré **« À traiter »** sur l'accueil, tuiles rouges dans l'espace admin.
Le rouge disparaît une fois la demande traitée, la liste d'attente ouverte ou le message lu.

## Comptes des membres
- **Qui s'est connecté ?** Chaque compte affiche sa **dernière connexion** (ou « Jamais connecté »)
  et « Mot de passe provisoire pas encore changé » si besoin.
- **Couleurs** : licencié en violet, sociétaire en orange, administrateur en gris foncé. Les boutons
  **Licenciés** / **Sociétaires** filtrent la liste.
- **Demandes de compte** (en haut de la page, avec un compteur) : un **sociétaire** peut demander
  un compte lui-même depuis l'écran de connexion (il choisit son e-mail et son mot de passe).
  Il ne peut **pas** se connecter tant que vous n'avez pas touché **Valider**. **Refuser** efface
  tout. Les **licenciés**, eux, sont toujours créés par vous (ci-dessous).
- **+ Nouveau membre** : prénom, nom, statut (**Sociétaire** ou **Licencié** — n° de licence
  et division M3, M4, F3 ou F4 obligatoires pour un licencié), case **Vétéran** (cumulable avec
  la division), téléphone. La **division de la fiche** est celle utilisée pour les inscriptions :
  le membre ne peut pas la changer en s'inscrivant. Une ancienne fiche « Vétéran » affiche
  « À préciser » : cochez Vétéran (déjà fait) et choisissez sa division.
  - **Peut se connecter** coché : e-mail + **mot de passe provisoire** (proposé automatiquement).
    Le communiquer au membre : il le changera à sa première connexion.
  - Décoché : **fiche sans connexion** (membre sans e-mail). Il peut quand même être mis dans
    une équipe et apparaît dans les inscriptions.
- Toucher un membre pour : tout **modifier** (rôle, licence…), **nouveau mot de passe provisoire**,
  **désactiver** (ne peut plus se connecter, tout est conservé) ou **supprimer** (définitif :
  il devient « Membre supprimé » dans ses inscriptions).
- **Cotisation des sociétaires** : sur la fiche d'un sociétaire, carte **Cotisation** → **⚠️ Envoyer une alerte
  cotisation**. Il reçoit une notification et, à chaque ouverture de l'application, une fenêtre lui dit de régulariser
  sinon son accès sera coupé. La liste des comptes affiche « ⚠️ Alerte cotisation ». Cotisation réglée : **retirer
  l'alerte**. Pas réglée : coupez l'accès avec **Désactiver**. Un sociétaire qui demande un compte est prévenu
  (fenêtre) que son accès sera fermé dès que sa cotisation ne sera plus à jour.
- **Importer un fichier (CSV)** : créer beaucoup de membres d'un coup. La liste des colonnes est
  indiquée à l'écran (colonne « veteran » : oui ou vide). Imprimer ensuite la liste des mots de passe provisoires.

## Événements
- **Événements → + Nouvel événement** (ou depuis le calendrier) : choisir la **rubrique** puis le
  **type**, puis titre, dates, heure, lieu, description.
- Les **droits d'inscription viennent du type** (ex. secteurs : licenciés seulement ; quadrette :
  4 ou 5 joueurs). Il n'y a rien à régler.
- **Fédéraux** : pas de catégorie à choisir. Types : **Fédéral simple**, **Fédéral double**,
  **Quadrette / Triple féminin**, **Fédéral double mixte** (sans inscription) et **Vétérans
  (toutes divisions)**. C'est le **licencié qui choisit sa catégorie** en s'inscrivant :
  Simple F3 ou F4, Double F3 ou F4, Quadrette M3 ou Triple féminin F3/F4.
- **Divisions** : chaque concours n'accepte que certaines divisions (rappelées sur la fiche
  de l'événement), vérifiées à l'inscription :

  | Concours | Qui peut jouer |
  |---|---|
  | Secteur simple M3 / simple M4 | M3 / M4 uniquement |
  | Secteur double M3 | M3 et M4, avec au moins un M3 |
  | Secteur double M4, quadrette M4 | M4 uniquement |
  | Secteur vétérans M4 | M4 vétérans |
  | Secteur double mixte | M3, F3, M4, F4 |
  | Fédéral simple F3 / F4, double F4 | F3 / F4 / F4 uniquement |
  | Fédéral double F3 | F3 et F4, avec au moins un F3 |
  | Quadrette M3 | M3 et M4, avec au moins un M3 |
  | Triple féminin | F3 et F4 |
  | Fédéral vétérans | vétérans M3 et M4, avec au moins un M3 (4 ou 5 joueurs) |

  Un vétéran peut aussi jouer dans les concours qui ne sont pas réservés aux vétérans.
  Dans une équipe, le **capitaine** est obligatoire.
- **Demander le nombre de repas du midi** (secteurs) : chaque équipe indique son nombre de repas
  (remboursé seulement si le joueur a joué le matin). Le total apparaît dans les inscrits et les exports.
- **Inscriptions ouvertes** : à cocher pour ouvrir, décocher pour fermer. La **date limite**
  (facultative) ferme les inscriptions automatiquement. Quand vous ouvrez ou fermez les
  inscriptions d'un événement existant, la case **🔔 Prévenir : « Inscriptions ouvertes / fermées »**
  envoie une notification aux membres qui peuvent s'inscrire.
- **Événement Club** : titre, date, bloc **Informations (facultatif)**, qui est convié. Sous « Demander présent ou
  absent », cochez si besoin **Avec conjoint ?** et/ou **Nombre de personnes** (nombre d'accompagnants). Dans le
  détail de l'événement vous voyez qui vient, avec ou sans conjoint, et le **total de personnes** ; boutons
  **⬇️ Présents (Excel)** et **CSV** pour exporter la liste (onglets « Présents », avec le total, et « Toutes les réponses »).
  Le bouton **🔔 Relancer les X sans réponse** envoie « Pensez à répondre » à ceux qui n'ont pas encore répondu.
  Quand vous **modifiez** un événement Club, cochez **🔔 Prévenir de la modification** pour envoyer « Modification : … »
  à tous les conviés ou seulement aux présents (laissez décoché pour une petite correction).
- Dans le détail d'un événement, **🖨️ Créer l'affiche** : une affiche A4 remplie toute seule (date, titre, heure, lieu, logo,
  QR code). Changez les textes si besoin, puis **Imprimer**, **Télécharger** ou **Partager**. Elle n'est pas enregistrée.
  **Style** : police, couleur, fond. **+ Image** et **+ Texte** : à faire glisser au doigt sur l'affiche, avec leur taille.
- Admin → **Affiche des tarifs** : les prix de la buvette par catégories, avec les mêmes réglages. Les prix restent enregistrés
  sur l'appareil utilisé (téléphone ou ordinateur).
- Dans le détail d'un événement : **Modifier**, **Dupliquer** (pratique d'une année sur l'autre :
  penser à changer la date) ou **Supprimer**.

## Inscriptions et exports
- **Inscriptions et exports** → choisir l'événement : liste des équipes (ou onglets **Joueurs**
  et **Repas** avec les totaux pour un concours sociétaires).
- **+ Inscrire quelqu'un**, **Modifier**, **Désinscrire** : possible même quand c'est fermé.
- **Télécharger (Excel)**, **CSV** ou **Imprimer** : une ligne par joueur avec le numéro d'équipe ;
  pour un concours sociétaires, les listes Joueurs et Repas (avec le total des repas) ;
  pour un fédéral, **un onglet par catégorie** (ex. Simple F3 et Simple F4). Colonnes Division,
  Vétéran, Capitaine et Repas du midi (équipe).
- Les membres ne voient que le **nombre d'équipes** (secteurs, fédéraux) ; jamais les noms ;
  rien pour les concours sociétaires.

## Désinscriptions
Dès qu'un membre **annule son inscription à un concours** (depuis n'importe quel écran) ou passe de **présent à absent**
sur un événement Club, vous recevez une **notification** et c'est affiché **en rouge** (bouton Admin, encadré « À traiter »
de l'accueil, tuile **Désinscriptions** de l'espace admin). Ouvrir la page **Désinscriptions** fait disparaître le rouge.
Ce que vous faites vous-même (refuser une demande, supprimer un événement…) n'y apparaît pas.

## Concours officiels : inscriptions sur demande
- À la création (rubrique **Concours officiels**), **Inscription dans l'application** : *pas d'inscription*,
  *les licenciés du club* ou *tout le monde* (licenciés et joueurs extérieurs). Les **sociétaires ne peuvent jamais**
  s'inscrire. Choisir la **formation** (simple, double, quadrette) ; « Demander le nombre de repas » ; « 🚫 Complet »
  bloque les nouvelles inscriptions et affiche « Complet ».
- **Nombre de places (équipes)** : compteur (−10 / − / + / +10, « Sans limite » par défaut). Quand toutes les places
  sont **confirmées**, le concours passe en « Complet » tout seul. **👥 Afficher le nombre d'équipes inscrites** :
  tout le monde voit « 9/32 équipes inscrites » dans le calendrier (équipes confirmées seulement).
- Seules les infos du **capitaine** sont demandées. Un licencié s'inscrit en un toucher (infos de sa fiche,
  division M3, M4, F3 ou F4 obligatoire). Un visiteur donne nom, prénom, club, division, téléphone,
  e-mail et n° de licence (facultatifs), et les repas.
- Chaque inscription est une **demande** : **Voir les inscrits** → **✓ Confirmer** ou **Refuser** (après avoir appelé
  la personne). Elle est prévenue par notification si elle les a activées. **+ Inscrire quelqu'un** : directement confirmé.
- Documents : **Tirage**, **Menu** (si les repas sont demandés) et **Affiche**, grisés tant qu'ils ne sont
  pas ajoutés, visibles par tout le monde. Les inscrits sont prévenus quand vous les ajoutez.

## Liens vers une rubrique (@)
Dans les textes (blocs des 12 Heures, articles, descriptions d'événements), tapez **@** puis le début du nom
d'une rubrique (ex. « @arch ») et touchez la rubrique proposée : le texte affiche un **bouton** qui l'ouvre
(ex. le bloc « Rétro » des 12 Heures → @[Archives du club]). Le bouton « @ Lien vers une rubrique » fait la même chose.
**@facebook** met un bouton **Facebook LBDSJ** vers la page Facebook du club.

## 12 Heures Boulistes
- **Page 12 Heures** : téléverser l'**affiche** (photo ou image), date, horaires,
  et ajouter des **blocs** libres (titre + texte) : règlement, lots… Puis **Enregistrer la page**.
- **Tirage, Repas, Tombola** : trois boutons sous l'affiche, **grisés avec « À suivre »** tant qu'ils sont vides. Remplissez
  le texte (et une image si besoin) : le bouton s'active avec un **point rouge** pour tout le monde. La case
  « 🔔 Prévenir tout le monde » se coche toute seule quand vous modifiez : une notification part à l'enregistrement.

## Points rouges
Sur l'accueil, le menu et l'espace admin, un **point rouge** signale ce qui est nouveau depuis votre dernière visite :
nouvelles inscriptions aux concours (avec le nombre par concours), messages, demandes de compte, photos à valider,
liste d'attente, réservations du boulodrome et prêts de matériel / local.
- **Liste d'attente 12 Heures** : les personnes dans l'ordre d'arrivée, export Excel/CSV, impression.

## Messages reçus
Les messages du formulaire **Contact** arrivent par e-mail sur monneronnicolas@orange.fr
(**vérifier le courrier indésirable** au début) et restent toujours visibles dans
**Messages reçus** (marquer comme lu, supprimer).
**Mot de passe oublié** : la demande (lien « Mot de passe oublié ? » de la page de connexion) arrive
ici avec l'étiquette rouge **🔑 Mot de passe oublié** et une notification. Donnez un nouveau mot de passe
provisoire (Comptes → le membre) et communiquez-le par e-mail.
**Répondre dans l'application** : chaque message devient une **conversation**. La personne retrouve
votre réponse sur sa page **Contact** (« Mes messages »), reçoit une notification, et peut vous répondre
à son tour (vous êtes alors prévenu et le message repasse en « Nouveau »). Les conversations les plus
récentes sont en haut. Possible pour tous les messages
envoyés depuis cette mise à jour.
**Ou répondre par e-mail / SMS** : écrivez la réponse, puis **Envoyer par e-mail** (ou **par SMS**
si la personne a laissé un numéro) ouvre votre messagerie avec tout déjà rempli : il reste à
appuyer sur « Envoyer ». La réponse est gardée dans l'application (« Répondu le … »).

## Actualité de l'accueil

En haut de l'accueil, l'encart **⭐ Actualité** met en avant ce que vous choisissez.
Toutes vos modifications sont notées automatiquement : nouvel événement, inscriptions ouvertes ou fermées,
date ou heure changée, date limite d'inscription, lieu modifié, événement annulé,
nouvel article ou nouvelles photos, affiche / tirage / informations des 12 Heures…

- Accueil → bouton **Choisir** dans l'encart (ou Admin → **Actualité de l'accueil**) : touchez la modification à mettre en avant.
- **Ne rien mettre en avant** : l'accueil affiche « Pas d'actualité pour le moment ».
- En créant un événement ou un article, la case **⭐ Mettre en actualité sur l'accueil** le fait directement.
- L'actualité s'enlève toute seule si l'événement ou l'article est supprimé, si les inscriptions se ferment
  (pour « Inscriptions ouvertes »).
- L'accueil de tout le monde se met à jour tout seul, sans recharger la page.

## Notifications

- Pour les recevoir vous-même : Menu → **Mon compte** → **Activer les notifications** (vous serez prévenu
  des messages reçus et des demandes de compte).
- En créant un événement ou un article, la case **🔔 Prévenir par notification** (cochée par défaut)
  prévient tous les téléphones abonnés. La même case existe pour un **document** (envoyée seulement
  à ceux qui peuvent le voir), une **fermeture du boulodrome** (licenciés et sociétaires) et la page
  **12 Heures** (décochée par défaut, à cocher pour une vraie nouveauté).
- Quand vous validez une demande de compte, la personne est prévenue (si elle l'a demandé).
- Sur iPhone, les notifications ne marchent que si l'application est installée sur l'écran d'accueil.
- Si les notifications n'arrivent qu'en rouvrant l'application : Mon compte → « Les notifications arrivent en
  retard ? » (économie de batterie d'Android).

## Archives du club

Menu ☰ → **Archives du club**. Tous les articles de l'ancien blog (depuis 2013) y sont, avec leurs photos et documents PDF.
Tout le monde peut les lire, même sans compte.

- **Ajouter** : bouton **+ Nouvel article** en haut des archives. Titre, rubrique, date, texte, puis
  **+ Ajouter des photos** (plusieurs à la fois, elles sont réduites automatiquement), **+ Ajouter un PDF**,
  ou le lien d'une vidéo YouTube / Dailymotion.
- **Modifier / Supprimer** : ouvrir l'article, boutons **Modifier** et **Supprimer** sous le titre.
- La **première photo** sert de couverture : bouton **En 1er** sur une photo pour la mettre devant, ‹ › pour changer l'ordre.
- Texte : une **ligne vide** entre deux paragraphes, `**mots**` pour du gras, une ligne qui commence par `-` pour une liste.
- Les articles de l'ancien blog ont été rangés dans les rubriques automatiquement (d'après leur titre) :
  si l'un d'eux est mal rangé, **Modifier** → changer la **Rubrique**.

## Boulodrome
- **Boulodrome** (onglet Occupation) : touchez un créneau pour voir qui l'occupe ; **Retirer** enlève
  n'importe qui.
- **Concours à Mauves** : si le **lieu** d'un concours (toutes rubriques sauf Club) contient « Mauves », le boulodrome
  est fermé automatiquement ces jours-là (orange), ainsi que les jours des 12 Heures. Pour le laisser ouvert quand
  même : touchez un créneau de ce jour → **Laisser le boulodrome ouvert ce jour-là** (et **Refermer pour le concours**).
- **Fermer le boulodrome** : Boulodrome → **🔒 Fermer le boulodrome…** → un jour ou plusieurs
  jours de suite, **toute la journée, le matin (avant 12h) ou l'après-midi (à partir de 12h)**, avec un motif si vous voulez. Les membres voient « Boulodrome fermé » et ne peuvent plus
  réserver ces créneaux. Bouton **Rouvrir** pour annuler la fermeture.
- **Prêt de matériel** (onglet de la rubrique Boulodrome) : en bas, **Qui a accès aux prêts de
  matériel / local ?** → cochez les licenciés ou sociétaires autorisés. Eux seuls (et vous) voient l'onglet.
  Ils notent ce qui est prêté, combien, à qui (club facultatif) ou « pour moi-même », la date et,
  si on veut, la date de retour prévue (en rouge si elle est dépassée).
  Tableau des **prêts en cours** : le bouton **Rendu** (après confirmation) retire le prêt de la liste ;
  seuls la personne qui a noté le prêt et vous pouvez le faire. Il n'y a pas d'historique.

## Documents
- **Menu → Documents** : les documents du club (RIB, règlement des remboursements…). Ils ne
  s'ouvrent que dans l'application, réservés aux comptes choisis : invisibles pour les visiteurs.
- **Ajouter un document** : PDF ou image (20 Mo au plus), titre, **Visible par** (les deux,
  licenciés ou sociétaires), case **Règlement des remboursements de frais** (il s'ouvre alors avec
  le bouton de « Mes inscriptions », réservé aux licenciés) et case de notification.
- **Supprimer** : le fichier est effacé.

## Changer une règle (nombre de joueurs, type réservé…)
Dans Supabase → **Table Editor** → table **event_types** (une ligne par type). Demander de l'aide
si besoin : c'est le seul endroit à modifier.

## Sondages
Admin → **Sondages** → **+ Nouveau sondage** : la question, 2 à 8 choix, une ou plusieurs réponses, qui peut voter
(comme pour les événements Club), une date de fin facultative et la notification. Le sondage s'affiche sur l'Accueil
des personnes conviées. Après la création, l'appli indique à combien de téléphones la notification est partie. Pour chaque sondage : les résultats,
**Qui a voté quoi ?**, **🔔 Renvoyer la notification**, **Fermer** / **Rouvrir**, **Supprimer**. Un vote est définitif.

## Partenaires et sponsors
Admin → **Page 12 Heures**, en bas : **Nos partenaires** (nom, lien, petit texte, logo), enregistrés tout de suite.
Ils s'affichent sur la page des 12 Heures, sous la date et avant les autres blocs (Rétro…).
**Clics par sponsor** : Admin → **Tableau de bord**, bloc « 👆 Clics sur les sponsors » (au total et sur 30 jours ;
on ne sait pas qui a cliqué).

## Anniversaires
Les anniversaires des licenciés (date de naissance remplie dans leur fiche) s'affichent sur l'Accueil des membres le jour J,
et une notification part vers 9 h à tous les licenciés (la personne fêtée reçoit « Joyeux anniversaire »).

## Bilan de saison
Admin → **Tableau de bord**, en bas : choisissez la saison (du 1er novembre au 31 octobre) puis
**⬇️ Bilan de la saison (Excel)** : par membre, les concours joués, les présences et absences aux événements Club et les
heures indiquées au boulodrome, plus un onglet « Résumé ». Pratique pour l'Assemblée générale.
