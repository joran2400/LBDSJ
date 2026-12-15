// Admin : photos déposées sur le mur, à valider ou refuser. L'auteur est prévenu par notification.
import { useState } from 'react'
import { Visionneuse, type PhotoVue } from '../../components/Visionneuse'
import { Bouton, BoutonLien, Chargement, Message, Titre } from '../../components/ui'
import { useMur, type PostMur } from '../../lib/mur'
import { deciderPhoto } from '../../lib/notifications'
import { CartePost } from '../Mur'

export function ModerationMur() {
  const { posts, erreur } = useMur()
  const [vue, setVue] = useState<{ photos: PhotoVue[]; depart: number } | null>(null)
  const attente = (posts ?? []).filter((p) => p.statut === 'attente').reverse() // les plus anciens d'abord

  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <Titre>Mur des photos : à valider</Titre>
      <div className="self-start"><BoutonLien to="/mur" variante="secondaire">Voir le mur</BoutonLien></div>
      {erreur && <Message type="erreur">{erreur}</Message>}
      {!posts && !erreur && <Chargement />}
      {posts && attente.length === 0 && <Message type="info">Aucune photo en attente. Tout est à jour !</Message>}
      {attente.map((p) => (
        <CartePost key={p.id} post={p} ouvrir={setVue} attente actions={<Decision post={p} />} />
      ))}
      {vue && <Visionneuse photos={vue.photos} depart={vue.depart} fermer={() => setVue(null)} />}
    </div>
  )
}

function Decision({ post }: { post: PostMur }) {
  const [refus, setRefus] = useState(false)
  const [motif, setMotif] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const decider = async (d: 'valider' | 'refuser') => {
    setOccupe(true); setErreur(null)
    try { await deciderPhoto(post.id, d, motif) } catch (e) { setErreur((e as Error).message); setOccupe(false) }
    // En cas de succès, la carte disparaît d'elle-même (mise à jour en direct).
  }

  return (
    <div className="flex flex-col gap-2 border-t border-mauve/10 pt-2">
      {!refus ? (
        <div className="grid grid-cols-2 gap-2">
          <Bouton disabled={occupe} onClick={() => decider('valider')}>✓ Valider</Bouton>
          <Bouton variante="danger" disabled={occupe} onClick={() => setRefus(true)}>✕ Refuser</Bouton>
        </div>
      ) : (
        <>
          <label className="flex flex-col gap-1 font-semibold text-sm">
            Motif du refus (facultatif, envoyé à l'auteur)
            <input value={motif} maxLength={200} onChange={(e) => setMotif(e.target.value)}
              className="w-full min-h-11 px-3.5 py-2 rounded-xl border border-gray-300 bg-white font-normal" />
          </label>
          <div className="flex flex-wrap gap-2">
            <Bouton variante="danger" disabled={occupe} onClick={() => decider('refuser')}>Refuser et effacer</Bouton>
            <Bouton variante="secondaire" disabled={occupe} onClick={() => setRefus(false)}>Annuler</Bouton>
          </div>
        </>
      )}
      {erreur && <Message type="erreur">{erreur}</Message>}
    </div>
  )
}
