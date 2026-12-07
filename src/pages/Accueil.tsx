// Accueil : prochain événement et (pour les membres) mes inscriptions à venir.
// Les événements et inscriptions arrivent aux phases 2 et 3.
import { useLocation } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { Carte, Message, Titre } from '../components/ui'

export function Accueil() {
  const { profil, role } = useAuth()
  const message = (useLocation().state as { message?: string } | null)?.message

  return (
    <div className="flex flex-col gap-4">
      <Titre>{profil ? `Bonjour ${profil.prenom} !` : 'Bienvenue !'}</Titre>
      {message && <Message type="succes">{message}</Message>}

      <Carte>
        <h2 className="text-xl font-bold text-mauve mb-2">Prochain événement</h2>
        <p>Aucun événement pour le moment.</p>
      </Carte>

      {role !== 'invite' && (
        <Carte>
          <h2 className="text-xl font-bold text-mauve mb-2">Mes inscriptions à venir</h2>
          <p>Vous n'êtes inscrit à aucun concours pour le moment.</p>
        </Carte>
      )}
    </div>
  )
}
