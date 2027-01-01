import { describe, expect, it } from 'vitest'
import { blocDate, couper } from './affiche'

describe('affiche', () => {
  it('écrit la date sur trois lignes', () => {
    expect(blocDate('2027-08-01', null)).toEqual(['DIMANCHE', '1', 'AOÛT'])
    expect(blocDate('2027-09-18', '2027-09-19')).toEqual(['DU 18', 'AU 19', 'SEPTEMBRE'])
    expect(blocDate('2027-07-31', '2027-08-01')[2]).toBe('AOÛT')
  })
  it('coupe les lignes trop longues et garde les retours à la ligne', () => {
    expect(couper('soupe au lard\n14 €', 9, (t) => t.length)).toEqual(['soupe au', 'lard', '14 €'])
  })
})
