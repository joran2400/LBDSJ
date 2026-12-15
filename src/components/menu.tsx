// Liste des rubriques de l'application, selon le rôle.
// Utilisée par la barre du bas, le menu latéral (☰) et la page « Plus ».
import type { ReactNode } from 'react'
import {
  IconeAccueil, IconeArchives, IconeBoules, IconeCalendrier, IconeCle, IconeHorloge, IconeListe, IconeMain, IconeMessage,
  IconeDocument, IconePersonne, IconePhoto,
} from './Icones'

export type Entree = { vers: string; libelle: string; court?: string; icone: (taille: number) => ReactNode }

const E = {
  accueil: { vers: '/', libelle: 'Accueil', icone: (t: number) => <IconeAccueil taille={t} /> },
  calendrier: { vers: '/calendrier', libelle: 'Calendrier et inscriptions', icone: (t: number) => <IconeCalendrier taille={t} /> },
  douze: { vers: '/12-heures', libelle: '12 Heures Boulistes', court: '12 Heures', icone: (t: number) => <IconeHorloge taille={t} /> },
  inscriptions: { vers: '/mes-inscriptions', libelle: 'Mes inscriptions', icone: (t: number) => <IconeListe taille={t} /> },
  benevoles: { vers: '/benevoles', libelle: 'Coin des bénévoles', icone: (t: number) => <IconeMain taille={t} /> },
  boulodrome: { vers: '/boulodrome', libelle: 'Occupation du boulodrome', icone: (t: number) => <IconeBoules taille={t} /> },
  archives: { vers: '/archives', libelle: 'Archives du club', court: 'Archives', icone: (t: number) => <IconeArchives taille={t} /> },
  mur: { vers: '/mur', libelle: 'Mur des photos', icone: (t: number) => <IconePhoto taille={t} /> },
  documents: { vers: '/documents', libelle: 'Documents', icone: (t: number) => <IconeDocument taille={t} /> },
  contact: { vers: '/contact', libelle: 'Contact', icone: (t: number) => <IconeMessage taille={t} /> },
  compte: { vers: '/compte', libelle: 'Mon compte', icone: (t: number) => <IconePersonne taille={t} /> },
  demande: { vers: '/demande-compte', libelle: 'Demander un compte (si sociétaire)', court: 'Demander un compte (si sociétaire)', icone: (t: number) => <IconePersonne taille={t} /> },
  connexion: { vers: '/connexion', libelle: 'Se connecter', court: 'Connexion', icone: (t: number) => <IconePersonne taille={t} /> },
  admin: { vers: '/admin', libelle: 'Espace administrateur', court: 'Admin', icone: (t: number) => <IconeCle taille={t} /> },
} satisfies Record<string, Entree>

// Les 4 raccourcis de la barre du bas (le 5e bouton ouvre le menu complet).
export function entreesBarre(role: string): Entree[] {
  if (role === 'invite') return [E.accueil, E.calendrier, E.archives, E.contact]
  if (role === 'admin') return [E.accueil, E.calendrier, E.archives, E.admin]
  return [E.accueil, E.calendrier, E.inscriptions, E.archives]
}

// Les tuiles de l'accueil, dans l'ordre (de haut à gauche à bas à droite ; la 7e, le mur, en largeur), les mêmes pour
// tout le monde. « reserve » : rubrique réservée aux membres (grisée pour un invité).
export function tuilesAccueil(role: string): (Entree & { reserve: boolean })[] {
  const membres = new Set<Entree>([E.inscriptions, E.benevoles, E.boulodrome])
  return [E.calendrier, E.inscriptions, E.benevoles, E.douze, E.boulodrome, E.archives, E.mur]
    .map((e) => ({ ...e, reserve: role === 'invite' && membres.has(e) }))
}

// Toutes les rubriques du menu ☰, regroupées.
export function sectionsMenu(role: string): { titre: string; entrees: Entree[] }[] {
  if (role === 'invite') {
    return [
      { titre: 'Le club', entrees: [E.accueil, E.calendrier, E.douze, E.archives, E.mur, E.contact] },
      { titre: 'Membres', entrees: [E.connexion] },
    ]
  }
  const sections = [
    { titre: 'Le club', entrees: [E.accueil, E.calendrier, E.douze, E.archives, E.mur] },
    { titre: 'Pour moi', entrees: [E.inscriptions, E.benevoles, E.boulodrome, E.documents] },
    { titre: 'Contact et compte', entrees: [E.contact, E.compte] },
  ]
  if (role === 'admin') sections.push({ titre: 'Administration', entrees: [E.admin] })
  return sections
}
