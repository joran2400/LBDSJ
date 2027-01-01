// Atelier commun aux affiches : aperçu en direct, style (police, couleur, fond), images et textes
// à déplacer au doigt sur l'aperçu, puis imprimer, télécharger ou partager.
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import {
  COULEURS, FONDS, H, L, POLICES, dessinerElements, lireImage, preparer, type Cadre, type Element, type Style,
} from '../lib/affiche'
import { BoutonPartager } from './BoutonPartager'
import { Bouton, Carte, Message } from './ui'

const MAX_ELEMENTS = 8

export function AtelierAffiche<T>({ donnees, dessiner, style, setStyle, elements, setElements, nom, titre, chemin, children }: {
  donnees: T; dessiner: (c: HTMLCanvasElement, d: T, s: Style) => void // (fonction fixe, hors du composant)
  style: Style; setStyle: (s: Style) => void
  elements: Element[]; setElements: (e: Element[]) => void
  nom: string; titre: string; chemin: string; children: ReactNode
}) {
  const toile = useRef<HTMLCanvasElement>(null), boite = useRef<HTMLDivElement>(null), cadreImpression = useRef<HTMLIFrameElement>(null)
  const [cadres, setCadres] = useState<Cadre[]>([])
  const [url, setUrl] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [choisi, setChoisi] = useState<string | null>(null)
  const prise = useRef<{ id: string; dx: number; dy: number } | null>(null)

  // L'aperçu se redessine à chaque changement ; l'image à imprimer, un instant après le dernier.
  useEffect(() => {
    let annule = false, m: ReturnType<typeof setTimeout> | undefined
    setUrl(null)
    preparer(style, elements).then(() => {
      const c = toile.current
      if (annule || !c) return
      dessiner(c, donnees, style)
      setCadres(dessinerElements(c, style, elements))
      setErreur(null)
      m = setTimeout(() => c.toBlob((b) => { if (b && !annule) setUrl(URL.createObjectURL(b)) }, 'image/jpeg', 0.92), 400)
    }).catch(() => { if (!annule) setErreur("L'affiche n'a pas pu être dessinée. Vérifiez votre connexion puis réessayez.") })
    return () => { annule = true; clearTimeout(m) }
  }, [donnees, dessiner, style, elements])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const modifier = (id: string, m: Partial<Element>) => setElements(elements.map((e) => (e.id === id ? { ...e, ...m } : e)))
  const ajouter = (e: Omit<Element, 'id'>) => { const id = crypto.randomUUID(); setElements([...elements, { ...e, id }]); setChoisi(id) }
  const ajouterImage = async (f: File | undefined) => {
    if (!f) return
    setErreur(null)
    try { ajouter({ type: 'image', contenu: await lireImage(f), x: 0.5, y: 0.72, taille: 0.3 }) }
    catch { setErreur("Cette image n'a pas pu être lue. Choisissez une photo JPG ou PNG.") }
  }

  // Déplacement au doigt (ou à la souris).
  const point = (ev: PointerEvent) => { const r = boite.current!.getBoundingClientRect(); return { x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height } }
  const borne = (v: number) => Math.min(1, Math.max(0, v))
  const saisir = (ev: PointerEvent, e: Element) => {
    ev.currentTarget.setPointerCapture(ev.pointerId)
    const p = point(ev); prise.current = { id: e.id, dx: e.x - p.x, dy: e.y - p.y }; setChoisi(e.id)
  }
  const bouger = (ev: PointerEvent) => {
    const g = prise.current
    if (!g) return
    const p = point(ev); modifier(g.id, { x: borne(p.x + g.dx), y: borne(p.y + g.dy) })
  }
  const lacher = () => { prise.current = null }

  const imprimer = () => {
    const doc = cadreImpression.current?.contentDocument, fen = cadreImpression.current?.contentWindow
    if (!doc || !fen || !url) return
    doc.body.innerHTML = '<style>@page{size:A4 portrait;margin:0}body{margin:0}img{display:block;width:100vw;max-height:100vh;object-fit:contain}</style>'
    const img = doc.createElement('img')
    img.onload = () => { fen.focus(); fen.print() }
    img.src = url
    doc.body.append(img)
  }

  const pastille = (actif: boolean) => `min-h-11 px-3 rounded-xl ring-1 transition ${actif ? 'ring-2 ring-mauve bg-mauve-clair text-mauve-fonce' : 'ring-mauve/25 bg-white text-gray-800'}`
  return (
    <div className="grid md:grid-cols-2 gap-4 items-start">
      <div className="flex flex-col gap-3 md:sticky md:top-20">
        <div ref={boite} className="relative rounded-xl overflow-hidden shadow-md ring-1 ring-mauve/20 select-none" style={{ aspectRatio: `${L} / ${H}` }}>
          <canvas ref={toile} className="block w-full h-full" role="img" aria-label={`Aperçu de l'affiche : ${titre}`} />
          {elements.map((e) => {
            const c = cadres.find((x) => x.id === e.id)
            return c && (
              <div key={e.id} onPointerDown={(ev) => saisir(ev, e)} onPointerMove={bouger} onPointerUp={lacher} onPointerCancel={lacher}
                className={`absolute cursor-move touch-none rounded-md border-2 border-dashed ${choisi === e.id ? 'border-mauve bg-mauve/10' : 'border-mauve/40'}`}
                style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.l * 100}%`, height: `${c.h * 100}%` }} />
            )
          })}
        </div>
        {elements.length > 0 && <p className="text-sm text-gray-600 -mt-1">👆 Faites glisser les images et les textes sur l'affiche. Les pointillés ne s'impriment pas.</p>}
        {erreur && <Message type="erreur">{erreur}</Message>}
        <div className="flex flex-wrap gap-2">
          <Bouton onClick={imprimer} disabled={!url}>🖨️ Imprimer</Bouton>
          <a href={url ?? undefined} download={nom} aria-disabled={!url} className={`inline-flex items-center min-h-11 px-4 rounded-xl font-semibold text-mauve ring-1 ring-mauve/40 ${url ? '' : 'opacity-50 pointer-events-none'}`}>⬇️ Télécharger</a>
          {url && <BoutonPartager key={url} titre={titre} url={chemin} image={url} libelle="Partager" />}
        </div>
      </div>

      <div className="flex flex-col gap-4 min-w-0">
        {children}

        <Carte className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold text-mauve">🎨 Style</h2>
          <div className="flex flex-col gap-1.5" role="group" aria-label="Police">
            <span className="font-semibold text-sm text-gray-800">Police</span>
            <div className="flex flex-wrap gap-2">
              {POLICES.map((p) => <button key={p.code} type="button" aria-pressed={style.police === p.code} onClick={() => setStyle({ ...style, police: p.code })} className={`${pastille(style.police === p.code)} font-bold`}>{p.libelle}</button>)}
            </div>
          </div>
          <div className="flex flex-col gap-1.5" role="group" aria-label="Couleur">
            <span className="font-semibold text-sm text-gray-800">Couleur</span>
            <div className="flex flex-wrap items-center gap-2">
              {COULEURS.map((c) => (
                <button key={c} type="button" aria-label={`Couleur ${c}`} aria-pressed={style.couleur === c} onClick={() => setStyle({ ...style, couleur: c })}
                  className={`w-10 h-10 rounded-full ring-offset-2 ${style.couleur === c ? 'ring-3 ring-mauve' : 'ring-1 ring-black/15'}`} style={{ background: c }} />
              ))}
              <label className="inline-flex items-center gap-2 min-h-10 text-sm font-semibold text-mauve">
                <input type="color" value={style.couleur} onChange={(e) => setStyle({ ...style, couleur: e.target.value })} className="w-10 h-10 rounded-lg" />Autre
              </label>
            </div>
          </div>
          <div className="flex flex-col gap-1.5" role="group" aria-label="Fond">
            <span className="font-semibold text-sm text-gray-800">Fond</span>
            <div className="flex flex-wrap gap-2">
              {FONDS.map((f) => (
                <button key={f.code} type="button" aria-pressed={style.fond === f.code} onClick={() => setStyle({ ...style, fond: f.code })} className={`${pastille(style.fond === f.code)} inline-flex items-center gap-2 font-bold`}>
                  <span className="w-5 h-5 rounded ring-1 ring-black/20" style={{ background: f.couleur }} aria-hidden="true" />{f.libelle}
                </button>
              ))}
            </div>
          </div>
        </Carte>

        <Carte className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold text-mauve">🖼️ Images et textes à poser</h2>
          {elements.map((e, i) => (
            <div key={e.id} className={`flex flex-col gap-2 rounded-xl p-3 ${choisi === e.id ? 'bg-mauve-clair ring-1 ring-mauve/40' : 'bg-mauve-pale'}`} onFocus={() => setChoisi(e.id)}>
              <div className="flex items-center gap-3">
                {e.type === 'image'
                  ? <><img src={e.contenu} alt="" className="w-12 h-12 object-contain rounded bg-white" /><span className="flex-1 font-semibold">Image {i + 1}</span></>
                  : <textarea rows={2} maxLength={120} aria-label="Texte à poser" value={e.contenu} onChange={(x) => modifier(e.id, { contenu: x.target.value })} className="flex-1 min-w-0 rounded-lg bg-white ring-1 ring-mauve/30 p-2" />}
                {e.type === 'texte' && <input type="color" aria-label="Couleur du texte" value={e.couleur ?? style.couleur} onChange={(x) => modifier(e.id, { couleur: x.target.value })} className="w-10 h-10 shrink-0" />}
                <button type="button" aria-label="Retirer" onClick={() => setElements(elements.filter((x) => x.id !== e.id))} className="w-10 h-10 shrink-0 rounded-lg text-erreur hover:bg-white">🗑️</button>
              </div>
              <label className="flex items-center gap-3 text-sm font-semibold">Taille
                <input type="range" className="flex-1 min-h-8 accent-mauve" step={0.005} min={e.type === 'image' ? 0.08 : 0.02} max={e.type === 'image' ? 1 : 0.16} value={e.taille} onChange={(x) => modifier(e.id, { taille: Number(x.target.value) })} />
              </label>
            </div>
          ))}
          {elements.length < MAX_ELEMENTS ? (
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center min-h-11 px-4 rounded-xl font-semibold text-mauve ring-1 ring-mauve/40 cursor-pointer focus-within:ring-2">
                + Image (JPG, PNG)
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(x) => { void ajouterImage(x.target.files?.[0]); x.target.value = '' }} />
              </label>
              <Bouton variante="secondaire" onClick={() => ajouter({ type: 'texte', contenu: 'Votre texte', x: 0.5, y: 0.68, taille: 0.05 })}>+ Texte</Bouton>
            </div>
          ) : <p className="text-sm text-gray-600">{MAX_ELEMENTS} éléments au maximum.</p>}
        </Carte>
      </div>
      <iframe ref={cadreImpression} title="Impression de l'affiche" className="fixed w-0 h-0 border-0 -left-full" aria-hidden="true" tabIndex={-1} />
    </div>
  )
}
