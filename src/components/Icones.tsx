// Icônes de l'application : formes pleines (couleur du texte) avec des découpes.
// Taille par défaut : 24 px. Les petites icônes d'interface (menu, fermer, flèche, œil) restent au trait.
import { useId, type ReactNode } from 'react'

type P = { taille?: number; className?: string }

// Icône pleine : « children » est rempli, « trous » est découpé (trait ou forme), « dessus » est posé par-dessus.
function Plein({ taille = 24, className, children, trous, dessus }: P & { children: ReactNode; trous?: ReactNode; dessus?: ReactNode }) {
  const id = 'm' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" aria-hidden="true" className={className}>
      {trous && (
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <rect width="24" height="24" fill="white" />
          <g fill="none" stroke="black" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">{trous}</g>
        </mask>
      )}
      <g fill="currentColor" mask={trous ? `url(#${id})` : undefined}>{children}</g>
      {dessus && <g fill="currentColor">{dessus}</g>}
    </svg>
  )
}
function Trait({ taille = 24, className, children }: P & { children: ReactNode }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {children}
    </svg>
  )
}

// Maison, porte découpée.
export const IconeAccueil = (p: P) => (
  <Plein {...p}><path d="M12 2.3 1.8 11.2h2.7v9.3a1 1 0 0 0 1 1H10v-5.8h4v5.8h4.5a1 1 0 0 0 1-1v-9.3h2.7z" /></Plein>
)
// Bloc calendrier avec ses anneaux et les cases des jours.
export const IconeCalendrier = (p: P) => (
  <Plein {...p} trous={<>
    <path d="M3 10h18" strokeWidth={1.4} />
    <g fill="black" stroke="none">
      <rect x="6" y="12.6" width="3" height="2.6" rx=".7" /><rect x="10.5" y="12.6" width="3" height="2.6" rx=".7" /><rect x="15" y="12.6" width="3" height="2.6" rx=".7" />
      <rect x="6" y="16.6" width="3" height="2.6" rx=".7" /><rect x="10.5" y="16.6" width="3" height="2.6" rx=".7" />
    </g>
  </>}>
    <rect x="3" y="4.6" width="18" height="17" rx="3" /><rect x="6.6" y="2" width="2.4" height="5" rx="1.2" /><rect x="15" y="2" width="2.4" height="5" rx="1.2" />
  </Plein>
)
// Mes inscriptions : un ticket validé.
export const IconeListe = (p: P) => (
  <Plein {...p} trous={<><path d="m8.3 12 2.4 2.4 5-5" strokeWidth={2.2} /><path d="M17.5 5.5v1.2M17.5 11.4v1.2M17.5 17.3v1.2" strokeWidth={1.3} /></>}>
    <path d="M2.5 7A2 2 0 0 1 4.5 5h15a2 2 0 0 1 2 2v2.6a2.4 2.4 0 0 0 0 4.8V17a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-2.6a2.4 2.4 0 0 0 0-4.8z" />
  </Plein>
)
// 12 Heures : un chronomètre.
export const IconeHorloge = (p: P) => (
  <Plein {...p} trous={<><path d="M12 13.5V9M12 13.5l3.2 2.1" strokeWidth={2.1} /><circle cx="12" cy="13.5" r=".4" fill="black" /></>}>
    <circle cx="12" cy="13.5" r="8.3" /><rect x="9.6" y="1.6" width="4.8" height="2.6" rx="1.1" /><rect x="11.1" y="3.4" width="1.8" height="2.4" />
    <rect x="17.6" y="4.4" width="2.4" height="3" rx=".9" transform="rotate(45 18.8 5.9)" />
  </Plein>
)
// Contact : une enveloppe.
export const IconeMessage = (p: P) => (
  <Plein {...p} trous={<path d="m3.6 7 8.4 6.4L20.4 7" strokeWidth={1.7} />}>
    <rect x="2" y="4.5" width="20" height="15" rx="2.6" />
  </Plein>
)
// Compte : un médaillon avec la silhouette découpée.
export const IconePersonne = (p: P) => (
  <Plein {...p} trous={<g fill="black" stroke="none">
    <circle cx="12" cy="9.4" r="3.5" />
    <path d="M5.3 18.3c1.4-2.6 3.8-3.9 6.7-3.9s5.3 1.3 6.7 3.9A8.8 8.8 0 0 1 12 21.2a8.8 8.8 0 0 1-6.7-2.9z" />
  </g>}>
    <circle cx="12" cy="12" r="10" />
  </Plein>
)
// Administration : un engrenage.
export const IconeCle = (p: P) => (
  <Plein {...p} trous={<circle cx="12" cy="12" r="3" fill="black" stroke="none" />}>
    <circle cx="12" cy="12" r="7.2" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
      <rect key={a} x="10.4" y="1.6" width="3.2" height="4.6" rx="1" transform={`rotate(${a} 12 12)`} />
    ))}
  </Plein>
)
export const IconeMenu = (p: P) => (
  <Trait {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Trait>
)
export const IconeFermer = (p: P) => (
  <Trait {...p}><path d="M6 6l12 12M18 6L6 18" /></Trait>
)
export const IconeChevron = (p: P) => (
  <Trait {...p}><path d="M9 6l6 6-6 6" /></Trait>
)
// Boulodrome : une boule striée et le but.
export const IconeBoules = (p: P) => (
  <Plein {...p} trous={<path d="M7.4 7.9c-2.3 4.3-2.3 9.5 0 13.8M12.6 7.9c2.3 4.3 2.3 9.5 0 13.8" strokeWidth={1.4} />}>
    <circle cx="10" cy="14.8" r="7.6" /><circle cx="19.4" cy="5.2" r="2.6" />
  </Plein>
)
// Déconnexion : une porte et une flèche qui sort.
export const IconeSortie = (p: P) => (
  <Plein {...p} trous={<circle cx="9.4" cy="12" r="1.1" fill="black" stroke="none" />}
    dessus={<path d="M14.5 12h6.5M18.2 8.8 21.4 12l-3.2 3.2" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />}>
    <path d="M3 4.5A1.5 1.5 0 0 1 4.5 3H12v18H4.5A1.5 1.5 0 0 1 3 19.5z" />
  </Plein>
)
export const IconeLieu = (p: P) => (
  <Plein {...p} trous={<circle cx="12" cy="9.5" r="2.8" fill="black" stroke="none" />}>
    <path d="M12 22s7.6-6.6 7.6-12.5a7.6 7.6 0 1 0-15.2 0C4.4 15.4 12 22 12 22z" />
  </Plein>
)
// Archives : un dossier.
export const IconeArchives = (p: P) => (
  <Plein {...p} trous={<path d="M2.8 9.6h18.4" strokeWidth={1.4} />}>
    <path d="M2.5 6.2a2 2 0 0 1 2-2h4.6l2.1 2.3h8.3a2 2 0 0 1 2 2v9.8a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z" />
  </Plein>
)
export const IconeRecherche = (p: P) => (
  <Plein {...p} trous={<circle cx="10.5" cy="10.5" r="4.4" fill="black" stroke="none" />}
    dessus={<path d="m15.6 15.6 5 5" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" />}>
    <circle cx="10.5" cy="10.5" r="7.2" />
  </Plein>
)
// Photos : un polaroïd.
export const IconePhoto = (p: P) => (
  <Plein {...p} trous={<rect x="6.3" y="5.3" width="11.4" height="10.4" rx="1" fill="black" stroke="none" />}
    dessus={<><path d="M6.8 15.2 10 11.6l2.4 2.4 1.9-1.9 3 3.1z" /><circle cx="14.8" cy="8.4" r="1.3" /></>}>
    <rect x="4" y="3" width="16" height="18.5" rx="2" />
  </Plein>
)
export const IconeDocument = (p: P) => (
  <Plein {...p} trous={<><path d="M14 2.6v4.9h4.9" strokeWidth={1.5} /><path d="M8.4 12h7.2M8.4 15.4h7.2M8.4 18.8h4.4" strokeWidth={1.5} /></>}>
    <path d="M6.5 2.5H14l5.5 5.5v12.5a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 20.5V4a1.5 1.5 0 0 1 1.5-1.5z" />
  </Plein>
)
export const IconeOeil = (p: P) => (
  <Trait {...p}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></Trait>
)
export const IconeOeilBarre = (p: P) => (
  <Trait {...p}>
    <path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-2.6 3.5M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
  </Trait>
)
// Tableau de bord : un graphique en barres.
export const IconeTableau = (p: P) => (
  <Plein {...p}>
    <rect x="3" y="12.5" width="4.6" height="8.5" rx="1.2" /><rect x="9.7" y="4" width="4.6" height="17" rx="1.2" /><rect x="16.4" y="8.5" width="4.6" height="12.5" rx="1.2" />
  </Plein>
)
export const IconeEtoile = (p: P) => (
  <Plein {...p}><path d="m12 2.3 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.2l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" /></Plein>
)
// Désinscription : flèche de retour dans un rond.
export const IconeRetour = (p: P) => (
  <Plein {...p} trous={<><path d="M10.4 7.6 6.6 11.4l3.8 3.8" strokeWidth={2} /><path d="M6.8 11.4h6.4a3.4 3.4 0 0 1 0 6.8H12" strokeWidth={2} /></>}>
    <circle cx="12" cy="12" r="10" />
  </Plein>
)
