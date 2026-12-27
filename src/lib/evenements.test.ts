import { describe, expect, it } from 'vitest'
import { aLieuLe, casesDuMois, estPasse, etatInscriptions, lienAgenda, nomDuMois, trierParDate, type Evenement, type TypeEvenement } from './evenements'

const ev = (p: Partial<Evenement>): Evenement => ({
  id: '1', type_code: 'sect_simple', rubrique: 'secteurs', titre: 'T', date_debut: '2027-03-14', date_fin: null,
  heure: null, lieu: null, description: null, inscriptions_ouvertes: true, date_limite: null, repas_midi: false,
  visibilite: 'tous', presence_demandee: false, presence_conjoint: false, presence_accompagnants: false, places_max: null, afficher_equipes: false, programme_chemin: null, programme_type: null, tirage_chemin: null, tirage_type: null,
  inscription_officiel: 'aucune', formation: null, complet: false, menu_chemin: null, menu_type: null, affiche_chemin: null, affiche_type: null, ...p,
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

describe('ajouter à mon agenda', () => {
  it('Google Agenda : heure de Paris, 4 heures par défaut', () => {
    const lien = new URL(lienAgenda(ev({ heure: '14:30:00', lieu: 'Mauves' }), true))
    expect(lien.searchParams.get('dates')).toBe('20270314T143000/20270314T183000')
    expect(lien.searchParams.get('ctz')).toBe('Europe/Paris')
    expect(lien.searchParams.get('location')).toBe('Mauves')
  })
  it('Google Agenda : journée entière (fin le lendemain, comme le veut le format)', () => {
    const lien = new URL(lienAgenda(ev({ date_fin: '2027-03-15' }), true))
    expect(lien.searchParams.get('dates')).toBe('20270314/20270316')
  })
  it('fichier .ics : informations passées à la fonction « agenda »', () => {
    const lien = new URL(lienAgenda(ev({ heure: '09:00:00' }), false))
    expect(lien.pathname).toMatch(/functions\/v1\/agenda$/)
    expect(lien.searchParams.get('heure')).toBe('09:00')
    expect(lien.searchParams.get('debut')).toBe('2027-03-14')
  })
})

describe('concours officiels : nombre d\'équipes et places', () => {
  it('affiche « x/x équipes inscrites » seulement si la base le donne', async () => {
    const { texteEquipes } = await import('./evenements')
    expect(texteEquipes(ev({ equipes_validees: null, places_max: 32 }))).toBeNull()
    expect(texteEquipes(ev({ equipes_validees: 9, places_max: 32 }))).toBe('9/32 équipes inscrites')
    expect(texteEquipes(ev({ equipes_validees: 1, places_max: null }))).toBe('1 équipe inscrite')
  })
  it('toutes les places prises : Complet', () => {
    const officiel = ev({ rubrique: 'concours_officiels', inscription_officiel: 'tous', plein: true, inscriptions_possibles: false, date_debut: '2099-01-01' })
    expect(etatInscriptions(officiel, undefined)).toBe('Complet')
  })
  it('le boulodrome ferme pour un concours à Mauves (pas pour un événement Club)', async () => {
    const { aMauves } = await import('./evenements')
    expect(aMauves(ev({ lieu: 'Boulodrome de MAUVES' }))).toBe(true)
    expect(aMauves(ev({ lieu: 'Tournon' }))).toBe(false)
    expect(aMauves(ev({ rubrique: 'club', lieu: 'Mauves' }))).toBe(false)
  })
})
