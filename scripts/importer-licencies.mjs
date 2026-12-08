// =====================================================================
// Import en masse des licenciés depuis un fichier CSV (colonnes : nom ; prenom ; email ;
// telephone ; role ; n_licence ; categorie ; mot_de_passe), comme la page Admin → Importer.
//
// Utilisation :
//   node scripts/importer-licencies.mjs <e-mail admin> "<mot de passe admin>" "<fichier.csv>"
//        [--ma-licence=123456 --ma-categorie=M4] [--url=https://xxx.supabase.co --cle=sb_publishable_…]
//
// On se connecte avec le compte administrateur : aucune clé secrète n'est nécessaire.
// On peut relancer sans risque : un membre déjà présent (même n° de licence ou même e-mail)
// est ignoré. --ma-licence / --ma-categorie complètent la fiche de l'administrateur.
// =====================================================================
import fs from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const args = process.argv.slice(2)
const options = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')))
const [email, motDePasse, fichier] = args.filter((a) => !a.startsWith('--'))
if (!email || !motDePasse || !fichier) {
  console.error('Utilisation : node scripts/importer-licencies.mjs <e-mail admin> "<mot de passe>" "<fichier.csv>"')
  process.exit(1)
}

// Par défaut : le site en ligne.
const url = options.url ?? 'https://ketnvrsflepdfddximws.supabase.co'
const cle = options.cle ?? 'sb_publishable_HZp3AvvIXfSx8GO7285Kyg_6VHTiqIz'

// Lecture du CSV (séparateur « ; », éventuel BOM au début).
const lignes = fs.readFileSync(fichier, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
const titres = lignes[0].split(';').map((t) => t.trim().toLowerCase())
const membres = lignes.slice(1).map((l) => {
  const v = l.split(';')
  const m = Object.fromEntries(titres.map((t, i) => [t, (v[i] ?? '').trim()]))
  return {
    nom: m.nom, prenom: m.prenom, email: m.email || null, telephone: m.telephone || null,
    role: m.role === 'licencie' ? 'licencie' : 'societaire',
    n_licence: m.n_licence || null, categorie: m.categorie || null,
    peut_se_connecter: !!m.email, mot_de_passe: m.email ? m.mot_de_passe : '',
  }
})

const supabase = createClient(url, cle, { auth: { persistSession: false } })
const { data: connexion, error: errConnexion } = await supabase.auth.signInWithPassword({ email, password: motDePasse })
if (errConnexion) { console.error('Connexion impossible :', errConnexion.message); process.exit(1) }
const { data: estAdmin } = await supabase.rpc('est_admin')
if (!estAdmin) { console.error("Ce compte n'est pas administrateur."); process.exit(1) }

async function fonction(corps) {
  const { data, error } = await supabase.functions.invoke('admin-comptes', { body: corps })
  if (error) {
    let message = error.message
    try { message = (await error.context.json()).erreur ?? message } catch { /* illisible */ }
    throw new Error(message)
  }
  return data
}

// Membres déjà présents : ignorés.
const { data: existants } = await supabase.from('profiles').select('id, auth_user_id, nom, prenom, email, telephone, role, n_licence, categorie, peut_se_connecter')
const licences = new Set((existants ?? []).map((p) => p.n_licence).filter(Boolean))
const emails = new Set((existants ?? []).map((p) => p.email?.toLowerCase()).filter(Boolean))
const nouveaux = membres.filter((m) => {
  const deja = (m.n_licence && licences.has(m.n_licence)) || (m.email && emails.has(m.email.toLowerCase()))
  if (deja) console.log(`déjà présent : ${m.prenom} ${m.nom}`)
  return !deja
})

let echecs = 0
if (nouveaux.length) {
  const { resultats } = await fonction({ action: 'importer', membres: nouveaux })
  for (const r of resultats) {
    console.log(`${r.ok ? 'OK    ' : 'ÉCHEC '} ${r.ok ? r.message : `${nouveaux[r.ligne - 1].prenom} ${nouveaux[r.ligne - 1].nom} : ${r.message}`}`)
    if (!r.ok) echecs++
  }
}

// Fiche de l'administrateur : licence et catégorie.
if (options['ma-licence'] || options['ma-categorie']) {
  const moi = (existants ?? []).find((p) => p.auth_user_id === connexion.user.id)
  if (moi) {
    await fonction({
      action: 'modifier',
      membre: { ...moi, n_licence: options['ma-licence'] ?? moi.n_licence, categorie: options['ma-categorie'] ?? moi.categorie, mot_de_passe: '' },
    })
    console.log(`OK     fiche administrateur complétée (licence ${options['ma-licence']}, ${options['ma-categorie']})`)
  }
}

console.log(echecs ? `\n${echecs} échec(s).` : `\nImport terminé : ${nouveaux.length} membre(s) créé(s).`)
process.exit(echecs ? 1 : 0)
