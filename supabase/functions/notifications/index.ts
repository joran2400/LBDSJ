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
//   diagnostic  : envoie TOUT DE SUITE une notification à ce téléphone et rend la réponse du service
//                 de notifications (accepté, refusé, abonnement périmé…) pour savoir ce qui bloque
//   renouveler  : le téléphone a changé d'abonnement tout seul (service worker) :
//                 le nouveau remplace l'ancien, relié au même compte
//   mur_depot   : (membre) prévient l'admin qu'une photo attend sa validation
//   mur_decision: (admin) valide ou refuse une photo du mur, et prévient son auteur
//   desinscription : (base) un membre s'est désinscrit (concours, ou absent à un événement Club) : prévient l'admin
//   cotisation  : (admin) alerte « cotisation à mettre à jour » d'un compte (ou retrait), avec notification
//   decision_officiel : (admin) confirme ou refuse une demande d'inscription à un concours
//                 officiel, et prévient la personne (compte ou téléphone du visiteur)
// Types d'envoi supplémentaires : « programme », « tirage », « menu » et « affiche » d'un concours ;
//   « club_relance » (événement Club : « Pensez à répondre » aux conviés qui n'ont pas répondu) et
//   « club_modification » (événement Club modifié : aux conviés, ou seulement aux présents) ;
//   « sondage » (nouveau sondage : aux personnes qui peuvent voter).
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2'
import { CORS, cleServeur, erreur, reponse } from '../_commun/outils.ts'
import { clePubliqueVapid, enregistrerAbonnement, envoyerDiagnostic, notifier, type Destinataires } from '../_commun/push.ts'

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
    case 'renouveler': {
      // Appelé par le service worker (sans compte) : on retrouve le compte de l'ancien abonnement.
      const ancien = typeof corps.ancien === 'string' ? corps.ancien : ''
      const { data: avant } = ancien
        ? await base.from('abonnements_push').select('id, auth_user_id').eq('endpoint', ancien).maybeSingle()
        : { data: null }
      const pb = await enregistrerAbonnement(base, corps.abonnement, compte ?? avant?.auth_user_id ?? null)
      if (pb) return erreur(pb)
      const nouveau = (corps.abonnement as { endpoint?: string } | null)?.endpoint
      if (avant && ancien !== nouveau) await base.from('abonnements_push').delete().eq('id', avant.id)
      return reponse({ ok: true })
    }
    case 'mur_depot': {
      if (!compte) return erreur('Vous devez être connecté.', 401)
      const id = typeof corps.id === 'string' ? corps.id : ''
      const { data: p } = await base.from('mur_photos')
        .select('id, legende, auteur_nom, statut, profiles!inner(auth_user_id)').eq('id', id).maybeSingle()
      const auteur = (p?.profiles as unknown as { auth_user_id: string | null } | null)?.auth_user_id
      if (!p || p.statut !== 'attente' || auteur !== compte) return erreur('Photo introuvable.', 404)
      const envoyes = await notifier(base, 'admins', {
        titre: 'Mur des photos : une photo à valider',
        texte: `${p.auteur_nom} : ${p.legende}`.slice(0, 200),
        url: '/admin/mur',
      })
      return reponse({ envoyes })
    }
    case 'mur_decision': {
      if (!compte) return erreur('Vous devez être connecté.', 401)
      const { data: appelant } = await base.from('profiles').select('role, actif').eq('auth_user_id', compte).maybeSingle()
      if (!appelant || appelant.role !== 'admin' || !appelant.actif) return erreur("Réservé à l'administrateur.", 403)
      const id = typeof corps.id === 'string' ? corps.id : ''
      const { data: p } = await base.from('mur_photos')
        .select('id, legende, photos, statut, profiles!inner(auth_user_id)').eq('id', id).maybeSingle()
      if (!p) return erreur('Photo introuvable (déjà traitée ?).', 404)
      const auteur = (p.profiles as unknown as { auth_user_id: string | null }).auth_user_id
      const motif = typeof corps.motif === 'string' ? corps.motif.trim().slice(0, 200) : ''
      let n
      if (corps.decision === 'valider') {
        const { error } = await base.from('mur_photos').update({ statut: 'validee', valide_at: new Date().toISOString() }).eq('id', id)
        if (error) return erreur('La validation a échoué.')
        n = { titre: 'Votre photo est sur le mur ! 📸', texte: p.legende.slice(0, 150), url: '/mur' }
      } else if (corps.decision === 'refuser') {
        const { error } = await base.from('mur_photos').delete().eq('id', id)
        if (error) return erreur('Le refus a échoué.')
        const fichiers = (p.photos as string[]).flatMap((c) => [c, c.replace(/\.jpg$/, '-mini.jpg')])
        await base.storage.from('mur').remove(fichiers)
        n = {
          titre: "Votre photo n'a pas été retenue",
          texte: motif ? `Motif : ${motif}` : `« ${p.legende.slice(0, 120)} » n'a pas été publiée sur le mur.`,
          url: '/mur',
        }
      } else return erreur('Décision inconnue.')
      const envoyes = auteur ? await notifier(base, { compte: auteur }, n) : 0
      return reponse({ envoyes })
    }
    case 'diagnostic': {
      const endpoint = typeof corps.endpoint === 'string' ? corps.endpoint : ''
      const { data: abo } = await base.from('abonnements_push').select('id, p256dh, auth').eq('endpoint', endpoint).maybeSingle()
      if (!abo) return reponse({ enregistre: false })
      const r = await envoyerDiagnostic(endpoint, abo.p256dh, abo.auth, {
        titre: 'Notification de test ✅',
        texte: 'Les notifications de La Boule du St Joseph fonctionnent sur ce téléphone.',
        url: '/compte',
      })
      // Abonnement refusé par le service (périmé, ou créé avec d'anciennes clés) : on l'oublie,
      // le téléphone en refait un neuf.
      if (r.statut === 404 || r.statut === 410 || r.statut === 403 || r.statut === 401) {
        await base.from('abonnements_push').delete().eq('id', abo.id)
      }
      console.log('Diagnostic notification :', r.service, r.statut, r.detail)
      return reponse({ enregistre: true, ...r })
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
    case 'decision_officiel': {
      if (!compte) return erreur('Vous devez être connecté.', 401)
      const { data: appelant } = await base.from('profiles').select('role, actif').eq('auth_user_id', compte).maybeSingle()
      if (!appelant || appelant.role !== 'admin' || !appelant.actif) return erreur("Réservé à l'administrateur.", 403)
      const id = typeof corps.id === 'string' ? corps.id : ''
      const { data: r } = await base.from('registrations')
        .select('id, statut, endpoint, cree_par, events!inner(id, titre, date_debut), profiles:cree_par(auth_user_id)')
        .eq('id', id).maybeSingle()
      if (!r) return erreur('Demande introuvable.', 404)
      const ev = r.events as unknown as { id: string; titre: string; date_debut: string }
      const confirmer = corps.decision === 'confirmer'
      const { error } = confirmer
        ? await base.from('registrations').update({ statut: 'confirmee' }).eq('id', id)
        : await base.from('registrations').delete().eq('id', id)
      if (error) return erreur("L'enregistrement a échoué.", 500)
      const n = confirmer
        ? { titre: `Inscription confirmée : ${ev.titre}`, texte: `Votre inscription du ${dateFr(ev.date_debut)} est confirmée. À bientôt !`, url: `/evenement/${ev.id}` }
        : { titre: `Inscription non retenue : ${ev.titre}`, texte: "Votre demande n'a pas pu être retenue. Contactez le club pour en savoir plus.", url: `/evenement/${ev.id}` }
      const auth = (r.profiles as unknown as { auth_user_id: string | null } | null)?.auth_user_id
      let envoyes = 0
      if (auth) envoyes += await notifier(base, { compte: auth }, n)
      if (r.endpoint && !envoyes) envoyes += await notifier(base, { endpoint: r.endpoint as string }, n)
      return reponse({ ok: true, envoyes })
    }
    case 'desinscription': {
      // Appelée par la base à chaque désinscription d'un membre : prévient l'administrateur.
      // Sans secret : chaque ligne n'est notifiée qu'une fois (colonne « notifie »).
      const id = typeof corps.id === 'string' ? corps.id : ''
      const { data: d } = await base.from('desinscriptions').update({ notifie: true })
        .eq('id', id).eq('notifie', false).select('quoi, titre, date_evenement, qui').maybeSingle()
      if (!d) return reponse({ ok: true, envoyes: 0 })
      const quand = d.date_evenement ? ` (${dateFr(d.date_evenement)})` : ''
      const envoyes = await notifier(base, 'admins', {
        titre: `Désinscription : ${d.titre}`,
        texte: d.quoi === 'club' ? `${d.qui} ne viendra plus${quand}.` : `${d.qui} : inscription annulée${quand}.`,
        url: '/admin/desinscriptions',
      })
      return reponse({ ok: true, envoyes })
    }
    case 'cotisation': {
      // (admin) Alerte « cotisation à mettre à jour » pour un compte, ou retrait de l'alerte.
      // La personne voit une fenêtre à chaque ouverture de l'application et reçoit une notification.
      if (!compte) return erreur('Vous devez être connecté.', 401)
      const { data: appelant } = await base.from('profiles').select('role, actif').eq('auth_user_id', compte).maybeSingle()
      if (!appelant || appelant.role !== 'admin' || !appelant.actif) return erreur("Réservé à l'administrateur.", 403)
      const id = typeof corps.id === 'string' ? corps.id : ''
      const alerte = corps.alerte === true
      const { data: p, error } = await base.from('profiles')
        .update({ alerte_cotisation: alerte ? new Date().toISOString() : null })
        .eq('id', id).select('auth_user_id').maybeSingle()
      if (error) return erreur("L'enregistrement a échoué.", 500)
      if (!p) return erreur('Compte introuvable.', 404)
      let envoyes = 0
      if (alerte && p.auth_user_id) {
        envoyes = await notifier(base, { compte: p.auth_user_id }, {
          titre: 'Cotisation à mettre à jour',
          texte: "Votre cotisation au club n'est plus à jour. Régularisez-la auprès du secrétariat, sinon votre accès à l'application sera coupé.",
          url: '/',
        })
      }
      return reponse({ ok: true, envoyes })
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
        const { data: e } = await base.from('events').select('id, titre, date_debut, heure, lieu, inscriptions_ouvertes, visibilite').eq('id', id).maybeSingle()
        if (!e) return erreur('Événement introuvable.', 404)
        const quand = dateFr(e.date_debut) + (e.heure ? ` à ${String(e.heure).slice(0, 5).replace(':', 'h')}` : '')
        // Événement Club privé : seulement les personnes conviées.
        let qui: Destinataires = 'tous'
        if (e.visibilite !== 'tous') {
          const { data: convies } = await base.rpc('convies_evenement', { p_event: e.id })
          qui = { comptes: ((convies ?? []) as { auth_user_id: string | null }[]).map((c) => c.auth_user_id ?? '') }
        }
        const n = await notifier(base, qui, {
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
        const { data: e } = await base.from('events').select('id, titre, inscriptions_ouvertes, type_code, inscription_officiel').eq('id', id).maybeSingle()
        if (!e) return erreur('Événement introuvable.', 404)
        const { data: t } = await base.from('event_types').select('reserve_licencies').eq('code', e.type_code).maybeSingle()
        // Concours officiel ouvert à tous : tous les téléphones abonnés (visiteurs compris).
        const qui: Destinataires = e.inscription_officiel === 'tous' ? 'tous'
          : { roles: t?.reserve_licencies || e.inscription_officiel === 'licencies' ? ['licencie', 'admin'] : ['licencie', 'societaire', 'admin'] }
        const n = await notifier(base, qui, {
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
      if (corps.type === 'sondage') {
        const { data: s } = await base.from('sondages').select('id, question').eq('id', id).maybeSingle()
        if (!s) return erreur('Sondage introuvable.', 404)
        const { data: convies } = await base.rpc('convies_sondage', { p_sondage: s.id })
        const comptes = ((convies ?? []) as { auth_user_id: string | null }[]).map((c) => c.auth_user_id ?? '').filter(Boolean)
        const n = comptes.length
          ? await notifier(base, { comptes }, { titre: 'Nouveau sondage', texte: `${s.question} Donnez votre avis dans l’application.`, url: '/' })
          : 0
        return reponse({ envoyes: n })
      }
      if (corps.type === 'club_relance' || corps.type === 'club_modification') {
        const { data: e } = await base.from('events').select('id, titre, date_debut, heure, lieu, rubrique').eq('id', id).maybeSingle()
        if (!e || e.rubrique !== 'club') return erreur('Événement Club introuvable.', 404)
        const quand = dateFr(e.date_debut) + (e.heure ? ` à ${String(e.heure).slice(0, 5).replace(':', 'h')}` : '')
        const { data: convies } = await base.rpc('convies_evenement', { p_event: e.id })
        const { data: reponses } = await base.from('presences').select('profile_id, present').eq('event_id', e.id)
        const liste = (convies ?? []) as { profile_id: string; auth_user_id: string | null }[]
        const rep = (reponses ?? []) as { profile_id: string; present: boolean }[]
        let gens: { auth_user_id: string | null }[]
        let notif: { titre: string; texte: string; url: string }
        if (corps.type === 'club_relance') {
          const ontRepondu = new Set(rep.map((r) => r.profile_id))
          gens = liste.filter((c) => !ontRepondu.has(c.profile_id))
          notif = { titre: `Pensez à répondre : ${e.titre}`, texte: `Le ${quand} : serez-vous présent ? Répondez dans l’application.`, url: `/evenement/${e.id}` }
        } else {
          if (corps.pour === 'presents') {
            const presents = new Set(rep.filter((r) => r.present).map((r) => r.profile_id))
            const { data: p } = await base.from('profiles').select('id, auth_user_id').in('id', [...presents])
            gens = (p ?? []) as { auth_user_id: string | null }[]
          } else gens = liste
          notif = { titre: `Modification : ${e.titre}`, texte: `Le ${quand}${e.lieu ? ` · ${e.lieu}` : ''}. Touchez pour voir les changements.`, url: `/evenement/${e.id}` }
        }
        const comptes = gens.map((g) => g.auth_user_id ?? '').filter(Boolean)
        const n = comptes.length ? await notifier(base, { comptes }, notif) : 0
        return reponse({ envoyes: n, personnes: gens.length })
      }
      if (corps.type === 'programme' || corps.type === 'tirage' || corps.type === 'menu' || corps.type === 'affiche') {
        // Document ajouté : les inscrits (ou tous les licenciés s'il n'y a pas d'inscription).
        const { data: e } = await base.from('events').select('id, titre, type_code, inscription_officiel').eq('id', id).maybeSingle()
        if (!e) return erreur('Événement introuvable.', 404)
        const { data: t } = await base.from('event_types').select('format').eq('code', e.type_code).maybeSingle()
        const quoi = { programme: 'Le programme', tirage: 'Le tirage', menu: 'Le menu', affiche: "L'affiche" }[corps.type]
        const notif = {
          titre: `${{ programme: 'Programme', tirage: 'Tirage', menu: 'Menu', affiche: 'Affiche' }[corps.type]} disponible : ${e.titre}`,
          texte: `${quoi} est dans l'application.`,
          url: `/evenement/${e.id}/${corps.type}`,
        }
        if (t?.format === 'aucune' && e.inscription_officiel === 'aucune') {
          return reponse({ envoyes: await notifier(base, { roles: ['licencie', 'admin'] }, notif) })
        }
        const { data: joueurs } = await base.from('registration_players')
          .select('profiles!inner(auth_user_id)').eq('event_id', e.id).not('profile_id', 'is', null)
        const comptes = ((joueurs ?? []) as unknown as { profiles: { auth_user_id: string | null } }[])
          .map((j) => j.profiles.auth_user_id ?? '')
        // Visiteurs inscrits à un concours officiel : leur téléphone, s'ils ont accepté les notifications.
        const { data: visiteurs } = await base.from('registrations').select('endpoint').eq('event_id', e.id).not('endpoint', 'is', null)
        let n = await notifier(base, { comptes }, notif)
        n += await notifier(base, { endpoints: (visiteurs ?? []).map((v) => v.endpoint as string) }, notif)
        return reponse({ envoyes: n })
      }
      return erreur('Type inconnu.')
    }
    default:
      return erreur('Action inconnue.')
  }
})
