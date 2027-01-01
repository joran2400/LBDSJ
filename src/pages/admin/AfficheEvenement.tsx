// Admin : affiche A4 d'un événement, remplie toute seule, à modifier puis à imprimer, télécharger ou partager.
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { BoutonPartager } from '../../components/BoutonPartager'
import { Bouton, Carte, Champ, Chargement, Message, Titre } from '../../components/ui'
import { blocDate, dessinerAffiche, type TexteAffiche } from '../../lib/affiche'
import { heure } from '../../lib/dates'
import { useEvenements, type Evenement } from '../../lib/evenements'

export function AfficheEvenement() {
  const { id } = useParams()
  const { evenements, erreur } = useEvenements()
  useEffect(() => { document.title = 'Affiche – Boule du St Joseph' }, [])
  if (erreur) return <Message type="erreur">{erreur}</Message>
  if (!evenements) return <Chargement />
  const e = evenements.find((x) => x.id === id)
  if (!e) return <Message type="erreur">Cet événement n'existe pas ou a été supprimé.</Message>
  return <Atelier key={e.id} e={e} />
}

function Atelier({ e }: { e: Evenement }) {
  // Événement Club réservé : sa page ne s'ouvre pas pour tout le monde, le QR code mène à l'accueil.
  const ouvertATous = e.rubrique !== 'club' || e.visibilite === 'tous'
  const chemin = ouvertATous ? `/evenement/${e.id}` : '/'
  const [t, setT] = useState<TexteAffiche>(() => ({
    dates: blocDate(e.date_debut, e.date_fin), titre: e.titre, horaire: e.heure ? `À partir de ${heure(e.heure)}` : '',
    lieu: e.lieu ?? '', details: '', lien: new URL(chemin, window.location.origin).href,
    invitation: ouvertATous ? 'Scannez : infos et inscription' : "Scannez : l'appli du club",
  }))
  const [url, setUrl] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const cadre = useRef<HTMLIFrameElement>(null)

  // L'aperçu se redessine un instant après la dernière lettre tapée.
  useEffect(() => {
    let annule = false
    const m = setTimeout(() => {
      dessinerAffiche(t).then((b) => { if (!annule) { setErreur(null); setUrl(URL.createObjectURL(b)) } },
        () => { if (!annule) setErreur("L'affiche n'a pas pu être dessinée. Rechargez la page puis réessayez.") })
    }, 350)
    return () => { annule = true; clearTimeout(m) }
  }, [t])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const imprimer = () => {
    const doc = cadre.current?.contentDocument, fen = cadre.current?.contentWindow
    if (!doc || !fen || !url) return
    doc.body.innerHTML = '<style>@page{size:A4 portrait;margin:0}body{margin:0}img{display:block;width:100vw;max-height:100vh;object-fit:contain}</style>'
    const img = doc.createElement('img')
    img.onload = () => { fen.focus(); fen.print() }
    img.src = url
    doc.body.append(img)
  }
  const champ = (cle: 'titre' | 'horaire' | 'lieu' | 'invitation', libelle: string, max: number) => (
    <Champ libelle={libelle} maxLength={max} value={t[cle]} onChange={(x) => setT({ ...t, [cle]: x.target.value })} />
  )
  const nom = `affiche-${e.titre.normalize('NFD').replace(/[^\w]+/g, '-').slice(0, 40)}-${e.date_debut}.jpg`

  return (
    <div className="flex flex-col gap-4 max-w-4xl">
      <Titre>Affiche à imprimer</Titre>
      <div className="grid md:grid-cols-2 gap-4 items-start">
        <div className="flex flex-col gap-3">
          {url ? <img src={url} alt={`Aperçu de l'affiche : ${t.titre}`} className="w-full rounded-xl shadow-md ring-1 ring-mauve/20" /> : !erreur && <Chargement />}
          {erreur && <Message type="erreur">{erreur}</Message>}
          {url && (
            <div className="flex flex-wrap gap-2">
              <Bouton onClick={imprimer}>🖨️ Imprimer</Bouton>
              <a href={url} download={nom} className="inline-flex items-center min-h-11 px-4 rounded-xl font-semibold text-mauve ring-1 ring-mauve/40">⬇️ Télécharger</a>
              <BoutonPartager key={url} titre={t.titre} url={chemin} image={url} libelle="Partager" />
            </div>
          )}
        </div>
        <Carte className="flex flex-col gap-3">
          <p className="text-sm text-gray-600">Ces textes changent seulement l'affiche, pas l'événement. Rien n'est enregistré : téléchargez l'affiche pour la garder.</p>
          {champ('titre', 'Titre', 80)}
          {champ('horaire', 'Horaire', 60)}
          {champ('lieu', 'Lieu', 80)}
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-sm text-gray-800">Texte libre (facultatif)</span>
            <textarea rows={4} maxLength={300} value={t.details} onChange={(x) => setT({ ...t, details: x.target.value })}
              placeholder={'Ex. : Entrée + café + vin compris : 14 €\nRéservation obligatoire'} className="w-full rounded-xl ring-1 ring-mauve/30 p-3" />
          </label>
          {champ('invitation', 'Sous le QR code', 40)}
        </Carte>
      </div>
      <iframe ref={cadre} title="Impression de l'affiche" className="fixed w-0 h-0 border-0 -left-full" aria-hidden="true" tabIndex={-1} />
    </div>
  )
}
