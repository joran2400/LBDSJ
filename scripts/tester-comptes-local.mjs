// =====================================================================
// Test de bout en bout de la gestion des comptes, sur la base LOCALE.
// (Ne jamais lancer sur la vraie base : il crée et supprime des comptes.)
//
// Prérequis : npx supabase start ; npx supabase functions serve ;
//             premier admin créé avec le mot de passe "Provisoire123".
// Utilisation : node scripts/tester-comptes-local.mjs
// =====================================================================
import { execSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'

const env = Object.fromEntries(
  execSync('npx supabase status -o env', { encoding: 'utf8' })
    .split(/\r?\n/).filter((l) => l.includes('=')).map((l) => {
      const i = l.indexOf('=')
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')]
    }),
)
if (!env.API_URL?.startsWith('http://127.0.0.1')) {
  console.error('Ce test ne fonctionne que sur la base locale.')
  process.exit(1)
}

let echecs = 0
function verifier(condition, description) {
  console.log(`${condition ? 'OK   ' : 'ÉCHEC'} ${description}`)
  if (!condition) echecs++
}

const client = () => createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } })
async function appeler(c, corps) {
  const { data, error } = await c.functions.invoke('admin-comptes', { body: corps })
  if (error) {
    const j = await error.context?.json?.().catch(() => null)
    return { erreur: j?.erreur ?? error.message, statut: error.context?.status }
  }
  return { data }
}

const unique = Date.now()
const admin = client()
const { error: eConnexion } = await admin.auth.signInWithPassword({ email: 'monneronnicolas@orange.fr', password: 'Provisoire123' })
verifier(!eConnexion, 'L\'admin se connecte')

// 1) Création d'un licencié avec connexion
const lic = await appeler(admin, { action: 'creer', membre: {
  nom: 'TEST', prenom: 'Licencié', email: `lic${unique}@test.fr`, mot_de_passe: 'Boule1234a',
  role: 'licencie', n_licence: '07123', categorie: 'M3', peut_se_connecter: true } })
verifier(lic.data?.id && lic.data.auth_user_id, 'Création d\'un licencié avec connexion')

// 2) Licencié sans licence => refusé
const licKo = await appeler(admin, { action: 'creer', membre: {
  nom: 'TEST', prenom: 'Incomplet', email: `ko${unique}@test.fr`, mot_de_passe: 'Boule1234a', role: 'licencie', peut_se_connecter: true } })
verifier(/licence/.test(licKo.erreur ?? ''), 'Licencié sans n° de licence refusé avec un message clair')

// 3) Fiche sans connexion
const sans = await appeler(admin, { action: 'creer', membre: { nom: 'TEST', prenom: 'SansMail', peut_se_connecter: false } })
verifier(sans.data?.id && !sans.data.auth_user_id, 'Création d\'une fiche sans connexion')

// 4) E-mail déjà utilisé
const doublon = await appeler(admin, { action: 'creer', membre: {
  nom: 'X', prenom: 'Y', email: `LIC${unique}@test.fr`, mot_de_passe: 'Boule1234a', peut_se_connecter: true } })
verifier(/déjà utilisée/.test(doublon.erreur ?? ''), 'E-mail déjà utilisé refusé')

// 5) Le licencié se connecte, ne peut pas appeler la fonction admin
const membre = client()
const { error: eLic } = await membre.auth.signInWithPassword({ email: `lic${unique}@test.fr`, password: 'Boule1234a' })
verifier(!eLic, 'Le licencié se connecte avec son mot de passe provisoire')
const pirate = await appeler(membre, { action: 'creer', membre: { nom: 'P', prenom: 'P', peut_se_connecter: false } })
verifier(pirate.statut === 403, 'Un non-admin ne peut pas créer de compte (403)')
const { data: sonProfil } = await membre.from('profiles').select('doit_changer_mdp')
verifier(sonProfil?.length === 1 && sonProfil[0].doit_changer_mdp === true, 'Il ne voit que sa fiche, avec changement de mot de passe obligatoire')

// 6) Modification : passage en sociétaire (licence effacée)
const modif = await appeler(admin, { action: 'modifier', membre: { ...lic.data, role: 'societaire' } })
verifier(modif.data?.role === 'societaire' && modif.data.n_licence === null, 'Modification du rôle (licence effacée pour un sociétaire)')

// 7) Désactivation : la connexion devient impossible
await appeler(admin, { action: 'activer', id: lic.data.id, actif: false })
const { error: eBan } = await client().auth.signInWithPassword({ email: `lic${unique}@test.fr`, password: 'Boule1234a' })
verifier(!!eBan, 'Compte désactivé : connexion refusée')
await appeler(admin, { action: 'activer', id: lic.data.id, actif: true })

// 8) Nouveau mot de passe provisoire
await appeler(admin, { action: 'mot_de_passe', id: lic.data.id, mot_de_passe: 'Nouveau1234' })
const { error: eNouveau } = await client().auth.signInWithPassword({ email: `lic${unique}@test.fr`, password: 'Nouveau1234' })
verifier(!eNouveau, 'Réinitialisation du mot de passe')

// 9) Donner un accès à la fiche sans connexion
const acces = await appeler(admin, { action: 'modifier', membre: { ...sans.data, email: `sans${unique}@test.fr`, peut_se_connecter: true, mot_de_passe: 'Boule9999z' } })
verifier(!!acces.data?.auth_user_id, 'Une fiche sans connexion peut recevoir un accès')

// 10) Import
const imp = await appeler(admin, { action: 'importer', membres: [
  { nom: 'IMPORT', prenom: 'Un', peut_se_connecter: false },
  { nom: '', prenom: 'Erreur', peut_se_connecter: false },
] })
verifier(imp.data?.resultats?.[0].ok && !imp.data.resultats[1].ok, 'Import : une ligne créée, une ligne en erreur')

// 11) L'admin ne peut pas se supprimer lui-même
const { data: moi } = await admin.from('profiles').select('id').eq('role', 'admin').single()
const auto = await appeler(admin, { action: 'supprimer', id: moi.id })
verifier(/propre compte/.test(auto.erreur ?? ''), 'L\'admin ne peut pas supprimer son propre compte')

// 12) Suppression (nettoyage)
for (const id of [lic.data.id, sans.data.id]) await appeler(admin, { action: 'supprimer', id })
const { data: reste } = await admin.from('profiles').select('id').in('id', [lic.data.id, sans.data.id])
verifier(reste?.length === 0, 'Suppression des membres')
const { data: imports } = await admin.from('profiles').select('id').eq('nom', 'IMPORT')
for (const f of imports ?? []) await appeler(admin, { action: 'supprimer', id: f.id })

console.log(echecs === 0 ? '\nTous les tests de comptes sont réussis.' : `\n${echecs} test(s) en échec.`)
process.exit(echecs === 0 ? 0 : 1)
