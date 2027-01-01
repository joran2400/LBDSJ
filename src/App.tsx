// Plan de l'application : quelle adresse affiche quel écran, et qui y a accès.
//
// Ouverture rapide : seuls les écrans les plus utilisés (accueil, calendrier, inscriptions,
// connexion) sont chargés au démarrage. Les autres le sont à la première visite (et restent
// gardés sur le téléphone par l'application installée, donc disponibles hors connexion).
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { lazy, Suspense, useEffect, type ComponentType, type ReactNode } from 'react'
import { useAuth } from './auth/Auth'
import { Chargement } from './components/ui'
import { MiseEnPage } from './components/MiseEnPage'
import { Connexion } from './pages/Connexion'
import { Accueil } from './pages/Accueil'
import { Calendrier } from './pages/Calendrier'
import { DetailEvenement } from './pages/DetailEvenement'
import { MesInscriptions } from './pages/MesInscriptions'
import { useSuiviOuverture } from './lib/suivi'

// Écran chargé à la demande (les fichiers exportent des composants nommés).
function aLaDemande<N extends string>(charger: () => Promise<Record<N, ComponentType<never>>>, nom: N) {
  return lazy(async () => ({ default: (await charger())[nom] as ComponentType<Record<string, unknown>> }))
}

const MotDePasseOublie = aLaDemande(() => import('./pages/MotDePasseOublie'), 'MotDePasseOublie')
const Installer = aLaDemande(() => import('./pages/Installer'), 'Installer')
const DemandeCompte = aLaDemande(() => import('./pages/DemandeCompte'), 'DemandeCompte')
const ChangerMotDePasse = aLaDemande(() => import('./pages/ChangerMotDePasse'), 'ChangerMotDePasse')
const Plus = aLaDemande(() => import('./pages/Plus'), 'Plus')
const Compte = aLaDemande(() => import('./pages/Compte'), 'Compte')
const DouzeHeures = aLaDemande(() => import('./pages/DouzeHeures'), 'DouzeHeures')
const Contact = aLaDemande(() => import('./pages/Contact'), 'Contact')
const Boulodrome = aLaDemande(() => import('./pages/Boulodrome'), 'Boulodrome')
const Documents = aLaDemande(() => import('./pages/Documents'), 'Documents')
const VoirDocument = aLaDemande(() => import('./pages/Documents'), 'VoirDocument')
const Archives = aLaDemande(() => import('./pages/Archives'), 'Archives')
const ArticleArchive = aLaDemande(() => import('./pages/ArticleArchive'), 'ArticleArchive')
const Quiz = aLaDemande(() => import('./pages/Quiz'), 'Quiz')
const PageInscription = aLaDemande(() => import('./pages/PageInscription'), 'PageInscription')
const PieceConcours = aLaDemande(() => import('./pages/PieceConcours'), 'PieceConcours')
const DemandeOfficiel = aLaDemande(() => import('./pages/DemandeOfficiel'), 'DemandeOfficiel')
const Mur = aLaDemande(() => import('./pages/Mur'), 'Mur')
const Bureau = aLaDemande(() => import('./pages/Bureau'), 'Bureau')
// Espace administrateur
const Admin12Heures = aLaDemande(() => import('./pages/admin/Admin12Heures'), 'Admin12Heures')
const ListeAttente = aLaDemande(() => import('./pages/admin/ListeAttente'), 'ListeAttente')
const Desinscriptions = aLaDemande(() => import('./pages/admin/Desinscriptions'), 'Desinscriptions')
const Messages = aLaDemande(() => import('./pages/admin/Messages'), 'Messages')
const AdminAccueil = aLaDemande(() => import('./pages/admin/AdminAccueil'), 'AdminAccueil')
const Comptes = aLaDemande(() => import('./pages/admin/Comptes'), 'Comptes')
const FicheCompte = aLaDemande(() => import('./pages/admin/FicheCompte'), 'FicheCompte')
const ImportComptes = aLaDemande(() => import('./pages/admin/ImportComptes'), 'ImportComptes')
const Evenements = aLaDemande(() => import('./pages/admin/Evenements'), 'Evenements')
const FormulaireEvenement = aLaDemande(() => import('./pages/admin/FormulaireEvenement'), 'FormulaireEvenement')
const FormulaireArchive = aLaDemande(() => import('./pages/admin/FormulaireArchive'), 'FormulaireArchive')
const AfficheEvenement = aLaDemande(() => import('./pages/admin/AfficheEvenement'), 'AfficheEvenement')
const AfficheTarifs = aLaDemande(() => import('./pages/admin/AfficheTarifs'), 'AfficheTarifs')
const ChoixActualite = aLaDemande(() => import('./pages/admin/ChoixActualite'), 'ChoixActualite')
const AdminInscriptions = aLaDemande(() => import('./pages/admin/Inscriptions'), 'AdminInscriptions')
const AdminInscriptionsEvenement = aLaDemande(() => import('./pages/admin/Inscriptions'), 'AdminInscriptionsEvenement')
const ModerationMur = aLaDemande(() => import('./pages/admin/ModerationMur'), 'ModerationMur')
const TableauDeBord = aLaDemande(() => import('./pages/admin/TableauDeBord'), 'TableauDeBord')
const Sondages = aLaDemande(() => import('./pages/admin/Sondages'), 'Sondages')

type Acces = 'tous' | 'membres' | 'admin'

// Protège un écran : renvoie vers la connexion ou l'accueil si la personne n'a pas le droit.
function Protege({ acces, children }: { acces: Acces; children: ReactNode }) {
  const { role } = useAuth()
  if (acces === 'membres' && role === 'invite') return <Navigate to="/connexion" replace />
  if (acces === 'admin' && role !== 'admin') return <Navigate to="/" replace />
  return <>{children}</>
}

export default function App() {
  const { chargement, session, profil, invite, role, entrerEnInvite } = useAuth()
  const { pathname } = useLocation()
  // Lien partagé (article, affiche du 12 Heures, mur, événement) ouvert par quelqu'un qui n'est
  // pas connecté : la page s'ouvre directement, en visiteur (il pourra se connecter ensuite).
  const lienPublic = /^\/(archives\/([0-9a-f-]{36}|quiz)|12-heures|mur|evenement\/[0-9a-f-]{36}(\/(demande|tirage|menu|affiche))?)\/?$/.test(pathname)
  useEffect(() => {
    if (!chargement && !session && !invite && lienPublic) entrerEnInvite()
  }, [chargement, session, invite, lienPublic, entrerEnInvite])
  // Visite notée (tableau de bord de l'admin) et notifications remises à jour, une fois par jour.
  useSuiviOuverture(role === 'invite' ? null : profil?.id, !chargement)

  if (chargement) return <Chargement />

  // Personne n'est encore entré : écran de connexion uniquement.
  if (!session && !invite) {
    return (
      <Suspense fallback={<Chargement />}><Routes>
        <Route path="/demande-compte" element={<DemandeCompte />} />
        <Route path="/mot-de-passe-oublie" element={<MotDePasseOublie />} />
        <Route path="/installer" element={<Installer />} />
        <Route path="*" element={<Connexion />} />
      </Routes></Suspense>
    )
  }

  // Première connexion : changement du mot de passe obligatoire avant tout le reste.
  if (session && profil?.actif && profil.doit_changer_mdp) {
    return (
      <Suspense fallback={<Chargement />}><Routes>
        <Route path="*" element={<ChangerMotDePasse />} />
      </Routes></Suspense>
    )
  }

  // Connecté mais fiche introuvable ou désactivée : retour à la connexion avec un message.
  if (session && profil && !profil.actif && !invite) {
    return (
      <Suspense fallback={<Chargement />}><Routes>
        <Route path="*" element={<Connexion />} />
      </Routes></Suspense>
    )
  }

  return (
    <Suspense fallback={<Chargement />}><Routes>
      <Route path="/connexion" element={<Connexion />} />
      <Route path="/mot-de-passe-oublie" element={<MotDePasseOublie />} />
      <Route path="/demande-compte" element={<DemandeCompte />} />
      <Route path="/installer" element={<Installer />} />
      <Route element={<MiseEnPage />}>
        <Route path="/" element={<Accueil />} />
        <Route path="/calendrier" element={<Calendrier />} />
        <Route path="/evenement/:id" element={<DetailEvenement />} />
        <Route path="/12-heures" element={<DouzeHeures />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/archives" element={<Archives />} />
        <Route path="/archives/quiz" element={<Quiz />} />
        <Route path="/archives/nouveau" element={<Protege acces="admin"><FormulaireArchive key="nouveau" /></Protege>} />
        <Route path="/archives/:id" element={<ArticleArchive />} />
        <Route path="/archives/:id/modifier" element={<Protege acces="admin"><FormulaireArchive key="modifier" /></Protege>} />
        <Route path="/mur" element={<Mur />} />
        <Route path="/bureau" element={<Protege acces="membres"><Bureau /></Protege>} />

        <Route path="/plus" element={<Protege acces="membres"><Plus /></Protege>} />
        <Route path="/compte" element={<Protege acces="membres"><Compte /></Protege>} />
        <Route path="/changer-mot-de-passe" element={<Protege acces="membres"><ChangerMotDePasse /></Protege>} />
        <Route path="/mes-inscriptions" element={<Protege acces="membres"><MesInscriptions /></Protege>} />
        <Route path="/mes-inscriptions/:inscriptionId" element={<Protege acces="membres"><PageInscription /></Protege>} />
        <Route path="/evenement/:id/inscription" element={<Protege acces="membres"><PageInscription /></Protege>} />
        {/* Concours officiels : demande d'inscription (visiteurs compris) */}
        <Route path="/evenement/:id/demande" element={<DemandeOfficiel />} />
        {/* Documents : la page vérifie elle-même (visiteurs : concours officiels seulement) */}
        <Route path="/evenement/:id/:piece" element={<PieceConcours />} />
        <Route path="/boulodrome" element={<Protege acces="membres"><Boulodrome /></Protege>} />
        <Route path="/documents" element={<Protege acces="membres"><Documents /></Protege>} />
        <Route path="/documents/:id" element={<Protege acces="membres"><VoirDocument /></Protege>} />

        <Route path="/admin" element={<Protege acces="admin"><AdminAccueil /></Protege>} />
        <Route path="/admin/comptes" element={<Protege acces="admin"><Comptes /></Protege>} />
        <Route path="/admin/comptes/nouveau" element={<Protege acces="admin"><FicheCompte /></Protege>} />
        <Route path="/admin/comptes/import" element={<Protege acces="admin"><ImportComptes /></Protege>} />
        <Route path="/admin/comptes/:id" element={<Protege acces="admin"><FicheCompte /></Protege>} />
        <Route path="/admin/inscriptions" element={<Protege acces="admin"><AdminInscriptions /></Protege>} />
        <Route path="/admin/inscriptions/:id" element={<Protege acces="admin"><AdminInscriptionsEvenement /></Protege>} />
        <Route path="/admin/inscriptions/:id/ajouter" element={<Protege acces="admin"><PageInscription admin key="ajouter" /></Protege>} />
        <Route path="/admin/inscriptions/:id/:inscriptionId" element={<Protege acces="admin"><PageInscription admin key="modifier" /></Protege>} />
        <Route path="/admin/12-heures" element={<Protege acces="admin"><Admin12Heures /></Protege>} />
        <Route path="/admin/liste-attente" element={<Protege acces="admin"><ListeAttente /></Protege>} />
        <Route path="/admin/desinscriptions" element={<Protege acces="admin"><Desinscriptions /></Protege>} />
        <Route path="/admin/actualite" element={<Protege acces="admin"><ChoixActualite /></Protege>} />
        <Route path="/admin/messages" element={<Protege acces="admin"><Messages /></Protege>} />
        <Route path="/admin/mur" element={<Protege acces="admin"><ModerationMur /></Protege>} />
        <Route path="/admin/sondages" element={<Protege acces="admin"><Sondages /></Protege>} />
        <Route path="/admin/tableau-de-bord" element={<Protege acces="admin"><TableauDeBord /></Protege>} />
        <Route path="/admin/evenements" element={<Protege acces="admin"><Evenements /></Protege>} />
        <Route path="/admin/evenements/nouveau" element={<Protege acces="admin"><FormulaireEvenement key="nouveau" /></Protege>} />
        <Route path="/admin/evenements/:id" element={<Protege acces="admin"><FormulaireEvenement key="modifier" /></Protege>} />
        <Route path="/admin/affiche-tarifs" element={<Protege acces="admin"><AfficheTarifs /></Protege>} />
        <Route path="/admin/evenements/:id/affiche" element={<Protege acces="admin"><AfficheEvenement /></Protege>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes></Suspense>
  )
}
