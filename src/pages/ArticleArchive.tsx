// Un article des archives : texte, photos (visionneuse plein écran), documents PDF, vidéos.
// L'administrateur peut le modifier ou le supprimer.
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { IconeChevron, IconeDocument, IconePhoto } from '../components/Icones'
import { Bouton, BoutonLien, Chargement, Message } from '../components/ui'
import { Visionneuse } from '../components/Visionneuse'
import { BoutonPartager } from '../components/BoutonPartager'
import { dateLongue } from '../lib/dates'
import {
  blocsTexte, categorieArchive, effacerFichiers, oublierArchives, urlFichier, urlMiniature, useArchives,
  type Article, type Morceau,
} from '../lib/archives'
import { supabase } from '../lib/supabase'

export function ArticleArchive() {
  const { id } = useParams()
  const naviguer = useNavigate()
  const { role } = useAuth()
  const { articles, erreur } = useArchives()
  const [photo, setPhoto] = useState<number | null>(null)
  const [confirmer, setConfirmer] = useState(false)
  const [erreurSuppr, setErreurSuppr] = useState<string | null>(null)
  const avertissement = (useLocation().state as { avertissement?: string } | null)?.avertissement

  const position = articles?.findIndex((a) => a.id === id) ?? -1
  const a = position >= 0 ? articles![position] : undefined
  useEffect(() => {
    if (a) document.title = `${a.titre} – Archives – Boule du St Joseph`
  }, [a])

  if (erreur) return <Message type="erreur">{erreur}</Message>
  if (!articles) return <Chargement />
  if (!a) return <Message type="erreur">Cet article n'existe pas ou a été supprimé.</Message>

  const c = categorieArchive(a.categorie)
  const plusRecent = position > 0 ? articles[position - 1] : undefined
  const plusAncien = position < articles.length - 1 ? articles[position + 1] : undefined

  const supprimer = async () => {
    const { error } = await supabase.from('archives').delete().eq('id', a.id)
    if (error) { setErreurSuppr('La suppression a échoué. Essayez de vous déconnecter puis de vous reconnecter.'); return }
    await effacerFichiers([...a.photos, ...a.documents.map((d) => d.chemin)])
    oublierArchives()
    naviguer('/archives', { replace: true })
  }

  const [couverture, ...autres] = a.photos

  return (
    <article className="flex flex-col gap-4 max-w-2xl mx-auto w-full">
      {avertissement && <Message type="info">{avertissement}</Message>}

      {/* En-tête */}
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link to={`/archives?c=${c.code}`} className="rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide"
            style={{ background: c.clair, color: c.couleur }}>
            {c.libelle}
          </Link>
          <time dateTime={a.publie_le} className="text-gray-600 first-letter:uppercase">{dateLongue(a.publie_le)}</time>
        </div>
        <h1 id="titre-page" tabIndex={-1} className="text-[1.7rem] leading-tight font-extrabold tracking-tight text-mauve-nuit focus:outline-none">
          {a.titre}
        </h1>
        <div className="self-start">
          <BoutonPartager titre={a.titre} texte={`${a.titre} – La Boule du St Joseph`} url={`/archives/${a.id}`}
            libelle="Partager l'article" />
        </div>
        {role === 'admin' && (
          <div className="flex flex-wrap gap-2 mt-1">
            <BoutonLien variante="secondaire" to={`/archives/${a.id}/modifier`}>Modifier</BoutonLien>
            {confirmer ? (
              <>
                <Bouton variante="danger" onClick={supprimer}>Confirmer la suppression</Bouton>
                <Bouton variante="secondaire" onClick={() => setConfirmer(false)}>Annuler</Bouton>
              </>
            ) : <Bouton variante="danger" onClick={() => setConfirmer(true)}>Supprimer</Bouton>}
          </div>
        )}
        {erreurSuppr && <Message type="erreur">{erreurSuppr}</Message>}
      </header>

      {/* Photo principale, en entier (souvent une affiche) */}
      {couverture && (
        <button type="button" onClick={() => setPhoto(0)} aria-label="Agrandir la photo"
          className="-mx-4 sm:mx-0 sm:rounded-2xl overflow-hidden bg-mauve-nuit/95 grid place-items-center">
          <img src={urlFichier(couverture)} alt="" className="max-h-[75vh] w-auto max-w-full object-contain" />
        </button>
      )}

      {a.texte && <TexteArticle texte={a.texte} />}

      {/* Les autres photos */}
      {autres.length > 0 && (
        <section aria-label="Photos" className="flex flex-col gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-wider text-mauve">
            <IconePhoto taille={18} /> {a.photos.length} photos
          </h2>
          <ul className={`grid gap-1.5 ${autres.length === 1 ? 'grid-cols-1' : autres.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
            {autres.map((p, i) => (
              <li key={p}>
                <button type="button" onClick={() => setPhoto(i + 1)} aria-label={`Photo ${i + 2}`}
                  className={`block w-full overflow-hidden rounded-xl bg-mauve-clair ${autres.length === 1 ? '' : 'aspect-square'}`}>
                  <img src={autres.length === 1 ? urlFichier(p) : urlMiniature(p)} alt="" loading="lazy" decoding="async"
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Documents PDF */}
      {a.documents.length > 0 && (
        <section aria-label="Documents" className="flex flex-col gap-2">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-mauve">Documents</h2>
          <ul className="flex flex-col gap-2">
            {a.documents.map((d) => (
              <li key={d.chemin}>
                <a href={urlFichier(d.chemin)} target="_blank" rel="noreferrer"
                  className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-mauve/10 hover:ring-mauve/30">
                  <span className="w-11 h-11 shrink-0 rounded-xl grid place-items-center" style={{ background: c.clair, color: c.couleur }}>
                    <IconeDocument taille={22} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-bold truncate first-letter:uppercase">{d.nom || 'Document'}</span>
                    <span className="block text-xs text-gray-500">PDF · ouvrir</span>
                  </span>
                  <IconeChevron taille={18} className="text-mauve/50" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Vidéos */}
      {a.videos.map((v) => (
        <div key={v} className="aspect-video rounded-2xl overflow-hidden bg-black shadow-md">
          <iframe src={v} title="Vidéo" className="w-full h-full" allowFullScreen loading="lazy"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" />
        </div>
      ))}

      {/* Articles voisins */}
      <nav aria-label="Autres articles" className="grid grid-cols-2 gap-2 mt-2 pt-4 border-t border-mauve/10">
        {plusAncien ? <Voisin a={plusAncien} sens="ancien" /> : <span />}
        {plusRecent ? <Voisin a={plusRecent} sens="recent" /> : <span />}
      </nav>

      {photo !== null && (
        <Visionneuse depart={photo} fermer={() => setPhoto(null)}
          photos={a.photos.map((p) => ({ grande: urlFichier(p), legende: a.titre }))} />
      )}
    </article>
  )
}

function Voisin({ a, sens }: { a: Article; sens: 'ancien' | 'recent' }) {
  return (
    <Link to={`/archives/${a.id}`} replace
      className={`flex flex-col gap-0.5 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-mauve/10 hover:ring-mauve/30 ${sens === 'recent' ? 'text-right items-end' : ''}`}>
      <span className="text-xs font-bold text-mauve">{sens === 'ancien' ? '‹ Plus ancien' : 'Plus récent ›'}</span>
      <span className="text-sm font-semibold leading-snug line-clamp-2">{a.titre}</span>
    </Link>
  )
}

// Texte de l'article : paragraphes, listes, gras et liens.
export function TexteArticle({ texte }: { texte: string }) {
  const rendu = (m: Morceau, i: number): ReactNode => {
    if (m.type === 'gras') return <strong key={i} className="font-bold text-mauve-nuit">{m.texte}</strong>
    if (m.type === 'lien') {
      return <a key={i} href={m.url} target="_blank" rel="noreferrer" className="text-mauve font-semibold underline underline-offset-2 break-words">{m.texte}</a>
    }
    return m.texte
  }
  return (
    <div className="flex flex-col gap-3 text-[1.05rem] leading-relaxed text-gray-800">
      {blocsTexte(texte).map((b, i) =>
        b.type === 'liste' ? (
          <ul key={i} className="flex flex-col gap-1 pl-1">
            {b.elements.map((el, j) => (
              <li key={j} className="flex gap-2"><span className="text-mauve font-bold">•</span><span>{el.map(rendu)}</span></li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            {b.lignes.map((l, j) => <span key={j}>{j > 0 && <br />}{l.map(rendu)}</span>)}
          </p>
        ),
      )}
    </div>
  )
}
