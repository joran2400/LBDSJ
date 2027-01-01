// Espace administrateur : accès à toutes les rubriques de gestion, sous forme de tuiles.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  IconeArchives, IconeBoules, IconeCalendrier, IconeHorloge, IconeListe, IconeMessage, IconePersonne,
} from '../../components/Icones'
import { Titre } from '../../components/ui'
import { useAlertesAdmin } from '../../lib/alertesAdmin'
import { useNouveautes } from '../../lib/nouveautes'

export function AdminAccueil() {
  const { messages: nonLus, demandes, attente, photos, desinscriptions } = useAlertesAdmin()
  const n = useNouveautes()

  const tuiles: { vers: string; titre: string; detail: string; icone: ReactNode; pastille?: number }[] = [
    { vers: '/admin/tableau-de-bord', titre: 'Tableau de bord', detail: 'Connexions et chiffres', icone: <span className="text-xl" aria-hidden="true">📊</span> },
    { vers: '/admin/comptes', titre: 'Comptes des membres', detail: demandes ? `${demandes} demande${demandes > 1 ? 's' : ''} à valider` : 'Créer, modifier, importer', icone: <IconePersonne />, pastille: demandes },
    { vers: '/admin/actualite', titre: "Actualité de l'accueil", detail: 'Ce qui est mis en avant', icone: <span className="text-xl" aria-hidden="true">⭐</span> },
    { vers: '/archives/nouveau', titre: 'Nouvel article', detail: 'Archives du club', icone: <IconeArchives /> },
    { vers: '/admin/evenements', titre: 'Événements', detail: 'Calendrier du club', icone: <IconeCalendrier /> },
    { vers: '/admin/inscriptions', titre: 'Inscriptions', detail: n.admin_inscriptions ? `${n.admin_inscriptions} nouvelle${n.admin_inscriptions > 1 ? 's' : ''}` : 'Listes et exports', icone: <IconeListe />, pastille: n.admin_inscriptions },
    { vers: '/admin/desinscriptions', titre: 'Désinscriptions', detail: desinscriptions ? `${desinscriptions} nouvelle${desinscriptions > 1 ? 's' : ''}` : 'Concours et événements Club', icone: <span className="text-xl" aria-hidden="true">↩️</span>, pastille: desinscriptions },
    { vers: '/admin/sondages', titre: 'Sondages', detail: 'Questions aux membres', icone: <span className="text-xl" aria-hidden="true">🗳️</span> },
    { vers: '/admin/messages', titre: 'Messages reçus', detail: nonLus ? `${nonLus} non lu${nonLus > 1 ? 's' : ''}` : 'Formulaire de contact', icone: <IconeMessage />, pastille: nonLus },
    { vers: '/admin/12-heures', titre: 'Page 12 Heures', detail: 'Affiche, tirage, repas, tombola', icone: <IconeHorloge /> },
    { vers: '/admin/affiche-tarifs', titre: 'Affiche des tarifs', detail: 'Prix de la buvette, à imprimer', icone: <span className="text-xl" aria-hidden="true">🍺</span> },
    { vers: '/admin/liste-attente', titre: "Liste d'attente", detail: attente ? `${attente} nouvelle${attente > 1 ? 's' : ''} inscription${attente > 1 ? 's' : ''}` : '12 Heures', icone: <IconeListe />, pastille: attente },
    { vers: '/admin/mur', titre: 'Mur des photos', detail: photos ? `${photos} à valider` : 'Photos des membres', icone: <span className="text-xl" aria-hidden="true">📸</span>, pastille: photos },
    { vers: '/boulodrome', titre: 'Boulodrome', detail: n.boulodromeTout ? 'Du nouveau' : 'Occupation et prêts', icone: <IconeBoules />, pastille: n.boulodromeTout },
  ]

  return (
    <div className="flex flex-col gap-4">
      <Titre>Espace administrateur</Titre>
      <ul className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {tuiles.map((t) => (
          <li key={t.vers}>
            <Link
              to={t.vers}
              className={`relative h-full flex flex-col gap-2 rounded-2xl p-3.5 shadow-sm active:scale-[.98] transition ${
                t.pastille ? 'bg-red-50 ring-2 ring-erreur' : 'bg-white ring-1 ring-mauve/10 hover:ring-mauve/30'}`}
            >
              <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-mauve to-mauve-fonce text-white grid place-items-center shadow-sm shadow-mauve/30">
                {t.icone}
              </span>
              <span className="font-bold leading-tight">{t.titre}</span>
              <span className={`text-xs -mt-1 ${t.pastille ? 'font-bold text-erreur' : 'text-gray-600'}`}>{t.detail}</span>
              {!!t.pastille && (
                <span className="absolute top-3 right-3 min-w-6 h-6 px-1.5 rounded-full bg-erreur text-white text-xs font-bold grid place-items-center"
                  aria-label={`${t.pastille} en attente`}>
                  {t.pastille}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
