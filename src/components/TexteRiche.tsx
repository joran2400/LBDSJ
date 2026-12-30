// Texte mis en forme écrit par l'admin (articles, blocs des 12 Heures, descriptions d'événements) :
//  - TexteRiche     : affichage (paragraphes, listes, gras, liens, boutons @[Rubrique])
//  - ZoneTexteLiens : zone de saisie qui propose les rubriques quand on tape « @ »
import { useId, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { blocsTexte, type Morceau } from '../lib/archives'
import { arobaseEnCours, estExterne, suggestionsRubriques, trouverRubrique, type LienRubrique } from '../lib/liensRubriques'
import { IconeChevron, IconeFacebook } from './Icones'

export function TexteRiche({ texte, className = 'text-[1.05rem] leading-relaxed text-gray-800' }: { texte: string; className?: string }) {
  const rendu = (m: Morceau, i: number): ReactNode => {
    if (m.type === 'gras') return <strong key={i} className="font-bold text-mauve-nuit">{m.texte}</strong>
    if (m.type === 'lien') {
      return <a key={i} href={m.url} target="_blank" rel="noreferrer" className="text-mauve font-semibold underline underline-offset-2 break-words">{m.texte}</a>
    }
    if (m.type === 'rubrique') {
      const r = trouverRubrique(m.texte)
      if (!r) return m.texte
      if (estExterne(r.vers)) {
        return (
          <a key={i} href={r.vers} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-full bg-[#E7F0FE] text-[#0B4FB3] font-semibold pl-1 pr-2.5 py-0.5 mx-0.5 ring-1 ring-[#1877F2]/30 hover:bg-[#1877F2] hover:text-white align-baseline no-underline">
            <IconeFacebook taille={18} />{m.texte}<IconeChevron taille={14} />
          </a>
        )
      }
      return (
        <Link key={i} to={r.vers}
          className="inline-flex items-center gap-0.5 rounded-full bg-mauve-clair text-mauve-fonce font-semibold px-2.5 py-0.5 mx-0.5 ring-1 ring-mauve/25 hover:bg-mauve hover:text-white align-baseline no-underline">
          {m.texte.replace(/^(Calendrier|Archives) : /, '')}<IconeChevron taille={14} />
        </Link>
      )
    }
    return m.texte
  }
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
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

const STYLE_CHAMP = 'w-full min-h-11 px-3 py-2.5 rounded-xl border border-gray-300 bg-white text-base focus:outline-none focus:ring-2 focus:ring-mauve focus:border-mauve'

// Zone de texte de l'admin : en tapant « @ », la liste des rubriques s'ouvre ; un toucher sur
// une rubrique écrit @[Nom de la rubrique], qui deviendra un bouton dans le texte affiché.
export function ZoneTexteLiens({ libelle, value, onChange, rows = 4, aide }: {
  libelle: string; value: string; onChange: (v: string) => void; rows?: number; aide?: string
}) {
  const id = useId()
  const zone = useRef<HTMLTextAreaElement>(null)
  const [encours, setEncours] = useState<{ debut: number; tape: string } | null>(null)
  const [choix, setChoix] = useState(0)
  const suggestions = encours ? suggestionsRubriques(encours.tape) : []
  const ouvert = !!encours && suggestions.length > 0

  const analyser = (texte: string, curseur: number) => {
    const a = arobaseEnCours(texte, curseur)
    setEncours(a)
    setChoix(0)
  }

  const inserer = (r: LienRubrique) => {
    if (!encours) return
    const fin = encours.debut + 1 + encours.tape.length
    const ajout = `@[${r.libelle}] `
    const nouveau = value.slice(0, encours.debut) + ajout + value.slice(fin).replace(/^ /, '')
    onChange(nouveau)
    setEncours(null)
    const pos = encours.debut + ajout.length
    requestAnimationFrame(() => { zone.current?.focus(); zone.current?.setSelectionRange(pos, pos) })
  }

  // Bouton « @ Lien vers une rubrique » : écrit « @ » là où se trouve le curseur.
  const ajouterArobase = () => {
    const el = zone.current
    const pos = el ? el.selectionStart ?? value.length : value.length
    const avant = value.slice(0, pos)
    const ajout = (avant && !/\s$/.test(avant) ? ' ' : '') + '@'
    const nouveau = avant + ajout + value.slice(pos)
    onChange(nouveau)
    const curseur = pos + ajout.length
    setEncours({ debut: curseur - 1, tape: '' })
    setChoix(0)
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(curseur, curseur) })
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-end justify-between gap-2">
        <label htmlFor={id} className="font-semibold text-sm text-gray-800">{libelle}</label>
        <button type="button" onClick={ajouterArobase} className="text-sm font-semibold text-mauve underline min-h-9 shrink-0">
          @ Lien vers une rubrique
        </button>
      </div>
      <div className="relative">
        <textarea id={id} ref={zone} rows={rows} value={value} className={STYLE_CHAMP}
          aria-autocomplete="list" aria-expanded={ouvert}
          onChange={(e) => { onChange(e.target.value); analyser(e.target.value, e.target.selectionStart ?? e.target.value.length) }}
          onClick={(e) => analyser(e.currentTarget.value, e.currentTarget.selectionStart ?? 0)}
          onBlur={() => setTimeout(() => setEncours(null), 200)}
          onKeyDown={(e) => {
            if (!ouvert) return
            if (e.key === 'ArrowDown') { e.preventDefault(); setChoix((c) => (c + 1) % suggestions.length) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setChoix((c) => (c - 1 + suggestions.length) % suggestions.length) }
            else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); inserer(suggestions[choix]) }
            else if (e.key === 'Escape') setEncours(null)
          }} />
        {ouvert && (
          <ul role="listbox" className="absolute z-20 left-0 right-0 mt-1 max-h-64 overflow-auto rounded-xl bg-white shadow-lg ring-1 ring-mauve/20 py-1">
            {suggestions.map((r, i) => (
              <li key={r.vers} role="option" aria-selected={i === choix}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => inserer(r)}
                  className={`w-full text-left px-3 min-h-11 flex items-center gap-2 ${i === choix ? 'bg-mauve-clair' : 'hover:bg-mauve-pale'}`}>
                  <span className="text-mauve font-bold">@</span>
                  <span className="font-semibold">{r.libelle}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-sm text-gray-600">
        {aide ? `${aide} ` : ''}Tapez <b>@</b> puis le nom d'une rubrique (ex. « @arch », « @facebook ») pour mettre un bouton qui l'ouvre.
      </p>
    </div>
  )
}
