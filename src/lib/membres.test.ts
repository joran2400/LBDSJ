import { describe, expect, it } from 'vitest'
import { genererMotDePasse, lireImportCsv, verifierMembre, type MembreSaisi } from './membres'
import { aujourdhui, dateCourte, dateLongue, heure } from './dates'

const base: MembreSaisi = {
  nom: 'DUPONT', prenom: 'Jean', email: 'jean@test.fr', telephone: '', role: 'societaire',
  n_licence: '', categorie: '', veteran: false, peut_se_connecter: true, mot_de_passe: 'Boule1234a',
}

describe('vérification d\'une fiche membre', () => {
  it('accepte un sociétaire complet', () => {
    expect(verifierMembre(base, true)).toBeNull()
  })
  it('refuse un licencié sans n° de licence', () => {
    expect(verifierMembre({ ...base, role: 'licencie', categorie: 'M3' }, true)).toMatch(/licence/)
  })
  it('accepte une fiche sans connexion ni e-mail', () => {
    expect(verifierMembre({ ...base, email: '', mot_de_passe: '', peut_se_connecter: false }, true)).toBeNull()
  })
  it('exige un mot de passe d\'au moins 8 caractères à la création', () => {
    expect(verifierMembre({ ...base, mot_de_passe: 'abc' }, true)).toMatch(/8 caractères/)
  })
})

describe('mot de passe provisoire', () => {
  it('fait au moins 8 caractères', () => {
    expect(genererMotDePasse()).toMatch(/^Boule\d{4}[a-z]$/)
  })
})

describe('import CSV', () => {
  it('lit un fichier avec point-virgule, accents et fiche sans e-mail', () => {
    const csv = 'Nom;Prénom;email;telephone;Rôle;n_licence;Catégorie\n' +
      'MARTIN;Paul;paul@test.fr;0600000000;Licencié;0712;M4 Vétéran\n' +
      'DURAND;"Marie, Louise";;;sociétaire;;'
    const { membres, erreur } = lireImportCsv(csv)
    expect(erreur).toBeNull()
    expect(membres).toHaveLength(2)
    expect(membres[0]).toMatchObject({ role: 'licencie', categorie: 'M4', veteran: true, peut_se_connecter: true })
    expect(membres[0].mot_de_passe.length).toBeGreaterThanOrEqual(8)
    expect(membres[1]).toMatchObject({ prenom: 'Marie, Louise', peut_se_connecter: false, mot_de_passe: '' })
  })
  it('signale un fichier sans les colonnes obligatoires', () => {
    expect(lireImportCsv('a;b\n1;2').erreur).toMatch(/nom/)
  })
})

describe('dates en français', () => {
  it('affiche une date longue', () => {
    expect(dateLongue('2027-03-14')).toBe('dimanche 14 mars 2027')
  })
  it('affiche une date courte', () => {
    expect(dateCourte('2027-03-14')).toBe('14/03/2027')
  })
  it('affiche une heure simple', () => {
    expect(heure('14:30:00')).toBe('14h30')
    expect(heure('09:00:00')).toBe('9h')
  })
  it('calcule aujourd\'hui à l\'heure de Paris (minuit passé à Paris, pas encore en UTC)', () => {
    expect(aujourdhui(new Date('2027-06-30T22:30:00Z'))).toBe('2027-07-01')
  })
})
