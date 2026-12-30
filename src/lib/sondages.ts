// Sondages : l'admin pose une question avec des choix à un public choisi.
// Les membres conviés votent depuis l'accueil (un seul vote, définitif) ;
// les résultats s'affichent après le vote. L'admin voit qui a voté quoi.
import { useCallback, useEffect, useState } from 'react'
import { appelerFonction, supabase } from './supabase'
import { aujourdhui } from './dates'

export type VisibiliteSondage = 'membres' | 'licencies' | 'societaires' | 'choix'
export const VISIBILITES_SONDAGE: { code: VisibiliteSondage; libelle: string }[] = [
  { code: 'membres', libelle: 'Licenciés et sociétaires' },
  { code: 'licencies', libelle: 'Licenciés' },
  { code: 'societaires', libelle: 'Sociétaires' },
  { code: 'choix', libelle: 'Personnes choisies' },
]

export type Sondage = {
  id: string; question: string; choix: string[]; multiple: boolean
  visibilite: VisibiliteSondage; date_fin: string | null; ferme: boolean; created_at: string
}
export type Resultat = { choix: number; voix: number; votants: number }

export const estOuvert = (s: Sondage, jour = aujourdhui()) => !s.ferme && (!s.date_fin || s.date_fin >= jour)

// Tous les sondages que je peux voir (les plus récents d'abord).
export function useSondages() {
  const [sondages, setSondages] = useState<Sondage[] | null>(null)
  const charger = useCallback(() => {
    supabase.from('sondages').select('*').order('created_at', { ascending: false })
      .then(({ data }) => setSondages((data ?? []) as Sondage[]))
  }, [])
  useEffect(charger, [charger])
  return { sondages, recharger: charger }
}

// Mon vote (null : pas encore voté).
export async function monVote(sondageId: string, profilId: string): Promise<number[] | null> {
  const { data } = await supabase.from('sondage_votes').select('choix').eq('sondage_id', sondageId).eq('profile_id', profilId).maybeSingle()
  return data ? (data.choix as number[]) : null
}

export async function voter(sondageId: string, choix: number[]) {
  const { error } = await supabase.rpc('voter_sondage', { p_sondage: sondageId, p_choix: choix })
  if (error) {
    const m = error.message
    throw new Error(m.includes('déjà voté') ? 'Vous avez déjà voté.' : m.includes('fermé') ? 'Ce sondage est fermé.' : m.includes('Choisissez') ? 'Choisissez une réponse.' : "Le vote n'a pas été enregistré. Vérifiez votre connexion.")
  }
}

export async function resultats(sondageId: string): Promise<Resultat[]> {
  const { data, error } = await supabase.rpc('resultats_sondage', { p_sondage: sondageId })
  if (error) throw new Error('Résultats indisponibles.')
  return (data ?? []) as Resultat[]
}

// ---------- Admin ----------
export type VoteDetail = { profile_id: string; nom: string; prenom: string; choix: number[] | null }
export async function votesDetail(sondageId: string): Promise<VoteDetail[]> {
  const { data } = await supabase.rpc('votes_sondage', { p_sondage: sondageId })
  return (data ?? []) as VoteDetail[]
}

export async function creerSondage(s: { question: string; choix: string[]; multiple: boolean; visibilite: VisibiliteSondage; date_fin: string | null },
  invites: string[], prevenir: boolean): Promise<string> {
  const { data, error } = await supabase.from('sondages').insert(s).select('id').single()
  if (error || !data) throw new Error("Le sondage n'a pas été enregistré.")
  if (s.visibilite === 'choix' && invites.length) {
    const { error: e2 } = await supabase.from('sondage_invites').insert(invites.map((profile_id) => ({ sondage_id: data.id, profile_id })))
    if (e2) return 'Sondage créé, mais les personnes conviées n\'ont pas été enregistrées.'
  }
  if (!prevenir) return 'Sondage créé (sans notification) : il est sur l\'accueil des personnes conviées.'
  try {
    const n = await prevenirSondage(data.id)
    return `Sondage créé. ${texteEnvoi(n)}`
  } catch (e) { return `Sondage créé, mais la notification n'a pas fonctionné : ${(e as Error).message}` }
}

// Notification « Nouveau sondage » aux personnes qui peuvent voter (nombre de téléphones prévenus).
export async function prevenirSondage(id: string): Promise<number> {
  const r = await appelerFonction<{ envoyes: number }>('notifications', { action: 'envoyer', type: 'sondage', id })
  return r.envoyes
}

export const texteEnvoi = (n: number) => n
  ? `Notification envoyée à ${n} téléphone${n > 1 ? 's' : ''}.`
  : 'Aucun téléphone prévenu : aucune personne conviée n\'a activé les notifications.'

export async function changerSondage(id: string, champs: Partial<Pick<Sondage, 'ferme' | 'date_fin'>>) {
  const { error } = await supabase.from('sondages').update(champs).eq('id', id)
  if (error) throw new Error("La modification n'a pas été enregistrée.")
}

export async function supprimerSondage(id: string) {
  const { error } = await supabase.from('sondages').delete().eq('id', id)
  if (error) throw new Error("Le sondage n'a pas été supprimé.")
}
