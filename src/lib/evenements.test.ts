import { describe, expect, it } from 'vitest'
import { aLieuLe, casesDuMois, estPasse, etatInscriptions, nomDuMois, trierParDate, type Evenement, type TypeEvenement } from './evenements'

const ev = (p: Partial<Evenement>): Evenement => ({
  id: '1', type_code: 'sect_simple', rubrique: 'secteurs', titre: 'T', date_debut: '2027-03-14', date_fin: null,
  heure: null, lieu: null, description: null, inscriptions_ouvertes: true, date_limite: null, besoin_benevoles: false, repas_midi: false, ...p,
})
const typeEquipe = { code: 'sect_simple', format: 'equipe' } as TypeEvenement
const typeAucune = { code: 'cdf', format: 'aucune' } as TypeEvenement

describe('vue mois', () => {
  it('commence la semaine un lundi (mars 2027 commence un lundi)', () => {
    const c = casesDuMois(2027, 3)
    expect(c[0]).toBe('2027-03-01')
    expect(c.length % 7).toBe(0)
  })
  it('laisse des cases vides avant le 1er (février 2027 commence un lundi, mai 2027 un samedi)', () => {
    const c = casesDuMois(2027, 5)
    expect(c.slice(0, 5)).toEqual([null, null, null, null, null])
    expect(c[5]).toBe('2027-05-01')
    expect(c.filter(Boolean)).toHaveLength(31)
  })
  it('nomme le mois en français', () => {
    expect(nomDuMois(2027, 8)).toBe('août 2027')
  })
})

describe('dates des événements', () => {
  it('un événement sur plusieurs jours a lieu chacun de ces jours', () => {
    const e = ev({ date_debut: '2027-06-05', date_fin: '2027-06-06' })
    expect(aLieuLe(e, '2027-06-06')).toBe(true)
    expect(aLieuLe(e, '2027-06-07')).toBe(false)
  })
  it('un événement en cours n\'est pas passé', () => {
    expect(estPasse(ev({ date_debut: '2027-06-05', date_fin: '2027-06-06' }), '2027-06-06')).toBe(false)
    expect(estPasse(ev({ date_debut: '2027-06-05' }), '2027-06-06')).toBe(true)
  })
  it('trie par date puis par heure', () => {
    const l = trierParDate([ev({ id: 'b', heure: '14:00:00' }), ev({ id: 'c', date_debut: '2027-01-01' }), ev({ id: 'a', heure: '09:00:00' })])
    expect(l.map((e) => e.id)).toEqual(['c', 'a', 'b'])
  })
})

describe('état des inscriptions', () => {
  it('rien pour un championnat de France', () => {
    expect(etatInscriptions(ev({}), typeAucune)).toBeNull()
  })
  it('ouvertes selon le calcul de la base', () => {
    expect(etatInscriptions(ev({ inscriptions_possibles: true }), typeEquipe)).toBe('Inscriptions ouvertes')
    expect(etatInscriptions(ev({ inscriptions_ouvertes: false, inscriptions_possibles: false }), typeEquipe)).toBe('Inscriptions fermées')
  })
})
