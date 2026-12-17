// Envoi de notifications sur les téléphones (Web Push, standard gratuit des navigateurs).
// Les clés VAPID sont des secrets Supabase (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY) :
// jamais dans le dépôt.
import webpush from 'npm:web-push@3.6.7'
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export type Notification = { titre: string; texte: string; url: string }
type Abonnement = { id: string; endpoint: string; p256dh: string; auth: string }

export function clePubliqueVapid(): string | null {
  return Deno.env.get('VAPID_PUBLIC_KEY') ?? null
}

function configurer(): boolean {
  const pub = Deno.env.get('VAPID_PUBLIC_KEY')
  const priv = Deno.env.get('VAPID_PRIVATE_KEY')
  if (!pub || !priv) return false
  webpush.setVapidDetails(Deno.env.get('VAPID_SUJET') ?? 'mailto:monneronnicolas@orange.fr', pub, priv)
  return true
}

// Qui prévenir ?
//   'tous'           : tous les téléphones abonnés (membres et visiteurs)
//   'admins'         : les téléphones des administrateurs
//   { compte: id }   : les téléphones d'un compte précis
//   { comptes: ids } : les téléphones de plusieurs comptes (ex. les inscrits d'un concours)
//   { endpoint }     : un téléphone précis
//   { endpoints }    : plusieurs téléphones précis (ex. visiteurs inscrits à un concours officiel)
// roles : seulement les comptes de ces rôles (ex. ['licencie'] pour un document réservé aux licenciés).
export type Destinataires = 'tous' | 'admins' | { compte: string } | { comptes: string[] } | { endpoint: string }
  | { endpoints: string[] } | { roles: string[] }

export async function notifier(base: SupabaseClient, qui: Destinataires, n: Notification): Promise<number> {
  if (!configurer()) return 0
  let requete = base.from('abonnements_push').select('id, endpoint, p256dh, auth')
  if (qui === 'admins') {
    const { data: admins } = await base.from('profiles').select('auth_user_id')
      .eq('role', 'admin').eq('actif', true).not('auth_user_id', 'is', null)
    const ids = (admins ?? []).map((a) => a.auth_user_id)
    if (!ids.length) return 0
    requete = requete.in('auth_user_id', ids)
  } else if (qui !== 'tous' && 'roles' in qui) {
    const { data: membres } = await base.from('profiles').select('auth_user_id')
      .in('role', qui.roles).eq('actif', true).not('auth_user_id', 'is', null)
    const ids = (membres ?? []).map((m) => m.auth_user_id)
    if (!ids.length) return 0
    requete = requete.in('auth_user_id', ids)
  } else if (qui !== 'tous' && 'comptes' in qui) {
    const ids = [...new Set(qui.comptes.filter(Boolean))]
    if (!ids.length) return 0
    requete = requete.in('auth_user_id', ids)
  } else if (qui !== 'tous' && 'endpoints' in qui) {
    const liste = [...new Set(qui.endpoints.filter(Boolean))]
    if (!liste.length) return 0
    requete = requete.in('endpoint', liste)
  } else if (qui !== 'tous' && 'compte' in qui) {
    requete = requete.eq('auth_user_id', qui.compte)
  } else if (qui !== 'tous') {
    requete = requete.eq('endpoint', qui.endpoint)
  }
  const { data } = await requete
  const abonnements = (data ?? []) as Abonnement[]
  const corps = JSON.stringify(n)
  const perimes: string[] = []
  let envoyes = 0
  // Par paquets de 20 pour ne pas tout lancer d'un coup.
  for (let i = 0; i < abonnements.length; i += 20) {
    await Promise.all(abonnements.slice(i, i + 20).map(async (a) => {
      try {
        await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, corps, {
          // Gardée 7 jours par le service de notifications si le téléphone est éteint ou hors réseau.
          TTL: 60 * 60 * 24 * 7,
          // Priorité haute : sans elle, Android peut retarder la notification jusqu'à ce qu'on rouvre l'application.
          urgency: 'high',
        })
        envoyes++
      } catch (e) {
        const statut = (e as { statusCode?: number }).statusCode
        // 404 / 410 : le téléphone s'est désabonné (ou l'application a été supprimée).
        if (statut === 404 || statut === 410) perimes.push(a.id)
        else console.error('Notification non envoyée :', statut, (e as Error).message)
      }
    }))
  }
  if (perimes.length) await base.from('abonnements_push').delete().in('id', perimes)
  return envoyes
}

// Enregistre (ou met à jour) l'abonnement d'un téléphone.
export async function enregistrerAbonnement(
  base: SupabaseClient,
  abonnement: unknown,
  authUserId: string | null,
): Promise<string | null> {
  const a = abonnement as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null
  const endpoint = typeof a?.endpoint === 'string' ? a.endpoint : ''
  const p256dh = typeof a?.keys?.p256dh === 'string' ? a.keys.p256dh : ''
  const auth = typeof a?.keys?.auth === 'string' ? a.keys.auth : ''
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) {
    return 'Abonnement aux notifications invalide.'
  }
  const { error } = await base.from('abonnements_push').upsert(
    { endpoint, p256dh, auth, auth_user_id: authUserId, updated_at: new Date().toISOString() },
    { onConflict: 'endpoint' },
  )
  return error ? 'Impossible d\'enregistrer l\'abonnement.' : null
}

// Diagnostic : envoie tout de suite à UN téléphone et rend la réponse du service de notifications
// (Google pour Chrome / Samsung / Edge, Mozilla pour Firefox, Apple pour l'iPhone).
export async function envoyerDiagnostic(endpoint: string, p256dh: string, auth: string, n: Notification):
  Promise<{ ok: boolean; statut: number | null; service: string; detail: string }> {
  const service = (() => { try { return new URL(endpoint).hostname } catch { return '?' } })()
  if (!configurer()) return { ok: false, statut: null, service, detail: 'Clés VAPID absentes sur le serveur.' }
  try {
    const r = await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(n), {
      TTL: 60 * 60, urgency: 'high',
    })
    return { ok: true, statut: r.statusCode ?? 201, service, detail: '' }
  } catch (e) {
    const err = e as { statusCode?: number; body?: string; message?: string }
    return { ok: false, statut: err.statusCode ?? null, service, detail: String(err.body || err.message || '').slice(0, 300) }
  }
}
