// Inscriptions : types de données, appels à la base, et préparation des exports.
import { appelerFonction, erreurEnregistrement, supabase } from './supabase'
import { peutJouer, type Evenement, type TypeEvenement } from './evenements'
import { LIBELLE_CATEGORIE, type Categorie, type Role } from './types'

// Un joueur d'une inscription (table registration_players).
export type Joueur = {
  id: string
  registration_id: string
  profile_id: string | null
  nom: string
  prenom: string | null
  n_licence: string | null
  categorie: Categorie | null
  ordre: number
  capitaine: boolean
  veteran: boolean
  club: string | null   // joueur d'un autre club
}

// Une inscription avec ses joueurs (et parfois son événement).
export type Inscription = {
  id: string
  event_id: string
  cree_par: string | null
  joue: boolean
  nb_repas: number
  created_at: string
  type_code: string | null // formule choisie (fédéraux), ex. 'fed_simple_f4'
  // Concours officiels : demande à confirmer par l'admin, et contact du capitaine.
  statut: 'attente' | 'confirmee'
  telephone: string | null
  email: string | null
  registration_players: Joueur[]
  events?: Evenement
}

// Un membre tel que renvoyé par la fonction liste_membres() (jamais d'e-mail ni de téléphone).
export type MembreClub = {
  id: string
  nom: string
  prenom: string
  categorie: Categorie | null
  n_licence: string | null
  role: Role
  veteran: boolean
}

// Un joueur en cours de saisie dans le formulaire.
export type JoueurSaisi = {
  profile_id: string | null // rempli pour un membre du club
  nom: string
  prenom: string
  n_licence: string
  categorie: Categorie | ''
  veteran: boolean    // membre du club : vient de sa fiche ; autre club : case à cocher
  club: string        // joueur d'un autre club : son club
  capitaine: boolean
}

export const COLONNES_INSCRIPTION = '*, registration_players(*)'

// Joueurs triés dans l'ordre de saisie.
export function joueursTries(i: Inscription): Joueur[] {
  return [...i.registration_players].sort((a, b) => a.ordre - b.ordre)
}

export function nomComplet(j: { prenom: string | null; nom: string }): string {
  return [j.prenom, j.nom].filter(Boolean).join(' ')
}

// Charge la liste des membres du club (pour choisir un coéquipier).
export async function chargerMembres(): Promise<MembreClub[]> {
  const { data } = await supabase.rpc('liste_membres')
  return (data ?? []) as MembreClub[]
}

// Transforme les joueurs saisis en données attendues par la base.
function versBase(joueurs: JoueurSaisi[]) {
  // La division et la qualité de vétéran d'un membre du club viennent de sa fiche (la base les relit).
  return joueurs.map((j) => (j.profile_id
    ? { profile_id: j.profile_id, capitaine: j.capitaine }
    : { nom: j.nom.trim(), prenom: j.prenom.trim(), n_licence: j.n_licence.trim(), categorie: j.categorie || null,
        veteran: j.veteran, capitaine: j.capitaine, club: j.club.trim() }))
}

// Message d'erreur lisible à partir d'une erreur de la base.
function message(error: { message: string; code?: string }): string {
  if (error.code === '23505') return 'Un des joueurs est déjà inscrit à ce concours.'
  if (error.code === 'P0001') return error.message // messages en français écrits dans la base
  return erreurEnregistrement(error, 'L\'inscription n\'a pas pu être enregistrée')
}

// Enregistre une nouvelle inscription, ou modifie une inscription existante (si id fourni).
export async function enregistrerInscription(params: {
  id?: string; eventId: string; joueurs: JoueurSaisi[]; joue: boolean; nbRepas: number; formule?: string | null
}): Promise<void> {
  const args = {
    p_joueurs: versBase(params.joueurs), p_joue: params.joue, p_nb_repas: params.nbRepas, p_formule: params.formule ?? null,
  }
  const { error } = params.id
    ? await supabase.rpc('modifier_inscription', { p_id: params.id, ...args })
    : await supabase.rpc('inscrire', { p_event: params.eventId, ...args })
  if (error) throw new Error(message(error))
}

export async function annulerInscription(id: string): Promise<void> {
  const { error } = await supabase.rpc('annuler_inscription', { p_id: id })
  if (error) throw new Error(message(error))
}

// Vérification immédiate dans le formulaire (la base revérifie tout).
export function verifierEquipe(joueurs: JoueurSaisi[], type: TypeEvenement): string | null {
  const min = type.joueurs_min ?? 1
  const max = type.joueurs_max ?? 1
  if (joueurs.length < min || joueurs.length > max) {
    return min === max
      ? `Il faut ${min} joueur${min > 1 ? 's' : ''} pour ce concours.`
      : `Il faut ${min} ou ${max} joueurs pour ce concours. Vous en avez indiqué ${joueurs.length}.`
  }
  for (const j of joueurs) {
    if (!j.profile_id && (!j.nom.trim() || !j.prenom.trim() || !j.n_licence.trim() || !j.club.trim())) {
      return 'Pour un joueur d\'un autre club, indiquez son nom, son prénom, son n° de licence et son club.'
    }
    if ((type.demande_categorie || type.categories_autorisees.length > 0) && !j.categorie) {
      return `Indiquez la division de ${nomComplet(j)}.`
    }
    if (!peutJouer(type, j)) {
      return type.veterans_seulement && !j.veteran
        ? `${nomComplet(j)} n'est pas vétéran : ce concours est réservé aux vétérans.`
        : `${nomComplet(j)} (${j.categorie}) ne peut pas jouer dans ce concours : réservé aux ${type.categories_autorisees.join(', ')}.`
    }
  }
  if (type.categorie_requise && !joueurs.some((j) => j.categorie === type.categorie_requise)) {
    return `Il faut au moins un joueur ${type.categorie_requise} dans l'équipe.`
  }
  if (joueurs.length > 1 && joueurs.filter((j) => j.capitaine).length !== 1) return "Cochez le capitaine de l'équipe."
  return null
}

// ---------- Concours officiels ----------
// Admin : confirme ou refuse une demande (la personne est prévenue par notification).
export async function deciderDemande(id: string, decision: 'confirmer' | 'refuser'): Promise<void> {
  await appelerFonction('notifications', { action: 'decision_officiel', id, decision })
}

// Mémoire du téléphone : demande déjà envoyée par ce visiteur pour ce concours.
export const CLE_DEMANDE = (eventId: string) => `lbdsj-demande:${eventId}`

// Texte « 4 ou 5 joueurs »
export function texteNbJoueurs(type: TypeEvenement): string {
  const { joueurs_min: min, joueurs_max: max } = type
  if (!min) return ''
  return min === max ? `${min} joueur${min > 1 ? 's' : ''}` : `${min} ou ${max} joueurs`
}

// =====================================================================
// EXPORTS (CSV / Excel / impression)
// =====================================================================
export type Feuille = { nom: string; titres: string[]; lignes: (string | number)[][] }

const cat = (c: Categorie | null) => (c ? LIBELLE_CATEGORIE[c] : '')

// Prépare les feuilles d'export d'un événement.
//  - épreuves par équipes : une feuille « Inscrits », une ligne par joueur, colonne « Équipe » ;
//  - concours sociétaires : feuilles « Joueurs » et « Repas » (avec le total des repas) ;
//  - fédéraux avec catégories (formules) : une feuille « Inscrits » par catégorie (ex. « Simple F3 »).
export function feuillesExport(type: TypeEvenement, inscriptions: Inscription[], formules: TypeEvenement[] = [], officiel = false): Feuille[] {
  if (officiel) {
    // Concours officiel : une ligne par équipe (capitaine), avec son contact et son statut.
    const lignes = [...inscriptions].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((i, n) => {
      const j = joueursTries(i)[0]
      return [n + 1, i.statut === 'attente' ? 'À confirmer' : 'Confirmée', j?.nom ?? '', j?.prenom ?? '',
        j?.profile_id ? 'LBDSJ' : j?.club ?? '', cat(j?.categorie ?? null), j?.n_licence ?? '', i.telephone ?? '', i.email ?? '', i.nb_repas]
    })
    const total = inscriptions.reduce((s, i) => s + i.nb_repas, 0)
    return [{
      nom: 'Inscrits',
      titres: ['N°', 'Statut', 'Nom (capitaine)', 'Prénom', 'Club', 'Division', 'N° de licence', 'Téléphone', 'E-mail', 'Repas'],
      lignes: total > 0 ? [...lignes, ['', '', 'TOTAL REPAS', '', '', '', '', '', '', total]] : lignes,
    }]
  }
  if (formules.length > 0) {
    return formules.map((f) => ({
      ...feuillesExport(f, inscriptions.filter((i) => i.type_code === f.code))[0],
      nom: f.libelle.replace(/[\/?*[\]:]/g, '-'),
    }))
  }
  const triees = [...inscriptions].sort((a, b) => a.created_at.localeCompare(b.created_at))

  if (type.format === 'societaire') {
    const joueurs = triees.filter((i) => i.joue).map((i) => {
      const j = joueursTries(i)[0]
      return [j?.nom ?? '', j?.prenom ?? '', j?.n_licence ?? '', cat(j?.categorie ?? null), i.nb_repas]
    })
    const avecRepas = triees.filter((i) => i.nb_repas > 0)
    const repas = avecRepas.map((i) => {
      const j = joueursTries(i)[0]
      return [j?.nom ?? '', j?.prenom ?? '', i.nb_repas]
    })
    const total = avecRepas.reduce((s, i) => s + i.nb_repas, 0)
    return [
      { nom: 'Joueurs', titres: ['Nom', 'Prénom', 'N° de licence', 'Catégorie', 'Repas'], lignes: joueurs },
      { nom: 'Repas', titres: ['Nom', 'Prénom', 'Nombre de repas'], lignes: [...repas, ['TOTAL', '', total]] },
    ]
  }

  const lignes: (string | number)[][] = []
  triees.forEach((i, n) => {
    joueursTries(i).forEach((j, k) => {
      // Repas du midi : sur la ligne du premier joueur de l'équipe.
      lignes.push([n + 1, j.nom, j.prenom ?? '', j.n_licence ?? '', cat(j.categorie), j.veteran ? 'Oui' : '',
        j.capitaine ? 'Oui' : '', j.profile_id ? 'LBDSJ' : j.club || 'Autre club', k === 0 && i.nb_repas ? i.nb_repas : ''])
    })
  })
  return [{
    nom: 'Inscrits',
    titres: ['Équipe', 'Nom', 'Prénom', 'N° de licence', 'Division', 'Vétéran', 'Capitaine', 'Club', 'Repas du midi (équipe)'],
    lignes,
  }]
}

// Nom de fichier simple : "2027-03-14 Secteur quadrette"
export function nomFichier(e: Evenement, suffixe = ''): string {
  const titre = e.titre.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w -]/g, '').trim()
  return `${e.date_debut} ${titre}${suffixe ? ' - ' + suffixe : ''}`
}

// Texte CSV compatible Excel français : séparateur « ; » et accents (BOM UTF-8).
export function versCsv(f: Feuille): string {
  const echapper = (v: string | number) => {
    const t = String(v)
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  return '﻿' + [f.titres, ...f.lignes].map((l) => l.map(echapper).join(';')).join('\r\n')
}

function telecharger(blob: Blob, nom: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nom
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function telechargerCsv(f: Feuille, nom: string) {
  telecharger(new Blob([versCsv(f)], { type: 'text/csv;charset=utf-8' }), `${nom}.csv`)
}

// Fichier Excel (.xlsx) avec un onglet par feuille. La bibliothèque n'est chargée qu'au besoin.
export async function telechargerExcel(feuilles: Feuille[], nom: string) {
  const { default: writeExcelFile } = await import('write-excel-file/browser')
  const blob = await writeExcelFile(feuilles.map((f) => ({
    sheet: f.nom,
    data: [
      f.titres.map((t) => ({ value: t, fontWeight: 'bold' as const })),
      ...f.lignes.map((l) => l.map((v) => ({ value: v }))),
    ],
  }))).toBlob()
  telecharger(blob, `${nom}.xlsx`)
}
