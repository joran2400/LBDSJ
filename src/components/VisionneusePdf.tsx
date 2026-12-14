// Affiche un document (PDF ou image) DANS l'application, sans bouton de téléchargement.
// Le PDF est dessiné page par page avec pdf.js (chargé seulement quand on ouvre un document).
import { useEffect, useRef, useState } from 'react'
import { Chargement, Message } from './ui'

export function VisionneuseDocument({ fichier, type, titre }: { fichier: Blob; type: string; titre: string }) {
  if (type.startsWith('image/')) return <VisionneuseImage fichier={fichier} titre={titre} />
  return <VisionneusePdf fichier={fichier} />
}

function VisionneuseImage({ fichier, titre }: { fichier: Blob; titre: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const u = URL.createObjectURL(fichier)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [fichier])
  if (!url) return <Chargement />
  return <img src={url} alt={titre} className="w-full rounded-xl shadow-sm ring-1 ring-mauve/10 bg-white"
    onContextMenu={(e) => e.preventDefault()} draggable={false} />
}

function VisionneusePdf({ fichier }: { fichier: Blob }) {
  const zone = useRef<HTMLDivElement>(null)
  const [etat, setEtat] = useState<'chargement' | 'pret' | 'erreur'>('chargement')
  // Agrandir : pages deux fois plus larges (on fait défiler sur le côté).
  const [zoom, setZoom] = useState(1)

  useEffect(() => {
    let annule = false
    const conteneur = zone.current
    async function afficher() {
      const pdfjs = await import('pdfjs-dist')
      const { default: worker } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
      pdfjs.GlobalWorkerOptions.workerSrc = worker
      const pdf = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()) }).promise
      if (annule || !conteneur) return
      conteneur.replaceChildren()
      const largeur = (conteneur.clientWidth || 360) * zoom
      const densite = Math.min(window.devicePixelRatio || 1, 2)
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n)
        if (annule) return
        const base = page.getViewport({ scale: 1 })
        const vue = page.getViewport({ scale: (largeur / base.width) * densite })
        const toile = document.createElement('canvas')
        toile.width = vue.width
        toile.height = vue.height
        toile.className = 'h-auto max-w-none bg-white rounded-xl shadow-sm ring-1 ring-mauve/10'
        toile.style.width = `${zoom * 100}%`
        toile.setAttribute('aria-label', `Page ${n} sur ${pdf.numPages}`)
        toile.addEventListener('contextmenu', (e) => e.preventDefault())
        conteneur.appendChild(toile)
        await page.render({ canvas: toile, viewport: vue }).promise
        if (n === 1) setEtat('pret')
      }
      setEtat('pret')
    }
    afficher().catch(() => { if (!annule) setEtat('erreur') })
    return () => { annule = true }
  }, [fichier, zoom])

  return (
    <>
      {etat === 'pret' && (
        <button type="button" onClick={() => setZoom(zoom === 1 ? 2 : 1)}
          className="self-start min-h-11 px-4 rounded-xl bg-white ring-1 ring-mauve/20 text-mauve font-semibold">
          {zoom === 1 ? '🔍 Agrandir' : '🔍 Taille normale'}
        </button>
      )}
      {etat === 'chargement' && <Chargement texte="Ouverture du document…" />}
      {etat === 'erreur' && <Message type="erreur">Impossible d'afficher ce document.</Message>}
      <div ref={zone} className="flex flex-col gap-3 select-none overflow-x-auto" />
    </>
  )
}
