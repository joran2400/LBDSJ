// Plan de l'application : quelle adresse affiche quel écran, et qui y a accès.
import { Navigate, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from './auth/Auth'
import { Chargement } from './components/ui'
import { MiseEnPage } from './components/MiseEnPage'
import { Connexion } from './pages/Connexion'
import { MotDePasseOublie } from './pages/MotDePasseOublie'
import { DemandeCompte } from './pages/DemandeCompte'
import { ChangerMotDePasse } from './pages/ChangerMotDePasse'
import { Accueil } from './pages/Accueil'
import { Plus } from './pages/Plus'
import { Compte } from './pages/Compte'
import { DouzeHeures } from './pages/DouzeHeures'
import { Contact } from './pages/Contact'
import { Benevoles } from './pages/Benevoles'
import { Boulodrome } from './pages/Boulodrome'
import { Documents, VoirDocument } from './pages/Documents'
import { Admin12Heures } from './pages/admin/Admin12Heures'
import { ListeAttente } from './pages/admin/ListeAttente'
import { Messages } from './pages/admin/Messages'
import { AdminAccueil } from './pages/admin/AdminAccueil'
import { Comptes } from './pages/admin/Comptes'
import { FicheCompte } from './pages/admin/FicheCompte'
import { ImportComptes } from './pages/admin/ImportComptes'
import { Evenements } from './pages/admin/Evenements'
import { FormulaireEvenement } from './pages/admin/FormulaireEvenement'
import { Calendrier } from './pages/Calendrier'
import { Archives } from './pages/Archives'
import { ArticleArchive } from './pages/ArticleArchive'
import { FormulaireArchive } from './pages/admin/FormulaireArchive'
import { ChoixActualite } from './pages/admin/ChoixActualite'
import { DetailEvenement } from './pages/DetailEvenement'
import { PageInscription } from './pages/PageInscription'
import { MesInscriptions } from './pages/MesInscriptions'
import { AdminInscriptions, AdminInscriptionsEvenement } from './pages/admin/Inscriptions'

type Acces = 'tous' | 'membres' | 'admin'

// Protège un écran : renvoie vers la connexion ou l'accueil si la personne n'a pas le droit.
function Protege({ acces, children }: { acces: Acces; children: ReactNode }) {
  const { role } = useAuth()
  if (acces === 'membres' && role === 'invite') return <Navigate to="/connexion" replace />
  if (acces === 'admin' && role !== 'admin') return <Navigate to="/" replace />
  return <>{children}</>
}

export default function App() {
  const { chargement, session, profil, invite } = useAuth()

  if (chargement) return <Chargement />

  // Personne n'est encore entré : écran de connexion uniquement.
  if (!session && !invite) {
    return (
      <Routes>
        <Route path="/demande-compte" element={<DemandeCompte />} />
        <Route path="/mot-de-passe-oublie" element={<MotDePasseOublie />} />
        <Route path="*" element={<Connexion />} />
      </Routes>
    )
  }

  // Première connexion : changement du mot de passe obligatoire avant tout le reste.
  if (session && profil?.actif && profil.doit_changer_mdp) {
    return (
      <Routes>
        <Route path="*" element={<ChangerMotDePasse />} />
      </Routes>
    )
  }

  // Connecté mais fiche introuvable ou désactivée : retour à la connexion avec un message.
  if (session && profil && !profil.actif && !invite) {
    return (
      <Routes>
        <Route path="*" element={<Connexion />} />
      </Routes>
    )
  }

  return (
    <Routes>
      <Route path="/connexion" element={<Connexion />} />
      <Route path="/mot-de-passe-oublie" element={<MotDePasseOublie />} />
      <Route path="/demande-compte" element={<DemandeCompte />} />
      <Route element={<MiseEnPage />}>
        <Route path="/" element={<Accueil />} />
        <Route path="/calendrier" element={<Calendrier />} />
        <Route path="/evenement/:id" element={<DetailEvenement />} />
        <Route path="/12-heures" element={<DouzeHeures />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/archives" element={<Archives />} />
        <Route path="/archives/nouveau" element={<Protege acces="admin"><FormulaireArchive key="nouveau" /></Protege>} />
        <Route path="/archives/:id" element={<ArticleArchive />} />
        <Route path="/archives/:id/modifier" element={<Protege acces="admin"><FormulaireArchive key="modifier" /></Protege>} />

        <Route path="/plus" element={<Protege acces="membres"><Plus /></Protege>} />
        <Route path="/compte" element={<Protege acces="membres"><Compte /></Protege>} />
        <Route path="/changer-mot-de-passe" element={<Protege acces="membres"><ChangerMotDePasse /></Protege>} />
        <Route path="/mes-inscriptions" element={<Protege acces="membres"><MesInscriptions /></Protege>} />
        <Route path="/mes-inscriptions/:inscriptionId" element={<Protege acces="membres"><PageInscription /></Protege>} />
        <Route path="/evenement/:id/inscription" element={<Protege acces="membres"><PageInscription /></Protege>} />
        <Route path="/benevoles" element={<Protege acces="membres"><Benevoles /></Protege>} />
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
        <Route path="/admin/actualite" element={<Protege acces="admin"><ChoixActualite /></Protege>} />
        <Route path="/admin/messages" element={<Protege acces="admin"><Messages /></Protege>} />
        <Route path="/admin/evenements" element={<Protege acces="admin"><Evenements /></Protege>} />
        <Route path="/admin/evenements/nouveau" element={<Protege acces="admin"><FormulaireEvenement key="nouveau" /></Protege>} />
        <Route path="/admin/evenements/:id" element={<Protege acces="admin"><FormulaireEvenement key="modifier" /></Protege>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
