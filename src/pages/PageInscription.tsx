// Page qui affiche le formulaire d'inscription :
//   /evenement/:id/inscription                 => je m'inscris (licencié / sociétaire)
//   /mes-inscriptions/:inscriptionId           => je modifie mon inscription
//   /admin/inscriptions/:id/ajouter            => l'admin inscrit quelqu'un
//   /admin/inscriptions/:id/:inscriptionId     => l'admin modifie une inscription
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { FormulaireInscription } from '../components/FormulaireInscription'
import { useAuth } from '../auth/Auth'
import { BoutonLien, Chargement, Message, Titre } from '../components/ui'
import { dateLongue } from '../lib/dates'
import { oublierEvenements, useEvenements, useTypesEvenements } from '../lib/evenements'
import { COLONNES_INSCRIPTION, type Inscription } from '../lib/inscriptions'
import { supabase } from '../lib/supabase'

export function PageInscription({ admin = false }: { admin?: boolean }) {
  const { id, inscriptionId } = useParams()
  const naviguer = useNavigate()
  const { evenements } = useEvenements()
  const types = useTypesEvenements()
  const { profil } = useAuth()
  const [existante, setExistante] = useState<Inscription | null | undefined>(inscriptionId ? undefined : null)
  // Pour une nouvelle inscription (hors admin) : suis-je déjà inscrit à ce concours ?
  const [dejaInscrit, setDejaInscrit] = useState<boolean | null>(admin || inscriptionId ? false : null)

  useEffect(() => {
    if (admin || inscriptionId || !profil || !id) return
    supabase.from('registration_players').select('id').eq('event_id', id).eq('profile_id', profil.id)
      .then(({ data }) => setDejaInscrit((data?.length ?? 0) > 0))
  }, [admin, inscriptionId, profil, id])

  useEffect(() => {
    if (!inscriptionId) return
    supabase.from('registrations').select(COLONNES_INSCRIPTION).eq('id', inscriptionId).maybeSingle()
      .then(({ data }) => setExistante((data as Inscription) ?? null))
  }, [inscriptionId])

  if (!evenements || !types || existante === undefined || dejaInscrit === null) return <Chargement />
  if (dejaInscrit) {
    return (
      <div className="flex flex-col gap-4 max-w-2xl">
        <Message type="info">Vous êtes déjà inscrit à ce concours.</Message>
        <BoutonLien to="/mes-inscriptions">Voir mes inscriptions</BoutonLien>
      </div>
    )
  }
  if (inscriptionId && !existante) return <Message type="erreur">Cette inscription n'existe plus.</Message>

  const eventId = existante?.event_id ?? id
  const evenement = evenements.find((e) => e.id === eventId)
  const type = types.find((t) => t.code === evenement?.type_code)
  if (!evenement || !type) return <Message type="erreur">Cet événement n'existe plus.</Message>

  const retour = admin ? `/admin/inscriptions/${evenement.id}` : existante ? '/mes-inscriptions' : `/evenement/${evenement.id}`

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Titre>{existante ? 'Modifier l\'inscription' : admin ? 'Inscrire quelqu\'un' : 'Inscription'}</Titre>
      <div>
        <p className="text-lg font-extrabold">{evenement.titre}</p>
        <p className="first-letter:uppercase text-gray-700">{dateLongue(evenement.date_debut)}{type.libelle !== evenement.titre && ` · ${type.libelle}`}</p>
      </div>
      <FormulaireInscription
        evenement={evenement}
        type={type}
        existante={existante ?? undefined}
        admin={admin}
        annuler={() => naviguer(retour)}
        apresEnregistrement={() => {
          oublierEvenements()
          naviguer(admin ? retour : '/mes-inscriptions', {
            replace: true,
            state: { message: existante ? 'Inscription modifiée.' : 'Inscription enregistrée. À bientôt sur les jeux !' },
          })
        }}
      />
    </div>
  )
}
