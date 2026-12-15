// Admin : choix des personnes conviées à un événement Club (licenciés et sociétaires).
import { useEffect, useMemo, useState } from 'react'
import { chargerMembres, type MembreClub } from '../lib/inscriptions'
import { Chargement } from './ui'

export function ChoixInvites({ choisis, changer }: { choisis: string[]; changer: (ids: string[]) => void }) {
  const [membres, setMembres] = useState<MembreClub[] | null>(null)
  const [recherche, setRecherche] = useState('')
  useEffect(() => { void chargerMembres().then((l) => setMembres(l.filter((m) => m.role !== 'admin'))) }, [])

  const visibles = useMemo(() => {
    const simple = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    const r = simple(recherche.trim())
    return (membres ?? []).filter((m) => !r || simple(`${m.nom} ${m.prenom}`).includes(r))
  }, [membres, recherche])

  if (!membres) return <Chargement texte="Chargement des membres…" />

  const basculer = (id: string) => changer(choisis.includes(id) ? choisis.filter((x) => x !== id) : [...choisis, id])
  const ajouterGroupe = (role: MembreClub['role']) =>
    changer([...new Set([...choisis, ...membres.filter((m) => m.role === role).map((m) => m.id)])])

  return (
    <div className="flex flex-col gap-2">
      <p className="font-semibold text-sm text-gray-800">Personnes conviées : <span className="text-mauve">{choisis.length}</span></p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => ajouterGroupe('licencie')} className="min-h-10 px-3 rounded-full text-sm font-bold text-mauve ring-1 ring-mauve/30 bg-white">
          + Tous les licenciés
        </button>
        <button type="button" onClick={() => ajouterGroupe('societaire')} className="min-h-10 px-3 rounded-full text-sm font-bold text-mauve ring-1 ring-mauve/30 bg-white">
          + Tous les sociétaires
        </button>
        {choisis.length > 0 && (
          <button type="button" onClick={() => changer([])} className="min-h-10 px-3 rounded-full text-sm font-bold text-erreur ring-1 ring-erreur/30 bg-white">
            Tout décocher
          </button>
        )}
      </div>
      <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher un nom…"
        aria-label="Rechercher un membre"
        className="w-full min-h-11 px-3.5 py-2 rounded-xl border border-gray-300 bg-white focus:border-mauve focus:ring-2 focus:ring-mauve/20 focus:outline-none" />
      <ul className="max-h-80 overflow-y-auto rounded-xl ring-1 ring-mauve/15 bg-white divide-y divide-mauve/10">
        {visibles.map((m) => (
          <li key={m.id}>
            <label className="flex items-center gap-3 min-h-11 px-3 cursor-pointer">
              <input type="checkbox" checked={choisis.includes(m.id)} onChange={() => basculer(m.id)} className="w-5 h-5 accent-mauve shrink-0" />
              <span className="flex-1 font-semibold">{m.nom} {m.prenom}</span>
              <span className="text-xs text-gray-600">{m.role === 'licencie' ? 'Licencié' : 'Sociétaire'}</span>
            </label>
          </li>
        ))}
        {visibles.length === 0 && <li className="p-3 text-sm text-gray-600">Aucun membre trouvé.</li>}
      </ul>
    </div>
  )
}
