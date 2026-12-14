// Règles et outils pour les fiches membres (création, import CSV).
// Les mêmes règles sont vérifiées côté serveur : ceci sert seulement
// à afficher tout de suite un message clair à l'administrateur.
import { CATEGORIES, type Categorie, type Role } from './types'

export type MembreSaisi = {
  nom: string
  prenom: string
  email: string
  telephone: string
  role: Role
  n_licence: string
  categorie: Categorie | ''
  veteran: boolean
  peut_se_connecter: boolean
  mot_de_passe: string
}

// Renvoie un message d'erreur, ou null si tout est correct.
export function verifierMembre(m: MembreSaisi, creation: boolean): string | null {
  if (!m.nom.trim() || !m.prenom.trim()) return 'Le nom et le prénom sont obligatoires.'
  if (m.role === 'licencie' && (!m.n_licence.trim() || !m.categorie)) {
    return 'Pour un licencié, le n° de licence et la catégorie sont obligatoires.'
  }
  if (m.peut_se_connecter) {
    if (!m.email.trim()) return "L'adresse e-mail est obligatoire pour se connecter."
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email.trim())) return "L'adresse e-mail n'est pas valide."
    if (creation && m.mot_de_passe.length < 8) {
      return 'Le mot de passe provisoire doit faire au moins 8 caractères.'
    }
  } else if (m.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email.trim())) {
    return "L'adresse e-mail n'est pas valide."
  }
  return null
}

// Mot de passe provisoire facile à dicter : "Boule" + 4 chiffres + 1 lettre, ex. "Boule4821k".
export function genererMotDePasse(): string {
  const n = new Uint32Array(2)
  crypto.getRandomValues(n)
  const chiffres = String(n[0] % 10000).padStart(4, '0')
  const lettre = 'abcdefghjkmnpqrstuvwxyz'[n[1] % 23]
  return `Boule${chiffres}${lettre}`
}

// Retire les accents et met en minuscules : "Licencié" => "licencie".
function simplifier(t: string): string {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()
}

export function lireRole(t: string): Role {
  return simplifier(t).startsWith('licenc') ? 'licencie' : 'societaire'
}

// Division : « M3 », « m4 », « M4 vétéran »… (la mention vétéran est lue à part).
export function lireCategorie(t: string): Categorie | '' {
  const s = simplifier(t)
  const c = CATEGORIES.find((x) => new RegExp(`(^|[^a-z0-9])${x.toLowerCase()}($|[^a-z0-9])`).test(s))
  return c ?? ''
}

// Vétéran : colonne « veteran » (oui, x, 1…) ou mention « vétéran » dans la catégorie.
export function lireVeteran(colonne: string, categorie: string): boolean {
  const v = simplifier(colonne)
  return ['oui', 'o', 'x', '1', 'vrai', 'yes'].includes(v) || v.startsWith('vet') || simplifier(categorie).includes('vet')
}

// Découpe un texte CSV (séparateur ";" ou ",", guillemets acceptés).
export function decouperCsv(texte: string): string[][] {
  const lignes = texte.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '')
  if (lignes.length === 0) return []
  const sep = (lignes[0].match(/;/g)?.length ?? 0) >= (lignes[0].match(/,/g)?.length ?? 0) ? ';' : ','
  return lignes.map((ligne) => {
    const cellules: string[] = []
    let courant = ''
    let entreGuillemets = false
    for (let i = 0; i < ligne.length; i++) {
      const c = ligne[i]
      if (c === '"') {
        if (entreGuillemets && ligne[i + 1] === '"') { courant += '"'; i++ }
        else entreGuillemets = !entreGuillemets
      } else if (c === sep && !entreGuillemets) {
        cellules.push(courant.trim()); courant = ''
      } else courant += c
    }
    cellules.push(courant.trim())
    return cellules
  })
}

// Colonnes attendues dans le fichier d'import (la première ligne du fichier).
export const COLONNES_IMPORT = ['nom', 'prenom', 'email', 'telephone', 'role', 'n_licence', 'categorie', 'veteran', 'mot_de_passe']

// Transforme le texte CSV en liste de membres. Le mot de passe est généré s'il manque.
export function lireImportCsv(texte: string): { membres: MembreSaisi[]; erreur: string | null } {
  const lignes = decouperCsv(texte)
  if (lignes.length < 2) return { membres: [], erreur: 'Le fichier est vide ou ne contient que la ligne des titres.' }
  const titres = lignes[0].map(simplifier)
  const col = (nom: string) => titres.indexOf(nom)
  if (col('nom') < 0 || col('prenom') < 0) {
    return { membres: [], erreur: 'La première ligne doit contenir au moins les colonnes « nom » et « prenom ».' }
  }
  const val = (l: string[], nom: string) => (col(nom) >= 0 ? (l[col(nom)] ?? '').trim() : '')
  const membres = lignes.slice(1).map((l): MembreSaisi => {
    const email = val(l, 'email')
    return {
      nom: val(l, 'nom'),
      prenom: val(l, 'prenom'),
      email,
      telephone: val(l, 'telephone'),
      role: lireRole(val(l, 'role')),
      n_licence: val(l, 'n_licence'),
      categorie: lireCategorie(val(l, 'categorie')),
      veteran: lireRole(val(l, 'role')) === 'licencie' && lireVeteran(val(l, 'veteran'), val(l, 'categorie')),
      peut_se_connecter: email !== '',
      mot_de_passe: email ? val(l, 'mot_de_passe') || genererMotDePasse() : '',
    }
  })
  return { membres, erreur: null }
}
