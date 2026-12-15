// =====================================================================
// Edge Function "agenda" : fichier .ics pour « Ajouter à mon agenda ».
// L'application ouvre cette adresse avec les informations de l'événement :
//   ?titre=…&debut=AAAA-MM-JJ&fin=AAAA-MM-JJ&heure=HH:MM&lieu=…&lien=…
// L'iPhone propose alors « Ajouter au calendrier » ; un ordinateur télécharge le fichier.
// Aucune lecture de la base : elle ne fait que mettre en forme ce qu'on lui donne.
// =====================================================================

const FUSEAU = [
  'BEGIN:VTIMEZONE', 'TZID:Europe/Paris',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE',
]

// Texte d'un champ .ics : \ ; , et retours à la ligne protégés.
function echapper(t: string): string {
  return t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

// Les lignes d'un .ics ne doivent pas dépasser 75 octets : on les replie.
function replier(ligne: string): string {
  const octets = new TextEncoder()
  if (octets.encode(ligne).length <= 75) return ligne
  const morceaux: string[] = []
  let courant = ''
  for (const c of ligne) {
    if (octets.encode(courant + c).length > (morceaux.length ? 74 : 75)) { morceaux.push(courant); courant = '' }
    courant += c
  }
  morceaux.push(courant)
  return morceaux.join('\r\n ')
}

const date = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)
const compacte = (d: string) => d.replace(/-/g, '')
function jourSuivant(d: string): string {
  const x = new Date(d + 'T12:00:00Z')
  x.setUTCDate(x.getUTCDate() + 1)
  return x.toISOString().slice(0, 10)
}

Deno.serve((req) => {
  const p = new URL(req.url).searchParams
  const titre = (p.get('titre') ?? '').trim().slice(0, 200)
  const debut = date(p.get('debut'))
  if (!titre || !debut) return new Response('Événement incomplet.', { status: 400 })
  const fin = date(p.get('fin')) ?? debut
  const heure = /^\d{2}:\d{2}$/.test(p.get('heure') ?? '') ? p.get('heure')! : null
  const lieu = (p.get('lieu') ?? '').trim().slice(0, 200)
  const lien = (p.get('lien') ?? '').startsWith('https://') ? p.get('lien')!.slice(0, 300) : ''

  const lignes = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//La Boule du St Joseph//LBDSJ//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  if (heure) lignes.push(...FUSEAU)
  lignes.push('BEGIN:VEVENT',
    `UID:${crypto.randomUUID()}@lbdsj`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `SUMMARY:${echapper(titre)}`)
  if (heure) {
    // Avec une heure : 4 heures par défaut (ou jusqu'au soir du dernier jour).
    const h = heure.replace(':', '') + '00'
    const finHeure = fin !== debut ? '200000' : String(Math.min(23, Number(heure.slice(0, 2)) + 4)).padStart(2, '0') + heure.slice(3) + '00'
    lignes.push(`DTSTART;TZID=Europe/Paris:${compacte(debut)}T${h}`, `DTEND;TZID=Europe/Paris:${compacte(fin)}T${finHeure}`)
  } else {
    lignes.push(`DTSTART;VALUE=DATE:${compacte(debut)}`, `DTEND;VALUE=DATE:${compacte(jourSuivant(fin))}`)
  }
  if (lieu) lignes.push(`LOCATION:${echapper(lieu)}`)
  if (lien) lignes.push(`URL:${lien}`, `DESCRIPTION:${echapper('La Boule du St Joseph — ' + lien)}`)
  // Rappel du téléphone la veille.
  lignes.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${echapper(titre)}`, 'TRIGGER:-P1D', 'END:VALARM')
  lignes.push('END:VEVENT', 'END:VCALENDAR')

  const nomFichier = titre.normalize('NFD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'evenement'
  return new Response(lignes.map(replier).join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${nomFichier}.ics"`,
      'Cache-Control': 'no-store',
    },
  })
})
