// Petits éléments d'interface réutilisés partout.
// Règles : texte de 16 px, zones à toucher d'au moins 44 px, mauve et blanc uniquement.
import { useEffect, useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'

// ---------- Boutons ----------
type Variante = 'principal' | 'secondaire' | 'danger'

const STYLE_BOUTON: Record<Variante, string> = {
  principal: 'bg-mauve text-white hover:bg-mauve-fonce shadow-sm shadow-mauve/30',
  secondaire: 'bg-white text-mauve ring-1 ring-inset ring-mauve/40 hover:bg-mauve-clair',
  danger: 'bg-white text-erreur ring-1 ring-inset ring-erreur/50 hover:bg-red-50',
}

const BASE_BOUTON =
  'inline-flex items-center justify-center gap-2 min-h-11 px-4 py-2 rounded-xl font-semibold ' +
  'disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-center active:scale-[.98]'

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
  'w-full min-h-11 px-3.5 py-2 rounded-xl border border-gray-300 bg-white ' +
  'focus:border-mauve focus:ring-2 focus:ring-mauve/20 focus:outline-none'

export function Champ({
  libelle, aide, ...props
}: InputHTMLAttributes<HTMLInputElement> & { libelle: string; aide?: string }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-semibold text-sm text-gray-800">{libelle}{props.required && ' *'}</label>
      <input id={id} {...props} className={STYLE_CHAMP} />
      {aide && <p className="text-sm text-gray-600">{aide}</p>}
    </div>
  )
}

export function ZoneTexte({
  libelle, ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { libelle: string }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-semibold text-sm text-gray-800">{libelle}{props.required && ' *'}</label>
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
      <label htmlFor={id} className="font-semibold text-sm text-gray-800">{libelle}{props.required && ' *'}</label>
      <select id={id} {...props} className={STYLE_CHAMP}>{children}</select>
    </div>
  )
}

// Case à cocher (zone cliquable de 44 px).
export function CaseACocher({
  libelle, coche, onChange, aide,
}: { libelle: string; coche: boolean; onChange: (v: boolean) => void; aide?: string }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="flex items-center gap-3 min-h-11 cursor-pointer">
        <input
          id={id}
          type="checkbox"
          checked={coche}
          onChange={(e) => onChange(e.target.checked)}
          className="w-5 h-5 accent-mauve shrink-0"
        />
        <span className="font-semibold">{libelle}</span>
      </label>
      {aide && <p className="text-sm text-gray-600 ml-8">{aide}</p>}
    </div>
  )
}

// Compteur − / + (nombre de repas, d'accompagnants, de places…) : jamais de saisie libre.
export function Compteur({ valeur, changer, libelle, min = 0, max = 50, pas = 1, grandPas, vide }: {
  valeur: number; changer: (n: number) => void; libelle: string; min?: number; max?: number; pas?: number
  // Boutons supplémentaires « −10 / +10 » pour les grands nombres.
  grandPas?: number
  // Texte affiché à la place de la valeur minimale (ex. « Sans limite » pour 0).
  vide?: string
}) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      {grandPas && (
        <Bouton variante="secondaire" className="!px-3 text-sm" aria-label={`${libelle} : ${grandPas} de moins`}
          disabled={valeur <= min} onClick={() => changer(Math.max(min, valeur - grandPas))}>−{grandPas}</Bouton>
      )}
      <Bouton variante="secondaire" className="w-12 !text-xl" aria-label={`${libelle} : un de moins`}
        disabled={valeur <= min} onClick={() => changer(Math.max(min, valeur - pas))}>−</Bouton>
      <span className={`${vide && valeur === min ? 'text-base' : 'text-2xl'} font-extrabold min-w-10 text-center`} aria-live="polite">
        {vide && valeur === min ? vide : valeur}
      </span>
      <Bouton variante="secondaire" className="w-12 !text-xl" aria-label={`${libelle} : un de plus`}
        disabled={valeur >= max} onClick={() => changer(Math.min(max, valeur + pas))}>+</Bouton>
      {grandPas && (
        <Bouton variante="secondaire" className="!px-3 text-sm" aria-label={`${libelle} : ${grandPas} de plus`}
          disabled={valeur >= max} onClick={() => changer(Math.min(max, valeur + grandPas))}>+{grandPas}</Bouton>
      )}
    </div>
  )
}

// Choix entre quelques options présentées comme un sélecteur à segments.
export function ChoixBoutons<T extends string>({
  libelle, valeur, options, onChange,
}: { libelle: string; valeur: T; options: { valeur: T; libelle: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="font-semibold text-sm text-gray-800 mb-1">{libelle}</legend>
      <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-mauve-clair self-start">
        {options.map((o) => (
          <button
            key={o.valeur}
            type="button"
            aria-pressed={valeur === o.valeur}
            onClick={() => onChange(o.valeur)}
            className={`min-h-10 px-4 rounded-lg font-semibold transition-colors ${
              valeur === o.valeur ? 'bg-mauve text-white shadow-sm' : 'text-mauve-fonce hover:bg-white/60'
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
    <div role={type === 'erreur' ? 'alert' : 'status'} className={`border-l-4 rounded-xl px-4 py-3 font-medium ${styles[type]}`}>
      {children}
    </div>
  )
}

export function Chargement({ texte = 'Chargement…' }: { texte?: string }) {
  return <p className="text-mauve font-semibold py-8 text-center animate-pulse" role="status">{texte}</p>
}

// ---------- Mise en page ----------
// Titre principal d'un écran. Il sert aussi de titre à l'onglet du navigateur
// (lu en premier par les lecteurs d'écran).
// « clair » : titre blanc, pour un fond mauve.
export function Titre({ children, clair = false }: { children: ReactNode; clair?: boolean }) {
  const texte = typeof children === 'string' ? children : Array.isArray(children) ? children.join('') : ''
  useEffect(() => {
    document.title = texte ? `${texte} – Boule du St Joseph` : 'Boule du St Joseph'
  }, [texte])
  return <h1 id="titre-page" tabIndex={-1} className={`text-2xl font-extrabold tracking-tight leading-tight focus:outline-none ${clair ? 'text-white' : 'text-mauve-nuit mb-1'}`}>{children}</h1>
}

export function Carte({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl p-4 bg-white shadow-sm ring-1 ring-mauve/10 ${className}`}>{children}</div>
}

// Étiquette discrète (ex. « Licencié », « Désactivé »).
export function Etiquette({ children, couleur = 'mauve' }: { children: ReactNode; couleur?: 'mauve' | 'gris' | 'rouge' }) {
  const c = { mauve: 'bg-mauve-clair text-mauve-fonce', gris: 'bg-gray-200 text-gray-800', rouge: 'bg-red-50 text-erreur' }
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${c[couleur]}`}>{children}</span>
}

// Fenêtre par-dessus l'écran (message important à lire avant de continuer).
export function Fenetre({ titre, children, icone }: { titre: string; children: ReactNode; icone?: string }) {
  useEffect(() => {
    const avant = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = avant }
  }, [])
  return (
    <div className="fixed inset-0 z-[60] bg-mauve-nuit/60 backdrop-blur-sm grid place-items-center p-4" role="presentation">
      <div role="alertdialog" aria-modal="true" aria-labelledby="fenetre-titre"
        className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl flex flex-col gap-3 max-h-[90dvh] overflow-auto">
        {icone && <span className="text-4xl text-center" aria-hidden="true">{icone}</span>}
        <h2 id="fenetre-titre" className="text-xl font-extrabold text-mauve-nuit text-center">{titre}</h2>
        {children}
      </div>
    </div>
  )
}
