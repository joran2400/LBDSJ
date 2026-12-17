// =====================================================================
// Edge Function "formulaire-public" : formulaires ouverts à tous (invités compris).
//   - formulaire "contact"       : message pour l'administrateur
//                                  (enregistré en base, puis envoyé par e-mail)
//   - formulaire "liste_attente" : liste d'attente du 12 Heures (enregistrée en base)
//   - formulaire "demande_compte": un sociétaire demande un compte. Son compte de connexion
//                                  est créé BLOQUÉ ; il ne pourra se connecter qu'après
//                                  validation par l'administrateur (Admin > Comptes).
//   - formulaire "inscription_officiel" : demande d'inscription à un concours officiel
//                                  (licencié connecté, visiteur si c'est ouvert à tous, ou admin
//                                  qui inscrit quelqu'un : alors directement confirmée)
//
// Protection contre le spam :
//   1) champ piège "site_web" : invisible pour les humains, les robots le remplissent ;
//   2) limitation : 3 envois par 10 minutes et 10 par jour pour une même adresse IP
//      (l'adresse IP est « hachée » : elle n'est jamais enregistrée en clair).
//
// Réglages (secrets Supabase, voir README) :
//   RESEND_API_KEY     clé de l'offre gratuite Resend (sans elle : pas d'e-mail, le message reste en base)
//   CONTACT_EMAIL      destinataire (par défaut monneronnicolas@orange.fr)
//   EMAIL_EXPEDITEUR   expéditeur (par défaut « LBDSJ <onboarding@resend.dev> »)
// =====================================================================
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { CORS, cleServeur, erreur, reponse } from '../_commun/outils.ts'
import { enregistrerAbonnement, notifier } from '../_commun/push.ts'

const LIMITE_10_MIN = 3
const LIMITE_JOUR = 10

// Nettoie un texte et limite sa longueur.
function champ(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

async function hacher(texte: string): Promise<string> {
  const octets = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte))
  return Array.from(new Uint8Array(octets)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

const estEmail = (t: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)

// Compte connecté qui appelle (null pour un visiteur).
async function compteAppelant(base: SupabaseClient, req: Request): Promise<string | null> {
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (jwt.split('.').length !== 3) return null
  const { data } = await base.auth.getUser(jwt)
  return data?.user?.id ?? null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return erreur('Méthode non autorisée.', 405)

  let corps: Record<string, unknown>
  try {
    corps = await req.json()
  } catch {
    return erreur('Formulaire illisible.')
  }

  // 1) Champ piège rempli => robot. On fait semblant que tout va bien.
  if (champ(corps.site_web, 200) !== '') return reponse({ ok: true })

  const formulaire = corps.formulaire
  // Lecture de « mes messages » (page Contact) : messages envoyés depuis ce téléphone ou ce compte,
  // avec les réponses de l'administrateur. Ce n'est pas un envoi : pas de limitation.
  if (corps.action === 'mes_messages' || corps.action === 'repondre') {
    const base = createClient(Deno.env.get('SUPABASE_URL')!, cleServeur(), { auth: { persistSession: false } })
    const jeton = champ(corps.jeton, 100)
    const compte = await compteAppelant(base, req)
    const filtres: string[] = []
    if (jeton.length >= 32) filtres.push(`jeton_hash.eq.${await hacher('contact:' + jeton)}`)
    if (compte) filtres.push(`auth_user_id.eq.${compte}`)

    // Réponse de la personne dans sa conversation avec le club.
    if (corps.action === 'repondre') {
      const texte = champ(corps.texte, 3000)
      const id = champ(corps.message_id, 40)
      if (texte.length < 1) return erreur('Écrivez votre réponse.')
      if (!filtres.length) return erreur('Conversation introuvable.', 404)
      const { data: m } = await base.from('contact_messages').select('id, nom, prenom')
        .eq('id', id).or(filtres.join(',')).maybeSingle()
      if (!m) return erreur('Conversation introuvable.', 404)
      // Anti-abus : 10 réponses au plus par conversation en 10 minutes.
      const { count } = await base.from('reponses_messages').select('id', { count: 'exact', head: true })
        .eq('message_id', id).eq('de_admin', false).gte('created_at', new Date(Date.now() - 10 * 60_000).toISOString())
      if ((count ?? 0) >= 10) return erreur('Vous avez envoyé beaucoup de messages : patientez quelques minutes.', 429)
      const { error } = await base.from('reponses_messages').insert({ message_id: id, texte, de_admin: false })
      if (error) return erreur("L'envoi a échoué. Réessayez plus tard.", 500)
      await base.from('contact_messages').update({ lu: false }).eq('id', id)
      await notifier(base, 'admins', {
        titre: `Réponse de ${m.prenom} ${m.nom}`,
        texte: texte.length > 120 ? texte.slice(0, 117) + '…' : texte,
        url: '/admin/messages',
      }).catch(() => 0)
      return reponse({ ok: true })
    }

    if (!filtres.length) return reponse({ messages: [] })
    const { data } = await base.from('contact_messages')
      .select('id, created_at, message, reponses_messages (id, texte, created_at, de_admin)')
      .or(filtres.join(',')).order('dernier_echange', { ascending: false }).limit(20)
    return reponse({ messages: data ?? [] })
  }

  if (formulaire !== 'contact' && formulaire !== 'liste_attente' && formulaire !== 'demande_compte' && formulaire !== 'inscription_officiel') {
    return erreur('Formulaire inconnu.')
  }
  const d = (corps.donnees ?? {}) as Record<string, unknown>

  const base = createClient(Deno.env.get('SUPABASE_URL')!, cleServeur(), {
    auth: { persistSession: false },
  })

  // 2) Limitation du nombre d'envois par adresse IP.
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'inconnue'
  const ipHash = await hacher(ip + (Deno.env.get('ANTI_SPAM_SEL') ?? 'lbdsj-boule-st-joseph'))
  const ilYa = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
  const compter = async (depuis: string) => {
    const { count } = await base.from('rate_limits').select('id', { count: 'exact', head: true })
      .eq('ip_hash', ipHash).eq('formulaire', formulaire).gte('created_at', depuis)
    return count ?? 0
  }
  if ((await compter(ilYa(10))) >= LIMITE_10_MIN || (await compter(ilYa(24 * 60))) >= LIMITE_JOUR) {
    return erreur('Vous avez déjà envoyé plusieurs formulaires. Merci de réessayer plus tard.', 429)
  }

  // Demande d'inscription à un concours officiel : les règles sont vérifiées par la base.
  if (formulaire === 'inscription_officiel') {
    const compte = await compteAppelant(base, req)
    const { data: moi } = compte
      ? await base.from('profiles').select('id, role, actif, prenom, nom').eq('auth_user_id', compte).eq('actif', true).maybeSingle()
      : { data: null }
    const admin = moi?.role === 'admin'
    if (moi && !admin && moi.role === 'societaire') return erreur('Les sociétaires ne peuvent pas s\'inscrire à ce concours.')
    // Visiteur : le téléphone à prévenir (confirmation, tirage, menu, affiche), s'il l'a accepté.
    let endpoint: string | null = null
    if (!moi && corps.abonnement && !(await enregistrerAbonnement(base, corps.abonnement, null))) {
      endpoint = (corps.abonnement as { endpoint: string }).endpoint
    }
    const nbRepas = Number.parseInt(String(d.nb_repas ?? '0'), 10)
    const { data: id, error } = await base.rpc('demande_officiel', {
      p_event: champ(d.event_id, 40),
      p_profile: moi && !admin ? moi.id : null,
      p_admin: admin,
      p_nom: champ(d.nom, 100), p_prenom: champ(d.prenom, 100), p_club: champ(d.club, 100),
      p_division: champ(d.division, 5).toUpperCase(), p_telephone: champ(d.telephone, 30),
      p_email: champ(d.email, 200), p_licence: champ(d.n_licence, 30),
      p_nb_repas: Number.isFinite(nbRepas) ? nbRepas : 0, p_endpoint: endpoint,
    })
    if (error) {
      // Messages en français écrits dans la base (règles d'inscription).
      return erreur(error.code === 'P0001' ? error.message : error.code === '23505'
        ? 'Vous êtes déjà inscrit(e) à ce concours.' : 'La demande n\'a pas pu être enregistrée. Réessayez plus tard.',
        error.code === 'P0001' || error.code === '23505' ? 400 : 500)
    }
    if (!admin) {
      const { data: ev } = await base.from('events').select('titre').eq('id', champ(d.event_id, 40)).maybeSingle()
      const qui = moi ? `${moi.prenom} ${moi.nom}` : `${champ(d.prenom, 100)} ${champ(d.nom, 100)} (${champ(d.club, 100)})`
      await notifier(base, 'admins', {
        titre: `Demande d'inscription : ${ev?.titre ?? 'concours officiel'}`,
        texte: `${qui} demande à s'inscrire. À confirmer dans « Voir les inscrits ».`,
        url: `/admin/inscriptions/${champ(d.event_id, 40)}`,
      }).catch(() => 0)
      await base.from('rate_limits').insert({ ip_hash: ipHash, formulaire })
    }
    return reponse({ ok: true, id })
  }

  // 3) Vérification des champs et enregistrement.
  const nom = champ(d.nom, 100)
  const prenom = champ(d.prenom, 100)
  if (!nom || !prenom) return erreur('Indiquez votre nom et votre prénom.')

  if (formulaire === 'demande_compte') {
    const email = champ(d.email, 200).toLowerCase()
    const telephone = champ(d.telephone, 30)
    const motDePasse = typeof d.mot_de_passe === 'string' ? d.mot_de_passe : ''
    if (!estEmail(email)) return erreur("L'adresse e-mail n'est pas valide.")
    if (telephone.replace(/[^0-9]/g, '').length < 10) return erreur('Indiquez votre numéro de téléphone.')
    if (motDePasse.length < 8) return erreur('Le mot de passe doit faire au moins 8 caractères.')
    if (motDePasse.length > 72) return erreur('Le mot de passe est trop long (72 caractères au maximum).')

    // Adresse déjà connue (membre existant ou demande en cours) ?
    const { count: dejaMembre } = await base.from('profiles').select('id', { count: 'exact', head: true }).ilike('email', email)
    const { count: dejaDemande } = await base.from('demandes_compte').select('id', { count: 'exact', head: true }).ilike('email', email)
    if ((dejaMembre ?? 0) > 0 || (dejaDemande ?? 0) > 0) {
      return erreur('Cette adresse e-mail a déjà un compte ou une demande en cours.')
    }

    // Compte de connexion créé bloqué (environ 100 ans) : débloqué par l'admin à la validation.
    const { data: cree, error: e1 } = await base.auth.admin.createUser({
      email, password: motDePasse, email_confirm: true, ban_duration: '876000h',
    })
    if (e1 || !cree?.user) {
      return erreur(/already|exists|registered/i.test(e1?.message ?? '')
        ? 'Cette adresse e-mail a déjà un compte ou une demande en cours.'
        : 'La demande a échoué. Réessayez plus tard.', e1 ? 400 : 500)
    }
    const { error: e2 } = await base.from('demandes_compte').insert({
      auth_user_id: cree.user.id, nom, prenom, email, telephone: telephone || null,
    })
    if (e2) {
      await base.auth.admin.deleteUser(cree.user.id) // rien ne reste à moitié fait
      return erreur('La demande a échoué. Réessayez plus tard.', 500)
    }
    // La personne veut être prévenue sur ce téléphone quand son compte sera validé.
    if (corps.abonnement) await enregistrerAbonnement(base, corps.abonnement, cree.user.id)
    await notifier(base, 'admins', {
      titre: 'Nouvelle demande de compte',
      texte: `${prenom} ${nom} demande un compte sociétaire.`,
      url: '/admin/comptes',
    }).catch(() => 0)
  } else if (formulaire === 'liste_attente') {
    const email = champ(d.email, 200)
    const telephone = champ(d.telephone, 30)
    const adresse = champ(d.adresse, 300)
    const societe = champ(d.societe, 150)
    const categorie = champ(d.categorie, 5).toUpperCase()
    if (!['M3', 'M4', 'F2', 'F3', 'F4'].includes(categorie)) return erreur('Choisissez votre catégorie (M3, M4, F2, F3 ou F4).')
    if (!adresse) return erreur('Indiquez votre adresse.')
    if (!telephone) return erreur('Indiquez votre numéro de téléphone portable.')
    if (!societe) return erreur('Indiquez votre société.')
    if (!email) return erreur('Indiquez votre adresse e-mail.')
    if (!estEmail(email)) return erreur("L'adresse e-mail n'est pas valide.")
    // La société est rangée dans la colonne « club ».
    const { error } = await base.from('twelve_hours_waitlist').insert({
      nom, prenom, categorie, adresse, telephone, club: societe, email,
    })
    if (error) return erreur('L\'enregistrement a échoué. Réessayez plus tard.', 500)
    // L'administrateur est prévenu sur son téléphone.
    await notifier(base, 'admins', {
      titre: "Liste d'attente des 12 Heures",
      texte: `${prenom} ${nom} (${categorie}, ${societe}) s'est inscrit(e) sur la liste d'attente.`,
      url: '/admin/liste-attente',
    }).catch(() => 0)
  } else {
    const contact = champ(d.contact, 200)
    const message = champ(d.message, 3000)
    if (!estEmail(contact)) return erreur('Indiquez une adresse e-mail valide pour la réponse.')
    if (message.length < 2) return erreur('Écrivez votre message.')

    // Pour retrouver la réponse dans l'application : le compte (si connecté), le jeton du
    // téléphone (seule son empreinte est gardée) et, si demandé, le téléphone à prévenir.
    const compte = await compteAppelant(base, req)
    const jeton = champ(corps.jeton, 100)
    const jetonHash = jeton.length >= 32 ? await hacher('contact:' + jeton) : null
    let endpoint: string | null = null
    if (corps.abonnement && !(await enregistrerAbonnement(base, corps.abonnement, compte))) {
      endpoint = (corps.abonnement as { endpoint: string }).endpoint
    }

    // Le message est TOUJOURS enregistré d'abord : rien n'est perdu si l'e-mail échoue.
    const { data: msg, error } = await base.from('contact_messages')
      .insert({ nom, prenom, contact, message, auth_user_id: compte, jeton_hash: jetonHash, endpoint })
      .select('id').single()
    if (error || !msg) return erreur('L\'envoi a échoué. Réessayez plus tard.', 500)

    const cle = Deno.env.get('RESEND_API_KEY')
    if (cle) {
      try {
        const envoi = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: Deno.env.get('EMAIL_EXPEDITEUR') ?? 'LBDSJ <onboarding@resend.dev>',
            to: [Deno.env.get('CONTACT_EMAIL') ?? 'monneronnicolas@orange.fr'],
            ...(estEmail(contact) ? { reply_to: contact } : {}),
            subject: `Message de ${prenom} ${nom} (application LBDSJ)`,
            text: `Message reçu depuis l'application de La Boule du St Joseph.\n\n` +
              `De : ${prenom} ${nom}\nPour répondre : ${contact}\n\n${message}\n`,
          }),
        })
        if (envoi.ok) await base.from('contact_messages').update({ email_envoye: true }).eq('id', msg.id)
        else console.error('Resend a refusé l\'envoi :', envoi.status, await envoi.text())
      } catch (e) {
        console.error('Envoi de l\'e-mail impossible :', e)
      }
    }
    await notifier(base, 'admins', {
      titre: message.startsWith('🔑') ? `🔑 Mot de passe oublié : ${prenom} ${nom}` : `Message de ${prenom} ${nom}`,
      texte: message.length > 120 ? message.slice(0, 117) + '…' : message,
      url: '/admin/messages',
    }).catch(() => 0)
  }

  // 4) On note l'envoi (anti-spam) et on efface les traces de plus de 2 jours.
  await base.from('rate_limits').insert({ ip_hash: ipHash, formulaire })
  await base.from('rate_limits').delete().lt('created_at', ilYa(2 * 24 * 60))

  return reponse({ ok: true })
})
