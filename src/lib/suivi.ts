// À chaque ouverture de l'application (au plus une fois par jour et par personne) :
//  - la visite est notée pour le tableau de bord de l'admin (un numéro au hasard par téléphone,
//    relié au compte s'il est connecté ; rien d'autre n'est enregistré) ;
//  - l'abonnement aux notifications de ce téléphone est renvoyé au serveur, pour qu'il reste à jour
//    même si on n'ouvre pas l'application pendant longtemps.
import { useEffect } from 'react'
import { aujourdhui } from './dates'
import { relierAbonnement } from './notifications'
import { supabase } from './supabase'

const CLE_APPAREIL = 'lbdsj-appareil'
const CLE_DERNIERE = 'lbdsj-derniere-visite'

function appareil(): string {
  let id = localStorage.getItem(CLE_APPAREIL)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(CLE_APPAREIL, id)
  }
  return id
}

// Adresse du serveur pour le service worker (voir public/sw-notifications.js, « pushsubscriptionchange »).
function rangerConfigNotifications() {
  if (!('caches' in window)) return
  const config = { url: import.meta.env.VITE_SUPABASE_URL, cle: import.meta.env.VITE_SUPABASE_ANON_KEY }
  void caches.open('lbdsj-config')
    .then((c) => c.put('/config-notifications', new Response(JSON.stringify(config), { headers: { 'Content-Type': 'application/json' } })))
    .catch(() => undefined)
}

export function useSuiviOuverture(profilId: string | null | undefined, pret: boolean) {
  useEffect(rangerConfigNotifications, [])
  useEffect(() => {
    if (!pret || !navigator.onLine) return
    const cle = `${aujourdhui()}|${profilId ?? 'visiteur'}`
    if (localStorage.getItem(CLE_DERNIERE) === cle) return
    void supabase.rpc('noter_visite', { p_appareil: appareil() }).then(({ error }) => {
      if (!error) localStorage.setItem(CLE_DERNIERE, cle)
    })
    // Seulement pour un compte connecté : si une session venait à se perdre, le téléphone
    // reste relié au compte et continue de recevoir ses notifications.
    if (profilId) void relierAbonnement()
  }, [profilId, pret])
}
