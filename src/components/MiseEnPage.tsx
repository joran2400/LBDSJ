// Cadre commun à tous les écrans : en-tête avec le logo + barre de navigation.
// Sur téléphone, la navigation est en bas de l'écran ; sur ordinateur, en haut.
import { NavLink, Outlet } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../auth/Auth'
import {
  IconeAccueil, IconeCalendrier, IconeCle, IconeHorloge, IconeListe, IconeMessage, IconePersonne, IconePlus,
} from './Icones'
import { useEnLigne } from './useEnLigne'

type Entree = { vers: string; libelle: string; icone: ReactNode }

// Les 5 entrées (maximum) de la barre, selon le rôle.
function entrees(role: string): Entree[] {
  if (role === 'invite') {
    return [
      { vers: '/', libelle: 'Accueil', icone: <IconeAccueil /> },
      { vers: '/calendrier', libelle: 'Calendrier', icone: <IconeCalendrier /> },
      { vers: '/12-heures', libelle: '12 Heures', icone: <IconeHorloge /> },
      { vers: '/contact', libelle: 'Contact', icone: <IconeMessage /> },
      { vers: '/connexion', libelle: 'Connexion', icone: <IconePersonne /> },
    ]
  }
  if (role === 'admin') {
    return [
      { vers: '/', libelle: 'Accueil', icone: <IconeAccueil /> },
      { vers: '/calendrier', libelle: 'Calendrier', icone: <IconeCalendrier /> },
      { vers: '/12-heures', libelle: '12 Heures', icone: <IconeHorloge /> },
      { vers: '/plus', libelle: 'Plus', icone: <IconePlus /> },
      { vers: '/admin', libelle: 'Admin', icone: <IconeCle /> },
    ]
  }
  return [
    { vers: '/', libelle: 'Accueil', icone: <IconeAccueil /> },
    { vers: '/calendrier', libelle: 'Calendrier', icone: <IconeCalendrier /> },
    { vers: '/mes-inscriptions', libelle: 'Mes inscriptions', icone: <IconeListe /> },
    { vers: '/12-heures', libelle: '12 Heures', icone: <IconeHorloge /> },
    { vers: '/plus', libelle: 'Plus', icone: <IconePlus /> },
  ]
}

export function MiseEnPage() {
  const { role, profil } = useAuth()
  const enLigne = useEnLigne()
  const liens = entrees(role)

  return (
    <div className="min-h-dvh flex flex-col">
      {/* En-tête */}
      <header className="bg-white border-b-4 border-mauve pas-imprimer">
        <div className="max-w-5xl mx-auto flex items-center gap-3 px-4 py-2">
          <img src="/logo.jpg" alt="Logo de La Boule du St Joseph" className="w-14 h-14 object-contain" />
          <div className="flex-1 min-w-0">
            <p className="text-xl font-bold text-mauve leading-tight">La Boule du St Joseph</p>
            {profil && <p className="text-gray-700 truncate">{profil.prenom} {profil.nom}</p>}
            {role === 'invite' && <p className="text-gray-700">Mode invité</p>}
          </div>
        </div>
        {/* Navigation en haut sur grand écran */}
        <nav aria-label="Navigation principale" className="hidden md:block bg-mauve">
          <ul className="max-w-5xl mx-auto flex">
            {liens.map((l) => (
              <li key={l.vers} className="flex-1">
                <NavLink
                  to={l.vers}
                  end={l.vers === '/'}
                  className={({ isActive }) =>
                    `flex items-center justify-center gap-2 min-h-12 px-3 text-white font-semibold ${
                      isActive ? 'bg-mauve-fonce underline underline-offset-4' : 'hover:bg-mauve-fonce'
                    }`}
                >
                  {l.icone}{l.libelle}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      {!enLigne && (
        <p className="bg-mauve-clair text-mauve-fonce font-semibold text-center px-4 py-2" role="status">
          Vous êtes hors connexion : les informations affichées sont peut-être anciennes.
        </p>
      )}

      {/* Contenu de l'écran */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-5 pb-28 md:pb-8">
        <Outlet />
      </main>

      {/* Navigation en bas sur téléphone */}
      <nav
        aria-label="Navigation principale"
        className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t-2 border-mauve pas-imprimer"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <ul className="flex">
          {liens.map((l) => (
            <li key={l.vers} className="flex-1">
              <NavLink
                to={l.vers}
                end={l.vers === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center min-h-16 py-1 text-[16px] leading-tight font-semibold text-center ${
                    isActive ? 'text-white bg-mauve' : 'text-mauve'
                  }`}
              >
                {l.icone}
                <span>{l.libelle}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
