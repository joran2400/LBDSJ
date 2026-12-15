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
    let message = 'Le serveur ne répond pas. Vérifiez votre connexion internet.'
    const ctx = (error as { context?: Response }).context
    if (ctx?.status === 401) {
      // Connexion au compte perdue ou expirée : se reconnecter règle le problème.
      throw new Error("Votre connexion au compte a expiré. Essayez de vous déconnecter puis de vous reconnecter.")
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
