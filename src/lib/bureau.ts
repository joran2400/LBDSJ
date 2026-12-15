// Discussion du bureau : un seul groupe, choisi par l'admin. Messages texte et photos,
// en direct chez tout le monde ; notification à chaque nouveau message (envoyée par la base) ;
// effacés au bout de 30 jours.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/Auth'
import { reduirePhoto } from './archives'
import { useActualisation } from './direct'
import { supabase } from './supabase'

const BUCKET = 'bureau'
export const MAX_TEXTE = 4000

export type MessageBureau = {
  id: string
  auteur_id: string | null
  auteur_nom: string
  texte: string | null
  photo: string | null
  created_at: string
}
export type MembreBureau = { profile_id: string; prenom: string; nom: string; admin: boolean }

// ---------- Accès et messages non lus (pastille rouge) ----------
let accesEnMemoire: { profil: string; acces: boolean } | null = null

export function useAccesBureau(): boolean {
  const { profil, role } = useAuth()
  const [acces, setAcces] = useState(accesEnMemoire && accesEnMemoire.profil === profil?.id ? accesEnMemoire.acces : role === 'admin')
  const maj = useActualisation('tout')
  useEffect(() => {
    if (!profil || role === 'invite') { setAcces(false); return }
    if (role === 'admin') { setAcces(true); return }
    supabase.rpc('est_bureau').then(({ data, error }) => {
      if (error) return // hors connexion : on garde la dernière réponse
      accesEnMemoire = { profil: profil.id, acces: !!data }
      setAcces(!!data)
    })
  }, [profil, role, maj])
  return acces
}

// Écouteurs du compteur (pour le remettre à zéro dès qu'on ouvre la discussion).
const ecouteursLu = new Set<() => void>()

export function useNonLusBureau(): number {
  const acces = useAccesBureau()
  const [n, setN] = useState(0)
  const maj = useActualisation(['bureau_messages'])
  const reveil = useActualisation('tout')
  const lire = useCallback(() => {
    if (!acces) { setN(0); return }
    supabase.rpc('bureau_non_lus').then(({ data, error }) => { if (!error) setN(typeof data === 'number' ? data : 0) })
  }, [acces])
  useEffect(lire, [lire, maj, reveil])
  useEffect(() => { ecouteursLu.add(lire); return () => { ecouteursLu.delete(lire) } }, [lire])
  // Pastille sur l'icône de l'application (écran d'accueil du téléphone), si le téléphone le permet.
  useEffect(() => { void mettreBadge(n) }, [n])
  return n
}

async function mettreBadge(n: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
  try {
    if (n > 0) await nav.setAppBadge?.(n)
    else await nav.clearAppBadge?.()
    // Compteur partagé avec le service worker (qui l'augmente à chaque notification reçue).
    const cache = await caches.open('lbdsj-config')
    await cache.put('/badge', new Response(String(n)))
  } catch { /* non pris en charge : sans importance */ }
}

export async function marquerLu() {
  await supabase.rpc('bureau_marquer_lu')
  for (const f of ecouteursLu) f()
}

// ---------- Messages en direct ----------
export function useMessagesBureau(actif: boolean) {
  const [messages, setMessages] = useState<MessageBureau[] | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const reveil = useActualisation('tout') // retour sur l'appli, réseau revenu : on relit tout

  useEffect(() => {
    if (!actif) return
    let vivant = true
    supabase.from('bureau_messages').select('id, auteur_id, auteur_nom, texte, photo, created_at')
      .order('created_at', { ascending: false }).limit(1000)
      .then(({ data, error }) => {
        if (!vivant) return
        if (error) { setErreur('Impossible de charger les messages. Vérifiez votre connexion.'); return }
        setErreur(null)
        setMessages((data as MessageBureau[]).reverse())
      })
    return () => { vivant = false }
  }, [actif, reveil])

  // Nouveaux messages et messages effacés, reçus en direct.
  useEffect(() => {
    if (!actif) return
    const canal = supabase.channel('bureau-discussion')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bureau_messages' }, (p) => {
        const m = p.new as MessageBureau
        setMessages((liste) => (liste && !liste.some((x) => x.id === m.id) ? [...liste, m] : liste))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'bureau_messages' }, (p) => {
        const id = (p.old as { id?: string }).id
        setMessages((liste) => liste?.filter((x) => x.id !== id) ?? liste)
      })
      .subscribe()
    return () => { void supabase.removeChannel(canal) }
  }, [actif])

  const ajouter = (m: MessageBureau) =>
    setMessages((liste) => (liste && !liste.some((x) => x.id === m.id) ? [...liste, m] : liste))
  const retirer = (id: string) => setMessages((liste) => liste?.filter((x) => x.id !== id) ?? liste)
  return { messages, erreur, ajouter, retirer }
}

// Envoi d'un message (texte et / ou photo compressée).
export async function envoyerMessage(texte: string, photo: File | null, authUserId: string): Promise<MessageBureau> {
  let chemin: string | null = null
  if (photo) {
    chemin = `${authUserId}/${crypto.randomUUID()}.jpg`
    // Compressée à chaque envoi : 1280 px au plus (≈ 150–250 Ko) + vignette pour la discussion.
    const [grande, mini] = await Promise.all([reduirePhoto(photo, 1280, 0.72), reduirePhoto(photo, 480, 0.7)])
    const r1 = await supabase.storage.from(BUCKET).upload(chemin, grande, { contentType: 'image/jpeg' })
    const r2 = r1.error ? r1 : await supabase.storage.from(BUCKET).upload(chemin.replace(/\.jpg$/, '-mini.jpg'), mini, { contentType: 'image/jpeg' })
    if (r1.error || r2.error) {
      await supabase.storage.from(BUCKET).remove([chemin, chemin.replace(/\.jpg$/, '-mini.jpg')])
      throw new Error("La photo n'a pas pu être envoyée. Vérifiez votre connexion.")
    }
  }
  const { data, error } = await supabase.from('bureau_messages').insert({ texte: texte.trim() || null, photo: chemin })
    .select('id, auteur_id, auteur_nom, texte, photo, created_at').single()
  if (error || !data) {
    if (chemin) await supabase.storage.from(BUCKET).remove([chemin, chemin.replace(/\.jpg$/, '-mini.jpg')])
    throw new Error("Le message n'est pas parti. Essayez de vous déconnecter puis de vous reconnecter.")
  }
  return data as MessageBureau
}

export async function supprimerMessage(m: MessageBureau) {
  const { error } = await supabase.from('bureau_messages').delete().eq('id', m.id)
  if (error) throw new Error('La suppression a échoué. Essayez de vous déconnecter puis de vous reconnecter.')
  if (m.photo) await supabase.storage.from(BUCKET).remove([m.photo, m.photo.replace(/\.jpg$/, '-mini.jpg')])
}

// ---------- Photos (stockage privé : adresses temporaires) ----------
const adresses = new Map<string, { url: string; expire: number }>()

export function usePhotosBureau(chemins: string[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const demandes = useRef(new Set<string>())
  const cle = chemins.join('|')
  useEffect(() => {
    const liste = cle ? cle.split('|') : []
    const maintenant = Date.now()
    const connues: Record<string, string> = {}
    const manquantes: string[] = []
    for (const c of liste) {
      const a = adresses.get(c)
      if (a && a.expire > maintenant) connues[c] = a.url
      else if (!demandes.current.has(c)) manquantes.push(c)
    }
    if (Object.keys(connues).length) setUrls((u) => ({ ...u, ...connues }))
    if (!manquantes.length) return
    manquantes.forEach((c) => demandes.current.add(c))
    supabase.storage.from(BUCKET).createSignedUrls(manquantes, 6 * 3600).then(({ data }) => {
      const nouvelles: Record<string, string> = {}
      for (const d of data ?? []) {
        if (d.signedUrl && d.path) {
          adresses.set(d.path, { url: d.signedUrl, expire: Date.now() + 5 * 3600_000 })
          nouvelles[d.path] = d.signedUrl
        }
      }
      manquantes.forEach((c) => demandes.current.delete(c))
      setUrls((u) => ({ ...u, ...nouvelles }))
    })
  }, [cle])
  return urls
}

// ---------- Admin : qui a accès ----------
export async function chargerGroupe(): Promise<MembreBureau[]> {
  const { data } = await supabase.rpc('bureau_liste')
  return (data ?? []) as MembreBureau[]
}

export async function chargerAccesBureau(): Promise<string[]> {
  const { data } = await supabase.from('bureau_membres').select('profile_id')
  return (data ?? []).map((d) => (d as { profile_id: string }).profile_id)
}

export async function enregistrerAccesBureau(ids: string[]) {
  const avant = await chargerAccesBureau()
  const retirer = avant.filter((id) => !ids.includes(id))
  const ajouter = ids.filter((id) => !avant.includes(id))
  if (retirer.length) {
    const { error } = await supabase.from('bureau_membres').delete().in('profile_id', retirer)
    if (error) throw new Error("La liste n'a pas pu être enregistrée. Essayez de vous déconnecter puis de vous reconnecter.")
  }
  if (ajouter.length) {
    const { error } = await supabase.from('bureau_membres').insert(ajouter.map((profile_id) => ({ profile_id })))
    if (error) throw new Error("La liste n'a pas pu être enregistrée. Essayez de vous déconnecter puis de vous reconnecter.")
  }
}

// ---------- Réactions (émoticônes) ----------
export const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const
export type Reaction = { message_id: string; profile_id: string; emoji: string }

export function useReactionsBureau(actif: boolean) {
  const [reactions, setReactions] = useState<Reaction[]>([])
  const reveil = useActualisation('tout')

  useEffect(() => {
    if (!actif) return
    let vivant = true
    supabase.from('bureau_reactions').select('message_id, profile_id, emoji').then(({ data, error }) => {
      if (vivant && !error) setReactions((data ?? []) as Reaction[])
    })
    return () => { vivant = false }
  }, [actif, reveil])

  // Réactions des autres, reçues en direct.
  useEffect(() => {
    if (!actif) return
    const sans = (l: Reaction[], r: Partial<Reaction>) => l.filter((x) => !(x.message_id === r.message_id && x.profile_id === r.profile_id))
    const canal = supabase.channel('bureau-reactions')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bureau_reactions' }, (p) => {
        if (p.eventType === 'DELETE') setReactions((l) => sans(l, p.old as Partial<Reaction>))
        else { const r = p.new as Reaction; setReactions((l) => [...sans(l, r), r]) }
      })
      .subscribe()
    return () => { void supabase.removeChannel(canal) }
  }, [actif])

  // Toucher la même émoticône retire sa réaction ; une autre la remplace.
  const reagir = async (messageId: string, profilId: string, emoji: string) => {
    const avant = reactions
    const mienne = avant.find((r) => r.message_id === messageId && r.profile_id === profilId)
    const autres = avant.filter((r) => !(r.message_id === messageId && r.profile_id === profilId))
    if (mienne?.emoji === emoji) {
      setReactions(autres)
      const { error } = await supabase.from('bureau_reactions').delete().eq('message_id', messageId).eq('profile_id', profilId)
      if (error) { setReactions(avant); throw new Error("La réaction n'a pas pu être retirée. Essayez de vous déconnecter puis de vous reconnecter.") }
    } else {
      setReactions([...autres, { message_id: messageId, profile_id: profilId, emoji }])
      const { error } = await supabase.from('bureau_reactions')
        .upsert({ message_id: messageId, profile_id: profilId, emoji }, { onConflict: 'message_id,profile_id' })
      if (error) { setReactions(avant); throw new Error("La réaction n'a pas pu être envoyée. Essayez de vous déconnecter puis de vous reconnecter.") }
    }
  }
  return { reactions, reagir }
}
