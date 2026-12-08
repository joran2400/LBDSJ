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
  blocs: Bloc[]
}

// Adresse publique de l'affiche (image stockée dans Supabase Storage).
export function urlAffiche(chemin: string | null): string | null {
  if (!chemin) return null
  return supabase.storage.from('affiches').getPublicUrl(chemin).data.publicUrl
}

// La page est-elle encore vide ?
export function pageVide(p: Page12h): boolean {
  return !p.affiche_path && !p.date_evenement && !p.horaires && !p.repas && !p.tirage && p.blocs.length === 0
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
