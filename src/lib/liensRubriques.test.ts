import { describe, expect, it } from 'vitest'
import { morceaux } from './archives'
import { arobaseEnCours, suggestionsRubriques, trouverRubrique } from './liensRubriques'

describe('liens @ vers les rubriques', () => {
  it('repère ce qui est tapé après @ (pas dans une adresse e-mail)', () => {
    expect(arobaseEnCours('Voir @arch', 10)).toEqual({ debut: 5, tape: 'arch' })
    expect(arobaseEnCours('@', 1)).toEqual({ debut: 0, tape: '' })
    expect(arobaseEnCours('jean@club.fr', 12)).toBeNull()
    expect(arobaseEnCours('Voir @[Archives du club] ici', 27)).toBeNull()
  })
  it('propose les rubriques qui correspondent, sans tenir compte des accents', () => {
    expect(suggestionsRubriques('arch')[0].vers).toBe('/archives')
    expect(suggestionsRubriques('mur').map((r) => r.vers)).toContain('/mur')
    expect(suggestionsRubriques('12').map((r) => r.vers)).toContain('/12-heures')
    expect(suggestionsRubriques('cal off').map((r) => r.vers)).toContain('/calendrier?r=concours_officiels')
    expect(suggestionsRubriques('revue').map((r) => r.vers)).toContain('/archives?c=revue_presse')
    expect(suggestionsRubriques('zzz')).toEqual([])
  })
  it('retrouve la rubrique d\'un lien écrit dans le texte', () => {
    expect(trouverRubrique('Archives du club')?.vers).toBe('/archives')
    expect(trouverRubrique('archives du CLUB')?.vers).toBe('/archives')
    expect(trouverRubrique('Rubrique disparue')).toBeNull()
  })
  it('découpe @[…] dans le texte', () => {
    expect(morceaux('Souvenirs dans @[Archives du club] !')).toEqual([
      { type: 'texte', texte: 'Souvenirs dans ' },
      { type: 'rubrique', texte: 'Archives du club' },
      { type: 'texte', texte: ' !' },
    ])
  })
  it('propose la page Facebook LBDSJ avec « @facebook »', () => {
    expect(suggestionsRubriques('facebook')[0]?.libelle).toBe('Facebook LBDSJ')
    expect(trouverRubrique('Page Facebook du club')?.libelle).toBe('Facebook LBDSJ')
    expect(trouverRubrique('Facebook LBDSJ')?.vers).toBe('https://www.facebook.com/profile.php?id=61557577928880')
  })
})
