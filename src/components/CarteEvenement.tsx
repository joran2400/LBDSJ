// Carte résumant un événement dans une liste (cliquable vers le détail).
import { Link } from 'react-router-dom'
import { dateCourte, dateLongue, heure } from '../lib/dates'
import { etatInscriptions, estPasse, libelleRubrique, type Evenement, type TypeEvenement } from '../lib/evenements'
import { Etiquette } from './ui'

export function CarteEvenement({
  evenement: e, type, avecRubrique = false,
}: { evenement: Evenement; type?: TypeEvenement; avecRubrique?: boolean }) {
  const etat = etatInscriptions(e, type)
  const passe = estPasse(e)
  return (
    <Link
      to={`/evenement/${e.id}`}
      className={`block border-2 rounded-2xl p-4 hover:border-mauve ${passe ? 'border-gray-200 bg-gray-50' : 'border-mauve-clair bg-white'}`}
    >
      <p className="font-bold text-mauve first-letter:uppercase">
        {dateLongue(e.date_debut)}
        {e.date_fin && e.date_fin !== e.date_debut && ` au ${dateCourte(e.date_fin)}`}
        {e.heure && ` – ${heure(e.heure)}`}
      </p>
      <p className="text-xl font-bold mt-1">{e.titre}</p>
      <p className="text-gray-700">
        {/* Rubrique, type (s'il est différent du titre) et lieu, séparés par « · » */}
        {[avecRubrique && libelleRubrique(e.rubrique), type?.libelle !== e.titre && type?.libelle, e.lieu]
          .filter(Boolean).join(' · ')}
      </p>
      <div className="flex flex-wrap gap-2 mt-2">
        {passe && <Etiquette couleur="gris">Terminé</Etiquette>}
        {!passe && etat && <Etiquette couleur={e.inscriptions_possibles ? 'mauve' : 'gris'}>{etat}</Etiquette>}
        {!passe && e.besoin_benevoles && <Etiquette>Besoin de bénévoles</Etiquette>}
      </div>
    </Link>
  )
}
