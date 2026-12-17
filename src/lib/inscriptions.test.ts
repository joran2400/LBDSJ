import { describe, expect, it } from 'vitest'
import { feuillesExport, verifierEquipe, versCsv, type Inscription, type JoueurSaisi } from './inscriptions'
import type { TypeEvenement } from './evenements'
import type { Categorie } from './types'

const regles = { categories_autorisees: [] as Categorie[], categorie_requise: null, veterans_seulement: false }
const quadrette = { code: 'sect_quadrette', format: 'equipe', joueurs_min: 4, joueurs_max: 5, demande_categorie: false, ...regles } as unknown as TypeEvenement
const double = { code: 'sect_double', format: 'equipe', joueurs_min: 2, joueurs_max: 3, demande_categorie: true, ...regles } as unknown as TypeEvenement
const soupe = { code: 'soc_soupe_lard', format: 'societaire', joueurs_min: null, joueurs_max: null, demande_categorie: false, ...regles } as unknown as TypeEvenement

const membre = (nom: string, capitaine = nom === 'A'): JoueurSaisi =>
  ({ profile_id: nom, nom, prenom: 'P', n_licence: '1', categorie: 'M3', veteran: false, capitaine, club: '' })

function inscription(id: string, joue: boolean, nb_repas: number, joueurs: [string, string | null][], date = '2027-01-01'): Inscription {
  return {
    id, event_id: 'e', cree_par: null, joue, nb_repas, created_at: date + 'T10:00:00Z', type_code: null,
    statut: 'confirmee', telephone: null, email: null,
    registration_players: joueurs.map(([nom, profile_id], ordre) => ({
      id: id + ordre, registration_id: id, profile_id, nom, prenom: 'Jean', n_licence: 'L' + ordre, categorie: 'M4', ordre,
      capitaine: ordre === 0, veteran: false, club: profile_id ? null : 'Club X',
    })),
  }
}

describe('vérification de l\'équipe', () => {
  it('refuse une quadrette à 3 joueurs avec un message clair', () => {
    expect(verifierEquipe([membre('A'), membre('B'), membre('C')], quadrette))
      .toBe('Il faut 4 ou 5 joueurs pour ce concours. Vous en avez indiqué 3.')
  })
  it('accepte une quadrette à 5 joueurs', () => {
    expect(verifierEquipe(['A', 'B', 'C', 'D', 'E'].map((n) => membre(n)), quadrette)).toBeNull()
  })
  it('demande la catégorie quand le type l\'exige', () => {
    expect(verifierEquipe([membre('A'), { ...membre('B'), categorie: '' }], double)).toMatch(/division/)
  })
  it('demande la licence d\'un joueur d\'un autre club', () => {
    expect(verifierEquipe([membre('A'), { profile_id: null, nom: 'X', prenom: 'Y', n_licence: '', categorie: 'M3', veteran: false, capitaine: false, club: 'X' }], double)).toMatch(/licence/)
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
    expect(f[0].lignes.map((l) => [l[0], l[1], l[7]])).toEqual([
      [1, 'UN', 'LBDSJ'], [1, 'UNBIS', 'LBDSJ'], [2, 'DEUX', 'LBDSJ'], [2, 'EXT', 'Club X'],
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

describe('divisions, vétérans et capitaine', () => {
  const t = (p: Partial<TypeEvenement>) => ({ ...double, ...p }) as unknown as TypeEvenement
  const j = (nom: string, categorie: JoueurSaisi['categorie'], p: Partial<JoueurSaisi> = {}): JoueurSaisi =>
    ({ ...membre(nom), categorie, ...p })
  it('refuse une division non autorisée', () => {
    expect(verifierEquipe([j('A', 'M3'), j('B', 'F3')], t({ categories_autorisees: ['M3', 'M4'] }))).toMatch(/réservé aux M3, M4/)
  })
  it('exige au moins un M3', () => {
    expect(verifierEquipe([j('A', 'M4'), j('B', 'M4')], t({ categories_autorisees: ['M3', 'M4'], categorie_requise: 'M3' })))
      .toBe('Il faut au moins un joueur M3 dans l\'équipe.')
    expect(verifierEquipe([j('A', 'M4'), j('B', 'M3')], t({ categories_autorisees: ['M3', 'M4'], categorie_requise: 'M3' }))).toBeNull()
  })
  it('réservé aux vétérans', () => {
    const vet = t({ categories_autorisees: ['M4'], veterans_seulement: true })
    expect(verifierEquipe([j('A', 'M4', { veteran: true }), j('B', 'M4')], vet)).toMatch(/pas vétéran/)
    expect(verifierEquipe([j('A', 'M4', { veteran: true }), j('B', 'M4', { veteran: true })], vet)).toBeNull()
  })
  it('exige un capitaine (un seul)', () => {
    expect(verifierEquipe([j('A', 'M3', { capitaine: false }), j('B', 'M3')], double)).toMatch(/capitaine/)
    expect(verifierEquipe([j('A', 'M3'), j('B', 'M3', { capitaine: true })], double)).toMatch(/capitaine/)
  })
})
