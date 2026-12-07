// =====================================================================
// Création du PREMIER compte administrateur (à faire une seule fois).
//
// Utilisation (voir README, étape « Créer le compte administrateur ») :
//   SUPABASE_URL=https://xxxx.supabase.co \
//   SUPABASE_SERVICE_ROLE_KEY=la-cle-secrete \
//   node scripts/create-first-admin.mjs "MotDePasseProvisoire"
//
// La clé "service_role" est SECRÈTE : on la donne seulement dans la commande,
// elle n'est jamais enregistrée dans un fichier du projet.
// =====================================================================
import { createClient } from '@supabase/supabase-js'

const ADMIN = {
  email: 'monneronnicolas@orange.fr',
  nom: 'MONNERON',
  prenom: 'Nicolas',
}

const url = process.env.SUPABASE_URL
const cle = process.env.SUPABASE_SERVICE_ROLE_KEY
const motDePasse = process.argv[2]

if (!url || !cle) {
  console.error('Il manque SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY (voir le README).')
  process.exit(1)
}
if (!motDePasse || motDePasse.length < 8) {
  console.error('Indiquez un mot de passe provisoire d\'au moins 8 caractères, entre guillemets.')
  process.exit(1)
}

const supabase = createClient(url, cle, { auth: { persistSession: false } })

// Un administrateur existe-t-il déjà ?
const { data: existant } = await supabase.from('profiles').select('id, email').eq('role', 'admin').maybeSingle()
if (existant) {
  console.log(`Un administrateur existe déjà (${existant.email}). Rien n'a été fait.`)
  process.exit(0)
}

// 1) Compte de connexion
const { data, error } = await supabase.auth.admin.createUser({
  email: ADMIN.email,
  password: motDePasse,
  email_confirm: true,
})
if (error) {
  console.error('Erreur lors de la création du compte :', error.message)
  process.exit(1)
}

// 2) Fiche membre avec le rôle administrateur
const { error: e2 } = await supabase.from('profiles').insert({
  auth_user_id: data.user.id,
  email: ADMIN.email,
  nom: ADMIN.nom,
  prenom: ADMIN.prenom,
  role: 'admin',
  peut_se_connecter: true,
  doit_changer_mdp: true,
})
if (e2) {
  await supabase.auth.admin.deleteUser(data.user.id)
  console.error('Erreur lors de la création de la fiche :', e2.message)
  process.exit(1)
}

console.log(`Compte administrateur créé pour ${ADMIN.prenom} ${ADMIN.nom} (${ADMIN.email}).`)
console.log('Il devra choisir un nouveau mot de passe à sa première connexion.')
