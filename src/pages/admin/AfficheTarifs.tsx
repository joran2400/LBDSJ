// Admin : affiche « Tarifs » de la buvette. Les prix, le style et les images restent enregistrés
// sur cet appareil : on les retrouve la fois suivante.
import { useEffect, useState } from 'react'
import { AtelierAffiche } from '../../components/AtelierAffiche'
import { Bouton, Carte, Champ, Message, Titre } from '../../components/ui'
import { STYLE_CLUB, dessinerTarifs, type Categorie, type Element, type Style, type Tarifs } from '../../lib/affiche'

const CLE = 'lbdsj-affiche-tarifs'
type Brouillon = { tarifs: Tarifs; style: Style; elements: Element[] }

const liste = (titre: string, ...noms: string[]): Categorie => ({ titre, articles: noms.map((nom) => ({ nom, prix: '' })) })
const MODELE = (): Brouillon => ({
  tarifs: {
    titre: 'Tarifs', sousTitre: 'Buvette', place: 0,
    message: "L'abus d'alcool est dangereux pour la santé, à consommer avec modération.",
    categories: [
      liste('Boissons fraîches', 'Eau', 'Sirop', 'Soda', 'Jus de fruits'),
      liste('Boissons chaudes', 'Café', 'Thé'),
      liste('Bières et vins', 'Bière pression', 'Verre de vin', 'Pastis'),
      liste('À manger', 'Sandwich', 'Frites', 'Gaufre'),
    ],
  },
  style: STYLE_CLUB, elements: [],
})

function lire(): Brouillon {
  try {
    const b = JSON.parse(localStorage.getItem(CLE) ?? 'null') as Brouillon | null
    return b?.tarifs?.categories && b.style && b.elements ? b : MODELE()
  } catch { return MODELE() }
}

export function AfficheTarifs() {
  useEffect(() => { document.title = 'Affiche des tarifs – Boule du St Joseph' }, [])
  const [b, setB] = useState(lire)
  const [alerte, setAlerte] = useState<string | null>(null)
  const { tarifs: t, style, elements } = b
  const majTarifs = (m: Partial<Tarifs>) => setB((x) => ({ ...x, tarifs: { ...x.tarifs, ...m } }))
  const majCat = (i: number, k: Categorie) => majTarifs({ categories: t.categories.map((x, j) => (j === i ? k : x)) })

  useEffect(() => {
    const m = setTimeout(() => {
      try { localStorage.setItem(CLE, JSON.stringify(b)); setAlerte(null) } catch {
        try { localStorage.setItem(CLE, JSON.stringify({ ...b, elements: b.elements.filter((e) => e.type === 'texte') })) } catch { /* plus de place du tout */ }
        setAlerte("Les images sont trop lourdes pour être gardées sur cet appareil : téléchargez l'affiche avant de quitter. Les prix, eux, sont gardés.")
      }
    }, 500)
    return () => clearTimeout(m)
  }, [b])

  const monter = (i: number) => { const l = [...t.categories]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; majTarifs({ categories: l }) }
  const sansPrix = t.categories.flatMap((k) => k.articles).filter((a) => a.nom.trim() && !a.prix.trim()).length
  const champ = 'min-h-11 rounded-lg bg-white ring-1 ring-mauve/30 px-3'

  return (
    <div className="flex flex-col gap-4 max-w-4xl">
      <Titre>Affiche des tarifs</Titre>
      {alerte && <Message type="info">{alerte}</Message>}
      <AtelierAffiche donnees={t} dessiner={dessinerTarifs} style={style} setStyle={(s) => setB((x) => ({ ...x, style: s }))}
        elements={elements} setElements={(e) => setB((x) => ({ ...x, elements: e }))} titre={`${t.titre} ${t.sousTitre}`.trim()} chemin="/" nom="affiche-tarifs.jpg">
        <Carte className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold text-mauve">💶 Prix</h2>
          <p className="text-sm text-gray-600 -mt-2">Écrivez seulement le chiffre : « 2,5 » devient « 2,50 € ». Tout reste enregistré sur cet appareil.</p>
          <div className="grid grid-cols-2 gap-2">
            <Champ libelle="Titre" maxLength={30} value={t.titre} onChange={(x) => majTarifs({ titre: x.target.value })} />
            <Champ libelle="Sous-titre" maxLength={50} value={t.sousTitre} onChange={(x) => majTarifs({ sousTitre: x.target.value })} />
          </div>
          {sansPrix > 0 && <p className="text-sm font-bold text-erreur">{sansPrix} article{sansPrix > 1 ? 's' : ''} sans prix</p>}
          {t.categories.map((k, i) => (
            <fieldset key={i} className="flex flex-col gap-2 rounded-xl bg-mauve-pale p-3 min-w-0">
              <div className="flex items-center gap-1">
                <input aria-label="Nom de la catégorie" maxLength={40} value={k.titre} placeholder="Catégorie" onChange={(x) => majCat(i, { ...k, titre: x.target.value })} className={`${champ} flex-1 min-w-0 font-extrabold text-mauve-fonce`} />
                {i > 0 && <button type="button" aria-label={`Monter ${k.titre}`} onClick={() => monter(i)} className="w-10 h-10 rounded-lg text-mauve">↑</button>}
                <button type="button" aria-label={`Retirer la catégorie ${k.titre}`} className="w-10 h-10 rounded-lg text-erreur"
                  onClick={() => { if (!k.articles.some((a) => a.prix) || window.confirm(`Retirer « ${k.titre} » et ses prix ?`)) majTarifs({ categories: t.categories.filter((_, j) => j !== i) }) }}>🗑️</button>
              </div>
              {k.articles.map((a, j) => {
                const maj = (m: Partial<typeof a>) => majCat(i, { ...k, articles: k.articles.map((y, n) => (n === j ? { ...y, ...m } : y)) })
                return (
                  <div key={j} className="flex items-center gap-1.5">
                    <input aria-label="Article" maxLength={40} value={a.nom} placeholder="Article" onChange={(x) => maj({ nom: x.target.value })} className={`${champ} flex-1 min-w-0`} />
                    <input aria-label={`Prix : ${a.nom}`} maxLength={12} inputMode="decimal" value={a.prix} placeholder="Prix" onChange={(x) => maj({ prix: x.target.value })} className={`${champ} w-20 text-right font-bold`} />
                    <button type="button" aria-label={`Retirer ${a.nom}`} onClick={() => majCat(i, { ...k, articles: k.articles.filter((_, n) => n !== j) })} className="w-9 h-10 rounded-lg text-gray-500">✕</button>
                  </div>
                )
              })}
              <button type="button" onClick={() => majCat(i, { ...k, articles: [...k.articles, { nom: '', prix: '' }] })} className="self-start min-h-10 font-bold text-mauve underline">+ Article</button>
            </fieldset>
          ))}
          <Bouton variante="secondaire" className="self-start" onClick={() => majTarifs({ categories: [...t.categories, liste('', '')] })}>+ Catégorie</Bouton>
          <Champ libelle="Message du bas" maxLength={150} value={t.message} onChange={(x) => majTarifs({ message: x.target.value })} />
          <label className="flex flex-col gap-1 text-sm font-semibold text-gray-800">Place libre en bas (pour une image ou un texte)
            <input type="range" min={0} max={0.4} step={0.02} value={t.place} onChange={(x) => majTarifs({ place: Number(x.target.value) })} className="min-h-8 accent-mauve" />
          </label>
          <button type="button" onClick={() => { if (window.confirm('Tout effacer et repartir du modèle ?')) setB(MODELE()) }} className="self-start min-h-10 text-sm font-semibold text-erreur underline">Repartir du modèle</button>
        </Carte>
      </AtelierAffiche>
    </div>
  )
}
