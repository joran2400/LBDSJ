// Mon compte : mes informations, changer mon mot de passe, me déconnecter.
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { BlocNotifications } from '../components/Notifications'
import { Bouton, BoutonLien, Carte, Titre } from '../components/ui'
import { LIBELLE_CATEGORIE, LIBELLE_ROLE } from '../lib/types'

export function Compte() {
  const { profil, seDeconnecter } = useAuth()
  const naviguer = useNavigate()
  if (!profil) return null

  const ligne = (titre: string, valeur: string | null) => (
    <div className="py-2 border-b border-mauve-clair last:border-0">
      <dt className="text-gray-700">{titre}</dt>
      <dd className="font-semibold">{valeur || '—'}</dd>
    </div>
  )

  return (
    <div className="flex flex-col gap-4 max-w-md">
      <Titre>Mon compte</Titre>
      <Carte>
        <dl>
          {ligne('Nom', `${profil.prenom} ${profil.nom}`)}
          {ligne('Statut', LIBELLE_ROLE[profil.role])}
          {profil.n_licence && ligne('N° de licence', profil.n_licence)}
          {(profil.categorie || profil.veteran) && ligne('Division', [profil.categorie && LIBELLE_CATEGORIE[profil.categorie], profil.veteran && 'Vétéran'].filter(Boolean).join(' · '))}
          {ligne('E-mail', profil.email)}
          {ligne('Téléphone', profil.telephone)}
        </dl>
      </Carte>
      <BlocNotifications />
      <p className="text-gray-700">Une information est fausse ? Signalez-le à l'administrateur par la page Contact.</p>
      <BoutonLien to="/changer-mot-de-passe" variante="secondaire" pleineLargeur>Changer mon mot de passe</BoutonLien>
      <Bouton variante="danger" pleineLargeur onClick={async () => { await seDeconnecter(); naviguer('/connexion') }}>
        Se déconnecter
      </Bouton>
    </div>
  )
}
