// Icônes simples (dessins vectoriels). Taille par défaut : 24 px.
import type { ReactNode } from 'react'

type P = { taille?: number; className?: string }

function Icone({ taille = 24, className, children }: P & { children: ReactNode }) {
  return (
    <svg
      width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}
    >
      {children}
    </svg>
  )
}

export const IconeAccueil = (p: P) => (
  <Icone {...p}><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></Icone>
)
export const IconeCalendrier = (p: P) => (
  <Icone {...p}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></Icone>
)
export const IconeListe = (p: P) => (
  <Icone {...p}><path d="M9 6h12M9 12h12M9 18h12" /><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" /></Icone>
)
export const IconeHorloge = (p: P) => (
  <Icone {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" /></Icone>
)
export const IconeMessage = (p: P) => (
  <Icone {...p}><path d="M4 5h16v11H8l-4 4z" /></Icone>
)
export const IconePersonne = (p: P) => (
  <Icone {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></Icone>
)
export const IconeCle = (p: P) => (
  <Icone {...p}><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M17 6l3 3M15 8l2 2" /></Icone>
)
export const IconeMenu = (p: P) => (
  <Icone {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Icone>
)
export const IconeFermer = (p: P) => (
  <Icone {...p}><path d="M6 6l12 12M18 6L6 18" /></Icone>
)
export const IconeChevron = (p: P) => (
  <Icone {...p}><path d="M9 6l6 6-6 6" /></Icone>
)
// Boulodrome : deux boules et le but.
export const IconeBoules = (p: P) => (
  <Icone {...p}><circle cx="7.5" cy="14" r="4.5" /><circle cx="16.5" cy="14" r="4.5" /><circle cx="12" cy="5" r="1.5" /></Icone>
)
export const IconeSortie = (p: P) => (
  <Icone {...p}><path d="M15 4h4v16h-4" /><path d="M10 8l-4 4 4 4M6 12h10" /></Icone>
)
export const IconeLieu = (p: P) => (
  <Icone {...p}><path d="M12 21s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></Icone>
)
// Archives : une boîte d'archives.
export const IconeArchives = (p: P) => (
  <Icone {...p}><rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v10a1 1 0 001 1h12a1 1 0 001-1V9" /><path d="M10 13h4" /></Icone>
)
export const IconeRecherche = (p: P) => (
  <Icone {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></Icone>
)
export const IconePhoto = (p: P) => (
  <Icone {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-8 8" /></Icone>
)
export const IconeDocument = (p: P) => (
  <Icone {...p}><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></Icone>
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

// Facebook : le « f » blanc dans un rond bleu (couleurs de Facebook, pour qu'on le reconnaisse).
export const IconeFacebook = ({ taille = 24, className }: P) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <circle cx="12" cy="12" r="11" fill="#1877F2" />
    <path fill="#fff" d="M13.4 21.9v-7.2h2.4l.4-2.8h-2.8v-1.8c0-.8.3-1.4 1.4-1.4h1.5V6.2c-.3 0-1.2-.1-2.2-.1-2.2 0-3.6 1.3-3.6 3.7v2.1H8.1v2.8h2.4v7.1c.9.2 1.9.2 2.9.1z" />
  </svg>
)
