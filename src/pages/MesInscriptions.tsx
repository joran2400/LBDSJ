// « Mes inscriptions » : les concours où je suis inscrit (par moi ou par un coéquipier).
// Je peux modifier ou annuler celles que j'ai faites, tant que les inscriptions sont ouvertes.
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { PastilleDate } from '../components/CarteEvenement'
import { BoutonsPieces } from '../components/BlocsEvenement'
import { Bouton, BoutonLien, Carte, Chargement, Etiquette, Message, Titre } from '../components/ui'
import { dateLongue, heure } from '../lib/dates'
import { estPasse, inscriptionOfficielle, useEvenements, useTypesEvenements, type Evenement } from '../lib/evenements'
import { annulerInscription, joueursTries, nomComplet, type Inscription } from '../lib/inscriptions'
import { useMesInscriptions } from '../lib/useMesInscriptions'

export function MesInscriptions() {
  const message = (useLocation().state as { message?: string } | null)?.message
  const { inscriptions, erreur, recharger } = useMesInscriptions()
  const { evenements } = useEvenements()
  const { role } = useAuth()
  const [voirPassees, setVoirPassees] = useState(false)

  if (erreur) return <Message type="erreur">{erreur}</Message>
  if (!inscriptions || !evenements) return <Chargement />

  // On associe chaque inscription à son événement, triées par date.
  const liste = inscriptions
    .map((i) => ({ i, e: evenements.find((e) => e.id === i.event_id) }))
    .filter((x): x is { i: Inscription; e: Evenement } => !!x.e)
    .sort((a, b) => a.e.date_debut.localeCompare(b.e.date_debut))
  const aVenir = liste.filter((x) => !estPasse(x.e))
  const passees = liste.filter((x) => estPasse(x.e)).reverse()

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Titre>Mes inscriptions</Titre>
      {(role === 'licencie' || role === 'admin') && (
        <div className="self-start"><BoutonLien to="/documents/remboursements" variante="secondaire">
          📄 Règlement des remboursements de frais
        </BoutonLien></div>
      )}
      {message && <Message type="succes">{message}</Message>}
      {aVenir.length === 0 && (
        <Message type="info">Vous n'êtes inscrit à aucun concours à venir. Les inscriptions se font depuis le calendrier.</Message>
      )}
      {aVenir.map(({ i, e }) => <CarteInscription key={i.id} inscription={i} evenement={e} apresAnnulation={recharger} />)}

      {passees.length > 0 && (
        <Bouton variante="secondaire" className="self-start" onClick={() => setVoirPassees(!voirPassees)}>
          {voirPassees ? 'Cacher les inscriptions passées' : `Voir les inscriptions passées (${passees.length})`}
        </Bouton>
      )}
      {voirPassees && passees.map(({ i, e }) => <CarteInscription key={i.id} inscription={i} evenement={e} />)}
    </div>
  )
}

// Carte d'une inscription (réutilisée sur l'accueil).
export function CarteInscription({ inscription: i, evenement: e, apresAnnulation, compacte = false }: {
  inscription: Inscription; evenement: Evenement; apresAnnulation?: () => void; compacte?: boolean
}) {
  const { profil } = useAuth()
  const types = useTypesEvenements()
  const type = types?.find((t) => t.code === e.type_code)
  const [confirmer, setConfirmer] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const parMoi = i.cree_par === profil?.id
  const modifiable = parMoi && !!e.inscriptions_possibles && !!apresAnnulation
  const joueurs = joueursTries(i)
  const officiel = inscriptionOfficielle(e)

  const annuler = async () => {
    try {
      await annulerInscription(i.id)
      apresAnnulation?.()
    } catch (err) {
      setErreur((err as Error).message)
    }
  }

  return (
    <Carte className="flex flex-col gap-3">
      <Link to={`/evenement/${e.id}`} className="flex items-center gap-3">
        <PastilleDate jour={e.date_debut} passe={estPasse(e)} rubrique={e.rubrique} />
        <div className="min-w-0">
          <p className="font-bold leading-snug">{e.titre}</p>
          <p className="text-sm text-gray-600 first-letter:uppercase">{dateLongue(e.date_debut)}{e.heure && ` · ${heure(e.heure)}`}</p>
        </div>
      </Link>
      {!compacte && type?.format === 'equipe' && (
        <div className="rounded-xl bg-mauve-pale p-3">
          <p className="text-xs font-bold uppercase tracking-wider text-mauve mb-1">
            {i.type_code ? `Équipe · ${types?.find((t) => t.code === i.type_code)?.libelle ?? ''}` : 'Équipe'}
          </p>
          <ul className="flex flex-col gap-0.5">
            {joueurs.map((j) => (
              <li key={j.id} className="text-sm">
                <span className="font-semibold">{nomComplet(j)}</span>
                {j.profile_id === profil?.id && <span className="text-mauve font-semibold"> (vous)</span>}
                {j.capitaine && joueurs.length > 1 && <span className="text-gray-600"> · capitaine</span>}
                {!j.profile_id && j.nom !== 'Membre supprimé' && <span className="text-gray-600"> · {j.club || 'autre club'}</span>}
              </li>
            ))}
          </ul>
          {i.nb_repas > 0 && <p className="text-sm mt-1">{i.nb_repas} repas du midi</p>}
        </div>
      )}
      {officiel && (
        <div className={`rounded-xl px-3 py-2 text-sm ${i.statut === 'attente' ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-mauve-pale'}`}>
          <p className="font-semibold">
            {i.statut === 'attente' ? '⏳ Demande envoyée : le club vous recontactera pour la confirmer' : '✓ Inscription confirmée'}
          </p>
          {i.nb_repas > 0 && <p>{i.nb_repas} repas</p>}
        </div>
      )}
      {type?.format === 'societaire' && (
        <p className="text-sm rounded-xl bg-mauve-pale px-3 py-2">{i.joue ? 'Je joue' : 'Je ne joue pas'} · {i.nb_repas === 0 ? 'pas de repas' : `${i.nb_repas} repas`}</p>
      )}
      {!compacte && <BoutonsPieces evenement={e} />}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {!parMoi && <Etiquette couleur="gris">Inscrit par un coéquipier</Etiquette>}
        {!estPasse(e) && !e.inscriptions_possibles && <Etiquette couleur="gris">Inscriptions fermées</Etiquette>}
      </div>

      {modifiable && !compacte && (
        <div className="flex flex-wrap gap-2 mt-1">
          {!officiel && <BoutonLien to={`/mes-inscriptions/${i.id}`} variante="secondaire">Modifier</BoutonLien>}
          {!confirmer && <Bouton variante="danger" onClick={() => setConfirmer(true)}>Annuler l'inscription</Bouton>}
        </div>
      )}
      {confirmer && (
        <>
          <Message type="erreur">Annuler cette inscription{type?.format === 'equipe' || (officiel && e.formation !== 'simple') ? ' (pour toute l\'équipe)' : ''} ?</Message>
          <div className="flex flex-wrap gap-2">
            <Bouton variante="danger" onClick={annuler}>Oui, annuler</Bouton>
            <Bouton variante="secondaire" onClick={() => setConfirmer(false)}>Non, garder</Bouton>
          </div>
        </>
      )}
      {erreur && <Message type="erreur">{erreur}</Message>}
      {compacte && <BoutonLien to="/mes-inscriptions" variante="secondaire">Voir le détail</BoutonLien>}
    </Carte>
  )
}
