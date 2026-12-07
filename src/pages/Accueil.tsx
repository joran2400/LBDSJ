// Accueil : prochain événement et (pour les membres) mes inscriptions à venir.
// (« Mes inscriptions à venir » se remplit à la phase 3.)
import { useLocation } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { CarteEvenement } from '../components/CarteEvenement'
import { BoutonLien, Carte, Chargement, Message, Titre } from '../components/ui'
import { estPasse, trierParDate, useEvenements, useTypesEvenements } from '../lib/evenements'

export function Accueil() {
  const { profil, role } = useAuth()
  const message = (useLocation().state as { message?: string } | null)?.message
  const { evenements, erreur } = useEvenements()
  const types = useTypesEvenements()

  // Le prochain événement, toutes rubriques confondues (y compris celui en cours aujourd'hui).
  const prochain = evenements ? trierParDate(evenements.filter((e) => !estPasse(e)))[0] : undefined

  return (
    <div className="flex flex-col gap-4">
      <Titre>{profil ? `Bonjour ${profil.prenom} !` : 'Bienvenue !'}</Titre>
      {message && <Message type="succes">{message}</Message>}

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-bold text-mauve">Prochain événement</h2>
        {erreur && <Message type="erreur">{erreur}</Message>}
        {!evenements && !erreur && <Chargement />}
        {evenements && !prochain && <Carte><p>Aucun événement à venir pour le moment.</p></Carte>}
        {prochain && (
          <CarteEvenement evenement={prochain} type={types?.find((t) => t.code === prochain.type_code)} avecRubrique />
        )}
        <BoutonLien to="/calendrier" variante="secondaire">Voir tout le calendrier</BoutonLien>
      </section>

      {role !== 'invite' && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-bold text-mauve">Mes inscriptions à venir</h2>
          <Carte><p>Vous n'êtes inscrit à aucun concours pour le moment.</p></Carte>
        </section>
      )}
    </div>
  )
}
