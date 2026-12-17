// Document d'un concours affiché dans l'application : programme ou tirage (membres connectés) ;
// concours officiels : tirage, menu du repas et affiche (tout le monde, visiteurs compris).
//   /evenement/:id/programme   /evenement/:id/tirage   /evenement/:id/menu   /evenement/:id/affiche
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { IconeChevron } from '../components/Icones'
import { VisionneuseDocument } from '../components/VisionneusePdf'
import { Chargement, Message, Titre } from '../components/ui'
import { LE_PIECE, LIBELLE_PIECE, cheminPiece, lirePiece, typePiece } from '../lib/club'
import { useEvenements, type PieceConcours as Piece } from '../lib/evenements'

export function PieceConcours() {
  const { id, piece: brut } = useParams()
  const piece: Piece = brut === 'tirage' || brut === 'menu' || brut === 'affiche' ? brut : 'programme'
  const { role } = useAuth()
  const naviguer = useNavigate()
  const { evenements, erreur: erreurEv } = useEvenements()
  const e = evenements?.find((x) => x.id === id)
  const chemin = e ? cheminPiece(e, piece) : null
  const [fichier, setFichier] = useState<Blob | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    if (!chemin) return
    let annule = false
    setFichier(null); setErreur(null)
    lirePiece(chemin).then((f) => { if (!annule) setFichier(f) }, (err) => { if (!annule) setErreur((err as Error).message) })
    return () => { annule = true }
  }, [chemin])

  // Visiteur : seulement les documents des concours officiels.
  if (role === 'invite' && e && e.rubrique !== 'concours_officiels') return <Navigate to="/connexion" replace />

  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <button type="button" onClick={() => (window.history.length > 1 ? naviguer(-1) : naviguer(`/evenement/${id}`))}
        className="self-start min-h-11 flex items-center gap-1 text-mauve font-semibold underline">
        <IconeChevron taille={16} className="rotate-180" /> Retour
      </button>
      {erreurEv && <Message type="erreur">{erreurEv}</Message>}
      {!evenements && !erreurEv && <Chargement />}
      {evenements && !e && <Message type="erreur">Cet événement n'existe pas ou a été supprimé.</Message>}
      {e && (
        <>
          <Titre>{`${LIBELLE_PIECE[piece]} · ${e.titre}`}</Titre>
          {!chemin && <Message type="info"><span className="first-letter:uppercase inline-block">{LE_PIECE[piece]}</span> n'est pas encore disponible.</Message>}
          {erreur && <Message type="erreur">{erreur}</Message>}
          {chemin && !fichier && !erreur && <Chargement texte="Ouverture du document…" />}
          {fichier && (
            <VisionneuseDocument fichier={fichier} titre={`${LIBELLE_PIECE[piece]} ${e.titre}`}
              type={typePiece(e, piece) ?? fichier.type} />
          )}
        </>
      )}
    </div>
  )
}
