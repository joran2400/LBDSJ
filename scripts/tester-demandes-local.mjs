// =====================================================================
// Test de bout en bout des demandes de compte sociétaire, sur la base LOCALE.
// (Ne jamais lancer sur la vraie base : il crée et supprime des comptes.)
//
// Prérequis : npx supabase start ; npx supabase functions serve ;
//             premier admin créé avec le mot de passe "Provisoire123".
// Utilisation : node scripts/tester-demandes-local.mjs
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
const serveur = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } })

async function fonction(c, nom, corps, ip) {
  const { data, error } = await c.functions.invoke(nom, { body: corps, headers: ip ? { 'x-forwarded-for': ip } : {} })
  if (error) {
    const j = await error.context?.json?.().catch(() => null)
    return { erreur: j?.erreur ?? error.message }
  }
  return { data }
}
const demander = (donnees, ip) => fonction(client(), 'formulaire-public', { formulaire: 'demande_compte', donnees, site_web: '' }, ip)

// On repart d'une table anti-spam vide pour ne pas être bloqué par les tests précédents.
await serveur.from('rate_limits').delete().neq('id', 0)

const u = Date.now()
const emailA = `societaire.a.${u}@test.fr`
const emailB = `societaire.b.${u}@test.fr`

// 1) Demande valide
const r1 = await demander({ nom: 'DEMANDE', prenom: 'Alice', email: emailA, telephone: '0600000000', mot_de_passe: 'MonMotDePasse1' }, '10.0.0.1')
verifier(!r1.erreur, 'Un sociétaire envoie une demande de compte')

// 2) Mot de passe trop court refusé
const r2 = await demander({ nom: 'X', prenom: 'Y', email: `court.${u}@test.fr`, telephone: '0600000000', mot_de_passe: '123' }, '10.0.0.2')
verifier(/8 caractères/.test(r2.erreur ?? ''), 'Mot de passe trop court : message clair')

// 2 bis) Sans téléphone : refusé
const r2b = await demander({ nom: 'X', prenom: 'Y', email: `tel.${u}@test.fr`, mot_de_passe: 'MonMotDePasse1' }, '10.0.0.9')
verifier(/téléphone/.test(r2b.erreur ?? ''), 'Demande sans téléphone : refusée')

// 3) Même e-mail : refusé
const r3 = await demander({ nom: 'DEMANDE', prenom: 'Alice', email: emailA, telephone: '0600000000', mot_de_passe: 'MonMotDePasse1' }, '10.0.0.3')
verifier(/déjà un compte ou une demande/.test(r3.erreur ?? ''), 'Deuxième demande avec le même e-mail : refusée')

// 4) Avant validation, la connexion est impossible
const cA = client()
const { error: eAvant } = await cA.auth.signInWithPassword({ email: emailA, password: 'MonMotDePasse1' })
verifier(!!eAvant && /banned/i.test(eAvant.message), 'Avant validation : connexion refusée (compte bloqué)')

// 5) Seul l'admin voit et valide la demande
const admin = client()
await admin.auth.signInWithPassword({ email: 'monneronnicolas@orange.fr', password: 'Provisoire123' })
const { data: demandes } = await admin.from('demandes_compte').select('*').eq('email', emailA)
verifier(demandes?.length === 1, 'L\'admin voit la demande en attente')
const anonyme = await client().from('demandes_compte').select('*')
verifier(!!anonyme.error || (anonyme.data ?? []).length === 0, 'Un invité ne voit pas les demandes')

const v = await fonction(admin, 'admin-comptes', { action: 'valider_demande', id: demandes?.[0]?.id })
verifier(!v.erreur && v.data?.role === 'societaire' && v.data?.doit_changer_mdp === false, 'Validation : fiche sociétaire créée')

// 6) Après validation : connexion OK avec son propre mot de passe, sans changement obligatoire
const { error: eApres } = await cA.auth.signInWithPassword({ email: emailA, password: 'MonMotDePasse1' })
verifier(!eApres, 'Après validation : le sociétaire se connecte avec SON mot de passe')
const { data: maFiche } = await cA.from('profiles').select('role, doit_changer_mdp').maybeSingle()
verifier(maFiche?.role === 'societaire' && maFiche?.doit_changer_mdp === false, 'Il est sociétaire, sans changement de mot de passe imposé')
const { count: reste } = await serveur.from('demandes_compte').select('id', { count: 'exact', head: true }).eq('email', emailA)
verifier(reste === 0, 'La demande validée disparaît de la liste')

// 7) Un non-admin ne peut pas valider
await demander({ nom: 'REFUS', prenom: 'Bob', email: emailB, telephone: '0600000000', mot_de_passe: 'AutreMotDePasse2' }, '10.0.0.4')
const { data: dB } = await serveur.from('demandes_compte').select('id, auth_user_id').eq('email', emailB).single()
const nonAdmin = await fonction(cA, 'admin-comptes', { action: 'valider_demande', id: dB.id })
verifier(/administrateur/.test(nonAdmin.erreur ?? ''), 'Un sociétaire ne peut pas valider une demande')

// 8) Refus : tout est effacé
const refus = await fonction(admin, 'admin-comptes', { action: 'refuser_demande', id: dB.id })
verifier(!refus.erreur, 'Refus d\'une demande')
const { data: authB } = await serveur.auth.admin.getUserById(dB.auth_user_id)
verifier(!authB?.user, 'Après refus : le compte de connexion n\'existe plus')

// Nettoyage
const { data: fA } = await serveur.from('profiles').select('id, auth_user_id').eq('email', emailA).maybeSingle()
if (fA) { await serveur.from('profiles').delete().eq('id', fA.id); await serveur.auth.admin.deleteUser(fA.auth_user_id) }
await serveur.from('rate_limits').delete().neq('id', 0)

console.log(echecs === 0 ? '\nTous les tests des demandes de compte sont réussis.' : `\n${echecs} test(s) en échec.`)
process.exit(echecs ? 1 : 0)
