// Espace administrateur : accès à toutes les rubriques de gestion, sous forme de tuiles.
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  IconeArchives, IconeBoules, IconeCalendrier, IconeHorloge, IconeListe, IconeMain, IconeMessage, IconePersonne,
} from '../../components/Icones'
import { Titre } from '../../components/ui'
import { supabase } from '../../lib/supabase'
import { useActualisation } from '../../lib/direct'

export function AdminAccueil() {
  const [nonLus, setNonLus] = useState(0)
  const [demandes, setDemandes] = useState(0)
  const maj = useActualisation('tout')
  useEffect(() => {
    supabase.from('contact_messages').select('id', { count: 'exact', head: true }).eq('lu', false)
      .then(({ count }) => setNonLus(count ?? 0))
    supabase.from('demandes_compte').select('id', { count: 'exact', head: true })
      .then(({ count }) => setDemandes(count ?? 0))
  }, [maj])

  const tuiles: { vers: string; titre: string; detail: string; icone: ReactNode; pastille?: number }[] = [
    { vers: '/admin/comptes', titre: 'Comptes des membres', detail: demandes ? `${demandes} demande${demandes > 1 ? 's' : ''} à valider` : 'Créer, modifier, importer', icone: <IconePersonne />, pastille: demandes },
    { vers: '/admin/actualite', titre: "Actualité de l'accueil", detail: 'Ce qui est mis en avant', icone: <span className="text-xl" aria-hidden="true">⭐</span> },
    { vers: '/archives/nouveau', titre: 'Nouvel article', detail: 'Archives du club', icone: <IconeArchives /> },
    { vers: '/admin/evenements', titre: 'Événements', detail: 'Calendrier du club', icone: <IconeCalendrier /> },
    { vers: '/admin/inscriptions', titre: 'Inscriptions', detail: 'Listes et exports', icone: <IconeListe /> },
    { vers: '/admin/messages', titre: 'Messages reçus', detail: 'Formulaire de contact', icone: <IconeMessage />, pastille: nonLus },
    { vers: '/admin/12-heures', titre: 'Page 12 Heures', detail: 'Affiche et informations', icone: <IconeHorloge /> },
    { vers: '/admin/liste-attente', titre: 'Liste d\'attente', detail: '12 Heures', icone: <IconeListe /> },
    { vers: '/benevoles', titre: 'Bénévoles', detail: 'Créneaux et besoins', icone: <IconeMain /> },
    { vers: '/boulodrome', titre: 'Boulodrome', detail: 'Annonces d\'occupation', icone: <IconeBoules /> },
  ]

  return (
    <div className="flex flex-col gap-4">
      <Titre>Espace administrateur</Titre>
      <ul className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {tuiles.map((t) => (
          <li key={t.vers}>
            <Link
              to={t.vers}
              className="relative h-full flex flex-col gap-2 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-mauve/10 hover:ring-mauve/30 active:scale-[.98] transition"
            >
              <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-mauve to-mauve-fonce text-white grid place-items-center shadow-sm shadow-mauve/30">
                {t.icone}
              </span>
              <span className="font-bold leading-tight">{t.titre}</span>
              <span className="text-xs text-gray-600 -mt-1">{t.detail}</span>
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
