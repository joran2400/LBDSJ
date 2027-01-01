// Petit programme exécuté par Cloudflare pour les liens vers un événement ou les 12 Heures :
// il ajoute dans la page le titre et la date, pour un bel aperçu sur Facebook et WhatsApp.
// Il lit la base comme un visiteur (clé publique) : un événement réservé aux membres garde
// l'aperçu général du club, sans rien dévoiler. En cas de souci, la page normale est envoyée.
import { apercu12Heures, apercuEvenement, mettreApercu, pagePartagee, type Apercu, type EvenementPartage } from '../src/lib/apercu'

type Env = { ASSETS: { fetch: (r: Request) => Promise<Response> } }
type Config = { url: string; cle: string }

async function lire<T>(c: Config, adresse: string): Promise<T | null> {
  const r = await fetch(`${c.url}/rest/v1/${adresse}`, { headers: { apikey: c.cle }, signal: AbortSignal.timeout(2000) })
  return r.ok ? ((await r.json()) as T[])[0] ?? null : null
}

async function chercherApercu(env: Env, origine: string, chemin: string): Promise<Apercu | null> {
  const p = pagePartagee(chemin)
  if (!p) return null
  // Adresse et clé publique de la base : fichier écrit à la construction (voir vite.config.ts).
  const config = (await (await env.ASSETS.fetch(new Request(`${origine}/apercu.json`))).json()) as Config
  if (p.page === '12-heures') {
    const d = await lire<{ date_evenement: string | null }>(config, 'twelve_hours_page?id=eq.1&select=date_evenement')
    return apercu12Heures(d?.date_evenement ?? null)
  }
  const e = await lire<EvenementPartage>(config, `events?id=eq.${p.id}&select=titre,date_debut,date_fin,heure,lieu`)
  return e && apercuEvenement(e)
}

export default {
  async fetch(requete: Request, env: Env): Promise<Response> {
    const { origin, pathname } = new URL(requete.url)
    if (requete.method !== 'GET' || !pagePartagee(pathname)) return env.ASSETS.fetch(requete)
    const [page, apercu] = await Promise.all([
      env.ASSETS.fetch(new Request(`${origin}/`)),
      chercherApercu(env, origin, pathname).catch(() => null),
    ])
    if (!apercu || !page.ok) return page
    const entetes = new Headers(page.headers)
    entetes.delete('etag')
    entetes.delete('content-length')
    return new Response(mettreApercu(await page.text(), apercu, origin, pathname), { status: 200, headers: entetes })
  },
}
