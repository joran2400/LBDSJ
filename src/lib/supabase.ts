// Connexion à Supabase (la base de données en ligne).
// On utilise uniquement la clé publique "anon" : les droits réels sont
// contrôlés par la base elle-même (règles RLS).
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string
const cle = import.meta.env.VITE_SUPABASE_ANON_KEY as string

if (!url || !cle) {
  console.error('Configuration manquante : copier .env.example en .env.local et le remplir.')
}

export const supabase = createClient(url ?? 'http://localhost', cle ?? 'cle-manquante', {
  auth: { persistSession: true, autoRefreshToken: true },
})

// Appelle une Edge Function et renvoie un message d'erreur en français si besoin.
export async function appelerFonction<T>(nom: string, corps: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(nom, { body: corps })
  if (error) {
    // L'Edge Function renvoie { erreur: "message en français" } : on essaie de le lire.
    let message = navigator.onLine
      ? 'Le serveur ne répond pas pour le moment. Réessayez dans un instant.'
      : 'Pas de connexion internet. Vérifiez le Wi-Fi ou les données mobiles, puis réessayez.'
    const ctx = (error as { context?: Response }).context
    if (ctx?.status === 401) {
      // Connexion au compte perdue ou expirée : se reconnecter règle le problème.
      throw new Error("Votre session a expiré. Déconnectez-vous puis reconnectez-vous.")
    }
    if (ctx && typeof ctx.json === 'function') {
      try {
        const j = await ctx.json()
        if (j?.erreur) message = j.erreur
      } catch {
        /* réponse illisible : on garde le message par défaut */
      }
    }
    throw new Error(message)
  }
  return data as T
}

// Message d'erreur adapté à la cause (au lieu de toujours conseiller de se reconnecter) :
//  - pas de réseau       → vérifier la connexion internet ;
//  - session expirée     → se déconnecter puis se reconnecter ;
//  - droit refusé        → expliquer que ce n'est pas permis ;
//  - message de la base  → le montrer tel quel (il est déjà en français) ;
//  - sinon               → réessayer dans un instant.
type ErreurBase = { message?: string; code?: string; status?: number } | null | undefined
export function erreurEnregistrement(e: ErreurBase, debut = "L'enregistrement n'a pas abouti"): string {
  const m = e?.message ?? ''
  if (!navigator.onLine || /failed to fetch|network|load failed|fetch/i.test(m)) {
    return `${debut} : pas de connexion internet. Vérifiez le Wi-Fi ou les données mobiles, puis réessayez.`
  }
  if (e?.code === 'PGRST301' || e?.code === 'PGRST303' || e?.status === 401 || /jwt|expired|token/i.test(m)) {
    return `${debut} : votre session a expiré. Déconnectez-vous puis reconnectez-vous.`
  }
  if (e?.code === '42501' || /permission|row-level security|policy/i.test(m)) {
    return `${debut} : vous n'avez pas le droit de faire cette modification.`
  }
  if (e?.code === '23505') return `${debut} : cet élément existe déjà.`
  if (e?.code === 'P0001' && m) return m // message écrit en français par la base
  if (/payload too large|413|exceeded the maximum/i.test(m)) return `${debut} : le fichier est trop lourd.`
  if (/mime|invalid.*type/i.test(m)) return `${debut} : ce type de fichier n'est pas accepté.`
  return `${debut}. Réessayez dans un instant.`
}
