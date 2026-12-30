// Carte d'un sondage : les choix, puis (après le vote) les résultats en barres.
// Sur l'accueil pour les membres conviés ; aussi dans la page Sondages de l'admin.
import { useEffect, useState } from 'react'
import { useAuth } from '../auth/Auth'
import { dateLongue } from '../lib/dates'
import { estOuvert, monVote, resultats, voter, type Resultat, type Sondage } from '../lib/sondages'
import { Bouton, Message } from './ui'

export function CarteSondage({ sondage: s, admin = false }: { sondage: Sondage; admin?: boolean }) {
  const { profil } = useAuth()
  const ouvert = estOuvert(s)
  const [vote, setVote] = useState<number[] | null | undefined>(undefined) // undefined : chargement
  const [choix, setChoix] = useState<number[]>([])
  const [res, setRes] = useState<Resultat[] | null>(null)
  const [modifier, setModifier] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    if (!profil) return
    void monVote(s.id, profil.id).then((v) => { setVote(v); setChoix(v ?? []) })
  }, [s.id, profil])
  useEffect(() => {
    if (vote || admin) void resultats(s.id).then(setRes, () => setRes(null))
  }, [s.id, vote, admin])

  const basculer = (i: number) => setChoix((c) => s.multiple ? (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]) : [i])
  const envoyer = async () => {
    setErreur(null); setEnvoi(true)
    try { await voter(s.id, choix); setVote([...choix].sort()); setModifier(false) } catch (e) { setErreur((e as Error).message) }
    setEnvoi(false)
  }

  const voirResultats = admin || (vote && !modifier)
  const votants = res?.[0]?.votants ?? 0

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-mauve">📊 Sondage{s.multiple ? ' · plusieurs réponses possibles' : ''}</p>
        <p className="font-extrabold text-lg leading-snug text-mauve-nuit">{s.question}</p>
        <p className="text-sm text-gray-600">
          {!ouvert ? 'Sondage terminé.' : s.date_fin ? `Ouvert jusqu'au ${dateLongue(s.date_fin)}.` : 'Ouvert.'}
        </p>
      </div>

      {voirResultats && res ? (
        <ul className="flex flex-col gap-2">
          {s.choix.map((libelle, i) => {
            const voix = res.find((r) => r.choix === i)?.voix ?? 0
            const pc = votants ? Math.round((voix / votants) * 100) : 0
            const mien = vote?.includes(i)
            return (
              <li key={i} className="relative overflow-hidden rounded-xl bg-mauve-pale ring-1 ring-mauve/15">
                <span className="absolute inset-y-0 left-0 bg-mauve-clair" style={{ width: `${pc}%` }} aria-hidden="true" />
                <span className="relative flex items-center justify-between gap-2 px-3 min-h-11">
                  <span className={`font-semibold ${mien ? 'text-mauve-fonce' : 'text-gray-800'}`}>{mien && '✓ '}{libelle}</span>
                  <span className="font-bold text-mauve-fonce tabular-nums">{pc} %</span>
                </span>
              </li>
            )
          })}
          <li className="text-sm text-gray-600">{votants} vote{votants > 1 ? 's' : ''}{vote ? ' · ✓ votre réponse' : ''}</li>
        </ul>
      ) : vote !== undefined && ouvert && profil ? (
        <div className="flex flex-col gap-2" role="group" aria-label={s.question}>
          {s.choix.map((libelle, i) => {
            const coche = choix.includes(i)
            return (
              <button key={i} type="button" aria-pressed={coche} onClick={() => basculer(i)}
                className={`flex items-center gap-3 text-left min-h-12 px-3 rounded-xl font-semibold transition ring-1 ${coche ? 'bg-mauve text-white ring-mauve shadow' : 'bg-white text-gray-800 ring-mauve/30 hover:bg-mauve-pale'}`}>
                <span aria-hidden="true" className={`w-5 h-5 grid place-items-center border-2 ${s.multiple ? 'rounded-md' : 'rounded-full'} ${coche ? 'border-white bg-white text-mauve' : 'border-mauve/50'}`}>
                  {coche && <span className="text-xs font-black">✓</span>}
                </span>
                {libelle}
              </button>
            )
          })}
          <Bouton disabled={envoi || choix.length === 0} onClick={() => void envoyer()}>{envoi ? 'Envoi…' : vote ? 'Enregistrer mon nouveau vote' : 'Voter'}</Bouton>
          <p className="text-sm text-gray-600">Les résultats s'affichent après votre vote.</p>
        </div>
      ) : null}

      {vote && !modifier && ouvert && !admin && (
        <button type="button" onClick={() => setModifier(true)} className="self-start text-sm font-semibold text-mauve underline min-h-9">Changer mon vote</button>
      )}
      {erreur && <Message type="erreur">{erreur}</Message>}
    </div>
  )
}
