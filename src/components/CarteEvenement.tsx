// Ligne résumant un événement dans une liste (cliquable vers le détail).
// À gauche, une pastille mauve avec la date ; à droite, le titre, l'heure, le lieu et l'état.
import { useContext, type ReactNode } from 'react'
import { IdsNouveaux } from '../lib/nouveautes'
import { Link } from 'react-router-dom'
import { heure, jourMois, morceauxDate } from '../lib/dates'
import {
  COULEURS_RUBRIQUE, degradeRubrique, etatInscriptions, estPasse, libelleRubrique, texteEquipes, type Evenement, type Rubrique,
  type TypeEvenement,
} from '../lib/evenements'
import { IconeChevron } from './Icones'

// Pastille de date, dans la nuance de violet de la rubrique (mauve du club par défaut).
export function PastilleDate({ jour, passe = false, grande = false, rubrique }: {
  jour: string; passe?: boolean; grande?: boolean; rubrique?: Rubrique
}) {
  const d = morceauxDate(jour)
  return (
    <div
      className={`shrink-0 flex flex-col items-center justify-center rounded-xl leading-none ${
        grande ? 'w-16 h-[4.5rem]' : 'w-14 h-16'
      } ${passe ? 'bg-gray-100 text-gray-500' : 'bg-gradient-to-b from-mauve to-mauve-fonce text-white shadow-sm shadow-mauve/30'}`}
      style={!passe && rubrique ? { background: degradeRubrique(rubrique) } : undefined}
      aria-hidden="true"
    >
      <span className="text-[11px] font-semibold uppercase opacity-85">{d.jourSemaine.replace('.', '')}</span>
      <span className={`${grande ? 'text-3xl' : 'text-2xl'} font-extrabold my-0.5`}>{d.jour}</span>
      <span className="text-[11px] font-semibold uppercase opacity-85">{d.mois.replace('.', '')}</span>
    </div>
  )
}

export function CarteEvenement({
  evenement: e, type, avecRubrique = false,
}: { evenement: Evenement; type?: TypeEvenement; avecRubrique?: boolean }) {
  const etat = etatInscriptions(e, type)
  const passe = estPasse(e)
  const nouveau = useContext(IdsNouveaux).has(e.id)
  const surPlusieursJours = e.date_fin && e.date_fin !== e.date_debut
  // Ligne d'informations : heure (ou période), type s'il diffère du titre, lieu.
  const infos = [
    surPlusieursJours ? `Jusqu'au ${jourMois(e.date_fin!)}` : heure(e.heure),
    type?.libelle !== e.titre && type?.libelle,
    e.lieu,
  ].filter(Boolean).join(' · ')

  return (
    <Link
      to={`/evenement/${e.id}`}
      className={`group flex items-center gap-3 rounded-2xl p-2.5 pr-3 bg-white shadow-sm ring-1 transition hover:shadow-md active:scale-[.99] ${
        passe ? 'ring-gray-200 opacity-75' : 'ring-mauve/10 hover:ring-mauve/30'
      }`}
    >
      <PastilleDate jour={e.date_debut} passe={passe} rubrique={e.rubrique} />
      <div className="flex-1 min-w-0">
        {avecRubrique && (
          <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: COULEURS_RUBRIQUE[e.rubrique].fort }}>
            {libelleRubrique(e.rubrique, true)}
          </p>
        )}
        <p className="font-bold leading-snug text-gray-900">{e.titre}</p>
        {infos && <p className="text-sm text-gray-600 truncate">{infos}</p>}
        {/* Petits indicateurs */}
        <div className="flex flex-wrap gap-1.5 mt-1 empty:hidden">
          {nouveau && <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold bg-erreur text-white"><span className="w-1.5 h-1.5 rounded-full bg-white" />Nouveau</span>}
          {passe && <Puce>Terminé</Puce>}
          {!passe && etat && <Puce actif={!!e.inscriptions_possibles}>{etat}</Puce>}
          {!passe && texteEquipes(e) && <Puce>👥 {texteEquipes(e)}</Puce>}
        </div>
      </div>
      <IconeChevron taille={18} className="text-mauve/40 group-hover:text-mauve shrink-0" />
    </Link>
  )
}

function Puce({ children, actif = false }: { children: ReactNode; actif?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
      actif ? 'bg-mauve text-white' : 'bg-mauve-clair text-mauve-fonce'
    }`}>
      {actif && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
      {children}
    </span>
  )
}
