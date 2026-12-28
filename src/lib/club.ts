// Événements Club (personnes conviées, réponses présent / absent)
// et pièces des concours (programme, tirage).
import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { Evenement, PieceConcours } from './evenements'

// ---------- Présences ----------
export type Presence = {
  profile_id: string; nom: string; prenom: string; present: boolean | null
  avec_conjoint: boolean | null; nb_accompagnants: number | null
}
// Détails d'une réponse « présent » (si l'admin les demande).
export type DetailsPresence = { avec_conjoint: boolean | null; nb_accompagnants: number | null }

// Ma réponse (null = pas encore répondu).
export function useMaPresence(eventId: string, profilId: string | null | undefined, actif: boolean) {
  const [present, setPresent] = useState<boolean | null | undefined>(undefined)
  const [details, setDetails] = useState<DetailsPresence>({ avec_conjoint: null, nb_accompagnants: null })
  useEffect(() => {
    if (!actif || !profilId) return
    supabase.from('presences').select('present, avec_conjoint, nb_accompagnants').eq('event_id', eventId).eq('profile_id', profilId).maybeSingle()
      .then(({ data }) => {
        const d = data as ({ present: boolean } & DetailsPresence) | null
        setPresent(d ? d.present : null)
        if (d) setDetails({ avec_conjoint: d.avec_conjoint, nb_accompagnants: d.nb_accompagnants })
      })
  }, [eventId, profilId, actif])
  const repondre = async (valeur: boolean, d: DetailsPresence = { avec_conjoint: null, nb_accompagnants: null }) => {
    const { error } = await supabase.rpc('repondre_presence', {
      p_event: eventId, p_present: valeur, p_conjoint: valeur ? d.avec_conjoint : null, p_accompagnants: valeur ? d.nb_accompagnants : null,
    })
    if (error) throw new Error(error.message.includes('passé') ? 'Cet événement est passé.' : 'La réponse n\'a pas été enregistrée. Vérifiez votre connexion.')
    setPresent(valeur)
    setDetails(valeur ? d : { avec_conjoint: null, nb_accompagnants: null })
  }
  return { present, details, repondre }
}

// Admin : toutes les réponses (et ceux qui n'ont pas répondu).
export function usePresences(eventId: string, actif: boolean) {
  const [liste, setListe] = useState<Presence[] | null>(null)
  const charger = useCallback(() => {
    if (!actif) return
    supabase.rpc('presences_evenement', { p_event: eventId }).then(({ data }) => setListe((data ?? []) as Presence[]))
  }, [eventId, actif])
  useEffect(charger, [charger])
  return { liste, recharger: charger }
}

// ---------- Personnes conviées (visibilité « Personnes choisies ») ----------
export async function chargerInvites(eventId: string): Promise<string[]> {
  const { data } = await supabase.from('event_invites').select('profile_id').eq('event_id', eventId)
  return (data ?? []).map((i) => (i as { profile_id: string }).profile_id)
}

export async function enregistrerInvites(eventId: string, ids: string[]) {
  const avant = await chargerInvites(eventId)
  const aRetirer = avant.filter((id) => !ids.includes(id))
  const aAjouter = ids.filter((id) => !avant.includes(id))
  if (aRetirer.length) {
    const { error } = await supabase.from('event_invites').delete().eq('event_id', eventId).in('profile_id', aRetirer)
    if (error) throw new Error('La liste des personnes conviées n\'a pas pu être enregistrée.')
  }
  if (aAjouter.length) {
    const { error } = await supabase.from('event_invites').insert(aAjouter.map((profile_id) => ({ event_id: eventId, profile_id })))
    if (error) throw new Error('La liste des personnes conviées n\'a pas pu être enregistrée.')
  }
}

// ---------- Programme et tirage ----------
const BUCKET = 'concours'
export const LIBELLE_PIECE: Record<PieceConcours, string> = { programme: 'Programme', tirage: 'Tirage', menu: 'Menu', affiche: 'Affiche' }
// « le programme », « le menu », « l'affiche »
export const LE_PIECE: Record<PieceConcours, string> = { programme: 'le programme', tirage: 'le tirage', menu: 'le menu', affiche: "l'affiche" }
export const ICONE_PIECE: Record<PieceConcours, string> = { programme: '📋', tirage: '🎲', menu: '🍽️', affiche: '🖼️' }

export function cheminPiece(e: Evenement, piece: PieceConcours): string | null {
  return e[`${piece}_chemin`] ?? null
}
export function typePiece(e: Evenement, piece: PieceConcours): string | null {
  return e[`${piece}_type`] ?? null
}

// Admin : envoie le fichier et renvoie les colonnes à enregistrer sur l'événement.
export async function envoyerPiece(eventId: string, piece: PieceConcours, fichier: File) {
  const extension = fichier.type === 'application/pdf' ? 'pdf' : fichier.type.split('/')[1]
  const chemin = `${eventId}/${piece}-${crypto.randomUUID().slice(0, 8)}.${extension}`
  const { error } = await supabase.storage.from(BUCKET).upload(chemin, fichier, { contentType: fichier.type })
  if (error) throw new Error(`L'envoi de ${LE_PIECE[piece]} a échoué. Vérifiez votre connexion.`)
  return { [`${piece}_chemin`]: chemin, [`${piece}_type`]: fichier.type }
}

export async function effacerPiece(chemin: string | null) {
  if (chemin) await supabase.storage.from(BUCKET).remove([chemin])
}

export async function lirePiece(chemin: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from(BUCKET).download(chemin)
  if (error || !data) throw new Error('Impossible d\'ouvrir ce document. Vérifiez votre connexion.')
  return data
}

// Mes présences : les événements Club où j'ai répondu « présent » (pour « Mes inscriptions »).
export type MaPresence = { event_id: string } & DetailsPresence
export function useMesPresences(profilId: string | null | undefined) {
  const [liste, setListe] = useState<MaPresence[] | null>(null)
  const charger = useCallback(() => {
    if (!profilId) { setListe([]); return }
    supabase.from('presences').select('event_id, avec_conjoint, nb_accompagnants').eq('profile_id', profilId).eq('present', true)
      .then(({ data }) => setListe((data ?? []) as MaPresence[]))
  }, [profilId])
  useEffect(charger, [charger])
  return { presences: liste, recharger: charger }
}
