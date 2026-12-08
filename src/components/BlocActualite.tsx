// Encart « Actualité » de l'accueil : la modification que l'admin a choisi de mettre en avant
// (« Inscriptions ouvertes », « Nouvel article »…) avec l'événement ou l'article concerné.
// Rien de choisi : « Pas d'actualité pour le moment ».
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { useActualite, type EntreeJournal } from '../lib/actualite'
import { categorieArchive, urlMiniature } from '../lib/archives'
import { dateCourte } from '../lib/dates'
import type { Evenement } from '../lib/evenements'
import { supabase } from '../lib/supabase'
import { IconeArchives, IconeChevron, IconeHorloge } from './Icones'

type ArticleCourt = { id: string; titre: string; categorie: string; publie_le: string; photos: string[] }

export function BlocActualite({ evenements, carteEvenement }: {
  evenements: Evenement[] | null
  carteEvenement: (e: Evenement) => ReactNode
}) {
  const { role } = useAuth()
  const { entree } = useActualite()
  const [article, setArticle] = useState<ArticleCourt | null | undefined>(undefined)

  useEffect(() => {
    if (entree?.objet !== 'archive' || !entree.ref_id) { setArticle(undefined); return }
    supabase.from('archives').select('id, titre, categorie, publie_le, photos').eq('id', entree.ref_id).maybeSingle()
      .then(({ data }) => setArticle((data as ArticleCourt | null) ?? null))
  }, [entree])

  if (entree === undefined) return <div className="h-28 rounded-2xl bg-white/10 animate-pulse" />
  const evenement = entree?.objet === 'evenement' && entree.ref_id ? evenements?.find((e) => e.id === entree.ref_id) : undefined
  if (entree?.objet === 'evenement' && entree.ref_id && !evenements) return <div className="h-28 rounded-2xl bg-white/10 animate-pulse" />
  if (entree?.objet === 'archive' && entree.ref_id && article === undefined) return <div className="h-28 rounded-2xl bg-white/10 animate-pulse" />

  let contenu: ReactNode
  if (!entree) {
    contenu = <p className="rounded-2xl bg-white/10 ring-1 ring-white/20 px-4 py-3 text-white/90">Pas d'actualité pour le moment.</p>
  } else if (evenement) {
    contenu = carteEvenement(evenement)
  } else if (article) {
    contenu = <CarteArticle a={article} />
  } else if (entree.objet === 'douze_heures') {
    contenu = (
      <CarteSimple vers="/12-heures" icone={<IconeHorloge taille={30} />} surtitre="12 Heures Boulistes"
        titre={entree.quoi} texte={entree.detail ?? 'Toutes les informations sur la page des 12 Heures.'} />
    )
  } else {
    // Événement supprimé (annulé) ou article retiré : on garde le message.
    contenu = <CarteSimple titre={entree.titre} texte={entree.detail ?? ''} surtitre={entree.objet === 'evenement' ? 'Calendrier' : 'Archives'} />
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-white/75">⭐ Actualité</h2>
        {role === 'admin' && (
          <Link to="/admin/actualite" className="h-8 px-3 -mr-1 rounded-full text-xs font-bold bg-white/15 hover:bg-white/25 grid place-items-center">
            Choisir
          </Link>
        )}
      </div>
      {entree && (
        <p className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="rounded-full bg-white text-mauve-fonce px-3 py-1 text-sm font-extrabold shadow-sm">{entree.quoi}</span>
          {entree.detail && entree.objet === 'evenement' && evenement && (
            <span className="text-sm font-semibold text-white/90">{entree.detail}</span>
          )}
        </p>
      )}
      {contenu}
    </div>
  )
}

function CarteSimple({ vers, icone, surtitre, titre, texte }: { vers?: string; icone?: ReactNode; surtitre: string; titre: string; texte: string }) {
  const interieur = (
    <>
      {icone && <span className="w-[4.5rem] h-[4.5rem] shrink-0 rounded-xl bg-mauve-clair text-mauve grid place-items-center">{icone}</span>}
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-wide text-mauve">{surtitre}</p>
        <p className="font-extrabold text-lg leading-snug">{titre}</p>
        {texte && <p className="text-sm text-gray-600">{texte}</p>}
      </div>
      {vers && <IconeChevron taille={20} className="text-mauve shrink-0" />}
    </>
  )
  const classe = 'flex gap-3.5 items-center rounded-2xl bg-white text-gray-900 p-3 shadow-xl shadow-mauve-nuit/20'
  return vers ? <Link to={vers} className={`${classe} active:scale-[.99] transition`}>{interieur}</Link> : <div className={classe}>{interieur}</div>
}

function CarteArticle({ a }: { a: ArticleCourt }) {
  const c = categorieArchive(a.categorie)
  return (
    <Link to={`/archives/${a.id}`}
      className="flex gap-3.5 items-center rounded-2xl bg-white text-gray-900 p-3 shadow-xl shadow-mauve-nuit/20 active:scale-[.99] transition">
      <div className="w-[4.5rem] h-[4.5rem] shrink-0 rounded-xl overflow-hidden grid place-items-center" style={{ background: c.clair, color: c.couleur }}>
        {a.photos[0] ? <img src={urlMiniature(a.photos[0])} alt="" className="w-full h-full object-cover" /> : <IconeArchives taille={30} />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: c.couleur }}>{c.libelle}</p>
        <p className="font-extrabold text-lg leading-snug line-clamp-2">{a.titre}</p>
        <p className="text-sm text-gray-600">{dateCourte(a.publie_le)}</p>
      </div>
      <IconeChevron taille={20} className="text-mauve shrink-0" />
    </Link>
  )
}
