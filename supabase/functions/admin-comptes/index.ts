// =====================================================================
// Edge Function "admin-comptes" : gestion des comptes par l'administrateur.
//
// Pourquoi une fonction côté serveur ? Créer ou supprimer un compte de
// connexion demande la clé secrète "service_role". Cette clé ne doit
// JAMAIS se trouver dans l'application : elle reste ici, sur Supabase.
//
// Chaque appel vérifie d'abord que la personne qui appelle est l'admin.
//
// Actions possibles (champ "action" du corps JSON) :
//   creer         : créer un membre (avec ou sans connexion)
//   modifier      : modifier tous les champs d'un membre
//   mot_de_passe  : donner un nouveau mot de passe provisoire
//   activer       : activer / désactiver un compte
//   supprimer     : supprimer un membre (RGPD)
//   importer      : créer plusieurs membres d'un coup (import CSV)
//   valider_demande : accepter une demande de compte sociétaire (fiche créée, compte débloqué)
//   refuser_demande : refuser une demande (le compte de connexion bloqué est effacé)
// =====================================================================
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { CORS, cleServeur, erreur, reponse } from '../_commun/outils.ts'
import { notifier } from '../_commun/push.ts'

type Membre = {
  id?: string
  email?: string | null
  mot_de_passe?: string | null
  nom?: string
  prenom?: string
  n_licence?: string | null
  categorie?: string | null
  veteran?: boolean
  date_naissance?: string | null
  telephone?: string | null
  role?: 'societaire' | 'licencie' | 'admin'
  peut_se_connecter?: boolean
}

// Divisions (la qualité de vétéran est une case à part).
const CATEGORIES = ['M3', 'M4', 'F3', 'F4']
const DUREE_BLOCAGE = '876000h' // environ 100 ans = compte bloqué

// Nettoie un texte : espaces retirés, vide => null.
function texte(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t === '' ? null : t
}

// Vérifie et met en forme les champs d'un membre. Renvoie un message d'erreur ou les données propres.
function preparer(m: Membre, creation: boolean): { erreur: string } | { donnees: Record<string, unknown> } {
  const nom = texte(m.nom)
  const prenom = texte(m.prenom)
  if (!nom || !prenom) return { erreur: 'Le nom et le prénom sont obligatoires.' }

  const role = m.role ?? 'societaire'
  if (!['societaire', 'licencie', 'admin'].includes(role)) return { erreur: 'Rôle inconnu.' }

  let n_licence = texte(m.n_licence)
  let categorie = texte(m.categorie)
  if (categorie && !CATEGORIES.includes(categorie)) return { erreur: 'Catégorie inconnue.' }
  if (role === 'licencie' && (!n_licence || !categorie)) {
    return { erreur: 'Pour un licencié, le n° de licence et la catégorie sont obligatoires.' }
  }
  const date_naissance = role === 'societaire' ? null : texte(m.date_naissance)
  if (date_naissance && !/^\d{4}-\d{2}-\d{2}$/.test(date_naissance)) return { erreur: 'Date de naissance invalide.' }
  if (creation && role === 'licencie' && !date_naissance) {
    return { erreur: 'Pour un nouveau licencié, la date de naissance est obligatoire.' }
  }
  if (role === 'societaire') {
    // Un sociétaire n'a ni licence ni catégorie : on les efface.
    n_licence = null
    categorie = null
  }

  const peut_se_connecter = m.peut_se_connecter ?? true
  const email = texte(m.email)?.toLowerCase() ?? null
  if (peut_se_connecter && !email) return { erreur: "L'adresse e-mail est obligatoire pour se connecter." }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { erreur: "L'adresse e-mail n'est pas valide." }
  if (creation && peut_se_connecter && (!m.mot_de_passe || m.mot_de_passe.length < 8)) {
    return { erreur: 'Le mot de passe provisoire doit faire au moins 8 caractères.' }
  }

  return {
    donnees: {
      nom, prenom, n_licence, categorie, role, peut_se_connecter, email, telephone: texte(m.telephone),
      veteran: role !== 'societaire' && m.veteran === true,
      date_naissance,
    },
  }
}

// Traduit les erreurs techniques les plus courantes en français simple.
function traduire(message: string): string {
  if (/already.*registered|already exists|duplicate key.*email/i.test(message)) {
    return 'Cette adresse e-mail est déjà utilisée par un autre membre.'
  }
  if (/profiles_un_seul_admin/.test(message)) return 'Il ne peut y avoir qu\'un seul administrateur.'
  if (/password/i.test(message)) return 'Mot de passe refusé (au moins 8 caractères).'
  return 'Opération impossible : ' + message
}

// ---------------------------------------------------------------------
// Les actions
// ---------------------------------------------------------------------
async function creer(admin: SupabaseClient, m: Membre) {
  const p = preparer(m, true)
  if ('erreur' in p) throw new Error(p.erreur)
  const d = p.donnees

  let authId: string | null = null
  if (d.peut_se_connecter) {
    const { data, error } = await admin.auth.admin.createUser({
      email: d.email as string,
      password: m.mot_de_passe!,
      email_confirm: true, // pas d'e-mail de confirmation : l'admin a créé le compte
    })
    if (error) throw new Error(traduire(error.message))
    authId = data.user.id
  }

  const { data: fiche, error } = await admin
    .from('profiles')
    .insert({ ...d, auth_user_id: authId, doit_changer_mdp: true })
    .select()
    .single()
  if (error) {
    // On annule la création du compte de connexion pour ne rien laisser à moitié fait.
    if (authId) await admin.auth.admin.deleteUser(authId)
    throw new Error(traduire(error.message))
  }
  return fiche
}

async function lireFiche(admin: SupabaseClient, id: string) {
  const { data, error } = await admin.from('profiles').select('*').eq('id', id).single()
  if (error || !data) throw new Error('Membre introuvable.')
  return data
}

async function modifier(admin: SupabaseClient, m: Membre, appelantId: string) {
  if (!m.id) throw new Error('Membre non précisé.')
  const avant = await lireFiche(admin, m.id)
  const p = preparer(m, false)
  if ('erreur' in p) throw new Error(p.erreur)
  const d = p.donnees

  // Ancienne version de l'application (sans le champ) : on garde la date connue.
  if (m.date_naissance === undefined && d.role !== 'societaire') d.date_naissance = avant.date_naissance
  if (avant.role === 'societaire' && d.role === 'licencie' && !d.date_naissance) {
    throw new Error('Pour un nouveau licencié, la date de naissance est obligatoire.')
  }
  if (avant.id === appelantId && d.role !== 'admin') {
    throw new Error('Vous ne pouvez pas retirer votre propre rôle d\'administrateur.')
  }
  if (avant.id === appelantId && !d.peut_se_connecter) {
    throw new Error('Vous ne pouvez pas retirer votre propre accès.')
  }

  let authId: string | null = avant.auth_user_id
  let doitChanger = avant.doit_changer_mdp

  if (d.peut_se_connecter && !authId) {
    // La fiche sans connexion devient un vrai compte : il faut un mot de passe provisoire.
    if (!m.mot_de_passe || m.mot_de_passe.length < 8) {
      throw new Error('Pour donner un accès, indiquez un mot de passe provisoire (au moins 8 caractères).')
    }
    const { data, error } = await admin.auth.admin.createUser({
      email: d.email as string, password: m.mot_de_passe, email_confirm: true,
    })
    if (error) throw new Error(traduire(error.message))
    authId = data.user.id
    doitChanger = true
  } else if (!d.peut_se_connecter && authId) {
    // On retire l'accès : le compte de connexion est supprimé, la fiche reste.
    const { error } = await admin.auth.admin.deleteUser(authId)
    if (error) throw new Error(traduire(error.message))
    authId = null
  } else if (authId && d.email !== avant.email) {
    // Changement d'adresse e-mail de connexion.
    const { error } = await admin.auth.admin.updateUserById(authId, { email: d.email as string, email_confirm: true })
    if (error) throw new Error(traduire(error.message))
  }

  const { data, error } = await admin
    .from('profiles')
    .update({ ...d, auth_user_id: authId, doit_changer_mdp: doitChanger })
    .eq('id', m.id)
    .select()
    .single()
  if (error) throw new Error(traduire(error.message))
  return data
}

async function motDePasse(admin: SupabaseClient, id: string, motDePasse: string) {
  if (!motDePasse || motDePasse.length < 8) throw new Error('Le mot de passe doit faire au moins 8 caractères.')
  const fiche = await lireFiche(admin, id)
  if (!fiche.auth_user_id) throw new Error('Ce membre n\'a pas d\'accès à l\'application.')
  const { error } = await admin.auth.admin.updateUserById(fiche.auth_user_id, { password: motDePasse })
  if (error) throw new Error(traduire(error.message))
  // Le membre devra choisir son propre mot de passe à la prochaine connexion.
  await admin.from('profiles').update({ doit_changer_mdp: true }).eq('id', id)
  return { ok: true }
}

async function activer(admin: SupabaseClient, id: string, actif: boolean, appelantId: string) {
  if (id === appelantId && !actif) throw new Error('Vous ne pouvez pas désactiver votre propre compte.')
  const fiche = await lireFiche(admin, id)
  if (fiche.auth_user_id) {
    // Bloque (ou débloque) la connexion au niveau de Supabase Auth.
    const { error } = await admin.auth.admin.updateUserById(fiche.auth_user_id, {
      ban_duration: actif ? 'none' : DUREE_BLOCAGE,
    })
    if (error) throw new Error(traduire(error.message))
  }
  const { data, error } = await admin.from('profiles').update({ actif }).eq('id', id).select().single()
  if (error) throw new Error(traduire(error.message))
  return data
}

async function supprimer(admin: SupabaseClient, id: string, appelantId: string) {
  if (id === appelantId) throw new Error('Vous ne pouvez pas supprimer votre propre compte.')
  const fiche = await lireFiche(admin, id)
  // La suppression de la fiche anonymise ses inscriptions (règle dans la base).
  const { error } = await admin.from('profiles').delete().eq('id', id)
  if (error) throw new Error(traduire(error.message))
  if (fiche.auth_user_id) await admin.auth.admin.deleteUser(fiche.auth_user_id)
  return { ok: true }
}

async function importer(admin: SupabaseClient, membres: Membre[]) {
  if (!Array.isArray(membres) || membres.length === 0) throw new Error('Aucun membre à importer.')
  if (membres.length > 300) throw new Error('300 membres au maximum par import.')
  // On traite les lignes une par une et on note le résultat de chacune.
  const resultats: { ligne: number; ok: boolean; message: string }[] = []
  for (let i = 0; i < membres.length; i++) {
    try {
      const f = await creer(admin, { ...membres[i], role: membres[i].role === 'licencie' ? 'licencie' : 'societaire' })
      resultats.push({ ligne: i + 1, ok: true, message: `${f.prenom} ${f.nom} créé(e)` })
    } catch (e) {
      resultats.push({ ligne: i + 1, ok: false, message: (e as Error).message })
    }
  }
  return { resultats }
}

async function validerDemande(admin: SupabaseClient, id: string) {
  const { data: dem } = await admin.from('demandes_compte').select('*').eq('id', id).maybeSingle()
  if (!dem) throw new Error('Demande introuvable (déjà traitée ?).')
  // 1) Fiche sociétaire reliée au compte de connexion déjà créé.
  //    Le mot de passe a été choisi par la personne : pas de changement obligatoire.
  const { data: fiche, error } = await admin.from('profiles').insert({
    auth_user_id: dem.auth_user_id, email: dem.email, nom: dem.nom, prenom: dem.prenom,
    telephone: dem.telephone, role: 'societaire', peut_se_connecter: true, doit_changer_mdp: false,
  }).select().single()
  if (error) throw new Error(traduire(error.message))
  // 2) Déblocage de la connexion.
  const { error: e2 } = await admin.auth.admin.updateUserById(dem.auth_user_id, { ban_duration: 'none' })
  if (e2) {
    await admin.from('profiles').delete().eq('id', fiche.id)
    throw new Error(traduire(e2.message))
  }
  // 3) La demande est traitée.
  await admin.from('demandes_compte').delete().eq('id', id)
  // 4) On prévient la personne sur son téléphone (si elle l'a demandé).
  await notifier(admin, { compte: dem.auth_user_id }, {
    titre: 'Votre compte est validé !',
    texte: `Bienvenue ${dem.prenom} : vous pouvez maintenant vous connecter à l'application du club.`,
    url: '/connexion',
  }).catch(() => 0)
  return fiche
}

async function refuserDemande(admin: SupabaseClient, id: string) {
  const { data: dem } = await admin.from('demandes_compte').select('auth_user_id').eq('id', id).maybeSingle()
  if (!dem) throw new Error('Demande introuvable (déjà traitée ?).')
  // Supprimer le compte de connexion efface aussi la demande (lien « on delete cascade »).
  const { error } = await admin.auth.admin.deleteUser(dem.auth_user_id)
  if (error) throw new Error(traduire(error.message))
  await admin.from('demandes_compte').delete().eq('id', id)
  return { ok: true }
}

// ---------------------------------------------------------------------
// Point d'entrée
// ---------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return erreur('Méthode non autorisée.', 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(url, cleServeur(), { auth: { persistSession: false } })

  // 1) Qui appelle ? On lit le jeton de connexion envoyé par l'application.
  const jeton = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: u } = await admin.auth.getUser(jeton)
  if (!u?.user) return erreur('Vous devez être connecté.', 401)

  // 2) Est-ce bien l'administrateur (actif) ?
  const { data: appelant } = await admin
    .from('profiles')
    .select('id, role, actif')
    .eq('auth_user_id', u.user.id)
    .maybeSingle()
  if (!appelant || appelant.role !== 'admin' || !appelant.actif) {
    return erreur('Réservé à l\'administrateur.', 403)
  }

  // 3) On exécute l'action demandée.
  try {
    const corps = await req.json()
    switch (corps.action) {
      case 'creer':
        return reponse(await creer(admin, { ...corps.membre, role: corps.membre?.role === 'licencie' ? 'licencie' : 'societaire' }))
      case 'modifier':
        return reponse(await modifier(admin, corps.membre, appelant.id))
      case 'mot_de_passe':
        return reponse(await motDePasse(admin, corps.id, corps.mot_de_passe))
      case 'activer':
        return reponse(await activer(admin, corps.id, !!corps.actif, appelant.id))
      case 'supprimer':
        return reponse(await supprimer(admin, corps.id, appelant.id))
      case 'importer':
        return reponse(await importer(admin, corps.membres))
      case 'valider_demande':
        return reponse(await validerDemande(admin, corps.id))
      case 'refuser_demande':
        return reponse(await refuserDemande(admin, corps.id))
      default:
        return erreur('Action inconnue.')
    }
  } catch (e) {
    return erreur((e as Error).message)
  }
})
