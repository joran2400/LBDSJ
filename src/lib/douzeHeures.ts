// Page « 12 Heures Boulistes » : données saisies par l'administrateur.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useActualisation } from './direct'

export type Bloc = { titre: string; texte: string }

export type Page12h = {
  affiche_path: string | null
  date_evenement: string | null
  date_fin: string | null
  horaires: string | null
  repas: string | null
  tirage: string | null
  tombola?: string | null
  // Image facultative (tirage, menu du repas, lots de la tombola) et date de publication.
  tirage_image?: string | null
  repas_image?: string | null
  tombola_image?: string | null
  tirage_maj?: string | null
  repas_maj?: string | null
  tombola_maj?: string | null
  blocs: Bloc[]
}

// Les trois boutons du haut de la page : grisés tant que l'admin ne les a pas remplis.
export const RUBRIQUES_12H = [
  { code: 'tirage', libelle: 'Tirage', icone: '🎲' },
  { code: 'repas', libelle: 'Repas', icone: '🍽️' },
  { code: 'tombola', libelle: 'Tombola', icone: '🎟️' },
] as const
export type Rubrique12h = typeof RUBRIQUES_12H[number]['code']

// « À suivre », « Bientôt », « - »… saisis à la main comptent comme vide (bouton grisé).
const ATTENTE = /^[\s\-–.…]*(à|a) suivre[\s.!…]*$|^[\s\-–.…]*(bient[oô]t|prochainement|en attente)[\s.!…]*$|^[\s\-–.…?]*$/i
export function texte12h(t: string | null | undefined): string | null {
  const v = t?.trim()
  return v && !ATTENTE.test(v) ? v : null
}

export function contenu12h(p: Page12h, r: Rubrique12h): { texte: string | null; image: string | null; maj: string | null } {
  return { texte: texte12h(p[r]), image: p[`${r}_image`] ?? null, maj: p[`${r}_maj`] ?? null }
}
export function rempli12h(p: Page12h, r: Rubrique12h): boolean {
  const c = contenu12h(p, r)
  return !!(c.texte || c.image)
}

// Adresse publique de l'affiche (image stockée dans Supabase Storage).
export function urlAffiche(chemin: string | null): string | null {
  if (!chemin) return null
  return supabase.storage.from('affiches').getPublicUrl(chemin).data.publicUrl
}

// La page est-elle encore vide ?
export function pageVide(p: Page12h): boolean {
  return !p.affiche_path && !p.date_evenement && !p.horaires && !p.repas && !p.tirage && !p.tombola
    && !p.tirage_image && !p.repas_image && !p.tombola_image && p.blocs.length === 0
}

export function usePage12h() {
  const [page, setPage] = useState<Page12h | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const maj = useActualisation(['twelve_hours_page'])
  useEffect(() => {
    supabase.from('twelve_hours_page').select('*').eq('id', 1).maybeSingle().then(({ data, error }) => {
      if (error || !data) setErreur('Impossible de charger la page. Vérifiez votre connexion internet.')
      else setPage(data as Page12h)
    })
  }, [maj])
  return { page, erreur }
}
