import { describe, expect, it } from 'vitest'
import { feuillesExport, verifierEquipe, versCsv, type Inscription, type JoueurSaisi } from './inscriptions'
import type { TypeEvenement } from './evenements'

const quadrette = { code: 'sect_quadrette', format: 'equipe', joueurs_min: 4, joueurs_max: 5, demande_categorie: false } as TypeEvenement
const double = { code: 'sect_double', format: 'equipe', joueurs_min: 2, joueurs_max: 3, demande_categorie: true } as TypeEvenement
const soupe = { code: 'soc_soupe_lard', format: 'societaire', joueurs_min: null, joueurs_max: null, demande_categorie: false } as TypeEvenement

const membre = (nom: string): JoueurSaisi => ({ profile_id: nom, nom, prenom: 'P', n_licence: '1', categorie: 'M3' })

function inscription(id: string, joue: boolean, nb_repas: number, joueurs: [string, string | null][], date = '2027-01-01'): Inscription {
  return {
    id, event_id: 'e', cree_par: null, joue, nb_repas, created_at: date + 'T10:00:00Z', type_code: null,
    registration_players: joueurs.map(([nom, profile_id], ordre) => ({
      id: id + ordre, registration_id: id, profile_id, nom, prenom: 'Jean', n_licence: 'L' + ordre, categorie: 'M4', ordre,
    })),
  }
}

describe('vérification de l\'équipe', () => {
  it('refuse une quadrette à 3 joueurs avec un message clair', () => {
    expect(verifierEquipe([membre('A'), membre('B'), membre('C')], quadrette))
      .toBe('Il faut 4 ou 5 joueurs pour ce concours. Vous en avez indiqué 3.')
  })
  it('accepte une quadrette à 5 joueurs', () => {
    expect(verifierEquipe(['A', 'B', 'C', 'D', 'E'].map(membre), quadrette)).toBeNull()
  })
  it('demande la catégorie quand le type l\'exige', () => {
    expect(verifierEquipe([membre('A'), { ...membre('B'), categorie: '' }], double)).toMatch(/catégorie/)
  })
  it('demande la licence d\'un joueur d\'un autre club', () => {
    expect(verifierEquipe([membre('A'), { profile_id: null, nom: 'X', prenom: 'Y', n_licence: '', categorie: 'M3' }], double)).toMatch(/licence/)
  })
})

describe('exports', () => {
  it('équipes : une ligne par joueur avec le numéro d\'équipe, dans l\'ordre d\'inscription', () => {
    const f = feuillesExport(double, [
      inscription('b', true, 0, [['DEUX', 'p2'], ['EXT', null]], '2027-01-02'),
      inscription('a', true, 0, [['UN', 'p1'], ['UNBIS', 'p3']], '2027-01-01'),
    ])
    expect(f).toHaveLength(1)
    expect(f[0].titres[0]).toBe('Équipe')
    expect(f[0].lignes.map((l) => [l[0], l[1], l[5]])).toEqual([
      [1, 'UN', 'LBDSJ'], [1, 'UNBIS', 'LBDSJ'], [2, 'DEUX', 'LBDSJ'], [2, 'EXT', 'Autre club'],
    ])
  })
  it('fédéraux : une feuille par catégorie choisie', () => {
    const f3 = { ...double, code: 'fed_double', libelle: 'Double F3' }
    const f4 = { ...double, code: 'fed_double_f4', libelle: 'Double F4' }
    const f = feuillesExport({ ...double, formules: ['fed_double', 'fed_double_f4'] }, [
      { ...inscription('a', true, 0, [['UN', 'p1'], ['DEUX', 'p2']]), type_code: 'fed_double_f4' },
      { ...inscription('b', true, 0, [['TROIS', 'p3'], ['QUATRE', 'p4']]), type_code: 'fed_double' },
    ], [f3, f4])
    expect(f.map((x) => x.nom)).toEqual(['Double F3', 'Double F4'])
    expect(f[0].lignes.map((l) => l[1])).toEqual(['TROIS', 'QUATRE'])
    expect(f[1].lignes.map((l) => l[1])).toEqual(['UN', 'DEUX'])
  })
  it('concours sociétaires : onglets Joueurs et Repas avec le total des repas', () => {
    const f = feuillesExport(soupe, [
      inscription('a', true, 2, [['JOUEUR', 'p1']]),
      inscription('b', false, 3, [['REPASSEUL', 'p2']]),
      inscription('c', true, 0, [['SANSREPAS', 'p3']]),
    ])
    expect(f.map((x) => x.nom)).toEqual(['Joueurs', 'Repas'])
    expect(f[0].lignes.map((l) => l[0])).toEqual(['JOUEUR', 'SANSREPAS'])
    expect(f[1].lignes).toEqual([['JOUEUR', 'Jean', 2], ['REPASSEUL', 'Jean', 3], ['TOTAL', '', 5]])
  })
  it('CSV lisible par Excel français (point-virgule, accents)', () => {
    const csv = versCsv({ nom: 'x', titres: ['Nom', 'Prénom'], lignes: [['DUPONT', 'Jean; Paul']] })
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv).toContain('Nom;Prénom\r\nDUPONT;"Jean; Paul"')
  })
})
