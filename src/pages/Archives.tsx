// Archives du club : tous les articles de l'ancien blog (depuis 2013) et les nouveaux.
// Recherche, rubriques, années, et une vue « Photos » qui montre toutes les photos.
// Les filtres sont dans l'adresse (ex. /archives?c=championnats_france&a=2013) :
// le bouton « retour » du téléphone ramène au bon endroit.
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { IdsNouveaux, useIdsNouveaux, useVu } from '../lib/nouveautes'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { IconeArchives, IconeChevron, IconeDocument, IconePhoto, IconeRecherche } from '../components/Icones'
import { BoutonLien, Chargement, Message } from '../components/ui'
import { Visionneuse } from '../components/Visionneuse'
import { dateCourte } from '../lib/dates'
import {
  CATEGORIES_ARCHIVES, categorieArchive, extrait, normaliser, urlFichier, urlMiniature, useArchives,
  type Article, type CategorieArchive,
} from '../lib/archives'

const PAR_PAGE = 30

export function Archives() {
  const { role } = useAuth()
  const { articles, erreur } = useArchives()
  const [params, setParams] = useSearchParams()
  const categorie = (CATEGORIES_ARCHIVES.find((c) => c.code === params.get('c'))?.code ?? 'tout') as CategorieArchive | 'tout'
  const annee = params.get('a') ?? 'tout'
  const vue = params.get('vue') === 'photos' ? 'photos' : 'articles'
  const [recherche, setRecherche] = useState(params.get('q') ?? '')
  const [nombre, setNombre] = useState(() => Number(sessionStorage.getItem('archives-nombre')) || PAR_PAGE)
  // Articles nouveaux (ou avec de nouvelles photos) depuis ma dernière visite.
  const nouveaux = useIdsNouveaux('archive', useVu('archives'))

  useEffect(() => { document.title = 'Archives – Boule du St Joseph' }, [])

  const changer = (cle: string, valeur: string) => {
    const p = new URLSearchParams(params)
    if (valeur === 'tout' || valeur === '' || (cle === 'vue' && valeur === 'articles')) p.delete(cle)
    else p.set(cle, valeur)
    setParams(p, { replace: true })
    setNombre(PAR_PAGE)
  }

  // La recherche est mise dans l'adresse un court instant après la frappe.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get('q') ?? '') !== recherche.trim()) changer('q', recherche.trim())
    }, 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recherche])

  const q = normaliser(params.get('q') ?? '')
  const annees = useMemo(
    () => [...new Set((articles ?? []).map((a) => a.publie_le.slice(0, 4)))].sort().reverse(),
    [articles],
  )
  const index = useMemo(
    () => new Map((articles ?? []).map((a) => [a.id, normaliser(a.titre + ' ' + a.texte)])),
    [articles],
  )
  const filtres = useMemo(() => (articles ?? []).filter((a) =>
    (categorie === 'tout' || a.categorie === categorie) &&
    (annee === 'tout' || a.publie_le.startsWith(annee)) &&
    (!q || q.split(/\s+/).every((mot) => index.get(a.id)!.includes(mot))),
  ), [articles, categorie, annee, q, index])

  const compte = (c: CategorieArchive | 'tout') => (articles ?? []).filter((a) =>
    (c === 'tout' || a.categorie === c) && (annee === 'tout' || a.publie_le.startsWith(annee))).length

  // Revenir d'un article : on retrouve la même position dans la liste.
  useEffect(() => {
    if (!articles) return
    const y = Number(sessionStorage.getItem('archives-defilement'))
    if (y) {
      const t = setTimeout(() => window.scrollTo(0, y), 30)
      sessionStorage.removeItem('archives-defilement')
      return () => clearTimeout(t)
    }
  }, [articles])
  const memoriserPosition = () => {
    sessionStorage.setItem('archives-defilement', String(window.scrollY))
    sessionStorage.setItem('archives-nombre', String(nombre))
  }

  // Chargement progressif : on affiche la suite quand on arrive en bas.
  const fin = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = fin.current
    if (!el) return
    const obs = new IntersectionObserver((e) => { if (e[0].isIntersecting) setNombre((n) => n + PAR_PAGE) }, { rootMargin: '600px' })
    obs.observe(el)
    return () => obs.disconnect()
  }, [filtres, vue])

  const nbPhotos = (articles ?? []).reduce((s, a) => s + a.photos.length, 0)
  const premiereAnnee = annees[annees.length - 1]

  return (
    <IdsNouveaux.Provider value={nouveaux}>
    <div className="flex flex-col gap-4">
      {/* Bandeau */}
      <section className="-mx-4 -mt-5 px-4 pt-5 pb-5 bg-gradient-to-br from-mauve-nuit via-mauve-fonce to-mauve text-white rounded-b-[2rem] shadow-lg shadow-mauve/20 relative overflow-hidden">
        <span className="absolute -right-6 -top-4 opacity-10" aria-hidden="true"><IconeArchives taille={150} /></span>
        <p className="text-white/80 text-sm font-semibold">La mémoire du club</p>
        <h1 id="titre-page" tabIndex={-1} className="text-2xl font-extrabold tracking-tight focus:outline-none">Archives</h1>
        {articles && (
          <p className="text-white/85 text-sm mt-0.5">
            {articles.length} articles · {nbPhotos} photos{premiereAnnee ? ` · depuis ${premiereAnnee}` : ''}
          </p>
        )}
        <label className="mt-4 flex items-center gap-2 rounded-2xl bg-white text-gray-900 px-3.5 h-12 shadow-md focus-within:ring-4 focus-within:ring-white/30">
          <IconeRecherche taille={20} className="text-mauve shrink-0" />
          <span className="sr-only">Rechercher dans les archives</span>
          <input
            type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)}
            placeholder="Rechercher : quadrette, Coco, 2013…"
            className="flex-1 min-w-0 bg-transparent outline-none placeholder:text-gray-400"
          />
        </label>
      </section>

      {/* Quiz : grand bouton bien visible */}
      <Link to="/archives/quiz"
        className="flex items-center gap-4 rounded-2xl p-4 text-white bg-gradient-to-r from-mauve to-mauve-fonce shadow-lg shadow-mauve/30 active:scale-[.99] transition">
        <span className="w-14 h-14 shrink-0 rounded-2xl bg-white/20 grid place-items-center text-4xl" aria-hidden="true">🧠</span>
        <span className="flex-1 min-w-0">
          <span className="block text-xl font-extrabold leading-tight">Quiz du club</span>
          <span className="block text-sm text-white/90">5 questions sur l'histoire de LBDSJ, à vous de jouer !</span>
        </span>
        <IconeChevron taille={24} className="shrink-0" />
      </Link>

      {/* Articles / Photos + bouton admin */}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-mauve-clair" role="group" aria-label="Affichage">
          {(['articles', 'photos'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={vue === v} onClick={() => changer('vue', v)}
              className={`h-9 px-3.5 rounded-lg text-sm font-bold transition-colors ${vue === v ? 'bg-mauve text-white shadow-sm' : 'text-mauve-fonce'}`}>
              {v === 'articles' ? 'Articles' : 'Photos'}
            </button>
          ))}
        </div>
        {role === 'admin' && <BoutonLien to="/archives/nouveau">+ Nouvel article</BoutonLien>}
      </div>

      {/* Rubriques */}
      <nav aria-label="Rubriques" className="defilement-x -mx-4 px-4">
        <div className="flex gap-2 w-max pb-1">
          {([{ code: 'tout', libelle: 'Tout', couleur: '' }, ...CATEGORIES_ARCHIVES] as { code: CategorieArchive | 'tout'; libelle: string; couleur: string }[])
            .map((c) => {
              const actif = c.code === categorie
              return (
                <button key={c.code} type="button" aria-pressed={actif} onClick={() => changer('c', c.code)}
                  style={actif && c.couleur ? { background: c.couleur } : undefined}
                  className={`h-10 px-4 rounded-full text-sm font-bold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                    actif ? 'bg-mauve text-white shadow-md shadow-mauve/30' : 'bg-white text-mauve-fonce ring-1 ring-mauve/20 hover:bg-mauve-clair'}`}>
                  {c.couleur && <span className={`w-2.5 h-2.5 rounded-full ${actif ? 'ring-2 ring-white' : ''}`} style={{ background: c.couleur }} aria-hidden="true" />}
                  {c.libelle}
                  {articles && <span className={`text-xs tabular-nums ${actif ? 'text-white/80' : 'text-gray-500'}`}>{compte(c.code)}</span>}
                </button>
              )
            })}
        </div>
      </nav>

      {/* Années */}
      {annees.length > 1 && (
        <nav aria-label="Années" className="defilement-x -mx-4 px-4 -mt-1">
          <div className="flex gap-1.5 w-max">
            {['tout', ...annees].map((a) => (
              <button key={a} type="button" aria-pressed={a === annee} onClick={() => changer('a', a)}
                className={`h-9 px-3 rounded-lg text-sm font-bold tabular-nums transition-colors ${
                  a === annee ? 'bg-mauve-nuit text-white' : 'text-mauve-fonce hover:bg-mauve-clair'}`}>
                {a === 'tout' ? 'Toutes les années' : a}
              </button>
            ))}
          </div>
        </nav>
      )}

      {erreur && <Message type="erreur">{erreur}</Message>}
      {!articles && !erreur && <Chargement />}
      {articles && articles.length === 0 && <Message type="info">Les archives sont vides pour le moment.</Message>}
      {articles && articles.length > 0 && filtres.length === 0 && (
        <Message type="info">Aucun article ne correspond. Essayez un autre mot ou une autre rubrique.</Message>
      )}

      {vue === 'articles'
        ? <ListeArticles articles={filtres.slice(0, nombre)} miseEnAvant={!q && categorie === 'tout' && annee === 'tout'} auClic={memoriserPosition} />
        : <MurDePhotos articles={filtres} nombre={nombre * 4} auClic={memoriserPosition} />}
      {nombre < (vue === 'articles' ? filtres.length : Infinity) && <div ref={fin} className="h-px" />}
    </div>
    </IdsNouveaux.Provider>
  )
}

// ---------- Liste des articles, groupés par année ----------
function ListeArticles({ articles, miseEnAvant, auClic }: { articles: Article[]; miseEnAvant: boolean; auClic: () => void }) {
  const [une, ...reste] = miseEnAvant ? articles : [undefined, ...articles]
  const groupes: { annee: string; liste: Article[] }[] = []
  for (const a of reste) {
    if (!a) continue
    const an = a.publie_le.slice(0, 4)
    if (groupes.at(-1)?.annee !== an) groupes.push({ annee: an, liste: [] })
    groupes.at(-1)!.liste.push(a)
  }
  return (
    <div className="flex flex-col gap-3">
      {une && <ALaUne a={une} auClic={auClic} />}
      {groupes.map((g) => (
        <section key={g.annee} aria-label={g.annee} className="flex flex-col gap-2.5">
          <h2 className="sticky top-16 z-10 -mx-4 px-4 py-2 bg-mauve-pale/95 backdrop-blur text-sm font-extrabold uppercase tracking-wider text-mauve">
            {g.annee}
          </h2>
          <ul className="grid gap-2.5 md:grid-cols-2">
            {g.liste.map((a) => <li key={a.id}><CarteArticle a={a} auClic={auClic} /></li>)}
          </ul>
        </section>
      ))}
    </div>
  )
}

function PuceCategorie({ code, claire = false }: { code: string; claire?: boolean }) {
  const c = categorieArchive(code)
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide"
      style={claire ? { background: 'rgba(255,255,255,.2)', color: '#fff' } : { background: c.clair, color: c.couleur }}>
      {c.libelle}
    </span>
  )
}

// Le dernier article, en grand.
function ALaUne({ a, auClic }: { a: Article; auClic: () => void }) {
  const c = categorieArchive(a.categorie)
  const nouveau = useContext(IdsNouveaux).has(a.id)
  return (
    <Link to={`/archives/${a.id}`} onClick={auClic}
      className="group block rounded-3xl overflow-hidden shadow-md ring-1 ring-mauve/10 bg-white active:scale-[.99] transition">
      <div className="relative aspect-[16/10] bg-mauve-clair overflow-hidden">
        {a.photos[0]
          ? <img src={urlFichier(a.photos[0])} alt="" className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500" />
          : <div className="w-full h-full" style={{ background: `linear-gradient(135deg, ${c.couleur}, #3E1449)` }} />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-4 text-white">
          <p className="text-[11px] font-bold uppercase tracking-wider text-white/80 mb-1 flex items-center gap-2">Dernier article {nouveau && <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-erreur text-white"><span className="w-1.5 h-1.5 rounded-full bg-white" />Nouveau</span>}</p>
          <p className="text-xl font-extrabold leading-tight">{a.titre}</p>
          <div className="mt-2 flex items-center gap-2 text-sm text-white/85">
            <PuceCategorie code={a.categorie} claire />
            <span>{dateCourte(a.publie_le)}</span>
          </div>
        </div>
      </div>
    </Link>
  )
}

function CarteArticle({ a, auClic }: { a: Article; auClic: () => void }) {
  const c = categorieArchive(a.categorie)
  const resume = extrait(a.texte, 110)
  const nouveau = useContext(IdsNouveaux).has(a.id)
  return (
    <Link to={`/archives/${a.id}`} onClick={auClic}
      className="group flex gap-3 rounded-2xl bg-white p-2.5 shadow-sm ring-1 ring-mauve/10 hover:ring-mauve/30 active:scale-[.99] transition">
      <div className="relative w-24 h-24 shrink-0 rounded-xl overflow-hidden" style={{ background: c.clair }}>
        {a.photos[0]
          ? <img src={urlMiniature(a.photos[0])} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
          : <span className="w-full h-full grid place-items-center" style={{ color: c.couleur }}>
              {a.documents.length ? <IconeDocument taille={30} /> : <IconeArchives taille={30} />}
            </span>}
        {a.photos.length > 1 && (
          <span className="absolute bottom-1 right-1 flex items-center gap-0.5 rounded-md bg-black/60 px-1 py-0.5 text-[10px] font-bold text-white">
            <IconePhoto taille={11} />{a.photos.length}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1 flex flex-col py-0.5">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-bold" style={{ color: c.couleur }}>{c.libelle}</span>
          <span className="text-gray-500">· {dateCourte(a.publie_le)}</span>
          {nouveau && <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-erreur text-white"><span className="w-1.5 h-1.5 rounded-full bg-white" />Nouveau</span>}
        </div>
        <p className="font-bold leading-snug text-gray-900 line-clamp-2 mt-0.5">{a.titre}</p>
        {resume && <p className="text-sm text-gray-600 leading-snug line-clamp-2 mt-0.5">{resume}</p>}
      </div>
      <IconeChevron taille={18} className="self-center text-mauve/40 shrink-0 group-hover:text-mauve" />
    </Link>
  )
}

// ---------- Toutes les photos ----------
function MurDePhotos({ articles, nombre, auClic }: { articles: Article[]; nombre: number; auClic: () => void }) {
  const [ouverte, setOuverte] = useState<number | null>(null)
  const photos = useMemo(
    () => articles.flatMap((a) => a.photos.map((p) => ({ chemin: p, article: a }))),
    [articles],
  )
  if (!photos.length) return null
  const visibles = photos.slice(0, nombre)
  return (
    <>
      <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-1 -mx-2">
        {visibles.map((p, i) => (
          <li key={p.chemin + i}>
            <button type="button" onClick={() => setOuverte(i)} aria-label={`Photo : ${p.article.titre}`}
              className="block w-full aspect-square overflow-hidden rounded-md bg-mauve-clair">
              <img src={urlMiniature(p.chemin)} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover hover:opacity-90" />
            </button>
          </li>
        ))}
      </ul>
      {ouverte !== null && (
        <Visionneuse
          depart={ouverte}
          fermer={() => setOuverte(null)}
          photos={photos.map((p) => ({
            grande: urlFichier(p.chemin),
            legende: (
              <Link to={`/archives/${p.article.id}`} onClick={auClic} className="inline-flex items-center gap-1 font-semibold underline underline-offset-4">
                {p.article.titre} · {dateCourte(p.article.publie_le)} <IconeChevron taille={16} />
              </Link>
            ),
          }))}
        />
      )}
    </>
  )
}
