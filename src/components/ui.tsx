// Petits éléments d'interface réutilisés partout.
// Règles : texte ≥ 18 px, boutons ≥ 48 px de haut, mauve et blanc uniquement.
import { useEffect, useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'

// ---------- Boutons ----------
type Variante = 'principal' | 'secondaire' | 'danger'

const STYLE_BOUTON: Record<Variante, string> = {
  principal: 'bg-mauve text-white hover:bg-mauve-fonce border-2 border-mauve',
  secondaire: 'bg-white text-mauve border-2 border-mauve hover:bg-mauve-clair',
  danger: 'bg-white text-erreur border-2 border-erreur hover:bg-red-50',
}

const BASE_BOUTON =
  'inline-flex items-center justify-center gap-2 min-h-12 px-5 py-2 rounded-xl font-semibold text-lg ' +
  'disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-center'

export function Bouton({
  variante = 'principal', pleineLargeur = false, className = '', ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; pleineLargeur?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`${BASE_BOUTON} ${STYLE_BOUTON[variante]} ${pleineLargeur ? 'w-full' : ''} ${className}`}
    />
  )
}

// Lien qui a l'apparence d'un bouton.
export function BoutonLien({
  to, variante = 'principal', pleineLargeur = false, children,
}: { to: string; variante?: Variante; pleineLargeur?: boolean; children: ReactNode }) {
  return (
    <Link to={to} className={`${BASE_BOUTON} ${STYLE_BOUTON[variante]} ${pleineLargeur ? 'w-full' : ''}`}>
      {children}
    </Link>
  )
}

// ---------- Champs de formulaire ----------
const STYLE_CHAMP =
  'w-full min-h-12 px-4 py-2 text-lg rounded-xl border-2 border-gray-400 bg-white ' +
  'focus:border-mauve focus:outline-none'

export function Champ({
  libelle, aide, ...props
}: InputHTMLAttributes<HTMLInputElement> & { libelle: string; aide?: string }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-semibold">{libelle}{props.required && ' *'}</label>
      <input id={id} {...props} className={STYLE_CHAMP} />
      {aide && <p className="text-gray-700">{aide}</p>}
    </div>
  )
}

export function ZoneTexte({
  libelle, ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { libelle: string }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-semibold">{libelle}{props.required && ' *'}</label>
      <textarea id={id} rows={4} {...props} className={STYLE_CHAMP} />
    </div>
  )
}

export function Liste({
  libelle, children, ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { libelle: string }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-semibold">{libelle}{props.required && ' *'}</label>
      <select id={id} {...props} className={STYLE_CHAMP}>{children}</select>
    </div>
  )
}

// Grande case à cocher (zone cliquable de 48 px).
export function CaseACocher({
  libelle, coche, onChange, aide,
}: { libelle: string; coche: boolean; onChange: (v: boolean) => void; aide?: string }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="flex items-center gap-3 min-h-12 cursor-pointer">
        <input
          id={id}
          type="checkbox"
          checked={coche}
          onChange={(e) => onChange(e.target.checked)}
          className="w-7 h-7 accent-mauve shrink-0"
        />
        <span className="font-semibold">{libelle}</span>
      </label>
      {aide && <p className="text-gray-700 ml-10">{aide}</p>}
    </div>
  )
}

// Choix entre quelques options présentées comme de gros boutons.
export function ChoixBoutons<T extends string>({
  libelle, valeur, options, onChange,
}: { libelle: string; valeur: T; options: { valeur: T; libelle: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="font-semibold mb-1">{libelle}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.valeur}
            type="button"
            aria-pressed={valeur === o.valeur}
            onClick={() => onChange(o.valeur)}
            className={`min-h-12 px-5 rounded-xl border-2 border-mauve font-semibold text-lg ${
              valeur === o.valeur ? 'bg-mauve text-white' : 'bg-white text-mauve'
            }`}
          >
            {o.libelle}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

// ---------- Messages ----------
export function Message({ type, children }: { type: 'erreur' | 'succes' | 'info'; children: ReactNode }) {
  const styles = {
    erreur: 'border-erreur text-erreur bg-red-50',
    succes: 'border-succes text-succes bg-green-50',
    info: 'border-mauve text-mauve-fonce bg-mauve-clair',
  }
  return (
    <div role={type === 'erreur' ? 'alert' : 'status'} className={`border-2 rounded-xl px-4 py-3 font-semibold ${styles[type]}`}>
      {children}
    </div>
  )
}

export function Chargement({ texte = 'Chargement…' }: { texte?: string }) {
  return <p className="text-mauve font-semibold py-6 text-center" role="status">{texte}</p>
}

// ---------- Mise en page ----------
// Titre principal d'un écran. Il sert aussi de titre à l'onglet du navigateur
// (lu en premier par les lecteurs d'écran).
export function Titre({ children }: { children: ReactNode }) {
  const texte = typeof children === 'string' ? children : Array.isArray(children) ? children.join('') : ''
  useEffect(() => {
    document.title = texte ? `${texte} – Boule du St Joseph` : 'Boule du St Joseph'
  }, [texte])
  return <h1 id="titre-page" tabIndex={-1} className="text-2xl md:text-3xl font-bold text-mauve mb-4 focus:outline-none">{children}</h1>
}

export function Carte({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`border-2 border-mauve-clair rounded-2xl p-4 bg-white shadow-sm ${className}`}>{children}</div>
}

// Étiquette discrète (ex. « Licencié », « Désactivé »).
export function Etiquette({ children, couleur = 'mauve' }: { children: ReactNode; couleur?: 'mauve' | 'gris' | 'rouge' }) {
  const c = { mauve: 'bg-mauve-clair text-mauve-fonce', gris: 'bg-gray-200 text-gray-800', rouge: 'bg-red-50 text-erreur' }
  return <span className={`inline-block rounded-lg px-2 py-0.5 font-semibold ${c[couleur]}`}>{children}</span>
}
