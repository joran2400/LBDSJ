// Gestion de la connexion : qui utilise l'application et avec quel rôle.
//
// Trois situations :
//   - personne n'est entré           => écran de connexion
//   - « Entrer en invité »            => rôle "invite" (aucun compte, données publiques seulement)
//   - connecté avec e-mail + mot de passe => rôle du compte (sociétaire, licencié, admin)
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profil, Role } from '../lib/types'

const CLE_INVITE = 'lbdsj-invite'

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
  if (/banned/i.test(message)) return 'Ce compte est désactivé. Contactez l\'administrateur.'
  if (/fetch|network/i.test(message)) return 'Pas de connexion internet. Réessayez plus tard.'
  return 'Connexion impossible. Réessayez.'
}

export function FournisseurAuth({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profil, setProfil] = useState<Profil | null>(null)
  const [invite, setInvite] = useState(() => localStorage.getItem(CLE_INVITE) === '1')
  const [chargement, setChargement] = useState(true)

  // Lit la fiche membre de la personne connectée.
  const chargerProfil = useCallback(async (s: Session | null) => {
    if (!s) { setProfil(null); return }
    const { data } = await supabase.from('profiles').select('*').eq('auth_user_id', s.user.id).maybeSingle()
    setProfil((data as Profil) ?? null)
  }, [])

  useEffect(() => {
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
    setSession(data.session)
    await chargerProfil(data.session)
    return null
  }

  const seDeconnecter = async () => {
    await supabase.auth.signOut()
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
