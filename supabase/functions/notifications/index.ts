// =====================================================================
// Edge Function "notifications" : abonnement des téléphones et envoi.
//
// Actions (champ "action") :
//   cle         : donne la clé publique (pour que le téléphone s'abonne)
//   abonner     : enregistre l'abonnement de ce téléphone (relié au compte si connecté)
//   desabonner  : retire l'abonnement de ce téléphone
//   envoyer     : (admin) prévient tout le monde d'un nouvel événement ou d'un nouvel article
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
    case 'envoyer': {
      if (!compte) return erreur('Vous devez être connecté.', 401)
      const { data: appelant } = await base.from('profiles').select('role, actif').eq('auth_user_id', compte).maybeSingle()
      if (!appelant || appelant.role !== 'admin' || !appelant.actif) return erreur("Réservé à l'administrateur.", 403)
      const id = typeof corps.id === 'string' ? corps.id : ''
      if (corps.type === 'evenement') {
        const { data: e } = await base.from('events').select('id, titre, date_debut, heure, lieu').eq('id', id).maybeSingle()
        if (!e) return erreur('Événement introuvable.', 404)
        const quand = dateFr(e.date_debut) + (e.heure ? ` à ${String(e.heure).slice(0, 5).replace(':', 'h')}` : '')
        const n = await notifier(base, 'tous', {
          titre: `Nouveau au calendrier : ${e.titre}`,
          texte: `Le ${quand}${e.lieu ? ` · ${e.lieu}` : ''}`,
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
      return erreur('Type inconnu.')
    }
    default:
      return erreur('Action inconnue.')
  }
})
