// Classement du quiz (membres seulement) : nombre de bonnes réponses, la réussite départage ; tous les membres d'office.
import { useEffect, useState } from 'react'
import { EVENEMENT_QUIZ, rangs, type LigneClassement } from '../lib/badges'
import { supabase } from '../lib/supabase'
import { Carte } from './ui'

const MEDAILLES = ['', '🥇', '🥈', '🥉']
const VISIBLES = 10

export function ClassementQuiz() {
  const [lignes, setLignes] = useState<LigneClassement[] | null>(null)
  const [tout, setTout] = useState(false)
  useEffect(() => {
    const charger = () => void supabase.rpc('classement_quiz').then(({ data, error }) => { if (!error) setLignes(data as LigneClassement[]) })
    charger()
    window.addEventListener(EVENEMENT_QUIZ, charger)
    return () => window.removeEventListener(EVENEMENT_QUIZ, charger)
  }, [])
  if (!lignes) return null

  const joueurs = rangs(lignes.filter((l) => l.questions > 0))
  const sansJeu = lignes.filter((l) => l.questions === 0)
  // Les 10 premiers, et toujours ma ligne.
  const montres = tout ? joueurs : joueurs.filter((l, i) => i < VISIBLES || l.moi)
  return (
    <Carte className="flex flex-col gap-2">
      <h2 className="text-lg font-extrabold text-mauve">🏆 Classement du club</h2>
      <p className="text-sm text-gray-600 -mt-1">Le plus de bonnes réponses gagne. À égalité, le meilleur pourcentage passe devant.</p>
      {joueurs.length === 0 && <p className="text-gray-700">Personne n'a encore joué : prenez la première place !</p>}
      <ol className="flex flex-col gap-1">
        {montres.map((l, i) => (
          <li key={i} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${l.moi ? 'bg-mauve-clair ring-1 ring-mauve/30' : 'bg-mauve-pale'}`}>
            <span className="w-8 text-center font-extrabold text-mauve tabular-nums">{MEDAILLES[l.rang] ?? l.rang}</span>
            <span className="flex-1 min-w-0 truncate font-semibold">{l.prenom} {l.nom}{l.moi && ' (moi)'}</span>
            <span className="text-right tabular-nums leading-tight">
              <b className="block text-mauve-nuit">{l.bonnes} bonne{l.bonnes > 1 && 's'}</b>
              <span className="text-xs text-gray-600">sur {l.questions} · {Math.round((l.bonnes / l.questions) * 100)} %</span>
            </span>
          </li>
        ))}
      </ol>
      {joueurs.length > montres.length && (
        <button type="button" onClick={() => setTout(true)} className="self-start min-h-10 font-bold text-mauve underline">Voir tout le classement ({joueurs.length})</button>
      )}
      {sansJeu.length > 0 && (
        <details className="text-sm text-gray-700">
          <summary className="min-h-10 flex items-center cursor-pointer font-semibold text-mauve underline">Pas encore joué ({sansJeu.length})</summary>
          <p>{sansJeu.map((l) => `${l.prenom} ${l.nom}`).join(', ')}</p>
        </details>
      )}
    </Carte>
  )
}
