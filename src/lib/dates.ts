// Affichage des dates en français, toujours à l'heure de Mauves (Europe/Paris).

const FUSEAU = 'Europe/Paris'

// "2027-03-14" => objet Date à midi (évite tout décalage de jour).
function depuisJour(jour: string): Date {
  return new Date(jour + 'T12:00:00Z')
}

// "samedi 14 mars 2027"
export function dateLongue(jour: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: FUSEAU,
  }).format(depuisJour(jour))
}

// "14/03/2027"
export function dateCourte(jour: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: FUSEAU,
  }).format(depuisJour(jour))
}

// "14:30:00" => "14h30" ; "09:00" => "9h"
export function heure(h: string | null | undefined): string {
  if (!h) return ''
  const [hh, mm] = h.split(':')
  const heures = String(Number(hh))
  return mm && mm !== '00' ? `${heures}h${mm}` : `${heures}h`
}

// Date du jour à Mauves, au format "AAAA-MM-JJ".
export function aujourdhui(maintenant: Date = new Date()): string {
  const p = new Intl.DateTimeFormat('fr-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: FUSEAU,
  }).format(maintenant)
  return p // le format canadien donne directement AAAA-MM-JJ
}

// Morceaux d'une date pour les pastilles du calendrier :
// "2027-03-14" => { jourSemaine: "sam.", jour: "14", mois: "mars" }
export function morceauxDate(jour: string): { jourSemaine: string; jour: string; mois: string } {
  const d = depuisJour(jour)
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', { ...o, timeZone: FUSEAU }).format(d)
  return { jourSemaine: f({ weekday: 'short' }), jour: f({ day: 'numeric' }), mois: f({ month: 'short' }) }
}

// "14 mars" (sans l'année), pour les périodes : "du 14 au 16 mars"
export function jourMois(jour: string): string {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: FUSEAU }).format(depuisJour(jour))
}
