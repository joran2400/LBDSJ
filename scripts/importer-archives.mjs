// =====================================================================
// Import des archives de l'ancien blog dans l'application (à faire une fois).
//
// Le dossier « import-archives » (préparé à partir de l'export eklablog, jamais
// mis dans le dépôt) contient articles.json et les photos / PDF déjà réduits.
//
// Utilisation, depuis le dossier du projet :
//   node scripts/importer-archives.mjs <e-mail admin> "<mot de passe admin>" [adresse Supabase] [clé publique]
// Sans adresse ni clé, celles du fichier .env.local sont utilisées.
//
// On se connecte avec le compte administrateur : aucune clé secrète n'est nécessaire.
// On peut relancer sans risque : ce qui est déjà importé n'est pas doublé.
// =====================================================================
import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

const [email, motDePasse, urlArg, cleArg] = process.argv.slice(2)
const dossier = path.resolve('import-archives')

function lireEnvLocal() {
  try {
    const t = fs.readFileSync('.env.local', 'utf8')
    const v = (n) => t.match(new RegExp(`^${n}=(.*)$`, 'm'))?.[1]?.trim()
    return { url: v('VITE_SUPABASE_URL'), cle: v('VITE_SUPABASE_ANON_KEY') }
  } catch { return {} }
}
const env = lireEnvLocal()
const url = urlArg ?? process.env.SUPABASE_URL ?? env.url
const cle = cleArg ?? process.env.SUPABASE_KEY ?? env.cle

if (!email || !motDePasse) {
  console.error('Utilisation : node scripts/importer-archives.mjs <e-mail admin> "<mot de passe>" [adresse Supabase] [clé publique]')
  process.exit(1)
}
if (!url || !cle) { console.error('Adresse ou clé Supabase manquante.'); process.exit(1) }
if (!fs.existsSync(path.join(dossier, 'articles.json'))) {
  console.error(`Dossier introuvable : ${dossier}\\articles.json`)
  process.exit(1)
}

const supabase = createClient(url, cle, { auth: { persistSession: false } })
const { error: errConnexion } = await supabase.auth.signInWithPassword({ email, password: motDePasse })
if (errConnexion) { console.error('Connexion impossible :', errConnexion.message); process.exit(1) }
const { data: estAdmin } = await supabase.rpc('est_admin')
if (!estAdmin) { console.error("Ce compte n'est pas administrateur."); process.exit(1) }
console.log(`Connecté à ${url}`)

const articles = JSON.parse(fs.readFileSync(path.join(dossier, 'articles.json'), 'utf8'))

// 1) Les fichiers (photos + vignettes + PDF)
const fichiers = new Set()
for (const a of articles) {
  for (const p of a.photos) { fichiers.add(p); fichiers.add(p.replace(/\.jpg$/, '-mini.jpg')) }
  for (const d of a.documents) fichiers.add(d.chemin)
}
const liste = [...fichiers]
let envoyes = 0, deja = 0
const echecs = []
let suivant = 0
await Promise.all(Array.from({ length: 6 }, async () => {
  while (suivant < liste.length) {
    const chemin = liste[suivant++]
    const local = path.join(dossier, 'fichiers', chemin)
    if (!fs.existsSync(local)) { echecs.push(chemin + ' (absent)'); continue }
    const type = chemin.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'
    let fini = false
    for (let essai = 0; essai < 3 && !fini; essai++) {
      const { error } = await supabase.storage.from('archives')
        .upload(chemin, fs.readFileSync(local), { contentType: type, cacheControl: '31536000' })
      if (!error) { envoyes++; fini = true }
      else if (/exists|duplicate/i.test(error.message)) { deja++; fini = true }
      else if (essai === 2) echecs.push(`${chemin} (${error.message})`)
    }
    const total = envoyes + deja
    if (total % 100 === 0) console.log(`Fichiers : ${total} / ${liste.length}`)
  }
}))
console.log(`Fichiers : ${envoyes} envoyés, ${deja} déjà présents, ${echecs.length} échecs.`)

// 2) Les articles
const lignes = articles.map((a) => ({
  titre: a.titre, categorie: a.categorie, publie_le: a.publie_le, texte: a.texte,
  photos: a.photos, documents: a.documents, videos: a.videos, ancien_lien: a.ancien_lien,
}))
let inseres = 0
for (let i = 0; i < lignes.length; i += 100) {
  const { data, error } = await supabase.from('archives')
    .upsert(lignes.slice(i, i + 100), { onConflict: 'ancien_lien', ignoreDuplicates: true })
    .select('id')
  if (error) { console.error('Erreur sur les articles :', error.message); process.exit(1) }
  inseres += data.length
}
console.log(`Articles : ${inseres} ajoutés (${lignes.length - inseres} étaient déjà là).`)
if (echecs.length) console.log('Fichiers en échec (relancez la commande) :\n' + echecs.join('\n'))
await supabase.auth.signOut()
