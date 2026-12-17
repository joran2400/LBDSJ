// Morceaux du détail d'un événement :
//  - BoutonsPieces : boutons « Programme » et « Tirage » (concours officiels : « Tirage », « Menu du repas »
//                    et « Affiche »), grisés tant que l'admin ne les a pas ajoutés
//  - BlocPresence  : événement Club, « Je serai présent / absent » (et la liste des réponses pour l'admin)
//  - BoutonAgenda  : « Ajouter à mon agenda » (iPhone, Android, ordinateur)
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { ICONE_PIECE, LIBELLE_PIECE, cheminPiece, useMaPresence, usePresences } from '../lib/club'
import { estPasse, lienAgenda, piecesDe, type Evenement } from '../lib/evenements'
import { Carte, Message } from './ui'

// ---------- Programme et tirage ----------
export function BoutonsPieces({ evenement: e }: { evenement: Evenement }) {
  const { role } = useAuth()
  const pieces = piecesDe(e)
  // Concours officiels : visibles par tout le monde (visiteurs compris).
  if (pieces.length === 0 || (role === 'invite' && e.rubrique !== 'concours_officiels')) return null
  // Trois boutons côte à côte : l'icône au-dessus du nom (plus étroit).
  const trois = pieces.length === 3
  const forme = trois ? 'flex-col gap-0.5 text-sm text-center leading-tight py-2' : 'gap-2'
  return (
    <div className={`grid gap-2 ${trois ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {pieces.map((piece) => {
        const dispo = !!cheminPiece(e, piece)
        const contenu = (
          <>
            <span aria-hidden="true">{ICONE_PIECE[piece]}</span>
            <span>{LIBELLE_PIECE[piece]}</span>
          </>
        )
        return dispo ? (
          <Link key={piece} to={`/evenement/${e.id}/${piece}`}
            className={`inline-flex items-center justify-center ${forme} min-h-11 px-2 rounded-xl font-semibold bg-white text-mauve ring-1 ring-inset ring-mauve/40 hover:bg-mauve-clair active:scale-[.98]`}>
            {contenu}
          </Link>
        ) : (
          <span key={piece} aria-disabled="true" title={`${LIBELLE_PIECE[piece]} pas encore disponible`}
            className="inline-flex flex-col items-center justify-center min-h-11 px-3 py-1 rounded-xl font-semibold bg-gray-100 text-gray-400 cursor-not-allowed">
            <span className={`inline-flex items-center ${forme} !py-0`}>{contenu}</span>
            <span className="text-[11px] font-medium">pas encore disponible</span>
          </span>
        )
      })}
    </div>
  )
}

// Carte des documents pour les événements sans inscription dans l'application (championnats de France,
// concours officiels sans inscription).
export function CartePieces({ evenement: e }: { evenement: Evenement }) {
  const { role } = useAuth()
  if (piecesDe(e).length === 0 || (role === 'invite' && e.rubrique !== 'concours_officiels')) return null
  return (
    <Carte className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold text-mauve">{e.rubrique === 'concours_officiels' ? 'Documents' : 'Programme et tirage'}</h2>
      <BoutonsPieces evenement={e} />
    </Carte>
  )
}

// ---------- Présent / absent ----------
export function BlocPresence({ evenement: e }: { evenement: Evenement }) {
  const { role, profil } = useAuth()
  const passe = estPasse(e)
  const membre = role !== 'invite'
  const { present, repondre } = useMaPresence(e.id, profil?.id, membre && e.presence_demandee)
  const [erreur, setErreur] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)
  if (!e.presence_demandee) return null

  const choisir = async (v: boolean) => {
    setOccupe(true); setErreur(null)
    try { await repondre(v) } catch (err) { setErreur((err as Error).message) }
    setOccupe(false)
  }

  return (
    <Carte className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold text-mauve">Serez-vous là ?</h2>
      {role === 'invite' && <p>Connectez-vous avec votre compte du club pour répondre.</p>}
      {membre && (
        passe ? (
          <p>{present === true ? 'Vous étiez inscrit comme présent.' : present === false ? 'Vous aviez répondu absent.' : 'Événement passé.'}</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Ma réponse">
              {([true, false] as const).map((v) => {
                const choisi = present === v
                return (
                  <button key={String(v)} type="button" disabled={occupe || present === undefined} aria-pressed={choisi}
                    onClick={() => choisir(v)}
                    className={`min-h-12 rounded-xl font-bold transition active:scale-[.98] disabled:opacity-60 ${choisi
                      ? (v ? 'bg-succes text-white shadow' : 'bg-erreur text-white shadow')
                      : 'bg-white ring-1 ring-inset ring-mauve/40 text-mauve hover:bg-mauve-clair'}`}>
                    {v ? '✓ Présent' : '✕ Absent'}
                  </button>
                )
              })}
            </div>
            <p className="text-sm text-gray-600">
              {present === null ? 'Vous n’avez pas encore répondu.' : present === undefined ? '' : 'Vous pouvez changer d’avis jusqu’au jour J.'}
            </p>
          </>
        )
      )}
      {role === 'admin' && <ListePresences eventId={e.id} />}
      {erreur && <Message type="erreur">{erreur}</Message>}
    </Carte>
  )
}

function ListePresences({ eventId }: { eventId: string }) {
  const { liste } = usePresences(eventId, true)
  if (!liste) return <p className="text-sm text-gray-600">Chargement des réponses…</p>
  const groupes: [string, typeof liste, string][] = [
    ['Présents', liste.filter((p) => p.present === true), 'text-succes'],
    ['Absents', liste.filter((p) => p.present === false), 'text-erreur'],
    ['Pas encore répondu', liste.filter((p) => p.present === null), 'text-gray-600'],
  ]
  return (
    <div className="flex flex-col gap-2">
      <p className="font-semibold">
        <span className="text-succes">{groupes[0][1].length} présent{groupes[0][1].length > 1 ? 's' : ''}</span>
        {' · '}<span className="text-erreur">{groupes[1][1].length} absent{groupes[1][1].length > 1 ? 's' : ''}</span>
        {' · '}<span className="text-gray-600">{groupes[2][1].length} sans réponse</span>
      </p>
      {groupes.map(([titre, gens, couleur]) => gens.length > 0 && (
        <details key={titre} open={titre === 'Présents'} className="rounded-xl bg-mauve-pale px-3 py-2">
          <summary className={`font-bold cursor-pointer min-h-8 ${couleur}`}>{titre} ({gens.length})</summary>
          <ul className="mt-1 text-sm columns-2 gap-4">
            {gens.map((p) => <li key={p.profile_id}>{p.prenom} {p.nom}</li>)}
          </ul>
        </details>
      ))}
    </div>
  )
}

// ---------- Ajouter à mon agenda ----------
function systeme(): 'ios' | 'android' | 'autre' {
  const ua = navigator.userAgent
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  if (/android/i.test(ua)) return 'android'
  return 'autre'
}

export function BoutonAgenda({ evenement: e }: { evenement: Evenement }) {
  if (estPasse(e)) return null
  const s = systeme()
  const classe = 'inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl font-semibold bg-white text-mauve ring-1 ring-inset ring-mauve/40 hover:bg-mauve-clair active:scale-[.98]'
  return (
    <div className="flex flex-col gap-1">
      <a href={lienAgenda(e, s === 'android')} target="_blank" rel="noopener noreferrer" className={classe}>
        <span aria-hidden="true">📅</span> Ajouter à mon agenda
      </a>
      {s === 'android' && (
        <a href={lienAgenda(e, false)} target="_blank" rel="noopener noreferrer" className="self-center text-sm text-mauve underline min-h-8 inline-flex items-center">
          Autre agenda (fichier .ics)
        </a>
      )}
    </div>
  )
}
