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
  quiz?: number              // parties du quiz terminées
  quiz_parfaits?: number     // parties sans faute (5 / 5)
}

export type Badge = { icone: string; nom: string; detail: string; seuil: number; atteint: (c: CompteursBadges) => number; enCours?: (c: CompteursBadges) => number; cache?: boolean }

export const BADGES: Badge[] = [
  { icone: '🎯', nom: 'Première partie', detail: '1 concours joué', seuil: 1, atteint: (c) => c.concours_record },
  { icone: '🏅', nom: 'Compétiteur', detail: '5 concours dans la saison', seuil: 5, atteint: (c) => c.concours_record, enCours: (c) => c.concours_saison },
  { icone: '🏆', nom: 'Grand compétiteur', detail: '10 concours dans la saison', seuil: 10, atteint: (c) => c.concours_record, enCours: (c) => c.concours_saison },
  { icone: '🏟️', nom: 'Habitué du boulodrome', detail: '10 jours au boulodrome dans la saison', seuil: 10, atteint: (c) => c.boulodrome_record, enCours: (c) => c.boulodrome_saison },
  { icone: '💜', nom: 'Fidèle du boulodrome', detail: '30 jours au boulodrome dans la saison', seuil: 30, atteint: (c) => c.boulodrome_record, enCours: (c) => c.boulodrome_saison },
  { icone: '🎉', nom: 'Toujours partant', detail: 'Présent à 5 événements du club', seuil: 5, atteint: (c) => c.club },
  { icone: '📱', nom: 'Accro à l\'appli', detail: 'Application ouverte 30 jours', seuil: 30, atteint: (c) => c.visites },
  { icone: '🚀', nom: 'Toujours connecté', detail: 'Application ouverte 100 jours', seuil: 100, atteint: (c) => c.visites },
  { icone: '🧠', nom: 'Curieux', detail: '1 quiz terminé', seuil: 1, atteint: (c) => c.quiz ?? 0 },
  { icone: '📚', nom: 'Élève assidu', detail: '10 quiz terminés', seuil: 10, atteint: (c) => c.quiz ?? 0 },
  { icone: '📜', nom: 'Historien du club', detail: '50 quiz terminés', seuil: 50, atteint: (c) => c.quiz ?? 0 },
  { icone: '💯', nom: 'Sans faute', detail: 'Un quiz réussi 5 / 5', seuil: 1, atteint: (c) => c.quiz_parfaits ?? 0 },
  { icone: '👑', nom: 'Mémoire du club', detail: '10 quiz réussis 5 / 5', seuil: 10, atteint: (c) => c.quiz_parfaits ?? 0 },
  // Dépend de l'âge : jamais affiché dans « à gagner ».
  { icone: '🎖️', nom: 'Vétéran', detail: 'Joueur vétéran du club', seuil: 1, atteint: (c) => (c.veteran ? 1 : 0), cache: true },
]

export function trierBadges(c: CompteursBadges) {
  return {
    obtenus: BADGES.filter((b) => b.atteint(c) >= b.seuil),
    aGagner: BADGES.filter((b) => b.atteint(c) < b.seuil && !b.cache).map((b) => ({ ...b, fait: (b.enCours ?? b.atteint)(c) })),
  }
}

// Membre : une partie du quiz vient d'être terminée (hors connexion, elle n'est pas comptée).
export const EVENEMENT_QUIZ = 'lbdsj-quiz-note' // partie enregistrée : badges et classement à relire
export function noterQuiz(score: number) {
  void supabase.rpc('noter_quiz', { p_score: score }).then(({ error }) => { if (!error) window.dispatchEvent(new Event(EVENEMENT_QUIZ)) })
}

// Classement du quiz : le plus de bonnes réponses d'abord ; à égalité, la meilleure réussite
// (comme un goal-average). Même rang pour les ex æquo.
export type LigneClassement = { prenom: string; nom: string; bonnes: number; questions: number; moi: boolean }
export function rangs(lignes: LigneClassement[]): (LigneClassement & { rang: number })[] {
  // À nombre de bonnes réponses égal, moins de questions posées = meilleure réussite.
  const l = [...lignes].sort((a, b) => b.bonnes - a.bonnes || a.questions - b.questions)
  let rang = 0
  return l.map((x, i) => {
    const p = l[i - 1]
    if (!p || p.bonnes !== x.bonnes || p.questions !== x.questions) rang = i + 1
    return { ...x, rang }
  })
}

export async function lireMesBadges(): Promise<CompteursBadges | null> {
  const { data, error } = await supabase.rpc('mes_badges').maybeSingle()
  return error || !data ? null : data as CompteursBadges
}

export function useMesBadges(): CompteursBadges | null {
  const [c, setC] = useState<CompteursBadges | null>(null)
  useEffect(() => { void lireMesBadges().then(setC) }, [])
  return c
}
