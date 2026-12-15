// Programme ou tirage d'un concours, affiché dans l'application (membres connectés).
//   /evenement/:id/programme   /evenement/:id/tirage
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { IconeChevron } from '../components/Icones'
import { VisionneuseDocument } from '../components/VisionneusePdf'
import { Chargement, Message, Titre } from '../components/ui'
import { LIBELLE_PIECE, cheminPiece, lirePiece } from '../lib/club'
import { useEvenements, type PieceConcours as Piece } from '../lib/evenements'

export function PieceConcours() {
  const { id, piece: brut } = useParams()
  const piece: Piece = brut === 'tirage' ? 'tirage' : 'programme'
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
          {!chemin && <Message type="info">Le {piece} n'est pas encore disponible.</Message>}
          {erreur && <Message type="erreur">{erreur}</Message>}
          {chemin && !fichier && !erreur && <Chargement texte="Ouverture du document…" />}
          {fichier && (
            <VisionneuseDocument fichier={fichier} titre={`${LIBELLE_PIECE[piece]} ${e.titre}`}
              type={(piece === 'programme' ? e.programme_type : e.tirage_type) ?? fichier.type} />
          )}
        </>
      )}
    </div>
  )
}
