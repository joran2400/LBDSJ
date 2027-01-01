// Bouton « Partager » : ouvre le menu de partage du téléphone (WhatsApp, SMS, Facebook, e-mail…).
// Avec une image (affiche du 12 Heures), l'image elle-même est envoyée quand le téléphone le permet.
// Sans menu de partage (certains ordinateurs) : le lien est copié.
import { useEffect, useState } from 'react'

export function BoutonPartager({ titre, texte, url, image, libelle = 'Partager' }: {
  titre: string; texte?: string; url: string; image?: string; libelle?: string
}) {
  const [etat, setEtat] = useState<'attente' | 'copie' | null>(null)
  // L'image est préparée à l'avance : le téléphone n'accepte de partager qu'au moment même du toucher.
  const [fichier, setFichier] = useState<File | null>(null)
  useEffect(() => {
    if (!image || !navigator.canShare) return
    let annule = false
    fetch(image).then((r) => r.blob()).then((blob) => {
      const ext = blob.type.split('/')[1] || 'jpg'
      const f = new File([blob], `${titre.normalize('NFD').replace(/[^\w-]+/g, '-').slice(0, 40)}.${ext}`, { type: blob.type })
      if (!annule && navigator.canShare?.({ files: [f] })) setFichier(f)
    }).catch(() => undefined)
    return () => { annule = true }
  }, [image, titre])

  const partager = async () => {
    const lien = new URL(url, window.location.origin).href
    try {
      if (navigator.share) {
        setEtat('attente')
        const fichiers = fichier ? [fichier] : undefined
        // Sans image, le lien part à part (une seule fois) : WhatsApp et Facebook affichent son aperçu.
        await navigator.share(fichiers
          ? { title: titre, text: texte ? `${texte}\n${lien}` : lien, files: fichiers }
          : { title: titre, text: texte, url: lien })
        setEtat(null)
        return
      }
      await navigator.clipboard.writeText(lien)
      setEtat('copie')
      setTimeout(() => setEtat(null), 2500)
    } catch {
      setEtat(null) // partage annulé par la personne
    }
  }

  return (
    <button type="button" onClick={partager} disabled={etat === 'attente'}
      className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl font-semibold bg-white text-mauve ring-1 ring-inset ring-mauve/40 hover:bg-mauve-clair active:scale-[.98] disabled:opacity-60">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
      </svg>
      {etat === 'copie' ? 'Lien copié !' : etat === 'attente' ? 'Préparation…' : libelle}
    </button>
  )
}
