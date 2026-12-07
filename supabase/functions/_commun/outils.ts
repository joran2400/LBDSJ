// Outils partagés par les Edge Functions.

// En-têtes qui autorisent l'application (sur un autre domaine) à appeler la fonction.
export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// Réponse JSON standard.
export function reponse(corps: unknown, statut = 200): Response {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
  })
}

// Réponse d'erreur avec un message simple en français.
export function erreur(message: string, statut = 400): Response {
  return reponse({ erreur: message }, statut)
}

// Clé secrète du serveur (jamais envoyée à l'application).
// Supabase la fournit automatiquement aux Edge Functions, sous un nom qui dépend
// de l'âge du projet : ancienne clé « service_role » ou nouvelle clé « secret ».
export function cleServeur(): string {
  const ancienne = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (ancienne) return ancienne
  const nouvelle = Deno.env.get('SUPABASE_SECRET_KEY')
  if (nouvelle) return nouvelle
  const liste = Deno.env.get('SUPABASE_SECRET_KEYS') // format JSON : { "default": "sb_secret_..." }
  if (liste) {
    try {
      const cles = JSON.parse(liste) as Record<string, string>
      const premiere = cles.default ?? Object.values(cles)[0]
      if (premiere) return premiere
    } catch { /* format inattendu : on essaie la suite */ }
  }
  // Dernier recours : secret ajouté à la main (voir README, « En cas de problème »).
  const manuelle = Deno.env.get('LBDSJ_CLE_SECRETE')
  if (manuelle) return manuelle
  throw new Error('Clé secrète du serveur introuvable (voir README, « En cas de problème »).')
}
