// Gestion de la connexion : qui utilise l'application et avec quel rôle.
//
// Trois situations :
//   - personne n'est entré           => écran de connexion
//   - « Entrer en invité »            => rôle "invite" (aucun compte, données publiques seulement)
//   - connecté avec e-mail + mot de passe => rôle du compte (sociétaire, licencié, admin)
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { relierAbonnement } from '../lib/notifications'
import { oublierEvenements } from '../lib/evenements'
import { supabase } from '../lib/supabase'
import type { Profil, Role } from '../lib/types'

const CLE_INVITE = 'lbdsj-invite'
const CLE_PROFIL = 'lbdsj-profil'

type EtatAuth = {
  chargement: boolean
  session: Session | null
  profil: Profil | null
  invite: boolean
  // Rôle effectif : 'invite' tant que la personne n'est pas connectée.
  role: Role | 'invite'
  entrerEnInvite: () => void
  seConnecter: (email: string, motDePasse: string) => Promise<string | null>
  seDeconnecter: () => Promise<void>
  rechargerProfil: () => Promise<void>
}

const Contexte = createContext<EtatAuth | null>(null)

// Traduit les erreurs de connexion en français simple.
function traduireErreur(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'E-mail ou mot de passe incorrect.'
  if (/banned/i.test(message)) return 'Ce compte n\'est pas encore validé par l\'administrateur, ou il a été désactivé.'
  if (/fetch|network|load failed/i.test(message) || !navigator.onLine) return 'Pas de connexion internet. Vérifiez le Wi-Fi ou les données mobiles, puis réessayez.'
  if (/rate limit|too many/i.test(message)) return 'Trop d\'essais d\'affilée. Patientez quelques minutes avant de réessayer.'
  if (/email not confirmed/i.test(message)) return 'Ce compte n\'est pas encore activé. Contactez l\'administrateur.'
  return 'La connexion n\'a pas abouti. Vérifiez votre e-mail et votre mot de passe, puis réessayez dans un instant.'
}

export function FournisseurAuth({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profil, setProfil] = useState<Profil | null>(null)
  const [invite, setInvite] = useState(() => localStorage.getItem(CLE_INVITE) === '1')
  const [chargement, setChargement] = useState(true)

  // Lit la fiche membre de la personne connectée.
  // Une copie est gardée sur le téléphone : hors connexion, le membre reste reconnu
  // (sinon il serait traité comme un invité et ne verrait plus « Mes inscriptions »).
  // Plusieurs lectures peuvent se croiser (ex. juste après un changement de mot de passe) :
  // seule la plus récente compte, sinon une réponse ancienne écraserait la bonne.
  const derniereLecture = useRef(0)
  const chargerProfil = useCallback(async (s: Session | null) => {
    const numero = ++derniereLecture.current
    if (!s) { setProfil(null); return }
    const { data, error } = await supabase.from('profiles').select('*').eq('auth_user_id', s.user.id).maybeSingle()
    if (numero !== derniereLecture.current) return
    if (error) {
      // Pas de réseau : on reprend la dernière fiche connue de cette même personne.
      const copie = JSON.parse(localStorage.getItem(CLE_PROFIL) ?? 'null') as Profil | null
      setProfil(copie?.auth_user_id === s.user.id ? copie : null)
      return
    }
    if (data) localStorage.setItem(CLE_PROFIL, JSON.stringify(data))
    else localStorage.removeItem(CLE_PROFIL)
    setProfil((data as Profil) ?? null)
  }, [])

  useEffect(() => {
    // Rester connecté longtemps : on demande au navigateur de ne jamais effacer de lui-même les
    // données de l'application (où est gardée la connexion), même si le téléphone manque de place
    // ou si l'application n'a pas été ouverte depuis des semaines (Safari efface sinon au bout de 7 jours).
    void navigator.storage?.persist?.().catch(() => undefined)
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      await chargerProfil(data.session)
      setChargement(false)
    })
    const { data: abonnement } = supabase.auth.onAuthStateChange((_evt, s) => {
      setSession(s)
      // On ne bloque pas l'écouteur : la fiche est chargée juste après.
      setTimeout(() => { void chargerProfil(s) }, 0)
    })
    return () => abonnement.subscription.unsubscribe()
  }, [chargerProfil])

  const entrerEnInvite = () => {
    // Si un compte (par exemple désactivé) était encore ouvert, on le ferme.
    if (session) { void supabase.auth.signOut(); setSession(null); setProfil(null) }
    localStorage.setItem(CLE_INVITE, '1')
    setInvite(true)
  }

  const seConnecter = async (email: string, motDePasse: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: motDePasse })
    if (error) return traduireErreur(error.message)
    localStorage.removeItem(CLE_INVITE)
    setInvite(false)
    oublierEvenements() // le calendrier change selon la personne (événements Club réservés)
    setSession(data.session)
    await chargerProfil(data.session)
    void relierAbonnement() // les notifications de ce téléphone suivent le compte
    return null
  }

  const seDeconnecter = async () => {
    await supabase.auth.signOut()
    void relierAbonnement() // ce téléphone reste abonné, mais comme visiteur
    // On efface les données personnelles gardées sur le téléphone.
    localStorage.removeItem(CLE_PROFIL)
    oublierEvenements()
    if ('caches' in window) {
      await caches.delete('donnees-membre')
      // Le calendrier gardé peut contenir des événements Club réservés aux membres.
      await caches.delete('donnees-publiques')
    }
    localStorage.removeItem(CLE_INVITE)
    setInvite(false)
    setSession(null)
    setProfil(null)
  }

  // Un compte désactivé est traité comme un invité.
  const role: Role | 'invite' = session && profil && profil.actif ? profil.role : 'invite'

  return (
    <Contexte.Provider value={{
      chargement, session, profil, invite, role,
      entrerEnInvite, seConnecter, seDeconnecter,
      rechargerProfil: () => chargerProfil(session),
    }}>
      {children}
    </Contexte.Provider>
  )
}

export function useAuth(): EtatAuth {
  const c = useContext(Contexte)
  if (!c) throw new Error('useAuth doit être utilisé dans FournisseurAuth')
  return c
}

// Raccourcis pratiques pour les écrans.
export function estMembre(role: Role | 'invite'): boolean {
  return role !== 'invite'
}
