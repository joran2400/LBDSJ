// Météo en direct au stade de foot de Mauves (complexe sportif Les Pierrelles, chemin des Îles).
// Service gratuit Open-Meteo (sans clé, sans compte) ; relue toutes les 10 minutes.
import { useEffect, useState } from 'react'
import { useActualisation } from './direct'

export const STADE_MAUVES = { latitude: 45.0371, longitude: 4.8358 }

export type Meteo = {
  heure: string               // "2027-03-14T14:15"
  temperature: number
  ressenti: number
  code: number                // code météo WMO
  jour: boolean
  vent: number                // km/h
  rafales: number             // km/h
  pluie: number               // mm (dernière heure)
  prochaines: { heure: string; temperature: number; code: number; risquePluie: number }[]
}

// Codes météo WMO => icône et texte.
export function decrireMeteo(code: number, jour = true): { icone: string; texte: string } {
  if (code === 0) return { icone: jour ? '☀️' : '🌙', texte: 'Ciel dégagé' }
  if (code === 1) return { icone: jour ? '🌤️' : '🌙', texte: 'Plutôt dégagé' }
  if (code === 2) return { icone: '⛅', texte: 'Partiellement nuageux' }
  if (code === 3) return { icone: '☁️', texte: 'Couvert' }
  if (code === 45 || code === 48) return { icone: '🌫️', texte: 'Brouillard' }
  if (code >= 51 && code <= 57) return { icone: '🌦️', texte: 'Bruine' }
  if (code >= 61 && code <= 67) return { icone: '🌧️', texte: code >= 66 ? 'Pluie verglaçante' : 'Pluie' }
  if (code >= 71 && code <= 77) return { icone: '🌨️', texte: 'Neige' }
  if (code >= 80 && code <= 82) return { icone: '🌦️', texte: 'Averses' }
  if (code === 85 || code === 86) return { icone: '🌨️', texte: 'Averses de neige' }
  if (code >= 95) return { icone: '⛈️', texte: 'Orage' }
  return { icone: '🌡️', texte: 'Météo' }
}

export function adresseMeteo(): string {
  const p = new URLSearchParams({
    latitude: String(STADE_MAUVES.latitude),
    longitude: String(STADE_MAUVES.longitude),
    current: 'temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_gusts_10m,precipitation',
    hourly: 'temperature_2m,weather_code,precipitation_probability',
    forecast_hours: '7',
    wind_speed_unit: 'kmh',
    timezone: 'Europe/Paris',
  })
  return `https://api.open-meteo.com/v1/forecast?${p}`
}

type ReponseOpenMeteo = {
  current: { time: string; temperature_2m: number; apparent_temperature: number; weather_code: number; is_day: number
    wind_speed_10m: number; wind_gusts_10m: number; precipitation: number }
  hourly: { time: string[]; temperature_2m: number[]; weather_code: number[]; precipitation_probability: (number | null)[] }
}

export function lireMeteo(r: ReponseOpenMeteo): Meteo {
  const c = r.current
  return {
    heure: c.time, temperature: c.temperature_2m, ressenti: c.apparent_temperature, code: c.weather_code,
    jour: c.is_day === 1, vent: c.wind_speed_10m, rafales: c.wind_gusts_10m, pluie: c.precipitation,
    // Les heures à venir (la première est l'heure en cours : on la saute).
    prochaines: r.hourly.time.slice(1, 7).map((t, i) => ({
      heure: t, temperature: r.hourly.temperature_2m[i + 1], code: r.hourly.weather_code[i + 1],
      risquePluie: r.hourly.precipitation_probability[i + 1] ?? 0,
    })),
  }
}

export function useMeteo(): { meteo: Meteo | null; erreur: boolean } {
  const [meteo, setMeteo] = useState<Meteo | null>(null)
  const [erreur, setErreur] = useState(false)
  const [tic, setTic] = useState(0)
  const reveil = useActualisation('tout') // retour sur l'application : relue tout de suite
  useEffect(() => {
    const t = setInterval(() => setTic((n) => n + 1), 10 * 60_000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    let actif = true
    fetch(adresseMeteo())
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((r: ReponseOpenMeteo) => { if (actif) { setMeteo(lireMeteo(r)); setErreur(false) } })
      .catch(() => { if (actif) setErreur(true) })
    return () => { actif = false }
  }, [tic, reveil])
  return { meteo, erreur }
}
