// Page « Plus » : toutes les rubriques, comme dans le menu ☰ (gardée pour les anciens liens).
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { IconeChevron } from '../components/Icones'
import { sectionsMenu } from '../components/menu'
import { estExterne } from '../lib/liensRubriques'
import { Titre } from '../components/ui'

export function Plus() {
  const { role } = useAuth()
  return (
    <div className="flex flex-col gap-4 max-w-md">
      <Titre>Menu</Titre>
      {sectionsMenu(role).map((s) => (
        <section key={s.titre}>
          <h2 className="px-1 pb-1 text-xs font-bold uppercase tracking-wider text-mauve/70">{s.titre}</h2>
          <ul className="rounded-2xl bg-white shadow-sm ring-1 ring-mauve/10 divide-y divide-mauve/10 overflow-hidden">
            {s.entrees.map((l) => (
              <li key={l.vers}>
                {estExterne(l.vers) ? (
                  <a href={l.vers} target="_blank" rel="noreferrer" className="flex items-center gap-3 min-h-13 px-3 py-2 font-semibold hover:bg-mauve-pale">
                    <span className="w-9 h-9 rounded-lg bg-mauve-clair grid place-items-center">{l.icone(22)}</span>
                    <span className="flex-1">{l.libelle}</span>
                    <IconeChevron taille={18} className="text-mauve/40" />
                  </a>
                ) : (
                  <Link to={l.vers} className="flex items-center gap-3 min-h-13 px-3 py-2 font-semibold hover:bg-mauve-pale">
                    <span className="w-9 h-9 rounded-lg bg-mauve-clair text-mauve grid place-items-center">{l.icone(20)}</span>
                    <span className="flex-1">{l.libelle}</span>
                    <IconeChevron taille={18} className="text-mauve/40" />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
