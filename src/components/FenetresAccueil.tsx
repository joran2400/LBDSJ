// Fenêtres montrées une seule fois à chaque membre (retenu sur son compte, table « deja_vus ») :
//  - à la toute première connexion : une visite guidée en 4 écrans ;
//  - dès qu'un badge est gagné : « Bravo, nouveau badge ! ».
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/Auth'
import { EVENEMENT_QUIZ, lireMesBadges, trierBadges, type Badge } from '../lib/badges'
import { supabase } from '../lib/supabase'
import { Bouton, Fenetre } from './ui'

const VISITE = 'visite-guidee'
const cleBadge = (b: Badge) => `badge:${b.nom}`
export const EVENEMENT_VISITE = 'lbdsj-visite-guidee' // « Revoir la visite guidée » (Mon compte)

export function FenetresAccueil() {
  const { profil, role } = useAuth()
  const moi = role !== 'invite' ? profil?.id ?? null : null
  const [visite, setVisite] = useState(false)
  const [badges, setBadges] = useState<Badge[]>([])
  const dernier = useRef(0)

  const verifier = useCallback(async () => {
    if (!moi || !navigator.onLine) return
    dernier.current = Date.now()
    const [{ data, error }, compteurs] = await Promise.all([supabase.from('deja_vus').select('cle'), lireMesBadges()])
    if (error) return
    const vus = new Set((data as { cle: string }[]).map((x) => x.cle))
    setVisite((v) => v || !vus.has(VISITE))
    if (compteurs) setBadges(trierBadges(compteurs).obtenus.filter((b) => !vus.has(cleBadge(b))))
  }, [moi])

  useEffect(() => {
    setVisite(false); setBadges([])
    if (!moi) return
    // Un petit délai : la visite du jour est d'abord notée (badges « Application ouverte… »).
    const t = setTimeout(() => void verifier(), 2000)
    // Retour dans l'application : on revérifie (au plus toutes les 5 minutes).
    const retour = () => { if (document.visibilityState === 'visible' && Date.now() - dernier.current > 5 * 60_000) void verifier() }
    const quiz = () => void verifier()
    const revoir = () => setVisite(true)
    document.addEventListener('visibilitychange', retour)
    window.addEventListener(EVENEMENT_QUIZ, quiz)
    window.addEventListener(EVENEMENT_VISITE, revoir)
    return () => {
      clearTimeout(t)
      document.removeEventListener('visibilitychange', retour)
      window.removeEventListener(EVENEMENT_QUIZ, quiz)
      window.removeEventListener(EVENEMENT_VISITE, revoir)
    }
  }, [moi, verifier])

  const noter = (cles: string[]) => {
    if (moi) void supabase.from('deja_vus').upsert(cles.map((cle) => ({ profile_id: moi, cle })), { onConflict: 'profile_id,cle', ignoreDuplicates: true }).then(() => undefined)
  }

  if (visite) return <VisiteGuidee prenom={profil?.prenom ?? ''} fermer={() => { noter([VISITE]); setVisite(false) }} />
  if (badges.length) return <NouveauxBadges badges={badges} fermer={() => { noter(badges.map(cleBadge)); setBadges([]) }} />
  return null
}

function NouveauxBadges({ badges, fermer }: { badges: Badge[]; fermer: () => void }) {
  return (
    <Fenetre titre={badges.length > 1 ? `Bravo, ${badges.length} nouveaux badges !` : 'Bravo, nouveau badge !'}>
      <Confettis />
      <ul className={badges.length > 1 ? 'grid grid-cols-2 gap-2.5' : 'flex justify-center'}>
        {badges.map((b) => (
          <li key={b.nom} className="anim-badge flex flex-col items-center text-center gap-1 rounded-2xl p-4 bg-gradient-to-b from-amber-50 to-mauve-pale ring-1 ring-amber-200">
            <span className={badges.length > 1 ? 'text-4xl' : 'text-6xl'} aria-hidden="true">{b.icone}</span>
            <span className="font-extrabold leading-tight text-mauve-nuit">{b.nom}</span>
            <span className="text-sm text-gray-600">{b.detail}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-center text-gray-600">Tous vos badges sont en bas de « Mon compte ».</p>
      <Bouton pleineLargeur onClick={fermer}>Super !</Bouton>
    </Fenetre>
  )
}

const COULEURS = ['#7B2D8E', '#F5B301', '#B2589F', '#2E9E5B', '#43308F']
function Confettis() {
  return (
    <div className="confettis" aria-hidden="true">
      {Array.from({ length: 24 }, (_, i) => (
        <span key={i} style={{ left: `${(i * 37) % 100}%`, background: COULEURS[i % COULEURS.length], animationDelay: `${(i % 8) * 0.12}s` }} />
      ))}
    </div>
  )
}

const ETAPES = [
  { icone: '👋', titre: 'Bienvenue au club !', texte: "L'accueil montre l'actualité du club, les raccourcis vers chaque rubrique et les prochaines dates. Un point rouge signale une nouveauté." },
  { icone: '📅', titre: 'Le calendrier', texte: 'Tous les concours et événements. Touchez une date pour voir les détails, puis inscrivez-vous. Vos demandes sont dans « Mes inscriptions ».' },
  { icone: '🏟️', titre: 'La vie du club', texte: 'Dites quand vous venez au Boulodrome, partagez vos photos sur le Mur, relisez les Archives et jouez au quiz pour gagner des badges.' },
  { icone: '🔔', titre: 'Ne rien manquer', texte: "Activez les notifications sur l'accueil ou dans « Mon compte ». Le bouton ☰ en haut à droite ouvre toutes les rubriques. Une question ? Page « Contact »." },
]

function VisiteGuidee({ prenom, fermer }: { prenom: string; fermer: () => void }) {
  const [n, setN] = useState(0)
  const e = ETAPES[n], derniere = n === ETAPES.length - 1
  return (
    <Fenetre titre={n === 0 && prenom ? `Bienvenue ${prenom} !` : e.titre} icone={e.icone}>
      <p className="text-center text-gray-700 min-h-28" aria-live="polite">{e.texte}</p>
      <p className="flex justify-center gap-1.5" role="img" aria-label={`Étape ${n + 1} sur ${ETAPES.length}`}>
        {ETAPES.map((x, i) => <span key={x.titre} className={`h-2 rounded-full transition-all ${i === n ? 'w-6 bg-mauve' : 'w-2 bg-mauve/25'}`} />)}
      </p>
      <Bouton pleineLargeur onClick={derniere ? fermer : () => setN(n + 1)}>{derniere ? "C'est parti !" : 'Suivant'}</Bouton>
      {!derniere && <button type="button" onClick={fermer} className="min-h-10 text-sm font-semibold text-mauve underline">Passer la visite</button>}
    </Fenetre>
  )
}
