// Événements : types de données, rubriques et petits calculs (dates, mois).
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useActualisation } from './direct'
import { aujourdhui } from './dates'
import type { Categorie } from './types'

export type Rubrique = 'secteurs' | 'federaux' | 'club' | 'championnats_france' | 'concours_officiels' | 'concours_societaires'
export type FormatInscription = 'equipe' | 'societaire' | 'aucune'

// Une ligne de la table de configuration "event_types".
export type TypeEvenement = {
  code: string
  rubrique: Rubrique
  libelle: string
  reserve_licencies: boolean
  format: FormatInscription
  joueurs_min: number | null
  joueurs_max: number | null
  demande_categorie: boolean
  ordre: number
  // Fédéraux : formules proposées à l'inscription (codes d'autres types, ex. Simple F3 / Simple F4).
  formules: string[]
  // Proposé à l'admin dans « Nouvel événement » (faux pour les formules).
  choix_admin: boolean
  // Divisions qui peuvent jouer (vide = pas de règle), division obligatoire dans l'équipe, vétérans seulement.
  categories_autorisees: Categorie[]
  categorie_requise: Categorie | null
  veterans_seulement: boolean
}

export type Evenement = {
  id: string
  type_code: string
  rubrique: Rubrique
  titre: string
  date_debut: string        // "AAAA-MM-JJ"
  date_fin: string | null
  heure: string | null      // "HH:MM:SS"
  lieu: string | null
  description: string | null
  inscriptions_ouvertes: boolean
  date_limite: string | null
  repas_midi: boolean               // secteurs : nombre de repas du midi demandé à l'inscription
  // Événement Club : qui le voit, et réponse présent / absent demandée ?
  visibilite: Visibilite
  presence_demandee: boolean
  // … et, pour les présents : « Avec conjoint ? », nombre d'accompagnants
  presence_conjoint: boolean
  presence_accompagnants: boolean
  // Programme et tirage (fichiers privés du stockage « concours »)
  programme_chemin: string | null
  programme_type: string | null
  tirage_chemin: string | null
  tirage_type: string | null
  // Concours officiels : qui s'inscrit dans l'application, formation, complet, menu et affiche
  inscription_officiel: InscriptionOfficiel
  formation: Formation | null
  complet: boolean
  menu_chemin: string | null
  menu_type: string | null
  affiche_chemin: string | null
  affiche_type: string | null
  // Concours officiels : nombre de places (équipes), affichage « x/x équipes inscrites » pour tous
  places_max: number | null
  afficher_equipes: boolean
  inscriptions_possibles?: boolean // calculé par la base
  equipes_validees?: number | null // calculé par la base : équipes confirmées (si l'admin l'affiche)
  plein?: boolean                  // calculé par la base : toutes les places sont prises
}

// « 9/32 équipes inscrites » (concours officiels, si l'admin a choisi de l'afficher).
export function texteEquipes(e: Pick<Evenement, 'equipes_validees' | 'places_max'>): string | null {
  if (e.equipes_validees == null) return null
  const n = e.equipes_validees
  return e.places_max ? `${n}/${e.places_max} équipes inscrites` : `${n} équipe${n > 1 ? 's' : ''} inscrite${n > 1 ? 's' : ''}`
}

// Concours dont le lieu est Mauves : le boulodrome est fermé ces jours-là (sauf événements Club).
export function aMauves(e: Pick<Evenement, 'rubrique' | 'lieu'>): boolean {
  return e.rubrique !== 'club' && !!e.lieu && /mauves/i.test(e.lieu)
}

export type InscriptionOfficiel = 'aucune' | 'licencies' | 'tous'
export type Formation = 'simple' | 'double' | 'quadrette'
export const FORMATIONS: { code: Formation; libelle: string }[] = [
  { code: 'simple', libelle: 'Simple' },
  { code: 'double', libelle: 'Double' },
  { code: 'quadrette', libelle: 'Quadrette' },
]
export const INSCRIPTIONS_OFFICIEL: { code: InscriptionOfficiel; libelle: string; aide: string }[] = [
  { code: 'aucune', libelle: "Pas d'inscription dans l'application", aide: '' },
  { code: 'licencies', libelle: 'Les licenciés du club', aide: 'Les sociétaires ne peuvent pas s’inscrire.' },
  { code: 'tous', libelle: 'Tout le monde (licenciés et joueurs extérieurs)', aide: 'Les visiteurs remplissent un formulaire (capitaine seulement). Les sociétaires ne peuvent pas s’inscrire.' },
]
// Divisions acceptées aux concours officiels.
export const DIVISIONS_OFFICIEL = ['M3', 'M4', 'F3', 'F4'] as const

// Concours officiel avec inscription dans l'application ?
export function inscriptionOfficielle(e: Pick<Evenement, 'rubrique' | 'inscription_officiel'>): boolean {
  return e.rubrique === 'concours_officiels' && !!e.inscription_officiel && e.inscription_officiel !== 'aucune'
}

// L'événement a-t-il des inscriptions dans l'application ?
export function avecInscription(e: Pick<Evenement, 'rubrique' | 'inscription_officiel'>, type: TypeEvenement | undefined): boolean {
  return inscriptionOfficielle(e) || (!!type && type.format !== 'aucune')
}

export type Visibilite = 'tous' | 'membres' | 'licencies' | 'societaires' | 'choix'
export const VISIBILITES: { code: Visibilite; libelle: string }[] = [
  { code: 'tous', libelle: 'Tout le monde (visiteurs compris)' },
  { code: 'membres', libelle: 'Licenciés et sociétaires' },
  { code: 'licencies', libelle: 'Licenciés' },
  { code: 'societaires', libelle: 'Sociétaires' },
  { code: 'choix', libelle: 'Personnes choisies' },
]

// Rubriques qui ont un programme et un tirage.
export const RUBRIQUES_PROGRAMME: Rubrique[] = ['secteurs', 'federaux', 'championnats_france']
// Documents d'un concours : programme et tirage ; concours officiels : tirage, menu du repas et affiche.
export type PieceConcours = 'programme' | 'tirage' | 'menu' | 'affiche'
export function piecesDe(e: Pick<Evenement, 'rubrique' | 'repas_midi'>): PieceConcours[] {
  if (e.rubrique === 'concours_officiels') return e.repas_midi ? ['tirage', 'menu', 'affiche'] : ['tirage', 'affiche']
  return RUBRIQUES_PROGRAMME.includes(e.rubrique) ? ['programme', 'tirage'] : []
}

// Adresse « Ajouter à mon agenda » : Google Agenda sur Android, fichier .ics ailleurs
// (sur iPhone, le fichier .ics ouvre directement « Ajouter au calendrier »).
export function lienAgenda(e: Pick<Evenement, 'titre' | 'date_debut' | 'date_fin' | 'heure' | 'lieu' | 'id'>, google: boolean): string {
  const lien = `${window.location.origin}/evenement/${e.id}`
  if (google) {
    const d = (j: string) => j.replace(/-/g, '')
    let dates: string
    if (e.heure) {
      const h = e.heure.slice(0, 5).replace(':', '') + '00'
      const fin = e.date_fin && e.date_fin !== e.date_debut ? `${d(e.date_fin)}T200000`
        : `${d(e.date_debut)}T${String(Math.min(23, Number(e.heure.slice(0, 2)) + 4)).padStart(2, '0')}${e.heure.slice(3, 5)}00`
      dates = `${d(e.date_debut)}T${h}/${fin}`
    } else {
      const lendemain = new Date(`${e.date_fin ?? e.date_debut}T12:00:00Z`)
      lendemain.setUTCDate(lendemain.getUTCDate() + 1)
      dates = `${d(e.date_debut)}/${d(lendemain.toISOString().slice(0, 10))}`
    }
    const p = new URLSearchParams({ action: 'TEMPLATE', text: e.titre, dates, ctz: 'Europe/Paris', details: `La Boule du St Joseph — ${lien}` })
    if (e.lieu) p.set('location', e.lieu)
    return `https://calendar.google.com/calendar/render?${p}`
  }
  const p = new URLSearchParams({ titre: e.titre, debut: e.date_debut, lien })
  if (e.date_fin) p.set('fin', e.date_fin)
  if (e.heure) p.set('heure', e.heure.slice(0, 5))
  if (e.lieu) p.set('lieu', e.lieu)
  return `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/agenda?${p}`
}

// Les 6 onglets du calendrier, dans l'ordre d'affichage.
// « court » : libellé abrégé pour les filtres et les étiquettes du calendrier.
export const RUBRIQUES: { code: Rubrique; libelle: string; court: string }[] = [
  { code: 'secteurs', libelle: 'Secteurs', court: 'Secteurs' },
  { code: 'federaux', libelle: 'Fédéraux', court: 'Fédéraux' },
  { code: 'club', libelle: 'Club', court: 'Club' },
  { code: 'championnats_france', libelle: 'Championnats de France', court: 'Champ. de France' },
  { code: 'concours_officiels', libelle: 'Concours officiels', court: 'Officiels' },
  { code: 'concours_societaires', libelle: 'Concours sociétaires', court: 'Sociétaires' },
]

// Nuances de violet par rubrique (calendrier, pastilles de date, légende).
// Toutes gardent un texte blanc bien lisible (contraste ≥ 4,5:1).
export const COULEURS_RUBRIQUE: Record<Rubrique, { fort: string; fonce: string; clair: string; nom: string }> = {
  secteurs:             { fort: '#7B2D8E', fonce: '#5E2170', clair: '#F1E6F5', nom: 'mauve' },
  federaux:             { fort: '#A0307F', fonce: '#7A1F62', clair: '#F8E5F1', nom: 'prune rosé' },
  club:                 { fort: '#9C2A55', fonce: '#761C3F', clair: '#F8E4EC', nom: 'framboise' },
  championnats_france:  { fort: '#43308F', fonce: '#2A1B66', clair: '#E9E6F7', nom: 'indigo' },
  concours_officiels:   { fort: '#7357B8', fonce: '#57409A', clair: '#EEE9F9', nom: 'lavande' },
  concours_societaires: { fort: '#4E1D54', fonce: '#2F1033', clair: '#EFE4F0', nom: 'aubergine' },
}

// Dégradé de fond d'une rubrique (pastilles, en-têtes).
export function degradeRubrique(r: Rubrique): string {
  const c = COULEURS_RUBRIQUE[r]
  return `linear-gradient(160deg, ${c.fort}, ${c.fonce})`
}

export function libelleRubrique(code: Rubrique, court = false): string {
  const r = RUBRIQUES.find((x) => x.code === code)
  return (court ? r?.court : r?.libelle) ?? code
}

// Colonnes à demander à la base pour un événement (avec le calcul « inscriptions possibles »).
export const COLONNES_EVENEMENT = '*, inscriptions_possibles, equipes_validees, plein'

// Charge la table de configuration des types (une seule fois par session).
let typesEnMemoire: TypeEvenement[] | null = null
export function useTypesEvenements(): TypeEvenement[] | null {
  const [types, setTypes] = useState<TypeEvenement[] | null>(typesEnMemoire)
  useEffect(() => {
    if (typesEnMemoire) return
    supabase.from('event_types').select('*').order('ordre').then(({ data }) => {
      if (data) {
        typesEnMemoire = data as TypeEvenement[]
        setTypes(typesEnMemoire)
      }
    })
  }, [])
  return types
}

// Un événement est-il terminé ? (sa date de fin, ou de début, est passée)
export function estPasse(e: Pick<Evenement, 'date_debut' | 'date_fin'>, jour = aujourdhui()): boolean {
  return (e.date_fin ?? e.date_debut) < jour
}

// L'événement a-t-il lieu ce jour-là ? (gère les événements sur plusieurs jours)
export function aLieuLe(e: Pick<Evenement, 'date_debut' | 'date_fin'>, jour: string): boolean {
  return e.date_debut <= jour && jour <= (e.date_fin ?? e.date_debut)
}

// Trie par date puis heure.
export function trierParDate<T extends Pick<Evenement, 'date_debut' | 'heure'>>(liste: T[]): T[] {
  return [...liste].sort((a, b) =>
    a.date_debut === b.date_debut ? (a.heure ?? '').localeCompare(b.heure ?? '') : a.date_debut.localeCompare(b.date_debut))
}

// Cases d'un mois pour la vue « Mois » : semaines du lundi au dimanche.
// Renvoie des "AAAA-MM-JJ", ou null pour les cases vides avant le 1er / après le dernier jour.
export function casesDuMois(annee: number, mois: number): (string | null)[] {
  const premier = new Date(Date.UTC(annee, mois - 1, 1))
  const nbJours = new Date(Date.UTC(annee, mois, 0)).getUTCDate()
  const decalage = (premier.getUTCDay() + 6) % 7 // lundi = 0
  const cases: (string | null)[] = Array(decalage).fill(null)
  for (let j = 1; j <= nbJours; j++) {
    cases.push(`${annee}-${String(mois).padStart(2, '0')}-${String(j).padStart(2, '0')}`)
  }
  while (cases.length % 7 !== 0) cases.push(null)
  return cases
}

// "mars 2027"
export function nomDuMois(annee: number, mois: number): string {
  return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(annee, mois - 1, 15)))
}

// Texte d'état des inscriptions affiché sur un événement.
export function etatInscriptions(e: Evenement, type: TypeEvenement | undefined): string | null {
  if (!avecInscription(e, type)) return null
  if ((e.complet || e.plein) && !estPasse(e)) return 'Complet'
  if (e.inscriptions_possibles) return 'Inscriptions ouvertes'
  if (e.inscriptions_ouvertes && e.date_limite && !estPasse(e)) return 'Inscriptions closes (date limite passée)'
  return 'Inscriptions fermées'
}

// Qui peut s'inscrire à ce type ? (texte d'information)
export function publicDuType(type: TypeEvenement | undefined, e?: Pick<Evenement, 'rubrique' | 'inscription_officiel'>): string | null {
  if (e && inscriptionOfficielle(e)) {
    return e.inscription_officiel === 'tous'
      ? 'Ouvert à tous (licenciés et joueurs extérieurs), sur demande confirmée par le club.'
      : 'Réservé aux licenciés du club, sur demande confirmée par le club.'
  }
  if (!type || type.format === 'aucune') return 'Pas d\'inscription dans l\'application.'
  if (type.reserve_licencies) return 'Réservé aux licenciés.'
  return 'Ouvert aux licenciés et aux sociétaires.'
}

// ---------------------------------------------------------------------
// Chargement de TOUS les événements en une seule demande.
// Une seule adresse => une seule réponse gardée en cache par l'application :
// après une visite, tous les onglets du calendrier restent consultables hors connexion.
// ---------------------------------------------------------------------
let evenementsEnMemoire: Evenement[] | null = null

export function oublierEvenements() {
  evenementsEnMemoire = null
}

export function useEvenements(): { evenements: Evenement[] | null; erreur: string | null } {
  const [evenements, setEvenements] = useState<Evenement[] | null>(evenementsEnMemoire)
  const [erreur, setErreur] = useState<string | null>(null)
  const maj = useActualisation(['events']) // se recharge tout seul quand le calendrier change
  useEffect(() => {
    let actif = true
    supabase.from('events').select(COLONNES_EVENEMENT).order('date_debut').order('heure')
      .then(({ data, error }) => {
        if (!actif) return
        if (error) {
          if (!evenementsEnMemoire) setErreur('Impossible de charger les événements. Vérifiez votre connexion internet.')
          return
        }
        evenementsEnMemoire = data as Evenement[]
        setEvenements(evenementsEnMemoire)
      })
    return () => { actif = false }
  }, [maj])
  return { evenements, erreur }
}

// Formules d'inscription d'un type (vide si l'événement n'en propose pas).
export function formulesDe(type: TypeEvenement, types: TypeEvenement[]): TypeEvenement[] {
  return type.formules.map((c) => types.find((t) => t.code === c)).filter((t): t is TypeEvenement => !!t)
}

// Un joueur (division de sa fiche + case vétéran) peut-il jouer dans ce concours ou cette formule ?
export function peutJouer(t: TypeEvenement, j: { categorie: string | null | undefined; veteran?: boolean }): boolean {
  if (t.categories_autorisees.length > 0 && !(j.categorie && (t.categories_autorisees as string[]).includes(j.categorie))) return false
  if (t.veterans_seulement && !j.veteran) return false
  return true
}

// Texte de la règle : « Réservé aux M3 et M4, avec au moins un M3 · vétérans seulement ».
export function texteDivisions(t: TypeEvenement): string | null {
  const morceaux: string[] = []
  if (t.categories_autorisees.length) {
    morceaux.push(t.categories_autorisees.length === 1 ? `${t.categories_autorisees[0]} uniquement`
      : t.categories_autorisees.join(', ').replace(/, ([^,]*)$/, ' et $1'))
  }
  if (t.categorie_requise) morceaux.push(`au moins un ${t.categorie_requise} dans l'équipe`)
  if (t.veterans_seulement) morceaux.push('vétérans uniquement')
  return morceaux.length ? morceaux.join(' · ') : null
}

// Formules proposées à un licencié : seulement celles auxquelles il a droit (division, vétéran).
export function formulesPermises(formules: TypeEvenement[], moi: { categorie: string | null | undefined; veteran?: boolean } | null): TypeEvenement[] {
  if (!moi) return formules
  return formules.filter((f) => peutJouer(f, moi))
}
