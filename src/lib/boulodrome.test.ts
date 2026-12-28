import { describe, expect, it } from 'vitest'
import { ajouterJours, creneauDe, etatCreneau, joursDeConcours, joursDepuis, libelleDuree, libellePlage, type Fermeture, type Reservation } from './boulodrome'
import { lireMeteo, decrireMeteo } from './meteo'

const resa = (profile_id: string): Reservation => ({ id: profile_id, profile_id, nom: 'N', prenom: 'P', jour: '2027-03-10', heure: 14, minute: 0, created_at: '' })
const base = { jour: '2027-03-10', creneau: 28, aujourdhui: '2027-03-01', creneauActuel: 18, fermetures: [] as Fermeture[], concours: new Map<string, string>(), reservations: [] as Reservation[], moi: 'moi' }

describe('calendrier du boulodrome', () => {
  it('une semaine = 7 jours, change de mois', () => {
    const j = joursDepuis('2027-02-25')
    expect(j).toHaveLength(7)
    expect(j[4]).toBe('2027-03-01')
    expect(ajouterJours('2027-12-31', 1)).toBe('2028-01-01')
  })
  it('états des créneaux', () => {
    expect(etatCreneau(base)).toBe('libre')
    expect(etatCreneau({ ...base, reservations: [resa('autre')] })).toBe('reserve')
    expect(etatCreneau({ ...base, reservations: [resa('autre'), resa('moi')] })).toBe('moi')
    expect(etatCreneau({ ...base, jour: '2027-03-01', creneau: 17 })).toBe('passe')
    expect(etatCreneau({ ...base, jour: '2027-03-01', creneau: 18 })).not.toBe('passe')
    expect(etatCreneau({ ...base, concours: new Map([['2027-03-10', 'Secteur']]) })).toBe('concours')
    const matin: Fermeture = { id: 'f', jour_debut: '2027-03-10', jour_fin: '2027-03-10', motif: null, moment: 'matin' }
    expect(etatCreneau({ ...base, fermetures: [matin], creneau: 23 })).toBe('ferme')
    expect(etatCreneau({ ...base, fermetures: [matin], creneau: 24 })).toBe('libre')
  })
  it('demi-heures', () => {
    expect(creneauDe({ heure: 14, minute: 30 })).toBe(29)
    expect(libellePlage(29, 33)).toBe('de 14h30 à 16h30')
    expect(libellePlage(46, 48)).toBe('de 23h à 0h')
    expect([1, 2, 3].map(libelleDuree)).toEqual(['30 min', '1h', '1h30'])
  })
  it('jours de concours à Mauves (plusieurs jours, 12 Heures, jour rouvert)', () => {
    const j = joursDeConcours([
      { rubrique: 'federaux', lieu: 'Mauves', date_debut: '2027-03-10', date_fin: '2027-03-11', titre: 'Fédéral' },
      { rubrique: 'club', lieu: 'Mauves', date_debut: '2027-03-12', date_fin: null, titre: 'Repas' },
    ], { date_evenement: '2027-06-05', date_fin: '2027-06-06' }, new Set(['2027-03-11']))
    expect([...j.keys()]).toEqual(['2027-03-10', '2027-06-05', '2027-06-06'])
  })
})

describe('météo', () => {
  it('lit la réponse Open-Meteo', () => {
    const m = lireMeteo({
      current: { time: '2027-03-10T14:15', temperature_2m: 12.4, apparent_temperature: 10, weather_code: 3, is_day: 1, wind_speed_10m: 15, wind_gusts_10m: 30, precipitation: 0 },
      hourly: { time: ['2027-03-10T14:00', '2027-03-10T15:00'], temperature_2m: [12, 13], weather_code: [3, 61], precipitation_probability: [10, 70] },
    })
    expect(m.prochaines).toEqual([{ heure: '2027-03-10T15:00', temperature: 13, code: 61, risquePluie: 70 }])
    expect(decrireMeteo(61).texte).toBe('Pluie')
  })
})
