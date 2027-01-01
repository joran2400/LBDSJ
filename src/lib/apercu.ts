// Aperçu des liens partagés (WhatsApp, Facebook, SMS…) : titre, date et logo du club.
// Utilisé par worker/index.ts, qui prépare la page AVANT de l'envoyer : ces applications
// lisent la page telle quelle, sans faire tourner l'application.
import { dateLongue, heure } from './dates'

export type EvenementPartage = { titre: string; date_debut: string; date_fin: string | null; heure: string | null; lieu: string | null }
export type Apercu = { titre: string; texte: string }

const CLUB = 'La Boule du St Joseph'

// Quelle information faut-il pour cette adresse ? (null : aperçu général du club)
export function pagePartagee(chemin: string): { page: 'evenement'; id: string } | { page: '12-heures' } | null {
  const e = /^\/evenement\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(\/|$)/i.exec(chemin)
  if (e) return { page: 'evenement', id: e[1] }
  return /^\/12-heures\/?$/.test(chemin) ? { page: '12-heures' } : null
}

// La date est dans le titre : Facebook cache souvent le texte.
export function apercuEvenement(e: EvenementPartage): Apercu {
  const plusieurs = e.date_fin && e.date_fin !== e.date_debut
  const date = plusieurs ? `du ${dateLongue(e.date_debut)} au ${dateLongue(e.date_fin!)}` : dateLongue(e.date_debut)
  const infos = [e.heure && `🕗 ${heure(e.heure)}`, e.lieu && `📍 ${e.lieu}`, CLUB].filter(Boolean)
  return { titre: `${e.titre} – ${date}`, texte: infos.join(' · ') }
}

export function apercu12Heures(date: string | null): Apercu {
  return {
    titre: `12 Heures Boulistes${date ? ` – ${dateLongue(date)}` : ''}`,
    texte: `Affiche, repas, tirage et liste d'attente · ${CLUB}, Mauves (Ardèche)`,
  }
}

const echapper = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Remplace l'aperçu général (entre les deux repères de index.html) par celui de la page.
export function mettreApercu(html: string, a: Apercu, origine: string, chemin: string): string {
  const titre = echapper(a.titre), texte = echapper(a.texte)
  const balises = `<!--apercu-->
    <meta property="og:site_name" content="${CLUB}" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="fr_FR" />
    <meta property="og:title" content="${titre}" />
    <meta property="og:description" content="${texte}" />
    <meta property="og:url" content="${echapper(origine + chemin)}" />
    <meta property="og:image" content="${origine}/partage.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <!--/apercu-->`
  return html.replace(/<!--apercu-->[\s\S]*?<!--\/apercu-->/, () => balises)
}
