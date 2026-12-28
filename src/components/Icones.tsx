// Icônes de l'application (dessins vectoriels « bicolores ») : un trait fin et une surface
// légèrement teintée de la même couleur. Taille par défaut : 24 px.
import type { ReactNode } from 'react'

type P = { taille?: number; className?: string }

function Icone({ taille = 24, className, children }: P & { children: ReactNode }) {
  return (
    <svg
      width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}
    >
      {children}
    </svg>
  )
}
// Surface teintée (sans trait).
const Fond = ({ d }: { d: string }) => <path d={d} fill="currentColor" stroke="none" opacity={0.22} />
const Point = ({ x, y, r = 1.1 }: { x: number; y: number; r?: number }) => <circle cx={x} cy={y} r={r} fill="currentColor" stroke="none" />

export const IconeAccueil = (p: P) => (
  <Icone {...p}>
    <Fond d="M5 10.2 12 4.6l7 5.6V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19z" />
    <path d="M2.8 11.4 12 3.8l9.2 7.6" /><path d="M5 9.8v9.2a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V9.8" />
    <path d="M10 20.5v-4.3a2 2 0 0 1 4 0v4.3" />
  </Icone>
)
export const IconeCalendrier = (p: P) => (
  <Icone {...p}>
    <Fond d="M5.5 5h13A2.5 2.5 0 0 1 21 7.5V10H3V7.5A2.5 2.5 0 0 1 5.5 5z" />
    <rect x="3" y="5" width="18" height="16" rx="2.5" /><path d="M3 10h18M8 3v4M16 3v4" />
    <Point x={8} y={14} /><Point x={12} y={14} /><Point x={16} y={14} /><Point x={8} y={17.5} /><Point x={12} y={17.5} />
  </Icone>
)
export const IconeListe = (p: P) => (
  <Icone {...p}>
    <Fond d="M7 4.5h10A2 2 0 0 1 19 6.5v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-12a2 2 0 0 1 2-2z" />
    <rect x="5" y="4.5" width="14" height="16" rx="2.2" /><rect x="9" y="2.6" width="6" height="3.6" rx="1.2" />
    <path d="m8.3 11 1.4 1.4 2.4-2.4M14.2 11.5h1.8M8.3 16l1.4 1.4 2.4-2.4M14.2 16.5h1.8" />
  </Icone>
)
export const IconeHorloge = (p: P) => (
  <Icone {...p}>
    <Fond d="M12 6a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15z" />
    <circle cx="12" cy="13.5" r="7.8" /><path d="M12 13.5V9.6M12 13.5l2.6 1.9M10 2.6h4M12 2.6v3.1M18.6 6.4l1.5-1.5" />
  </Icone>
)
export const IconeMessage = (p: P) => (
  <Icone {...p}>
    <Fond d="M5 4.5h14A2.5 2.5 0 0 1 21.5 7v8a2.5 2.5 0 0 1-2.5 2.5h-9l-4.5 3.5v-3.5H5A2.5 2.5 0 0 1 2.5 15V7A2.5 2.5 0 0 1 5 4.5z" />
    <path d="M5 4.5h14A2.5 2.5 0 0 1 21.5 7v8a2.5 2.5 0 0 1-2.5 2.5h-9l-4.5 3.5v-3.5H5A2.5 2.5 0 0 1 2.5 15V7A2.5 2.5 0 0 1 5 4.5z" />
    <Point x={8} y={11} /><Point x={12} y={11} /><Point x={16} y={11} />
  </Icone>
)
export const IconePersonne = (p: P) => (
  <Icone {...p}>
    <Fond d="M12 4.2a3.8 3.8 0 1 1 0 7.6 3.8 3.8 0 0 1 0-7.6zM4.5 20.5c.8-3.8 3.9-6 7.5-6s6.7 2.2 7.5 6z" />
    <circle cx="12" cy="8" r="3.8" /><path d="M4.5 20.5c.8-3.8 3.9-6 7.5-6s6.7 2.2 7.5 6" />
  </Icone>
)
// Administration : un bouclier.
export const IconeCle = (p: P) => (
  <Icone {...p}>
    <Fond d="M12 2.8 19.5 5.6v5.6c0 4.7-3.2 8.6-7.5 10-4.3-1.4-7.5-5.3-7.5-10V5.6z" />
    <path d="M12 2.8 19.5 5.6v5.6c0 4.7-3.2 8.6-7.5 10-4.3-1.4-7.5-5.3-7.5-10V5.6z" /><path d="m8.8 12 2.2 2.2 4.4-4.4" />
  </Icone>
)
export const IconeMenu = (p: P) => (
  <Icone {...p}><path d="M4 7h16M4 12h16M4 17h10" /></Icone>
)
export const IconeFermer = (p: P) => (
  <Icone {...p}><path d="M6 6l12 12M18 6L6 18" /></Icone>
)
export const IconeChevron = (p: P) => (
  <Icone {...p}><path d="M9 6l6 6-6 6" /></Icone>
)
// Boulodrome : deux boules et le but.
export const IconeBoules = (p: P) => (
  <Icone {...p}>
    <Fond d="M6.8 10a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM17.2 10a5 5 0 1 1 0 10 5 5 0 0 1 0-10z" />
    <circle cx="6.8" cy="15" r="5" /><circle cx="17.2" cy="15" r="5" />
    <path d="M4.3 13.3a3 3 0 0 1 2.2-1.5M14.7 13.3a3 3 0 0 1 2.2-1.5" />
    <Point x={12} y={5.5} r={1.9} />
  </Icone>
)
export const IconeSortie = (p: P) => (
  <Icone {...p}>
    <Fond d="M14 3.5h4a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5h-4z" />
    <path d="M14 3.5h4a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5h-4" /><path d="M9.5 8 5.5 12l4 4M5.5 12h10" />
  </Icone>
)
export const IconeLieu = (p: P) => (
  <Icone {...p}>
    <Fond d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" />
    <path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" />
  </Icone>
)
// Archives : une boîte d'archives.
export const IconeArchives = (p: P) => (
  <Icone {...p}>
    <Fond d="M4.5 4h15A1.5 1.5 0 0 1 21 5.5V9H3V5.5A1.5 1.5 0 0 1 4.5 4z" />
    <rect x="3" y="4" width="18" height="5" rx="1.5" />
    <path d="M5 9v9.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V9" /><path d="M10 13h4" />
  </Icone>
)
export const IconeRecherche = (p: P) => (
  <Icone {...p}>
    <Fond d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14z" />
    <circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" />
  </Icone>
)
export const IconePhoto = (p: P) => (
  <Icone {...p}>
    <Fond d="M3.5 17 8.5 12l4 4 2.5-2.5 5.5 5H5.5a2 2 0 0 1-2-2z" />
    <rect x="3" y="5" width="18" height="14.5" rx="2.5" /><path d="M3.5 17 8.5 12l4 4 2.5-2.5 5.5 5" />
    <Point x={16} y={9.5} r={1.6} />
  </Icone>
)
export const IconeDocument = (p: P) => (
  <Icone {...p}>
    <Fond d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" />
  </Icone>
)
export const IconeOeil = (p: P) => (
  <Icone {...p}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></Icone>
)
export const IconeOeilBarre = (p: P) => (
  <Icone {...p}>
    <path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-2.6 3.5M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
  </Icone>
)
// Tableau de bord : un graphique.
export const IconeTableau = (p: P) => (
  <Icone {...p}>
    <Fond d="M5.5 3.5h13a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z" />
    <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" /><path d="M8 16.5v-4M12 16.5v-9M16 16.5v-6" />
  </Icone>
)
export const IconeEtoile = (p: P) => (
  <Icone {...p}>
    <Fond d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
    <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
  </Icone>
)
// Désinscription : flèche de retour.
export const IconeRetour = (p: P) => (
  <Icone {...p}>
    <Fond d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z" />
    <path d="M10 8 6.5 11.5 10 15" /><path d="M6.5 11.5h7a3.5 3.5 0 0 1 0 7H12" />
  </Icone>
)
