// Quiz « L'histoire du club » : 5 questions tirées au hasard, écrites à partir des archives.
// Ouvert depuis la page Archives (bouton « 🧠 Quiz »), pour tout le monde. Meilleur score gardé sur le téléphone.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bouton, Carte, Titre } from '../components/ui'
import { ClassementQuiz } from '../components/ClassementQuiz'
import { useAuth } from '../auth/Auth'
import { urlFichier } from '../lib/archives'
import { noterQuiz } from '../lib/badges'
import { QUESTIONS_QUIZ, type QuestionQuiz } from '../lib/quizQuestions'

const NB = 5
const CLE_RECORD = 'lbdsj-quiz-record-5' // (l'ancien record était sur 10)

// Mélange (Fisher-Yates).
function melanger<T>(l: T[]): T[] {
  const a = [...l]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

// Une partie : 5 questions, dont au moins une avec une photo des archives, et l'ordre des réponses mélangé.
function nouvellePartie(): (QuestionQuiz & { ordre: number[] })[] {
  const photo = melanger(QUESTIONS_QUIZ.filter((q) => q.photo))[0]
  const autres = melanger(QUESTIONS_QUIZ.filter((q) => q !== photo)).slice(0, NB - 1)
  return melanger([photo, ...autres]).map((q) => ({ ...q, ordre: melanger(q.choix.map((_, i) => i)) }))
}

export function Quiz() {
  useEffect(() => { document.title = 'Quiz du club – Boule du St Joseph' }, [])
  const { profil, role } = useAuth()
  const [partie, setPartie] = useState(nouvellePartie)
  const [n, setN] = useState(0)
  const [reponse, setReponse] = useState<number | null>(null)
  const [score, setScore] = useState(0)
  const [record, setRecord] = useState(() => Number(localStorage.getItem(CLE_RECORD) ?? 0))
  const fini = n >= partie.length
  const q = partie[n]

  useEffect(() => {
    if (fini && score > record) { localStorage.setItem(CLE_RECORD, String(score)); setRecord(score) }
  }, [fini, score, record])

  const choisir = (i: number) => {
    if (reponse !== null) return
    setReponse(i)
    if (i === q.bonne) setScore((s) => s + 1)
  }
  const suivante = () => {
    if (n + 1 === partie.length && profil) noterQuiz(score) // partie finie : compte pour les badges
    setReponse(null); setN((x) => x + 1)
  }
  const rejouer = () => { setPartie(nouvellePartie()); setN(0); setScore(0); setReponse(null) }

  const verdict = useMemo(() => score >= 5 ? 'Incollable : vous êtes la mémoire du club ! 🏆'
    : score >= 4 ? 'Très fort, vous connaissez bien le club ! 👏'
    : score >= 2 ? 'Pas mal ! Les archives vous attendent pour la revanche.'
    : 'À vous les archives pour réviser… 😉', [score])

  return (
    <div className="flex flex-col gap-4 max-w-xl">
      <Link to="/archives" className="self-start text-sm font-semibold text-mauve underline min-h-9 inline-flex items-center">← Archives du club</Link>
      <Titre>🧠 Quiz : l'histoire du club</Titre>
      {!fini ? (
        <Carte className="flex flex-col gap-4">
          <div className="flex items-center justify-between text-sm font-bold text-mauve">
            <span>Question {n + 1} / {partie.length}</span>
            <span>Score : {score}</span>
          </div>
          <div className="h-1.5 rounded-full bg-mauve-clair overflow-hidden" aria-hidden="true">
            <div className="h-full bg-mauve transition-all" style={{ width: `${(n / partie.length) * 100}%` }} />
          </div>
          {q.photo && (
            <img key={q.photo} src={urlFichier(q.photo)} alt="Photo des archives du club" className="w-full h-56 sm:h-72 object-contain rounded-xl bg-mauve-pale" />
          )}
          <p className="text-lg font-extrabold text-mauve-nuit leading-snug">{q.question}</p>
          <div className="flex flex-col gap-2">
            {q.ordre.map((i) => {
              const bonne = i === q.bonne, choisie = reponse === i
              const style = reponse === null ? 'bg-white ring-mauve/30 text-gray-800 hover:bg-mauve-pale'
                : bonne ? 'bg-succes text-white ring-succes' : choisie ? 'bg-erreur text-white ring-erreur' : 'bg-white ring-gray-200 text-gray-400'
              return (
                <button key={i} type="button" disabled={reponse !== null} onClick={() => choisir(i)}
                  className={`min-h-12 px-3 rounded-xl text-left font-semibold ring-1 transition ${style}`}>
                  {reponse !== null && bonne && '✓ '}{reponse !== null && choisie && !bonne && '✕ '}{q.choix[i]}
                </button>
              )
            })}
          </div>
          {reponse !== null && (
            <>
              <p className={`rounded-xl p-3 ${reponse === q.bonne ? 'bg-green-50 text-green-900' : 'bg-red-50 text-red-900'}`} aria-live="polite">
                <b>{reponse === q.bonne ? 'Bonne réponse !' : 'Raté !'}</b> {q.explication}
              </p>
              <Bouton onClick={suivante}>{n + 1 < partie.length ? 'Question suivante' : 'Voir mon score'}</Bouton>
            </>
          )}
        </Carte>
      ) : (
        <Carte className="flex flex-col items-center gap-3 text-center">
          <p className="text-5xl font-black text-mauve">{score} / {partie.length}</p>
          <p className="font-bold text-lg text-mauve-nuit">{verdict}</p>
          <p className="text-sm text-gray-600">Votre meilleur score : {Math.max(record, score)} / {NB}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Bouton onClick={rejouer}>Rejouer (nouvelles questions)</Bouton>
            <Link to="/archives" className="inline-flex items-center min-h-11 px-4 rounded-xl font-semibold text-mauve ring-1 ring-mauve/40">Retour aux archives</Link>
          </div>
        </Carte>
      )}
      {role !== 'invite' && <ClassementQuiz />}
      <p className="text-xs text-gray-500">Questions écrites à partir des articles des archives du club ({QUESTIONS_QUIZ.length} questions en tout).</p>
    </div>
  )
}
