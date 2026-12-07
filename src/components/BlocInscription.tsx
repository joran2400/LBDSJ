// Partie « Inscriptions » du détail d'un événement :
// bouton « S'inscrire » si la personne y a droit, nombre d'équipes (secteurs / fédéraux),
// ou la raison pour laquelle on ne peut pas s'inscrire.
import { useEffect, useState } from 'react'
import { useAuth } from '../auth/Auth'
import type { Evenement, TypeEvenement } from '../lib/evenements'
import { estPasse } from '../lib/evenements'
import { supabase } from '../lib/supabase'
import { BoutonLien, Carte, Message } from './ui'

export function BlocInscription({ evenement: e, type }: { evenement: Evenement; type: TypeEvenement }) {
  const { role, profil } = useAuth()
  const [nbEquipes, setNbEquipes] = useState<number | null>(null)
  const [dejaInscrit, setDejaInscrit] = useState<boolean | null>(null)

  useEffect(() => {
    if (role === 'invite' || type.format === 'aucune') return
    // Le nombre n'est donné par la base que si on a le droit de le voir (sinon : vide).
    supabase.rpc('nb_equipes', { p_event: e.id }).then(({ data }) => setNbEquipes(typeof data === 'number' ? data : null))
    if (profil) {
      supabase.from('registration_players').select('id').eq('event_id', e.id).eq('profile_id', profil.id)
        .then(({ data }) => setDejaInscrit((data?.length ?? 0) > 0))
    }
  }, [e.id, role, profil, type.format])

  if (type.format === 'aucune') return null

  const passe = estPasse(e)
  const droit = role === 'admin' || role === 'licencie' || (role === 'societaire' && !type.reserve_licencies)
  const ouvert = !!e.inscriptions_possibles

  return (
    <Carte className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold text-mauve">Inscriptions</h2>

      {nbEquipes !== null && (
        <p className="text-base">
          <strong>{nbEquipes}</strong>{' '}
          {type.format === 'equipe'
            ? (type.joueurs_max === 1 ? `joueur${nbEquipes > 1 ? 's' : ''} inscrit${nbEquipes > 1 ? 's' : ''}` : `équipe${nbEquipes > 1 ? 's' : ''} inscrite${nbEquipes > 1 ? 's' : ''}`)
            : `inscription${nbEquipes > 1 ? 's' : ''}`}
        </p>
      )}

      {role === 'invite' && !passe && <p>Connectez-vous avec votre compte du club pour vous inscrire.</p>}
      {role === 'societaire' && type.reserve_licencies && <Message type="info">Ce concours est réservé aux licenciés.</Message>}

      {role !== 'invite' && role !== 'admin' && droit && (
        dejaInscrit
          ? (
            <>
              <Message type="succes">Vous êtes inscrit à ce concours.</Message>
              <BoutonLien to="/mes-inscriptions" variante="secondaire">Voir mes inscriptions</BoutonLien>
            </>
          )
          : ouvert
            ? <BoutonLien to={`/evenement/${e.id}/inscription`} pleineLargeur>S'inscrire</BoutonLien>
            : !passe && <p>Les inscriptions sont fermées.</p>
      )}

      {role === 'admin' && (
        <div className="flex flex-wrap gap-2">
          <BoutonLien to={`/admin/inscriptions/${e.id}`}>Voir les inscrits</BoutonLien>
          <BoutonLien to={`/admin/inscriptions/${e.id}/ajouter`} variante="secondaire">Inscrire quelqu'un</BoutonLien>
        </div>
      )}
    </Carte>
  )
}
