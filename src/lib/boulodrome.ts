// Boulodrome : calendrier d'occupation par semaine, créneaux d'une demi-heure de 7h à minuit
// (calculs sans écran, testés).
//
// Un créneau est repéré par son numéro de demi-heure dans la journée : 14 = 7h00, 15 = 7h30… 47 = 23h30.
// En base : heure (0-23) + minute (0 ou 30).
//
// État d'un créneau, par ordre de priorité :
//   ferme    : l'admin a fermé le boulodrome (journée, matin < 12h, après-midi ≥ 12h)
//   concours : un concours a lieu à Mauves ce jour-là (boulodrome pas disponible)
//   passe    : la demi-heure est terminée
//   moi      : j'occupe ce créneau
//   reserve  : quelqu'un d'autre l'occupe (plusieurs personnes possibles)
//   libre    : personne
import { aMauves, type Evenement } from './evenements'

export type Moment = 'journee' | 'matin' | 'apres_midi'
export type Fermeture = { id: string; jour_debut: string; jour_fin: string; motif: string | null; moment: Moment }
export type Reservation = { id: string; profile_id: string; nom: string; prenom: string; jour: string; heure: number; minute: number; created_at: string }
export type EtatCreneau = 'ferme' | 'concours' | 'passe' | 'moi' | 'reserve' | 'libre'

export const PREMIER_CRENEAU = 14 // 7h00
export const FIN_JOURNEE = 48 // minuit
export const CRENEAUX = Array.from({ length: FIN_JOURNEE - PREMIER_CRENEAU }, (_, i) => PREMIER_CRENEAU + i)
export const DUREE_SEMAINE = 7

// Couleurs (fond, texte) et libellés de la légende.
export const STYLE_ETAT: Record<EtatCreneau, { fond: string; texte: string; libelle: string }> = {
  libre:    { fond: '#FFFFFF', texte: '#5E2170', libelle: 'Libre' },
  reserve:  { fond: '#7B2D8E', texte: '#FFFFFF', libelle: 'Occupé' },
  moi:      { fond: '#15803D', texte: '#FFFFFF', libelle: 'Mes créneaux' },
  concours: { fond: '#EA580C', texte: '#FFFFFF', libelle: 'Concours à Mauves' },
  ferme:    { fond: '#374151', texte: '#FFFFFF', libelle: 'Fermé' },
  passe:    { fond: '#F3F4F6', texte: '#9CA3AF', libelle: 'Passé' },
}

// Numéro de demi-heure d'une réservation, et l'inverse.
export const creneauDe = (r: { heure: number; minute?: number | null }) => r.heure * 2 + ((r.minute ?? 0) >= 30 ? 1 : 0)
export const heureMinute = (c: number) => ({ heure: Math.floor(c / 2), minute: c % 2 ? 30 : 0 })

// "2027-03-14" + 3 jours => "2027-03-17"
export function ajouterJours(jour: string, n: number): string {
  const d = new Date(jour + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function joursDepuis(debut: string, n = DUREE_SEMAINE): string[] {
  return Array.from({ length: n }, (_, i) => ajouterJours(debut, i))
}

// Demi-heure en cours à Mauves (0-47).
export function creneauParis(maintenant: Date = new Date()): number {
  const [h, m] = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' })
    .format(maintenant).split(':').map(Number)
  return h * 2 + (m >= 30 ? 1 : 0)
}

// Fermeture de l'admin qui couvre ce créneau.
export function fermetureDu(fermetures: Fermeture[], jour: string, c: number): Fermeture | undefined {
  return fermetures.find((f) => jour >= f.jour_debut && jour <= f.jour_fin
    && (f.moment === 'journee' || (f.moment === 'matin' && c < 24) || (f.moment === 'apres_midi' && c >= 24)))
}

// Jours de concours à Mauves => nom du concours. Les jours rouverts par l'admin ne comptent pas.
export function joursDeConcours(
  evenements: Pick<Evenement, 'rubrique' | 'lieu' | 'date_debut' | 'date_fin' | 'titre'>[],
  douzeHeures: { date_evenement: string | null; date_fin: string | null } | null,
  ouvertures: Set<string>,
): Map<string, string> {
  const jours = new Map<string, string>()
  const ajouter = (debut: string, fin: string | null, titre: string) => {
    const dernier = fin && fin >= debut ? fin : debut
    for (let j = debut; j <= dernier; j = ajouterJours(j, 1)) {
      if (!ouvertures.has(j)) jours.set(j, jours.has(j) ? `${jours.get(j)} · ${titre}` : titre)
    }
  }
  for (const e of evenements) if (aMauves(e)) ajouter(e.date_debut, e.date_fin, e.titre)
  if (douzeHeures?.date_evenement) ajouter(douzeHeures.date_evenement, douzeHeures.date_fin, '12 Heures Boulistes')
  return jours
}

// Jours de concours à Mauves, rouverts ou non (pour le bouton « Refermer » de l'admin).
export function joursDeConcoursBruts(
  evenements: Pick<Evenement, 'rubrique' | 'lieu' | 'date_debut' | 'date_fin' | 'titre'>[],
  douzeHeures: { date_evenement: string | null; date_fin: string | null } | null,
): Map<string, string> {
  return joursDeConcours(evenements, douzeHeures, new Set())
}

export function etatCreneau(p: {
  jour: string; creneau: number; aujourdhui: string; creneauActuel: number
  fermetures: Fermeture[]; concours: Map<string, string>; reservations: Reservation[]; moi: string | null | undefined
}): EtatCreneau {
  if (fermetureDu(p.fermetures, p.jour, p.creneau)) return 'ferme'
  if (p.concours.has(p.jour)) return 'concours'
  if (p.jour < p.aujourdhui || (p.jour === p.aujourdhui && p.creneau < p.creneauActuel)) return 'passe'
  if (p.reservations.some((r) => r.profile_id === p.moi)) return 'moi'
  return p.reservations.length ? 'reserve' : 'libre'
}

// 29 => "14h30", 28 => "14h", 48 => "0h"
export function libelleHeure(c: number): string {
  const { heure, minute } = heureMinute(c % 48)
  return `${heure}h${minute ? '30' : ''}`
}

// "14h – 14h30"
export function libelleCreneau(c: number): string {
  return `${libelleHeure(c)} – ${libelleHeure(c + 1)}`
}

// "de 14h à 15h30"
export function libellePlage(debut: number, fin: number): string {
  return `de ${libelleHeure(debut)} à ${libelleHeure(fin)}`
}

// Nombre de demi-heures => "30 min", "1h", "1h30"
export function libelleDuree(n: number): string {
  if (n === 1) return '30 min'
  return `${Math.floor(n / 2)}h${n % 2 ? '30' : ''}`
}
