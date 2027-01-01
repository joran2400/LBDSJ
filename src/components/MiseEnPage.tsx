// Cadre commun à tous les écrans :
//  - en-tête mauve avec le logo et le bouton ☰ qui ouvre le menu complet ;
//  - sur téléphone, une barre fine en bas avec 4 raccourcis + « Menu » ;
//  - sur ordinateur, les raccourcis sont dans l'en-tête.
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Suspense } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/Auth'
import { IconeChevron, IconeFermer, IconeMenu, IconeSortie } from './Icones'
import { entreesBarre, sectionsMenu } from './menu'
import { useEnLigne } from './useEnLigne'
import { useAlertesAdmin } from '../lib/alertesAdmin'
import { useAccesBureau, useNonLusBureau } from '../lib/bureau'
import { nouveautesDe, useNouveautes, useSuiviNouveautes } from '../lib/nouveautes'
import { AlerteCotisation } from './AlerteCotisation'
import { FenetresAccueil } from './FenetresAccueil'
import { estInstallee } from '../lib/navigateur'
import { estExterne } from '../lib/liensRubriques'

export function MiseEnPage() {
  const { role, profil } = useAuth()
  const enLigne = useEnLigne()
  const liens = entreesBarre(role)
  const alertes = useAlertesAdmin()  // compteur rouge sur « Admin » (toujours 0 pour les autres)
  const accesBureau = useAccesBureau()
  const nonLus = useNonLusBureau()
  useSuiviNouveautes() // points rouges « nouveau » de toutes les rubriques
  const nouveautes = useNouveautes()
  const totalAdmin = alertes.total + nouveautes.admin_inscriptions
  // Bouton « Menu » : point rouge si une rubrique absente de la barre du bas a du nouveau.
  const menuNouveau = sectionsMenu(role).flatMap((x) => x.entrees)
    .some((e) => !liens.some((l) => l.vers === e.vers) && nouveautesDe(e.vers, nouveautes) > 0)
  const { pathname } = useLocation()
  const [menuOuvert, setMenuOuvert] = useState(false)
  const fermerMenu = useCallback(() => setMenuOuvert(false), [])

  // À chaque changement d'écran : retour en haut et fermeture du menu.
  useEffect(() => { window.scrollTo(0, 0); setMenuOuvert(false) }, [pathname])

  // Discussion du bureau : plein écran (pas de barre du bas, la zone de saisie est collée en bas).
  const pleinEcran = pathname === '/bureau'

  const sousTitre = profil ? `${profil.prenom} ${profil.nom}` : role === 'invite' ? 'Mode invité' : ''

  return (
    <div className="min-h-dvh flex flex-col">
      <FenetresAccueil />
      <AlerteCotisation />
      {/* Lien d'évitement : permet d'aller directement au contenu au clavier / lecteur d'écran */}
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:p-3 focus:bg-white focus:text-mauve focus:font-bold focus:rounded-xl">
        Aller au contenu
      </a>

      {/* En-tête */}
      <header
        className="sticky top-0 z-30 bg-gradient-to-r from-mauve-nuit via-mauve-fonce to-mauve text-white shadow-md shadow-mauve-nuit/20 pas-imprimer"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="max-w-5xl mx-auto flex items-center gap-3 px-4 h-16">
          {pathname !== '/' && <BoutonRetour />}
          <Link to="/" className="flex items-center gap-3 min-w-0 flex-1" aria-label="Accueil">
            <img src="/logo.jpg" alt="" className="w-11 h-11 rounded-full bg-white object-contain ring-2 ring-white/70 shrink-0" />
            <div className="min-w-0">
              <p className="font-extrabold leading-tight truncate">La Boule du St Joseph</p>
              {sousTitre && <p className="text-sm text-white/80 truncate">{sousTitre}</p>}
            </div>
          </Link>

          {/* Raccourcis sur grand écran */}
          <nav aria-label="Navigation principale" className="hidden md:flex items-center gap-1">
            {liens.map((l) => estExterne(l.vers) ? (
              <a key={l.vers} href={l.vers} target="_blank" rel="noreferrer"
                className="flex items-center gap-2 h-10 px-3 rounded-full text-sm font-semibold transition-colors text-white/90 hover:bg-white/15">
                {l.icone(18)}{l.court ?? l.libelle}
              </a>
            ) : (
              <NavLink
                key={l.vers}
                to={l.vers}
                end={l.vers === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-2 h-10 px-3 rounded-full text-sm font-semibold transition-colors ${
                    isActive ? 'bg-white text-mauve-fonce' : 'text-white/90 hover:bg-white/15'
                  }`}
              >
                {l.icone(18)}{l.court ?? l.libelle}
                {l.vers === '/admin' && <PastilleRouge n={totalAdmin} />}
                {nouveautesDe(l.vers, nouveautes) > 0 && pathname !== l.vers && <PointRouge />}
              </NavLink>
            ))}
          </nav>

          {/* Discussion du bureau : toujours à portée de main, avec le nombre de messages non lus */}
          {accesBureau && (
            <Link to="/bureau" aria-label={nonLus ? `Bureau : ${nonLus} message${nonLus > 1 ? 's' : ''} non lu${nonLus > 1 ? 's' : ''}` : 'Discussion du bureau'}
              className={`relative w-11 h-11 grid place-items-center rounded-full shrink-0 ${pathname === '/bureau' ? 'bg-white text-mauve-fonce' : 'hover:bg-white/15 active:bg-white/25'}`}>
              <IconeBulle taille={24} />
              <PastilleRouge n={pathname === '/bureau' ? 0 : nonLus} flottante />
            </Link>
          )}
          <button
            type="button"
            onClick={() => setMenuOuvert(true)}
            aria-label="Ouvrir le menu"
            aria-expanded={menuOuvert}
            className="w-11 h-11 -mr-1 grid place-items-center rounded-full hover:bg-white/15 active:bg-white/25"
          >
            <IconeMenu taille={26} />
          </button>
        </div>
      </header>

      {!enLigne && (
        <p className="bg-mauve-clair text-mauve-fonce text-sm font-semibold text-center px-4 py-2" role="status">
          Vous êtes hors connexion : les informations affichées sont peut-être anciennes.
        </p>
      )}

      {/* Contenu de l'écran */}
      <main id="contenu" className={`flex-1 w-full max-w-5xl mx-auto px-4 ${pleinEcran ? 'pt-0 pb-0' : 'pt-5 pb-28 md:pb-10'}`}>
        <Suspense fallback={<p className="text-mauve font-semibold py-8 text-center animate-pulse" role="status">Chargement…</p>}>
          <Outlet />
        </Suspense>
      </main>

      {/* Barre du bas sur téléphone : 4 raccourcis + Menu, sur une seule ligne */}
      {!pleinEcran && <nav
        aria-label="Raccourcis"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-mauve/10 shadow-[0_-4px_16px_rgba(62,20,73,0.08)] pas-imprimer"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <ul className="grid grid-cols-5 px-1">
          {liens.map((l) => estExterne(l.vers) ? (
            <li key={l.vers}>
              <a href={l.vers} target="_blank" rel="noreferrer" className="group flex flex-col items-center gap-0.5 pt-2 pb-1.5 min-h-14">
                <span className="relative grid place-items-center w-14 h-8 rounded-full transition-colors group-hover:bg-mauve-clair">{l.icone(24)}</span>
                <span className="text-[11px] leading-tight text-center font-medium text-gray-600">{l.court ?? l.libelle}</span>
              </a>
            </li>
          ) : (
            <li key={l.vers}>
              <NavLink to={l.vers} end={l.vers === '/'} className="group flex flex-col items-center gap-0.5 pt-2 pb-1.5 min-h-14">
                {({ isActive }) => (
                  <>
                    <span className={`relative grid place-items-center w-14 h-8 rounded-full transition-colors ${
                      isActive ? 'bg-mauve text-white' : 'text-mauve-fonce/70 group-hover:bg-mauve-clair'
                    }`}>
                      {l.icone(22)}
                      {l.vers === '/admin' && <PastilleRouge n={totalAdmin} flottante />}
                      {nouveautesDe(l.vers, nouveautes) > 0 && !isActive && <PointRouge flottant />}
                    </span>
                    <span className={`text-[11px] leading-tight text-center ${isActive ? 'font-bold text-mauve' : 'font-medium text-gray-600'}`}>
                      {l.court ?? l.libelle}
                    </span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setMenuOuvert(true)}
              className="group w-full flex flex-col items-center gap-0.5 pt-2 pb-1.5 min-h-14"
            >
              <span className={`relative grid place-items-center w-14 h-8 rounded-full ${menuOuvert ? 'bg-mauve text-white' : 'text-mauve-fonce/70 group-hover:bg-mauve-clair'}`}>
                <IconeMenu taille={22} />
                {menuNouveau && !menuOuvert && <PointRouge flottant />}
              </span>
              <span className="text-[11px] leading-tight font-medium text-gray-600">Menu</span>
            </button>
          </li>
        </ul>
      </nav>}

      {menuOuvert && <MenuLateral fermer={fermerMenu} />}
    </div>
  )
}

// Bulle de discussion (accès au bureau).
function IconeBulle({ taille = 24 }: { taille?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z" />
      <path d="M8.5 10.5h7M8.5 13.5h4.5" />
    </svg>
  )
}

// ---------- Bouton « retour » (toutes les pages sauf l'accueil) ----------
// Revient à l'écran précédent ; si on est arrivé directement (lien, notification),
// remonte à l'écran « parent » (ex. un article -> les archives).
export function ecranParent(chemin: string): string {
  const morceaux = chemin.split('/').filter(Boolean)
  morceaux.pop()
  if (morceaux.length === 1 && morceaux[0] === 'evenement') return '/calendrier'
  return '/' + morceaux.join('/')
}

function BoutonRetour() {
  const naviguer = useNavigate()
  const { pathname } = useLocation()
  const retour = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) naviguer(-1)
    else naviguer(ecranParent(pathname))
  }
  return (
    <button type="button" onClick={retour} aria-label="Retour"
      className="w-10 h-10 -ml-2 -mr-1 shrink-0 grid place-items-center rounded-full hover:bg-white/15 active:bg-white/25">
      <IconeChevron taille={26} className="rotate-180" />
    </button>
  )
}

// ---------- Menu latéral (☰) ----------
function MenuLateral({ fermer }: { fermer: () => void }) {
  const { role, profil, seDeconnecter } = useAuth()
  const alertes = useAlertesAdmin()
  const accesBureau = useAccesBureau()
  const nonLus = useNonLusBureau()
  const nouveautes = useNouveautes()
  const naviguer = useNavigate()
  const panneau = useRef<HTMLDivElement>(null)

  // Échap ferme le menu ; on bloque le défilement de la page derrière.
  useEffect(() => {
    const touche = (e: KeyboardEvent) => { if (e.key === 'Escape') fermer() }
    document.addEventListener('keydown', touche)
    const avant = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panneau.current?.focus()
    return () => { document.removeEventListener('keydown', touche); document.body.style.overflow = avant }
  }, [fermer])

  const initiales = profil ? `${profil.prenom[0] ?? ''}${profil.nom[0] ?? ''}`.toUpperCase() : '?'

  return (
    <div className="fixed inset-0 z-50 pas-imprimer" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="absolute inset-0 bg-mauve-nuit/50 anim-fondu" onClick={fermer} />
      <div
        ref={panneau}
        tabIndex={-1}
        className="absolute right-0 inset-y-0 w-[86%] max-w-sm bg-white shadow-2xl flex flex-col anim-tiroir focus:outline-none"
      >
        {/* Haut du menu : qui est connecté */}
        <div
          className="bg-gradient-to-br from-mauve-nuit via-mauve-fonce to-mauve text-white px-5 pb-5"
          style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1rem)' }}
        >
          <div className="flex justify-end">
            <button type="button" onClick={fermer} aria-label="Fermer le menu" className="w-11 h-11 -mr-2 grid place-items-center rounded-full hover:bg-white/15">
              <IconeFermer />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-full bg-white text-mauve-fonce grid place-items-center font-extrabold text-lg">
              {profil ? initiales : <img src="/logo.jpg" alt="" className="w-12 h-12 rounded-full object-contain" />}
            </span>
            <div className="min-w-0">
              <p className="font-bold truncate">{profil ? `${profil.prenom} ${profil.nom}` : 'Visiteur'}</p>
              <p className="text-sm text-white/80">
                {role === 'admin' ? 'Administrateur' : role === 'licencie' ? 'Licencié' : role === 'societaire' ? 'Sociétaire' : 'Mode invité'}
              </p>
            </div>
          </div>
        </div>

        {/* Rubriques */}
        <nav aria-label="Menu complet" className="flex-1 overflow-y-auto px-3 py-3">
          {accesBureau && (
            <NavLink to="/bureau" onClick={fermer}
              className="flex items-center gap-3 min-h-14 px-3 mb-2 rounded-2xl font-bold bg-mauve text-white shadow-sm">
              <span className="w-9 h-9 rounded-lg bg-white/20 grid place-items-center shrink-0"><IconeBulle taille={20} /></span>
              <span className="flex-1">Discussion du bureau</span>
              <PastilleRouge n={nonLus} />
              <IconeChevron taille={18} className="text-white/70" />
            </NavLink>
          )}
          {sectionsMenu(role).map((s) => (
            <div key={s.titre} className="mb-3">
              <p className="px-3 pt-2 pb-1 text-xs font-bold uppercase tracking-wider text-mauve/70">{s.titre}</p>
              <ul>
                {s.entrees.map((l) => estExterne(l.vers) ? (
                  <li key={l.vers}>
                    <a href={l.vers} target="_blank" rel="noreferrer" onClick={fermer}
                      className="flex items-center gap-3 min-h-12 px-3 rounded-xl font-semibold transition-colors text-gray-800 hover:bg-mauve-pale">
                      <span className="w-9 h-9 rounded-lg bg-mauve/10 grid place-items-center shrink-0">{l.icone(22)}</span>
                      <span className="flex-1">{l.libelle}</span>
                      <IconeChevron taille={18} className="text-mauve/40" />
                    </a>
                  </li>
                ) : (
                  <li key={l.vers}>
                    <NavLink
                      to={l.vers}
                      end={l.vers === '/'}
                      onClick={fermer}
                      className={({ isActive }) =>
                        `flex items-center gap-3 min-h-12 px-3 rounded-xl font-semibold transition-colors ${
                          isActive ? 'bg-mauve-clair text-mauve-fonce' : 'text-gray-800 hover:bg-mauve-pale'
                        }`}
                    >
                      <span className="w-9 h-9 rounded-lg bg-mauve/10 text-mauve grid place-items-center shrink-0">{l.icone(20)}</span>
                      <span className="flex-1">{l.libelle}</span>
                      {l.vers === '/admin' && <PastilleRouge n={alertes.total + nouveautes.admin_inscriptions} />}
                      {nouveautesDe(l.vers, nouveautes) > 0 && <PointRouge />}
                      <IconeChevron taille={18} className="text-mauve/40" />
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!estInstallee() && (
            <NavLink to="/installer" onClick={fermer}
              className="flex items-center gap-3 min-h-12 px-3 rounded-xl font-semibold text-gray-800 hover:bg-mauve-pale">
              <span className="w-9 h-9 rounded-lg bg-mauve/10 grid place-items-center shrink-0 text-lg" aria-hidden="true">📲</span>
              <span className="flex-1">Installer l'application</span>
              <IconeChevron taille={18} className="text-mauve/40" />
            </NavLink>
          )}
        </nav>

        {role !== 'invite' && (
          <div className="border-t border-mauve/10 p-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + .75rem)' }}>
            <button
              type="button"
              onClick={async () => { fermer(); await seDeconnecter(); naviguer('/connexion') }}
              className="w-full flex items-center gap-3 min-h-12 px-3 rounded-xl font-semibold text-erreur hover:bg-red-50"
            >
              <span className="w-9 h-9 rounded-lg bg-red-50 grid place-items-center"><IconeSortie taille={20} /></span>
              Se déconnecter
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// Point rouge sans chiffre : « il y a du nouveau ici ».
export function PointRouge({ flottant = false }: { flottant?: boolean }) {
  return (
    <span aria-label="Nouveau" role="img"
      className={`w-2.5 h-2.5 rounded-full bg-erreur ring-2 ring-white shrink-0 ${flottant ? 'absolute top-0 right-2.5' : ''}`} />
  )
}

// Pastille rouge avec le nombre de choses qui attendent l'administrateur.
function PastilleRouge({ n, flottante = false }: { n: number; flottante?: boolean }) {
  if (!n) return null
  return (
    <span aria-label={`${n} en attente`}
      className={`min-w-5 h-5 px-1 rounded-full bg-erreur text-white text-[11px] font-bold grid place-items-center ring-2 ring-white ${
        flottante ? 'absolute -top-1 right-1' : ''}`}>
      {n > 99 ? '99+' : n}
    </span>
  )
}
