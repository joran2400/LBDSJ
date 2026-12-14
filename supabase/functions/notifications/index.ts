// =====================================================================
// Edge Function "notifications" : abonnement des téléphones et envoi.
//
// Actions (champ "action") :
//   cle         : donne la clé publique (pour que le téléphone s'abonne)
//   abonner     : enregistre l'abonnement de ce téléphone (relié au compte si connecté)
//   desabonner  : retire l'abonnement de ce téléphone
//   envoyer     : (admin) prévient d'un ajout : type « evenement », « archive », « inscriptions »
//                 (inscriptions ouvertes / fermées) ou « libre » (titre, texte, lien, destinataires)
//   reponse     : (admin) prévient l'auteur d'un message que l'administrateur lui a répondu
//   tester      : envoie une notification d'essai à ce téléphone, 10 secondes plus tard
//                 (le temps de fermer l'application pour vérifier qu'elle arrive)
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2'
import { CORS, cleServeur, erreur, reponse } from '../_commun/outils.ts'
import { clePubliqueVapid, enregistrerAbonnement, notifier } from '../_commun/push.ts'

function dateFr(jour: string): string {
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' })
    .format(new Date(jour + 'T12:00:00Z'))
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return erreur('Méthode non autorisée.', 405)

  const base = createClient(Deno.env.get('SUPABASE_URL')!, cleServeur(), { auth: { persistSession: false } })
  let corps: Record<string, unknown>
  try { corps = await req.json() } catch { return erreur('Demande illisible.') }

  // Qui appelle ? (personne = visiteur)
  const jeton = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  let compte: string | null = null
  if (jeton.split('.').length === 3) {
    const { data } = await base.auth.getUser(jeton)
    compte = data?.user?.id ?? null
  }

  switch (corps.action) {
    case 'cle': {
      const cle = clePubliqueVapid()
      return cle ? reponse({ cle }) : erreur('Notifications pas encore configurées.', 503)
    }
    case 'abonner': {
      const pb = await enregistrerAbonnement(base, corps.abonnement, compte)
      return pb ? erreur(pb) : reponse({ ok: true })
    }
    case 'desabonner': {
      if (typeof corps.endpoint === 'string') await base.from('abonnements_push').delete().eq('endpoint', corps.endpoint)
      return reponse({ ok: true })
    }
    case 'tester': {
      const endpoint = typeof corps.endpoint === 'string' ? corps.endpoint : ''
      const { data: abo } = await base.from('abonnements_push').select('id').eq('endpoint', endpoint).maybeSingle()
      if (!abo) return erreur("Ce téléphone n'est pas abonné : touchez d'abord « Activer ».", 404)
      const envoi = new Promise((ok) => setTimeout(ok, 10_000)).then(() => notifier(base, { endpoint }, {
        titre: 'Notification de test ✅',
        texte: 'Les notifications de La Boule du St Joseph fonctionnent sur ce téléphone.',
        url: '/compte',
      })).then((n) => console.log('Notification de test envoyée :', n))
      // On répond tout de suite : l'envoi part même si l'application est fermée entre-temps.
      const runtime = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime
      if (runtime) runtime.waitUntil(envoi)
      else await envoi
      return reponse({ ok: true })
    }
    case 'envoyer':
    case 'reponse': {
      if (!compte) return erreur('Vous devez être connecté.', 401)
      const { data: appelant } = await base.from('profiles').select('role, actif').eq('auth_user_id', compte).maybeSingle()
      if (!appelant || appelant.role !== 'admin' || !appelant.actif) return erreur("Réservé à l'administrateur.", 403)
      const id = typeof corps.id === 'string' ? corps.id : ''
      if (corps.action === 'reponse') {
        const { data: m } = await base.from('contact_messages').select('id, auth_user_id, endpoint').eq('id', id).maybeSingle()
        if (!m) return erreur('Message introuvable.', 404)
        const n = { titre: 'Réponse de La Boule du St Joseph', texte: 'Le club a répondu à votre message.', url: '/contact' }
        let envoyes = 0
        if (m.auth_user_id) envoyes += await notifier(base, { compte: m.auth_user_id }, n)
        if (m.endpoint && !envoyes) envoyes += await notifier(base, { endpoint: m.endpoint }, n)
        return reponse({ envoyes })
      }
      if (corps.type === 'evenement') {
        const { data: e } = await base.from('events').select('id, titre, date_debut, heure, lieu, inscriptions_ouvertes').eq('id', id).maybeSingle()
        if (!e) return erreur('Événement introuvable.', 404)
        const quand = dateFr(e.date_debut) + (e.heure ? ` à ${String(e.heure).slice(0, 5).replace(':', 'h')}` : '')
        const n = await notifier(base, 'tous', {
          titre: `Nouveau au calendrier : ${e.titre}`,
          texte: `Le ${quand}${e.lieu ? ` · ${e.lieu}` : ''}${e.inscriptions_ouvertes ? ' · Inscriptions ouvertes' : ''}`,
          url: `/evenement/${e.id}`,
        })
        return reponse({ envoyes: n })
      }
      if (corps.type === 'archive') {
        const { data: a } = await base.from('archives').select('id, titre').eq('id', id).maybeSingle()
        if (!a) return erreur('Article introuvable.', 404)
        const n = await notifier(base, 'tous', { titre: 'Nouvel article du club', texte: a.titre, url: `/archives/${a.id}` })
        return reponse({ envoyes: n })
      }
      if (corps.type === 'inscriptions') {
        // Inscriptions ouvertes / fermées : seulement ceux qui peuvent s'inscrire.
        const { data: e } = await base.from('events').select('id, titre, inscriptions_ouvertes, type_code').eq('id', id).maybeSingle()
        if (!e) return erreur('Événement introuvable.', 404)
        const { data: t } = await base.from('event_types').select('reserve_licencies').eq('code', e.type_code).maybeSingle()
        const roles = t?.reserve_licencies ? ['licencie', 'admin'] : ['licencie', 'societaire', 'admin']
        const n = await notifier(base, { roles }, {
          titre: e.inscriptions_ouvertes ? `Inscriptions ouvertes : ${e.titre}` : `Inscriptions fermées : ${e.titre}`,
          texte: e.inscriptions_ouvertes ? 'Vous pouvez vous inscrire dans l’application.' : 'Les inscriptions à ce concours sont closes.',
          url: `/evenement/${e.id}`,
        })
        return reponse({ envoyes: n })
      }
      if (corps.type === 'libre') {
        // Tout autre ajout de l'admin (document, fermeture du boulodrome, 12 Heures…).
        const texte = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
        const titre = texte(corps.titre, 120)
        const url = texte(corps.url, 200)
        if (!titre || !url.startsWith('/')) return erreur('Notification incomplète.')
        const pour = corps.pour === 'licencies' ? { roles: ['licencie', 'admin'] }
          : corps.pour === 'societaires' ? { roles: ['societaire', 'admin'] }
          : corps.pour === 'membres' ? { roles: ['licencie', 'societaire', 'admin'] }
          : 'tous' as const
        const n = await notifier(base, pour, { titre, texte: texte(corps.texte, 200), url })
        return reponse({ envoyes: n })
      }
      return erreur('Type inconnu.')
    }
    default:
      return erreur('Action inconnue.')
  }
})
