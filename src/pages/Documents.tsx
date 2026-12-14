// « Documents » (menu ☰ > Pour moi) : documents du club visibles selon le rôle
// (RIB, règlement des remboursements de frais…). L'admin en dépose et en supprime.
// Les fichiers ne s'ouvrent que dans l'application (pas de bouton de téléchargement).
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { IconeChevron, IconeDocument } from '../components/Icones'
import { VisionneuseDocument } from '../components/VisionneusePdf'
import { Bouton, CaseACocher, Carte, Champ, Chargement, ChoixBoutons, Etiquette, Message, Titre } from '../components/ui'
import { dateCourte } from '../lib/dates'
import {
  CLE_REMBOURSEMENTS, TYPES_ACCEPTES, chargerDocument, deposerDocument, lireFichier, publicDocument, supprimerDocument,
  useDocuments, type DocumentClub,
} from '../lib/documents'
import { prevenirLibre } from '../lib/notifications'

export function Documents() {
  const { role } = useAuth()
  const admin = role === 'admin'
  const { documents, erreur } = useDocuments()
  const [aSupprimer, setASupprimer] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [erreurSuppr, setErreurSuppr] = useState<string | null>(null)

  const supprimer = async (d: DocumentClub) => {
    setErreurSuppr(null)
    try { await supprimerDocument(d); setASupprimer(null); setMessage('Document supprimé.') } catch (e) { setErreurSuppr((e as Error).message) }
  }

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Titre>Documents</Titre>
      {message && <Message type="succes">{message}</Message>}
      {erreur && <Message type="erreur">{erreur}</Message>}
      {erreurSuppr && <Message type="erreur">{erreurSuppr}</Message>}
      {!documents && !erreur && <Chargement />}
      {documents && documents.length === 0 && <Message type="info">Aucun document pour le moment.</Message>}

      {documents && documents.length > 0 && (
        <ul className="rounded-2xl bg-white shadow-sm ring-1 ring-mauve/10 divide-y divide-mauve/10 overflow-hidden">
          {documents.map((d) => (
            <li key={d.id}>
              <Link to={`/documents/${d.id}`} className="flex items-center gap-3 min-h-14 px-3 py-2 hover:bg-mauve-pale">
                <span className="w-10 h-10 rounded-lg bg-mauve-clair text-mauve grid place-items-center shrink-0"><IconeDocument taille={22} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug">{d.titre}</span>
                  {admin && (
                    <span className="block text-sm text-gray-600">
                      {publicDocument(d)} · ajouté le {dateCourte(d.created_at.slice(0, 10))}
                    </span>
                  )}
                  {admin && d.cle === CLE_REMBOURSEMENTS && <span className="block mt-1"><Etiquette>Bouton de « Mes inscriptions »</Etiquette></span>}
                </span>
                <IconeChevron taille={18} className="text-mauve/60 shrink-0" />
              </Link>
              {admin && (
                <div className="flex flex-wrap gap-2 px-3 pb-3 pl-16">
                  {aSupprimer === d.id ? (
                    <>
                      <Bouton variante="danger" onClick={() => supprimer(d)}>Confirmer la suppression</Bouton>
                      <Bouton variante="secondaire" onClick={() => setASupprimer(null)}>Annuler</Bouton>
                    </>
                  ) : (
                    <Bouton variante="secondaire" onClick={() => setASupprimer(d.id)}>Supprimer</Bouton>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {admin && <AjoutDocument apresAjout={(t) => setMessage(t)} />}
    </div>
  )
}

// ---------- Admin : déposer un document ----------
function AjoutDocument({ apresAjout }: { apresAjout: (message: string) => void }) {
  const [fichier, setFichier] = useState<File | null>(null)
  const [titre, setTitre] = useState('')
  const [pour, setPour] = useState<'les2' | 'licencies' | 'societaires'>('les2')
  const [remboursements, setRemboursements] = useState(false)
  const [prevenir, setPrevenir] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const champFichier = useRef<HTMLInputElement>(null)

  const choisir = (f: File | null) => {
    setErreur(null)
    if (f && !TYPES_ACCEPTES.includes(f.type)) { setErreur('Choisissez un PDF ou une image (JPEG, PNG).'); return }
    if (f && f.size > 20 * 1024 * 1024) { setErreur('Le fichier dépasse 20 Mo.'); return }
    setFichier(f)
    if (f && !titre) setTitre(f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim())
  }

  const envoyer = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null)
    if (!fichier) { setErreur('Choisissez le fichier.'); return }
    if (!titre.trim()) { setErreur('Le titre est obligatoire.'); return }
    setEnvoi(true)
    try {
      const d = await deposerDocument(fichier, {
        titre, visible_licencies: pour !== 'societaires', visible_societaires: pour !== 'licencies', remboursements,
      })
      let texte = 'Document ajouté.'
      if (prevenir) {
        try {
          await prevenirLibre({
            titre: `Nouveau document : ${d.titre}`, texte: 'À consulter dans la rubrique Documents.',
            url: `/documents/${d.id}`, pour: pour === 'les2' ? 'membres' : pour,
          })
        } catch { texte = 'Document ajouté, mais la notification n\'a pas fonctionné.' }
      }
      setFichier(null); setTitre(''); setRemboursements(false)
      if (champFichier.current) champFichier.current.value = ''
      apresAjout(texte)
    } catch (err) {
      setErreur((err as Error).message)
    }
    setEnvoi(false)
  }

  return (
    <Carte className="flex flex-col gap-4">
      <h2 className="text-lg font-bold text-mauve">Ajouter un document</h2>
      <form onSubmit={envoyer} className="flex flex-col gap-4" noValidate>
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Fichier (PDF ou image, 20 Mo au plus)</span>
          <input ref={champFichier} type="file" accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => choisir(e.target.files?.[0] ?? null)}
            className="file:mr-3 file:min-h-11 file:px-4 file:rounded-xl file:border-0 file:bg-mauve-clair file:text-mauve file:font-semibold" />
        </label>
        <Champ libelle="Titre" required value={titre} onChange={(e) => setTitre(e.target.value)} />
        <ChoixBoutons libelle="Visible par" valeur={pour} onChange={setPour}
          options={[
            { valeur: 'les2', libelle: 'Les deux' },
            { valeur: 'licencies', libelle: 'Licenciés' },
            { valeur: 'societaires', libelle: 'Sociétaires' },
          ]} />
        <CaseACocher libelle="C'est le règlement des remboursements de frais" coche={remboursements} onChange={setRemboursements}
          aide="Il s'ouvrira avec le bouton de « Mes inscriptions » (remplace l'ancien)." />
        <CaseACocher libelle="🔔 Prévenir par notification" coche={prevenir} onChange={setPrevenir}
          aide="Envoyée seulement aux personnes qui peuvent voir ce document." />
        {erreur && <Message type="erreur">{erreur}</Message>}
        <Bouton type="submit" disabled={envoi}>{envoi ? 'Envoi…' : 'Ajouter le document'}</Bouton>
      </form>
    </Carte>
  )
}

// ---------- Lecture d'un document (/documents/:id ou /documents/remboursements) ----------
export function VoirDocument() {
  const { id } = useParams()
  const naviguer = useNavigate()
  const [doc, setDoc] = useState<DocumentClub | null | undefined>(undefined)
  const [fichier, setFichier] = useState<Blob | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    let annule = false
    chargerDocument(id).then(async (d) => {
      if (annule) return
      setDoc(d)
      if (!d) return
      try { const f = await lireFichier(d); if (!annule) setFichier(f) } catch (e) { if (!annule) setErreur((e as Error).message) }
    })
    return () => { annule = true }
  }, [id])

  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <button type="button" onClick={() => (window.history.length > 1 ? naviguer(-1) : naviguer('/documents'))}
        className="self-start min-h-11 flex items-center gap-1 text-mauve font-semibold underline">
        <IconeChevron taille={16} className="rotate-180" /> Retour
      </button>
      {doc === undefined && <Chargement />}
      {doc === null && <Message type="erreur">Ce document n'existe pas ou ne vous est pas accessible.</Message>}
      {doc && (
        <>
          <Titre>{doc.titre}</Titre>
          {erreur && <Message type="erreur">{erreur}</Message>}
          {!fichier && !erreur && <Chargement texte="Ouverture du document…" />}
          {fichier && <VisionneuseDocument fichier={fichier} type={doc.type_mime} titre={doc.titre} />}
        </>
      )}
    </div>
  )
}
