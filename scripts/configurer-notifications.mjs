// =====================================================================
// Configuration des notifications (à faire UNE SEULE FOIS, après `npx supabase link`).
//
//   node scripts/configurer-notifications.mjs
//
// Crée la paire de clés « VAPID » (qui identifie le club auprès des services de
// notification de Google, Apple, Mozilla) et l'enregistre directement dans les
// secrets du projet Supabase. Les clés ne sont ni affichées ni écrites dans un fichier.
//
// Attention : relancer ce script change les clés, et les téléphones déjà abonnés
// devront réactiver les notifications. Ne le relancez que si c'est nécessaire.
// =====================================================================
import { createECDH } from 'node:crypto'
import { spawnSync } from 'node:child_process'

const base64url = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

const ecdh = createECDH('prime256v1')
ecdh.generateKeys()
const publique = base64url(ecdh.getPublicKey())     // 65 octets, format « non compressé »
const brute = ecdh.getPrivateKey()
const privee = base64url(Buffer.concat([Buffer.alloc(32 - brute.length), brute]))  // toujours 32 octets

const r = spawnSync('npx', ['supabase', 'secrets', 'set', '--yes',
  `VAPID_PUBLIC_KEY=${publique}`, `VAPID_PRIVATE_KEY=${privee}`, 'VAPID_SUJET=mailto:monneronnicolas@orange.fr'],
{ stdio: ['inherit', 'pipe', 'pipe'], shell: process.platform === 'win32', encoding: 'utf8' })

if (r.status !== 0) {
  console.error("Les clés n'ont pas pu être enregistrées dans Supabase :")
  console.error((r.stderr || r.stdout || '').replaceAll(privee, '***'))
  process.exit(1)
}
console.log('Notifications configurées : les clés sont enregistrées dans les secrets Supabase.')
