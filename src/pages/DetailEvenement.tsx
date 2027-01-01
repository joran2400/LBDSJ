// Détail d'un événement : toutes les informations.
// avec le bloc « Inscriptions » (bouton S'inscrire, nombre d'équipes).
import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { BlocInscription, BlocOfficiel } from '../components/BlocInscription'
import { BlocPresence, BoutonAgenda, CartePieces } from '../components/BlocsEvenement'
import { BoutonPartager } from '../components/BoutonPartager'
import { PastilleDate } from '../components/CarteEvenement'
import { TexteRiche } from '../components/TexteRiche'
import { IconeCalendrier, IconeLieu } from '../components/Icones'
import { Bouton, BoutonLien, Carte, Chargement, Message, Titre } from '../components/ui'
import { dateLongue, heure } from '../lib/dates'
import {
  FORMATIONS, VISIBILITES, avecInscription, degradeRubrique, inscriptionOfficielle, estPasse, etatInscriptions, formulesDe, libelleRubrique, oublierEvenements, publicDuType, useEvenements, useTypesEvenements,
} from '../lib/evenements'
import { texteNbJoueurs } from '../lib/inscriptions'
import { erreurEnregistrement, supabase } from '../lib/supabase'

export function DetailEvenement() {
  const { id } = useParams()
  const naviguer = useNavigate()
  const { role } = useAuth()
  const { evenements, erreur } = useEvenements()
  const types = useTypesEvenements()
  const [confirmer, setConfirmer] = useState(false)
  const [erreurSuppr, setErreurSuppr] = useState<string | null>(null)
  const avertissement = (useLocation().state as { avertissement?: string } | null)?.avertissement

  if (erreur) return <Message type="erreur">{erreur}</Message>
  if (!evenements) return <Chargement />
  const e = evenements.find((x) => x.id === id)
  if (!e) return <Message type="erreur">Cet événement n'existe pas ou a été supprimé.</Message>

  const type = types?.find((t) => t.code === e.type_code)
  const etat = etatInscriptions(e, type)
  const passe = estPasse(e)

  const supprimer = async () => {
    const { error } = await supabase.from('events').delete().eq('id', e.id)
    if (error) { setErreurSuppr(erreurEnregistrement(error, 'La suppression a échoué')); return }
    oublierEvenements()
    naviguer(`/calendrier?r=${e.rubrique}`, { replace: true })
  }

  // Une information : petit titre gris au-dessus, valeur en gras.
  const ligne = (titre: string, valeur: string) => (
    <div className="py-2.5 border-b border-mauve/10 last:border-0 flex justify-between gap-4">
      <dt className="text-sm text-gray-600">{titre}</dt>
      <dd className="text-sm font-semibold text-right first-letter:uppercase">{valeur}</dd>
    </div>
  )
  const plusieursJours = e.date_fin && e.date_fin !== e.date_debut
  const blocInformations = e.description && (
    <Carte>
      <h2 className="text-lg font-extrabold text-mauve mb-2">Informations</h2>
      <TexteRiche texte={e.description} className="text-base leading-relaxed" />
    </Carte>
  )

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      {avertissement && <Message type="info">{avertissement}</Message>}

      {/* En-tête mauve de l'événement */}
      <section className="rounded-3xl text-white p-4 shadow-lg shadow-mauve/25" style={{ background: degradeRubrique(e.rubrique) }}>
        <div className="flex gap-3.5 items-center">
          <div className="shrink-0 rounded-xl bg-white/95 p-0.5"><PastilleDate jour={e.date_debut} passe={passe} grande rubrique={e.rubrique} /></div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/75">{type?.libelle ?? libelleRubrique(e.rubrique)}</p>
            <Titre clair>{e.titre}</Titre>
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-1 text-sm text-white/90">
          <p className="flex items-center gap-2 first-letter:uppercase">
            <IconeCalendrier taille={16} />
            <span className="first-letter:uppercase">
              {plusieursJours ? `Du ${dateLongue(e.date_debut)} au ${dateLongue(e.date_fin!)}` : dateLongue(e.date_debut)}
              {e.heure && ` · ${heure(e.heure)}`}
            </span>
          </p>
          {e.lieu && <p className="flex items-center gap-2"><IconeLieu taille={16} />{e.lieu}</p>}
        </div>
        <div className="flex flex-wrap gap-1.5 mt-3 empty:hidden">
          {passe && <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold">Terminé</span>}
          {!passe && etat && (
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${e.inscriptions_possibles ? 'bg-white text-mauve-fonce' : 'bg-white/15'}`}>{etat}</span>
          )}
        </div>
      </section>

      {/* Événement Club : les informations tout en haut */}
      {e.rubrique === 'club' && blocInformations}

      <Carte className="!py-1.5">
        <dl>
          {ligne('Rubrique', libelleRubrique(e.rubrique))}
          {type && e.rubrique !== 'club' && ligne('Inscription', publicDuType(type, e) ?? '')}
          {inscriptionOfficielle(e) && e.formation && ligne('Formation', `${FORMATIONS.find((f) => f.code === e.formation)?.libelle} · infos du capitaine seulement`)}
          {e.rubrique === 'club' && role === 'admin' && ligne('Visible par', VISIBILITES.find((v) => v.code === e.visibilite)?.libelle ?? '')}
          {type && types && type.formules.length > 0 && ligne('Catégories',
            formulesDe(type, types).map((f) => `${f.libelle} (${texteNbJoueurs(f)})`).join(' · '))}
          {type?.format === 'equipe' && type.formules.length === 0 && type.joueurs_min && ligne('Joueurs par équipe',
            type.joueurs_min === type.joueurs_max ? `${type.joueurs_min}` : `${type.joueurs_min} ou ${type.joueurs_max}`)}
          {e.date_limite && ligne('Date limite', dateLongue(e.date_limite))}
        </dl>
      </Carte>

      {inscriptionOfficielle(e) ? <BlocOfficiel evenement={e} />
        : type && <BlocInscription evenement={e} type={type} />}
      {!avecInscription(e, type) && <CartePieces evenement={e} />}
      {e.rubrique === 'club' && <BlocPresence evenement={e} />}
      <div className="flex flex-wrap gap-2">
        <BoutonAgenda evenement={e} />
        {/* Pas de partage d'un événement Club réservé : le lien ne s'ouvrirait pas pour tout le monde. */}
        {(e.rubrique !== 'club' || e.visibilite === 'tous') && (
          <BoutonPartager titre={e.titre} url={`/evenement/${e.id}`}
            texte={`${e.titre} – ${plusieursJours ? `du ${dateLongue(e.date_debut)} au ${dateLongue(e.date_fin!)}` : dateLongue(e.date_debut)}`} />
        )}
      </div>

      {e.rubrique !== 'club' && blocInformations}


      {/* Actions de l'administrateur */}
      {role === 'admin' && (
        <Carte className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold text-mauve">Administration</h2>
          <div className="flex flex-wrap gap-2">
            <BoutonLien to={`/admin/evenements/${e.id}`}>Modifier</BoutonLien>
            <BoutonLien to={`/admin/evenements/nouveau?copie=${e.id}`} variante="secondaire">Dupliquer</BoutonLien>
            <BoutonLien to={`/admin/evenements/${e.id}/affiche`} variante="secondaire">🖨️ Créer l'affiche</BoutonLien>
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
