// Morceaux du détail d'un événement :
//  - BoutonsPieces : boutons « Programme » et « Tirage » (concours officiels : « Tirage », « Menu »
//                    et « Affiche »), grisés tant que l'admin ne les a pas ajoutés
//  - BlocPresence  : événement Club, « Je serai présent / absent » (et la liste des réponses pour l'admin)
//  - BoutonAgenda  : « Ajouter à mon agenda » (iPhone, Android, ordinateur)
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { ICONE_PIECE, LIBELLE_PIECE, cheminPiece, useMaPresence, usePresences, type DetailsPresence, type Presence } from '../lib/club'
import { nomFichier, telechargerCsv, telechargerExcel, type Feuille } from '../lib/inscriptions'
import { estPasse, lienAgenda, piecesDe, type Evenement } from '../lib/evenements'
import { prevenirClub } from '../lib/notifications'
import { Bouton, Carte, Compteur, Message } from './ui'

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

// ---------- Présent / absent (et, si l'admin le demande : conjoint, accompagnants) ----------
export function BlocPresence({ evenement: e }: { evenement: Evenement }) {
  const { role, profil } = useAuth()
  const passe = estPasse(e)
  const membre = role !== 'invite'
  const { present, details, repondre } = useMaPresence(e.id, profil?.id, membre && e.presence_demandee)
  const [brouillon, setBrouillon] = useState<DetailsPresence | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [succes, setSucces] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)
  if (!e.presence_demandee) return null

  const avecDetails = e.presence_conjoint || e.presence_accompagnants
  // Valeurs proposées : la réponse enregistrée, sinon « sans conjoint, 0 accompagnant ».
  const d: DetailsPresence = brouillon ?? {
    avec_conjoint: e.presence_conjoint ? details.avec_conjoint ?? false : null,
    nb_accompagnants: e.presence_accompagnants ? details.nb_accompagnants ?? 0 : null,
  }
  const modifie = present === true && brouillon !== null
    && (brouillon.avec_conjoint !== details.avec_conjoint || brouillon.nb_accompagnants !== details.nb_accompagnants)

  const choisir = async (v: boolean) => {
    setOccupe(true); setErreur(null); setSucces(null)
    try { await repondre(v, d); setBrouillon(null); if (v && avecDetails) setSucces('Réponse enregistrée.') }
    catch (err) { setErreur((err as Error).message) }
    setOccupe(false)
  }
  const changer = (champs: Partial<DetailsPresence>) => { setSucces(null); setBrouillon({ ...d, ...champs }) }

  return (
    <Carte className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold text-mauve">Serez-vous là ?</h2>
      {role === 'invite' && <p>Connectez-vous avec votre compte du club pour répondre.</p>}
      {membre && (
        passe ? (
          <p>{present === true ? `Vous étiez inscrit comme présent${resumeDetails(details)}.` : present === false ? 'Vous aviez répondu absent.' : 'Événement passé.'}</p>
        ) : (
          <>
            {avecDetails && present !== true && (
              <p className="text-sm text-gray-600">
                Si vous êtes présent, indiquez {[e.presence_conjoint && 'si vous venez avec votre conjoint', e.presence_accompagnants && 'votre nombre d’accompagnants'].filter(Boolean).join(' et ')} avant de valider.
              </p>
            )}
            {avecDetails && (
              <DetailsReponse evenement={e} valeur={d} changer={changer} />
            )}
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
            {modifie && (
              <Bouton disabled={occupe} onClick={() => choisir(true)}>Enregistrer ma réponse</Bouton>
            )}
            {succes && !modifie && <Message type="succes">{succes}</Message>}
            <p className="text-sm text-gray-600">
              {present === null ? 'Vous n’avez pas encore répondu.' : ''}
            </p>
          </>
        )
      )}
      {role === 'admin' && <ListePresences evenement={e} />}
      {erreur && <Message type="erreur">{erreur}</Message>}
    </Carte>
  )
}

// « , avec conjoint, 2 accompagnants »
function resumeDetails(d: DetailsPresence): string {
  const morceaux: string[] = []
  if (d.avec_conjoint === true) morceaux.push('avec conjoint')
  if (d.avec_conjoint === false) morceaux.push('sans conjoint')
  if (d.nb_accompagnants != null) morceaux.push(`${d.nb_accompagnants} accompagnant${d.nb_accompagnants > 1 ? 's' : ''}`)
  return morceaux.length ? `, ${morceaux.join(', ')}` : ''
}

function DetailsReponse({ evenement: e, valeur, changer }: {
  evenement: Evenement; valeur: DetailsPresence; changer: (c: Partial<DetailsPresence>) => void
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-mauve-pale p-3">
      {e.presence_conjoint && (
        <div className="flex flex-col gap-1.5">
          <p className="font-semibold">Avec votre conjoint ?</p>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white p-1" role="group" aria-label="Avec votre conjoint ?">
            {([true, false] as const).map((v) => (
              <button key={String(v)} type="button" aria-pressed={valeur.avec_conjoint === v} onClick={() => changer({ avec_conjoint: v })}
                className={`min-h-11 rounded-lg font-bold transition ${valeur.avec_conjoint === v ? 'bg-mauve text-white shadow' : 'text-mauve hover:bg-mauve-clair'}`}>
                {v ? 'Oui' : 'Non'}
              </button>
            ))}
          </div>
        </div>
      )}
      {e.presence_accompagnants && (
        <div className="flex flex-col gap-1.5">
          <p className="font-semibold">Nombre d’accompagnants</p>
          <Compteur valeur={valeur.nb_accompagnants ?? 0} changer={(n) => changer({ nb_accompagnants: n })} libelle="Accompagnants" max={30} />
          <p className="text-sm text-gray-600">
            Personnes qui viennent avec vous, <strong>vous non compris</strong>{e.presence_conjoint ? ' (ni votre conjoint, indiqué au-dessus)' : ''}.
          </p>
        </div>
      )}
    </div>
  )
}

function ListePresences({ evenement: e }: { evenement: Evenement }) {
  const { liste } = usePresences(e.id, true)
  const [relance, setRelance] = useState<{ envoi: boolean; message: string | null; erreur: boolean }>({ envoi: false, message: null, erreur: false })
  if (!liste) return <p className="text-sm text-gray-600">Chargement des réponses…</p>
  const presents = liste.filter((p) => p.present === true)
  const groupes: [string, typeof liste, string][] = [
    ['Présents', presents, 'text-succes'],
    ['Absents', liste.filter((p) => p.present === false), 'text-erreur'],
    ['Pas encore répondu', liste.filter((p) => p.present === null), 'text-gray-600'],
  ]
  const conjoints = presents.filter((p) => p.avec_conjoint).length
  const accompagnants = presents.reduce((s, p) => s + (p.nb_accompagnants ?? 0), 0)
  const avecDetails = e.presence_conjoint || e.presence_accompagnants
  const total = presents.length + conjoints + accompagnants

  // Export Excel / CSV : les présents (avec conjoint et accompagnants si demandés), puis toutes les réponses.
  const feuilles = (): Feuille[] => {
    const titres = ['Nom', 'Prénom', ...(e.presence_conjoint ? ['Conjoint'] : []), ...(e.presence_accompagnants ? ['Accompagnants'] : []), ...(avecDetails ? ['Personnes'] : [])]
    const ligne = (p: Presence) => [p.nom, p.prenom,
      ...(e.presence_conjoint ? [p.avec_conjoint ? 'Oui' : 'Non'] : []),
      ...(e.presence_accompagnants ? [p.nb_accompagnants ?? 0] : []),
      ...(avecDetails ? [1 + (p.avec_conjoint ? 1 : 0) + (p.nb_accompagnants ?? 0)] : [])]
    const totalLigne = avecDetails
      ? [['TOTAL', `${presents.length} présent${presents.length > 1 ? 's' : ''}`, ...(e.presence_conjoint ? [conjoints] : []), ...(e.presence_accompagnants ? [accompagnants] : []), total]]
      : [['TOTAL', presents.length]]
    return [
      { nom: 'Présents', titres, lignes: [...presents.map(ligne), ...totalLigne] },
      { nom: 'Toutes les réponses', titres: ['Nom', 'Prénom', 'Réponse'],
        lignes: liste.map((p) => [p.nom, p.prenom, p.present === true ? 'Présent' : p.present === false ? 'Absent' : 'Pas de réponse']) },
    ]
  }
  // Relance « Pensez à répondre » : notification aux conviés qui n'ont pas encore répondu.
  const sansReponse = liste.filter((p) => p.present === null).length
  const relancer = async () => {
    if (!window.confirm(`Envoyer « Pensez à répondre » aux ${sansReponse} personne${sansReponse > 1 ? 's' : ''} sans réponse ?`)) return
    setRelance({ envoi: true, message: null, erreur: false })
    try {
      const r = await prevenirClub(e.id, 'relance')
      setRelance({ envoi: false, erreur: false, message: r.envoyes
        ? `Relance envoyée (${r.envoyes} téléphone${r.envoyes > 1 ? 's' : ''}). Ceux qui n'ont pas activé les notifications ne la reçoivent pas.`
        : "Personne n'a reçu la relance : les personnes sans réponse n'ont pas activé les notifications." })
    } catch {
      setRelance({ envoi: false, erreur: true, message: "La relance n'a pas pu être envoyée. Vérifiez votre connexion." })
    }
  }
  return (
    <div className="flex flex-col gap-2">
      {!estPasse(e) && sansReponse > 0 && (
        <Bouton variante="secondaire" disabled={relance.envoi} onClick={() => void relancer()}>
          {relance.envoi ? 'Envoi…' : `🔔 Relancer les ${sansReponse} sans réponse`}
        </Bouton>
      )}
      {relance.message && <Message type={relance.erreur ? 'erreur' : 'succes'}>{relance.message}</Message>}
      <div className="flex flex-wrap gap-2">
        <Bouton variante="secondaire" disabled={!liste.length} onClick={() => void telechargerExcel(feuilles(), nomFichier(e, 'presents'))}>⬇️ Présents (Excel)</Bouton>
        <Bouton variante="secondaire" disabled={!liste.length} onClick={() => telechargerCsv(feuilles()[0], nomFichier(e, 'presents'))}>CSV</Bouton>
      </div>
      <p className="font-semibold">
        <span className="text-succes">{groupes[0][1].length} présent{groupes[0][1].length > 1 ? 's' : ''}</span>
        {' · '}<span className="text-erreur">{groupes[1][1].length} absent{groupes[1][1].length > 1 ? 's' : ''}</span>
        {' · '}<span className="text-gray-600">{groupes[2][1].length} sans réponse</span>
      </p>
      {avecDetails && (
        <p className="rounded-xl bg-mauve-clair px-3 py-2 font-semibold text-mauve-fonce">
          👥 {total} personne{total > 1 ? 's' : ''} au total
          <span className="block text-sm font-normal">
            {[`${presents.length} présent${presents.length > 1 ? 's' : ''}`,
              e.presence_conjoint && `${conjoints} conjoint${conjoints > 1 ? 's' : ''}`,
              e.presence_accompagnants && `${accompagnants} accompagnant${accompagnants > 1 ? 's' : ''}`].filter(Boolean).join(' + ')}
          </span>
        </p>
      )}
      {groupes.map(([titre, gens, couleur]) => gens.length > 0 && (
        <details key={titre} open={titre === 'Présents'} className="rounded-xl bg-mauve-pale px-3 py-2">
          <summary className={`font-bold cursor-pointer min-h-8 ${couleur}`}>{titre} ({gens.length})</summary>
          <ul className={`mt-1 text-sm gap-4 ${avecDetails && titre === 'Présents' ? '' : 'columns-2'}`}>
            {gens.map((p) => (
              <li key={p.profile_id}>
                {p.prenom} {p.nom}
                {titre === 'Présents' && avecDetails && <span className="text-gray-600">{resumeDetails(p)}</span>}
              </li>
            ))}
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
