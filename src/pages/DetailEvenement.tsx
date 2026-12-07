// Détail d'un événement : toutes les informations.
// avec le bloc « Inscriptions » (bouton S'inscrire, nombre d'équipes).
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { BlocInscription } from '../components/BlocInscription'
import { Bouton, BoutonLien, Carte, Chargement, Etiquette, Message, Titre } from '../components/ui'
import { dateLongue, heure } from '../lib/dates'
import {
  estPasse, etatInscriptions, libelleRubrique, oublierEvenements, publicDuType, useEvenements, useTypesEvenements,
} from '../lib/evenements'
import { supabase } from '../lib/supabase'

export function DetailEvenement() {
  const { id } = useParams()
  const naviguer = useNavigate()
  const { role } = useAuth()
  const { evenements, erreur } = useEvenements()
  const types = useTypesEvenements()
  const [confirmer, setConfirmer] = useState(false)
  const [erreurSuppr, setErreurSuppr] = useState<string | null>(null)

  if (erreur) return <Message type="erreur">{erreur}</Message>
  if (!evenements) return <Chargement />
  const e = evenements.find((x) => x.id === id)
  if (!e) return <Message type="erreur">Cet événement n'existe pas ou a été supprimé.</Message>

  const type = types?.find((t) => t.code === e.type_code)
  const etat = etatInscriptions(e, type)
  const passe = estPasse(e)

  const supprimer = async () => {
    const { error } = await supabase.from('events').delete().eq('id', e.id)
    if (error) { setErreurSuppr('La suppression a échoué. Réessayez.'); return }
    oublierEvenements()
    naviguer(`/calendrier?r=${e.rubrique}`, { replace: true })
  }

  const ligne = (titre: string, valeur: string) => (
    <div className="py-2 border-b border-mauve-clair last:border-0">
      <dt className="text-gray-700">{titre}</dt>
      <dd className="font-semibold first-letter:uppercase">{valeur}</dd>
    </div>
  )

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Link to={`/calendrier?r=${e.rubrique}`} className="self-start min-h-12 flex items-center text-mauve font-semibold underline">
        ← {libelleRubrique(e.rubrique)}
      </Link>
      <Titre>{e.titre}</Titre>

      <div className="flex flex-wrap gap-2">
        <Etiquette>{type?.libelle ?? libelleRubrique(e.rubrique)}</Etiquette>
        {passe && <Etiquette couleur="gris">Terminé</Etiquette>}
        {!passe && etat && <Etiquette couleur={e.inscriptions_possibles ? 'mauve' : 'gris'}>{etat}</Etiquette>}
      </div>

      <Carte>
        <dl>
          {ligne(e.date_fin && e.date_fin !== e.date_debut ? 'Du' : 'Date', dateLongue(e.date_debut))}
          {e.date_fin && e.date_fin !== e.date_debut && ligne('Au', dateLongue(e.date_fin))}
          {e.heure && ligne('Heure', heure(e.heure))}
          {e.lieu && ligne('Lieu', e.lieu)}
          {ligne('Rubrique', libelleRubrique(e.rubrique))}
          {type && ligne('Inscription', publicDuType(type) ?? '')}
          {type?.format === 'equipe' && type.joueurs_min && ligne('Joueurs par équipe',
            type.joueurs_min === type.joueurs_max ? `${type.joueurs_min}` : `${type.joueurs_min} ou ${type.joueurs_max}`)}
          {e.date_limite && ligne('Date limite d\'inscription', dateLongue(e.date_limite))}
        </dl>
      </Carte>

      {type && <BlocInscription evenement={e} type={type} />}

      {e.description && (
        <Carte>
          <h2 className="text-xl font-bold text-mauve mb-2">Informations</h2>
          <p className="whitespace-pre-line">{e.description}</p>
        </Carte>
      )}

      {e.besoin_benevoles && !passe && (
        <Carte>
          <h2 className="text-xl font-bold text-mauve mb-2">Besoin de bénévoles</h2>
          {role === 'invite'
            ? <p>Les membres du club peuvent proposer leur aide depuis le Coin des bénévoles.</p>
            : <BoutonLien to="/benevoles" variante="secondaire">Je viens aider</BoutonLien>}
        </Carte>
      )}

      {/* Actions de l'administrateur */}
      {role === 'admin' && (
        <Carte className="flex flex-col gap-3">
          <h2 className="text-xl font-bold text-mauve">Administration</h2>
          <div className="flex flex-wrap gap-2">
            <BoutonLien to={`/admin/evenements/${e.id}`}>Modifier</BoutonLien>
            <BoutonLien to={`/admin/evenements/nouveau?copie=${e.id}`} variante="secondaire">Dupliquer</BoutonLien>
            {!confirmer && <Bouton variante="danger" onClick={() => setConfirmer(true)}>Supprimer</Bouton>}
          </div>
          {confirmer && (
            <>
              <Message type="erreur">
                Supprimer « {e.titre} » ? Les inscriptions à cet événement seront aussi supprimées. C'est irréversible.
              </Message>
              <div className="flex flex-wrap gap-2">
                <Bouton variante="danger" onClick={supprimer}>Oui, supprimer</Bouton>
                <Bouton variante="secondaire" onClick={() => setConfirmer(false)}>Annuler</Bouton>
              </div>
            </>
          )}
          {erreurSuppr && <Message type="erreur">{erreurSuppr}</Message>}
        </Carte>
      )}
    </div>
  )
}
