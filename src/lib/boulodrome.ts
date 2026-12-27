// Boulodrome : calendrier des réservations par créneau d'une heure (calculs sans écran, testés).
//
// État d'un créneau, par ordre de priorité :
//   ferme    : l'admin a fermé le boulodrome (journée, matin < 12h, après-midi ≥ 12h)
//   concours : un concours a lieu à Mauves ce jour-là (boulodrome pas disponible)
//   passe    : l'heure est passée
//   moi      : j'ai réservé ce créneau
//   reserve  : quelqu'un d'autre l'a réservé (plusieurs personnes possibles)
//   libre    : personne n'a réservé
import { aMauves, type Evenement } from './evenements'

export type Moment = 'journee' | 'matin' | 'apres_midi'
export type Fermeture = { id: string; jour_debut: string; jour_fin: string; motif: string | null; moment: Moment }
export type Reservation = { id: string; profile_id: string; nom: string; prenom: string; jour: string; heure: number; created_at: string }
export type EtatCreneau = 'ferme' | 'concours' | 'passe' | 'moi' | 'reserve' | 'libre'

export const HEURES = Array.from({ length: 24 }, (_, h) => h)
export const DUREE_QUINZAINE = 14

// Couleurs (fond, texte) et libellés de la légende.
export const STYLE_ETAT: Record<EtatCreneau, { fond: string; texte: string; libelle: string }> = {
  libre:    { fond: '#FFFFFF', texte: '#5E2170', libelle: 'Libre' },
  reserve:  { fond: '#7B2D8E', texte: '#FFFFFF', libelle: 'Occupé' },
  moi:      { fond: '#15803D', texte: '#FFFFFF', libelle: 'Mes créneaux' },
  concours: { fond: '#EA580C', texte: '#FFFFFF', libelle: 'Concours à Mauves' },
  ferme:    { fond: '#374151', texte: '#FFFFFF', libelle: 'Fermé' },
  passe:    { fond: '#F3F4F6', texte: '#9CA3AF', libelle: 'Passé' },
}

// "2027-03-14" + 3 jours => "2027-03-17"
export function ajouterJours(jour: string, n: number): string {
  const d = new Date(jour + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function joursDepuis(debut: string, n = DUREE_QUINZAINE): string[] {
  return Array.from({ length: n }, (_, i) => ajouterJours(debut, i))
}

// Heure actuelle à Mauves (0-23).
export function heureParis(maintenant: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }).format(maintenant))
}

// Fermeture de l'admin qui couvre ce créneau.
export function fermetureDu(fermetures: Fermeture[], jour: string, h: number): Fermeture | undefined {
  return fermetures.find((f) => jour >= f.jour_debut && jour <= f.jour_fin
    && (f.moment === 'journee' || (f.moment === 'matin' && h < 12) || (f.moment === 'apres_midi' && h >= 12)))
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
  jour: string; heure: number; aujourdhui: string; heureActuelle: number
  fermetures: Fermeture[]; concours: Map<string, string>; reservations: Reservation[]; moi: string | null | undefined
}): EtatCreneau {
  if (fermetureDu(p.fermetures, p.jour, p.heure)) return 'ferme'
  if (p.concours.has(p.jour)) return 'concours'
  if (p.jour < p.aujourdhui || (p.jour === p.aujourdhui && p.heure < p.heureActuelle)) return 'passe'
  if (p.reservations.some((r) => r.profile_id === p.moi)) return 'moi'
  return p.reservations.length ? 'reserve' : 'libre'
}

// "14h – 15h"
export function libelleCreneau(h: number): string {
  return `${h}h – ${h === 23 ? 0 : h + 1}h`
}

// "de 14h à 17h"
export function libellePlage(debut: number, fin: number): string {
  return `de ${debut}h à ${fin === 24 ? 0 : fin}h`
}
