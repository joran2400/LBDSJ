// Accueil : prochain événement et (pour les membres) mes inscriptions à venir.
import { useLocation } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { CarteEvenement } from '../components/CarteEvenement'
import { BoutonLien, Carte, Chargement, Message, Titre } from '../components/ui'
import { estPasse, trierParDate, useEvenements, useTypesEvenements } from '../lib/evenements'
import { useMesInscriptions } from '../lib/useMesInscriptions'
import { CarteInscription } from './MesInscriptions'

export function Accueil() {
  const { profil, role } = useAuth()
  const message = (useLocation().state as { message?: string } | null)?.message
  const { evenements, erreur } = useEvenements()
  const types = useTypesEvenements()
  const { inscriptions } = useMesInscriptions()

  // Mes inscriptions aux concours à venir, par date.
  const mesAVenir = (inscriptions ?? [])
    .map((i) => ({ i, e: evenements?.find((e) => e.id === i.event_id) }))
    .filter((x) => x.e && !estPasse(x.e))
    .sort((a, b) => a.e!.date_debut.localeCompare(b.e!.date_debut))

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
          {inscriptions && mesAVenir.length === 0 && <Carte><p>Vous n'êtes inscrit à aucun concours à venir.</p></Carte>}
          {mesAVenir.map(({ i, e }) => <CarteInscription key={i.id} inscription={i} evenement={e!} compacte />)}
        </section>
      )}
    </div>
  )
}
