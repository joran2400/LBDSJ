// Ajouter ou modifier un article des archives (administrateur).
// Les photos sont réduites sur le téléphone puis envoyées tout de suite ;
// celles retirées ne sont effacées du stockage qu'à l'enregistrement.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { IconeFermer } from '../../components/Icones'
import { Bouton, Champ, Chargement, Liste, Message, Titre } from '../../components/ui'
import { ZoneTexteLiens } from '../../components/TexteRiche'
import { aujourdhui } from '../../lib/dates'
import {
  CATEGORIES_ARCHIVES, effacerFichiers, envoyerDocument, envoyerPhoto, lecteurVideo, oublierArchives, urlMiniature,
  type Article, type CategorieArchive, type Document,
} from '../../lib/archives'
import { erreurEnregistrement, supabase } from '../../lib/supabase'
import { OptionsPublication } from '../../components/Notifications'
import { apresPublication } from '../../lib/actualite'

export function FormulaireArchive() {
  const { id } = useParams()
  const naviguer = useNavigate()
  const [charge, setCharge] = useState(!id)
  const [titre, setTitre] = useState('')
  const [categorie, setCategorie] = useState<CategorieArchive>('actualites')
  const [date, setDate] = useState(aujourdhui())
  const [texte, setTexte] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [documents, setDocuments] = useState<Document[]>([])
  const [videos, setVideos] = useState<string[]>([])
  const [lienVideo, setLienVideo] = useState('')
  const [envoi, setEnvoi] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [enregistrement, setEnregistrement] = useState(false)
  const [publication, setPublication] = useState({ prevenir: true, aLaUne: false })
  // Fichiers à effacer à l'enregistrement (retirés) ou à l'abandon (ajoutés puis abandonnés).
  const retires = useRef<string[]>([])
  const ajoutes = useRef<string[]>([])
  const entreePhotos = useRef<HTMLInputElement>(null)
  const entreeDocs = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!id) return
    supabase.from('archives').select('*').eq('id', id).single().then(({ data, error }) => {
      if (error || !data) { setErreur("Cet article n'existe pas ou a été supprimé."); return }
      const a = data as Article
      setTitre(a.titre); setCategorie(a.categorie); setDate(a.publie_le); setTexte(a.texte)
      setPhotos(a.photos); setDocuments(a.documents); setVideos(a.videos)
      setCharge(true)
    })
  }, [id])

  const ajouterPhotos = async (fichiers: FileList | null) => {
    if (!fichiers?.length) return
    setErreur(null)
    const liste = [...fichiers]
    for (let i = 0; i < liste.length; i++) {
      setEnvoi(`Envoi des photos : ${i + 1} / ${liste.length}…`)
      try {
        const chemin = await envoyerPhoto(liste[i])
        ajoutes.current.push(chemin)
        setPhotos((p) => [...p, chemin])
      } catch {
        setErreur(`La photo « ${liste[i].name} » n'a pas pu être envoyée.`)
      }
    }
    setEnvoi(null)
    if (entreePhotos.current) entreePhotos.current.value = ''
  }

  const ajouterDocuments = async (fichiers: FileList | null) => {
    if (!fichiers?.length) return
    setErreur(null)
    for (const f of [...fichiers]) {
      if (f.size > 15 * 1024 * 1024) { setErreur(`« ${f.name} » est trop lourd (15 Mo au maximum).`); continue }
      setEnvoi(`Envoi de « ${f.name} »…`)
      try {
        const d = await envoyerDocument(f)
        ajoutes.current.push(d.chemin)
        setDocuments((l) => [...l, d])
      } catch {
        setErreur(`Le document « ${f.name} » n'a pas pu être envoyé.`)
      }
    }
    setEnvoi(null)
    if (entreeDocs.current) entreeDocs.current.value = ''
  }

  const retirerPhoto = (p: string) => {
    retires.current.push(p)
    setPhotos((l) => l.filter((x) => x !== p))
  }
  const mettreEnPremier = (p: string) => setPhotos((l) => [p, ...l.filter((x) => x !== p)])
  const deplacer = (i: number, d: number) => setPhotos((l) => {
    const n = [...l]; const j = i + d
    if (j < 0 || j >= n.length) return l
    ;[n[i], n[j]] = [n[j], n[i]]
    return n
  })

  const ajouterVideo = () => {
    const v = lecteurVideo(lienVideo)
    if (!v) { setErreur('Ce lien n\'est pas reconnu. Copiez le lien d\'une vidéo YouTube ou Dailymotion.'); return }
    setErreur(null)
    if (!videos.includes(v)) setVideos((l) => [...l, v])
    setLienVideo('')
  }

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    if (!titre.trim()) { setErreur('Le titre est obligatoire.'); return }
    setEnregistrement(true); setErreur(null)
    const valeurs = { titre: titre.trim(), categorie, publie_le: date, texte: texte.trim(), photos, documents, videos }
    const r = id
      ? await supabase.from('archives').update(valeurs).eq('id', id).select('id').single()
      : await supabase.from('archives').insert(valeurs).select('id').single()
    if (r.error || !r.data) {
      setEnregistrement(false)
      setErreur(erreurEnregistrement(r.error, "L'enregistrement a échoué"))
      return
    }
    const encoreUtilises = new Set([...photos, ...documents.map((d) => d.chemin)])
    await effacerFichiers(retires.current.filter((c) => !encoreUtilises.has(c)))
    ajoutes.current = []
    const avertissement = id ? null : await apresPublication('archive', r.data.id, publication)
    oublierArchives()
    naviguer(`/archives/${r.data.id}`, { replace: true, state: avertissement ? { avertissement } : undefined })
  }

  const abandonner = async () => {
    await effacerFichiers(ajoutes.current)
    naviguer(-1)
  }

  if (!charge) return erreur ? <Message type="erreur">{erreur}</Message> : <Chargement />

  return (
    <form onSubmit={enregistrer} className="flex flex-col gap-4 max-w-2xl">
      <Titre>{id ? "Modifier l'article" : 'Nouvel article'}</Titre>

      <Champ libelle="Titre" required value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={200} />
      <div className="grid grid-cols-2 gap-3">
        <Liste libelle="Rubrique" value={categorie} onChange={(e) => setCategorie(e.target.value as CategorieArchive)}>
          {CATEGORIES_ARCHIVES.map((c) => <option key={c.code} value={c.code}>{c.libelle}</option>)}
        </Liste>
        <Champ libelle="Date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
      </div>

      <div className="flex flex-col gap-1">
        <ZoneTexteLiens libelle="Texte" rows={10} value={texte} onChange={setTexte} />
        <p className="text-xs text-gray-600 leading-relaxed">
          Laissez une <b>ligne vide</b> entre deux paragraphes. <b>**mots**</b> pour du gras.
          Une ligne qui commence par <b>-</b> fait une liste. Les adresses web deviennent des liens.
        </p>
      </div>

      {/* Photos */}
      <fieldset className="flex flex-col gap-2">
        <legend className="font-semibold text-sm text-gray-800 mb-1">Photos {photos.length > 0 && `(${photos.length})`}</legend>
        {photos.length > 0 && (
          <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {photos.map((p, i) => (
              <li key={p} className="relative rounded-xl overflow-hidden ring-1 ring-mauve/15 bg-mauve-clair">
                <img src={urlMiniature(p)} alt="" className="w-full aspect-square object-cover" />
                {i === 0 && <span className="absolute top-1 left-1 rounded-md bg-mauve px-1.5 py-0.5 text-[10px] font-bold text-white">Couverture</span>}
                <button type="button" onClick={() => retirerPhoto(p)} aria-label="Retirer cette photo"
                  className="absolute top-1 right-1 w-8 h-8 grid place-items-center rounded-full bg-black/60 text-white">
                  <IconeFermer taille={16} />
                </button>
                <div className="absolute bottom-0 inset-x-0 flex justify-between bg-gradient-to-t from-black/60 to-transparent p-1">
                  <button type="button" onClick={() => deplacer(i, -1)} disabled={i === 0} aria-label="Avancer"
                    className="w-8 h-8 rounded-full text-white font-bold disabled:opacity-30">‹</button>
                  {i > 0 && (
                    <button type="button" onClick={() => mettreEnPremier(p)} className="text-[11px] font-bold text-white px-1">
                      En 1er
                    </button>
                  )}
                  <button type="button" onClick={() => deplacer(i, 1)} disabled={i === photos.length - 1} aria-label="Reculer"
                    className="w-8 h-8 rounded-full text-white font-bold disabled:opacity-30">›</button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <input ref={entreePhotos} type="file" accept="image/*" multiple className="sr-only" id="ajout-photos"
          onChange={(e) => ajouterPhotos(e.target.files)} />
        <label htmlFor="ajout-photos"
          className="self-start inline-flex items-center justify-center min-h-11 px-4 rounded-xl font-semibold bg-white text-mauve ring-1 ring-inset ring-mauve/40 hover:bg-mauve-clair cursor-pointer">
          + Ajouter des photos
        </label>
      </fieldset>

      {/* Documents */}
      <fieldset className="flex flex-col gap-2">
        <legend className="font-semibold text-sm text-gray-800 mb-1">Documents PDF</legend>
        {documents.map((d, i) => (
          <div key={d.chemin} className="flex items-center gap-2">
            <input aria-label="Nom du document" value={d.nom}
              onChange={(e) => setDocuments((l) => l.map((x, j) => (j === i ? { ...x, nom: e.target.value } : x)))}
              className="flex-1 min-h-11 px-3.5 rounded-xl border border-gray-300 focus:border-mauve focus:outline-none" />
            <Bouton variante="danger" onClick={() => { retires.current.push(d.chemin); setDocuments((l) => l.filter((_, j) => j !== i)) }}>
              Retirer
            </Bouton>
          </div>
        ))}
        <input ref={entreeDocs} type="file" accept="application/pdf" multiple className="sr-only" id="ajout-docs"
          onChange={(e) => ajouterDocuments(e.target.files)} />
        <label htmlFor="ajout-docs"
          className="self-start inline-flex items-center justify-center min-h-11 px-4 rounded-xl font-semibold bg-white text-mauve ring-1 ring-inset ring-mauve/40 hover:bg-mauve-clair cursor-pointer">
          + Ajouter un PDF
        </label>
      </fieldset>

      {/* Vidéos */}
      <fieldset className="flex flex-col gap-2">
        <legend className="font-semibold text-sm text-gray-800 mb-1">Vidéos</legend>
        {videos.map((v) => (
          <div key={v} className="flex items-center gap-2">
            <span className="flex-1 min-w-0 truncate text-sm text-gray-700">{v}</span>
            <Bouton variante="danger" onClick={() => setVideos((l) => l.filter((x) => x !== v))}>Retirer</Bouton>
          </div>
        ))}
        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <Champ libelle="Lien YouTube ou Dailymotion" value={lienVideo} onChange={(e) => setLienVideo(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=…" />
          </div>
          <Bouton variante="secondaire" onClick={ajouterVideo} disabled={!lienVideo.trim()}>Ajouter</Bouton>
        </div>
      </fieldset>

      {!id && <OptionsPublication prevenir={publication.prevenir} aLaUne={publication.aLaUne} changer={setPublication} />}

      {envoi && <Message type="info">{envoi}</Message>}
      {erreur && <Message type="erreur">{erreur}</Message>}

      <div className="flex flex-wrap gap-2 sticky bottom-20 md:bottom-4 bg-mauve-pale/95 backdrop-blur py-2 -mx-1 px-1 rounded-xl">
        <Bouton type="submit" disabled={enregistrement || !!envoi}>{enregistrement ? 'Enregistrement…' : 'Enregistrer'}</Bouton>
        <Bouton variante="secondaire" onClick={abandonner} disabled={enregistrement}>Annuler</Bouton>
      </div>
    </form>
  )
}
