import { describe, expect, it } from 'vitest'
import { blocDate, couper, couperColonnes, ecrirePrix, estClaire, melange } from './affiche'

describe('affiche', () => {
  it('écrit la date sur trois lignes', () => {
    expect(blocDate('2027-08-01', null)).toEqual(['DIMANCHE', '1', 'AOÛT'])
    expect(blocDate('2027-09-18', '2027-09-19')).toEqual(['DU 18', 'AU 19', 'SEPTEMBRE'])
    expect(blocDate('2027-07-31', '2027-08-01')[2]).toBe('AOÛT')
  })
  it('écrit les prix à la française', () => {
    expect(['2', '2.5', '1,20', '3 €', 'offert', '5 € les 2', ''].map(ecrirePrix)).toEqual(['2 €', '2,50 €', '1,20 €', '3 €', 'offert', '5 € les 2', ''])
  })
  it('partage les catégories en deux colonnes équilibrées', () => {
    expect(couperColonnes([4, 2, 3, 3])).toBe(2)
    expect(couperColonnes([1, 1, 8])).toBe(2)
  })
  it('mélange les couleurs et reconnaît les claires', () => {
    expect(melange('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(estClaire('#FFE600')).toBe(true)
    expect(estClaire('#7B2D8E')).toBe(false)
  })
  it('coupe les lignes trop longues et garde les retours à la ligne', () => {
    expect(couper('soupe au lard\n14 €', 9, (t) => t.length)).toEqual(['soupe au', 'lard', '14 €'])
  })
})
