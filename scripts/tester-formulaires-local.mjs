// =====================================================================
// Test de bout en bout des formulaires publics (contact, liste d'attente),
// sur la base LOCALE uniquement.
// Prérequis : npx supabase start ; npx supabase functions serve
// Utilisation : node scripts/tester-formulaires-local.mjs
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
if (!env.API_URL?.startsWith('http://127.0.0.1')) { console.error('Base locale uniquement.'); process.exit(1) }

let echecs = 0
const verifier = (ok, texte) => { console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${texte}`); if (!ok) echecs++ }
const svc = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
await svc.from('rate_limits').delete().gte('id', 0)

// Chaque test simule une adresse IP différente (en-tête x-forwarded-for).
async function envoyer(corps, ip) {
  const r = await fetch(`${env.API_URL}/functions/v1/formulaire-public`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: env.ANON_KEY, 'x-forwarded-for': ip },
    body: JSON.stringify(corps),
  })
  return { statut: r.status, corps: await r.json() }
}

const unique = 'TEST' + Date.now()
const contact = (message, ip, piege = '') => envoyer({ formulaire: 'contact', site_web: piege,
  donnees: { nom: unique, prenom: 'Jean', contact: 'jean@test.fr', message } }, ip)

let r = await contact('Bonjour, une question.', '10.0.0.1')
verifier(r.statut === 200, 'Un invité envoie un message de contact')
const { data: msgs } = await svc.from('contact_messages').select('*').eq('nom', unique)
verifier(msgs?.length === 1 && msgs[0].message === 'Bonjour, une question.', 'Le message est enregistré en base')

r = await contact('Robot', '10.0.0.2', 'http://spam.example')
const { data: robot } = await svc.from('contact_messages').select('id').eq('message', 'Robot')
verifier(r.statut === 200 && robot?.length === 0, 'Champ piège rempli : réponse normale mais rien n\'est enregistré')

r = await envoyer({ formulaire: 'contact', donnees: { nom: 'X', prenom: 'Y', contact: '', message: 'Salut' } }, '10.0.0.3')
verifier(r.statut === 400 && /réponse/.test(r.corps.erreur), 'Contact sans e-mail ni téléphone : message clair')

await contact('Message 2', '10.0.0.4'); await contact('Message 3', '10.0.0.4'); await contact('Message 4', '10.0.0.4')
r = await contact('Message 5', '10.0.0.4')
verifier(r.statut === 429 && /plusieurs/.test(r.corps.erreur), 'Limitation : le 4e envoi en 10 minutes est refusé')

r = await envoyer({ formulaire: 'liste_attente', donnees: { nom: unique, prenom: 'Marie', categorie: 'F2', adresse: '1 rue du Stade, 07300 Mauves', telephone: '0600000000', societe: 'Tain', email: 'marie@test.fr' } }, '10.0.0.5')
const { data: attente } = await svc.from('twelve_hours_waitlist').select('*').eq('nom', unique)
verifier(r.statut === 200 && attente?.length === 1 && attente[0].club === 'Tain' && attente[0].adresse?.includes('Mauves'), 'Liste d\'attente : inscription enregistrée')

r = await envoyer({ formulaire: 'liste_attente', donnees: { nom: 'A', prenom: 'B' } }, '10.0.0.6')
verifier(r.statut === 400, 'Liste d\'attente sans e-mail ni téléphone : refusée')

const { data: traces } = await svc.from('rate_limits').select('ip_hash').limit(1)
verifier(traces?.length === 1 && !traces[0].ip_hash.includes('10.0.0'), 'Les adresses IP ne sont jamais enregistrées en clair')

// Réponse dans l'application : un visiteur retrouve la réponse grâce au jeton de son téléphone.
const jeton = 'a'.repeat(32) + Date.now()
await svc.from('rate_limits').delete().gte('id', 0)
r = await envoyer({ formulaire: 'contact', jeton, donnees: { nom: unique, prenom: 'Paul', contact: '0600000000', message: 'Avec réponse' } }, '10.0.0.7')
const { data: avecJeton } = await svc.from('contact_messages').select('id, jeton_hash').eq('nom', unique).eq('prenom', 'Paul').single()
verifier(r.statut === 200 && avecJeton?.jeton_hash && !avecJeton.jeton_hash.includes(jeton), "Message avec jeton : seule l'empreinte du jeton est gardée")
await svc.from('reponses_messages').insert({ message_id: avecJeton.id, texte: 'Voici la réponse du club.' })
r = await envoyer({ action: 'mes_messages', jeton }, '10.0.0.8')
verifier(r.statut === 200 && r.corps.messages?.length === 1 && r.corps.messages[0].reponses_messages?.[0]?.texte === 'Voici la réponse du club.',
  'Le visiteur voit la réponse du club dans « Mes messages »')
r = await envoyer({ action: 'mes_messages', jeton: 'b'.repeat(40) }, '10.0.0.8')
verifier(r.statut === 200 && r.corps.messages?.length === 0, 'Un autre téléphone ne voit pas ces messages')
r = await envoyer({ action: 'mes_messages' }, '10.0.0.8')
verifier(r.statut === 200 && r.corps.messages?.length === 0, 'Sans jeton ni compte : aucun message')

// Nettoyage
await svc.from('contact_messages').delete().eq('nom', unique)
await svc.from('twelve_hours_waitlist').delete().eq('nom', unique)
await svc.from('rate_limits').delete().gte('id', 0)

console.log(echecs === 0 ? '\nTous les tests des formulaires sont réussis.' : `\n${echecs} test(s) en échec.`)
process.exit(echecs === 0 ? 0 : 1)
