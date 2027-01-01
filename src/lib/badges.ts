// Badges du profil (Mon compte → « Badges obtenus »). Les nombres viennent de la base
// (fonction « mes_badges ») : chacun ne voit que les siens. Un badge obtenu reste acquis.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export type CompteursBadges = {
  concours_saison: number    // concours joués cette saison (du 1er septembre au 31 août)
  concours_record: number    // meilleure saison
  boulodrome_saison: number  // jours de présence au boulodrome cette saison
  boulodrome_record: number
  club: number               // présences aux événements Club
  visites: number            // jours où l'application a été ouverte
  veteran: boolean
}

type Badge = { icone: string; nom: string; detail: string; seuil: number; atteint: (c: CompteursBadges) => number; enCours?: (c: CompteursBadges) => number; cache?: boolean }

export const BADGES: Badge[] = [
  { icone: '🎯', nom: 'Première partie', detail: '1 concours joué', seuil: 1, atteint: (c) => c.concours_record },
  { icone: '🏅', nom: 'Compétiteur', detail: '5 concours dans la saison', seuil: 5, atteint: (c) => c.concours_record, enCours: (c) => c.concours_saison },
  { icone: '🏆', nom: 'Grand compétiteur', detail: '10 concours dans la saison', seuil: 10, atteint: (c) => c.concours_record, enCours: (c) => c.concours_saison },
  { icone: '🏟️', nom: 'Habitué du boulodrome', detail: '10 jours au boulodrome dans la saison', seuil: 10, atteint: (c) => c.boulodrome_record, enCours: (c) => c.boulodrome_saison },
  { icone: '💜', nom: 'Fidèle du boulodrome', detail: '30 jours au boulodrome dans la saison', seuil: 30, atteint: (c) => c.boulodrome_record, enCours: (c) => c.boulodrome_saison },
  { icone: '🎉', nom: 'Toujours partant', detail: 'Présent à 5 événements du club', seuil: 5, atteint: (c) => c.club },
  { icone: '📱', nom: 'Accro à l\'appli', detail: 'Application ouverte 30 jours', seuil: 30, atteint: (c) => c.visites },
  { icone: '🚀', nom: 'Toujours connecté', detail: 'Application ouverte 100 jours', seuil: 100, atteint: (c) => c.visites },
  // Dépend de l'âge : jamais affiché dans « à gagner ».
  { icone: '🎖️', nom: 'Vétéran', detail: 'Joueur vétéran du club', seuil: 1, atteint: (c) => (c.veteran ? 1 : 0), cache: true },
]

export function trierBadges(c: CompteursBadges) {
  return {
    obtenus: BADGES.filter((b) => b.atteint(c) >= b.seuil),
    aGagner: BADGES.filter((b) => b.atteint(c) < b.seuil && !b.cache).map((b) => ({ ...b, fait: (b.enCours ?? b.atteint)(c) })),
  }
}

export function useMesBadges(): CompteursBadges | null {
  const [c, setC] = useState<CompteursBadges | null>(null)
  useEffect(() => {
    supabase.rpc('mes_badges').maybeSingle().then(({ data, error }) => { if (!error && data) setC(data as CompteursBadges) })
  }, [])
  return c
}
