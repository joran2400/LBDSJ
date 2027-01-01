import { describe, expect, it } from 'vitest'
import { rangs, trierBadges, type CompteursBadges } from './badges'
import { QUESTIONS_QUIZ } from './quizQuestions'

const zero: CompteursBadges = { concours_saison: 0, concours_record: 0, boulodrome_saison: 0, boulodrome_record: 0, club: 0, visites: 0, veteran: false }
const noms = (c: Partial<CompteursBadges>) => trierBadges({ ...zero, ...c }).obtenus.map((b) => b.nom)

describe('badges', () => {
  it('rien au départ, et « Vétéran » n\'est pas proposé à gagner', () => {
    expect(noms({})).toEqual([])
    expect(trierBadges(zero).aGagner.map((b) => b.nom)).not.toContain('Vétéran')
  })
  it('donne les badges au bon seuil', () => {
    expect(noms({ concours_record: 9 })).toEqual(['Première partie', 'Compétiteur'])
    expect(noms({ concours_record: 10 })).toContain('Grand compétiteur')
    expect(noms({ visites: 29 })).toEqual([])
    expect(noms({ visites: 30 })).toEqual(['Accro à l\'appli'])
    expect(noms({ quiz: 10, quiz_parfaits: 1 })).toEqual(['Curieux', 'Élève assidu', 'Sans faute'])
    expect(noms({ veteran: true })).toEqual(['Vétéran'])
  })
  it('un badge gagné une autre saison reste acquis, la progression repart de la saison en cours', () => {
    const r = trierBadges({ ...zero, concours_record: 6, concours_saison: 2 })
    expect(r.obtenus.map((b) => b.nom)).toContain('Compétiteur')
    expect(r.aGagner.find((b) => b.seuil === 10 && b.nom === 'Grand compétiteur')?.fait).toBe(2)
  })
})

describe('classement du quiz', () => {
  it('classe par bonnes réponses, puis par réussite, et donne le même rang aux ex æquo', () => {
    const l = (bonnes: number, questions: number) => ({ prenom: '', nom: '', bonnes, questions, moi: false })
    const r = rangs([l(5, 5), l(12, 20), l(5, 10), l(12, 15), l(5, 5)])
    expect(r.map((x) => `${x.rang}:${x.bonnes}/${x.questions}`)).toEqual(['1:12/15', '2:12/20', '3:5/5', '3:5/5', '5:5/10'])
  })
})

describe('questions du quiz', () => {
  it('sont complètes et sans doublon', () => {
    expect(new Set(QUESTIONS_QUIZ.map((q) => q.question + (q.photo ?? ''))).size).toBe(QUESTIONS_QUIZ.length)
    for (const q of QUESTIONS_QUIZ) {
      expect(new Set(q.choix).size, q.question).toBe(4)
      expect(q.choix[q.bonne], q.question).toBeTruthy()
      expect(q.explication).not.toBe('')
    }
  })
})
