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
