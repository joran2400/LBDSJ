// Discussion du bureau (à la manière d'un groupe WhatsApp) : messages et photos, en direct.
// Réservée aux personnes choisies par l'admin. Messages effacés au bout de 15 mois.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { ChoixInvites } from '../components/ChoixInvites'
import { IconePhoto } from '../components/Icones'
import { Visionneuse } from '../components/Visionneuse'
import { Bouton, Chargement, Message } from '../components/ui'
import {
  MAX_TEXTE, chargerAccesBureau, chargerGroupe, enregistrerAccesBureau, envoyerMessage, marquerLu, supprimerMessage,
  EMOJIS, useAccesBureau, useMessagesBureau, usePhotosBureau, useReactionsBureau, type MembreBureau, type MessageBureau, type Reaction,
} from '../lib/bureau'
import { aujourdhui } from '../lib/dates'

const heureFr = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })
const jourFr = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' })
const jourCle = new Intl.DateTimeFormat('fr-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Paris' })

function libelleJour(iso: string): string {
  const j = jourCle.format(new Date(iso))
  const auj = aujourdhui()
  const hier = new Date(auj + 'T12:00:00Z'); hier.setUTCDate(hier.getUTCDate() - 1)
  if (j === auj) return "Aujourd'hui"
  if (j === hier.toISOString().slice(0, 10)) return 'Hier'
  return jourFr.format(new Date(iso))
}

// Tout en bas de la discussion (la zone de saisie reste collée en bas, elle ne cache rien).
function descendre(doux: boolean) {
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: doux ? 'smooth' : 'instant' })
}

// Rendu du texte : retours à la ligne gardés, liens cliquables.
function TexteMessage({ texte }: { texte: string }) {
  const morceaux = texte.split(/(https?:\/\/[^\s]+)/g)
  return (
    <p className="whitespace-pre-wrap break-words">
      {morceaux.map((m, i) => (/^https?:\/\//.test(m)
        ? <a key={i} href={m} target="_blank" rel="noopener noreferrer" className="underline break-all">{m}</a>
        : m))}
    </p>
  )
}

export function Bureau() {
  const { role, profil, session } = useAuth()
  const acces = useAccesBureau()
  const { messages, erreur, ajouter, retirer } = useMessagesBureau(acces)
  const { reactions, reagir } = useReactionsBureau(acces)
  const [erreurReaction, setErreurReaction] = useState<string | null>(null)
  const [groupe, setGroupe] = useState<MembreBureau[] | null>(null)
  const [voirGroupe, setVoirGroupe] = useState(false)
  const [gerer, setGerer] = useState(false)
  const [vue, setVue] = useState<string | null>(null)
  const [choisi, setChoisi] = useState<string | null>(null) // message touché (réagir, effacer)
  const fin = useRef<HTMLDivElement>(null)
  const enBas = useRef(true)
  const [nouveauxEnBas, setNouveauxEnBas] = useState(false)

  useEffect(() => { if (acces) void chargerGroupe().then(setGroupe) }, [acces, gerer])
  useEffect(() => { document.title = 'Bureau – Boule du St Joseph' }, [])

  // On suit si l'écran est tout en bas (pour défiler tout seul à l'arrivée d'un message).
  useEffect(() => {
    const suivre = () => {
      enBas.current = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 120
      if (enBas.current) setNouveauxEnBas(false)
    }
    window.addEventListener('scroll', suivre, { passive: true })
    return () => window.removeEventListener('scroll', suivre)
  }, [])

  // Arrivée d'un message : on descend (si on était en bas, ou si c'est le mien), et c'est lu.
  const dernier = messages?.[messages.length - 1]
  const premierAffichage = useRef(true)
  useLayoutEffect(() => {
    if (!dernier) return
    if (premierAffichage.current || enBas.current || dernier.auteur_id === profil?.id) {
      descendre(!premierAffichage.current)
      premierAffichage.current = false
    } else setNouveauxEnBas(true)
  }, [dernier?.id, dernier, profil?.id])
  useEffect(() => {
    if (!acces) return
    const lu = () => { if (document.visibilityState === 'visible') void marquerLu() }
    lu()
    document.addEventListener('visibilitychange', lu)
    return () => document.removeEventListener('visibilitychange', lu)
  }, [acces, dernier?.id])

  const nomDe = (id: string) => (id === profil?.id ? 'Vous' : groupe?.find((g) => g.profile_id === id)?.prenom ?? 'Ancien membre')

  // Palette ouverte : toucher ailleurs la referme.
  useEffect(() => {
    if (!choisi) return
    const ailleurs = (e: PointerEvent) => {
      if (!(e.target as Element).closest('[data-message="ouvert"]')) setChoisi(null)
    }
    document.addEventListener('pointerdown', ailleurs)
    return () => document.removeEventListener('pointerdown', ailleurs)
  }, [choisi])

  const photos = useMemo(() => (messages ?? []).filter((m) => m.photo).flatMap((m) => [m.photo!, m.photo!.replace(/\.jpg$/, '-mini.jpg')]), [messages])
  const urls = usePhotosBureau(photos)

  if (role === 'invite') return <Navigate to="/connexion" replace />
  if (!acces && role !== 'admin') {
    return <Message type="info">La discussion du bureau est réservée aux personnes choisies par l'administrateur.</Message>
  }

  // Regroupement : séparateur de jour, nom affiché au premier message d'une série.
  const lignes: ({ type: 'jour'; libelle: string } | { type: 'message'; m: MessageBureau; nom: boolean })[] = []
  let jourPrec = ''
  let auteurPrec: string | null = null
  for (const m of messages ?? []) {
    const j = jourCle.format(new Date(m.created_at))
    if (j !== jourPrec) { lignes.push({ type: 'jour', libelle: libelleJour(m.created_at) }); jourPrec = j; auteurPrec = null }
    lignes.push({ type: 'message', m, nom: m.auteur_id !== auteurPrec })
    auteurPrec = m.auteur_id
  }

  return (
    <div className="flex flex-col gap-2 max-w-2xl mx-auto min-h-[calc(100dvh-4rem-env(safe-area-inset-top))]">
      {/* En-tête du groupe */}
      <div style={{ top: 'calc(4rem + env(safe-area-inset-top))' }}
        data-entete-bureau className="sticky z-20 -mx-4 px-4 py-2 bg-mauve-pale/95 backdrop-blur border-b border-mauve/10 flex items-center gap-3">
        <span className="w-10 h-10 rounded-full bg-gradient-to-br from-mauve to-mauve-fonce text-white grid place-items-center text-lg shrink-0" aria-hidden="true">💬</span>
        <button type="button" onClick={() => setVoirGroupe(!voirGroupe)} className="flex-1 min-w-0 text-left min-h-11">
          <h1 id="titre-page" tabIndex={-1} className="font-extrabold text-mauve-nuit leading-tight focus:outline-none">Bureau</h1>
          <p className="text-xs text-gray-600 truncate">
            {groupe ? groupe.map((g) => g.prenom).join(', ') : 'Chargement…'}
          </p>
        </button>
        {role === 'admin' && (
          <button type="button" onClick={() => setGerer(!gerer)} className="min-h-10 px-3 rounded-full text-sm font-bold text-mauve ring-1 ring-mauve/30 bg-white shrink-0">
            {gerer ? 'Fermer' : 'Accès'}
          </button>
        )}
      </div>

      {voirGroupe && groupe && (
        <div className="rounded-2xl bg-white ring-1 ring-mauve/10 p-3 text-sm">
          <p className="font-bold text-mauve mb-1">{groupe.length} membre{groupe.length > 1 ? 's' : ''} du groupe</p>
          <ul className="columns-2 gap-4">{groupe.map((g) => <li key={g.profile_id}>{g.prenom} {g.nom}{g.admin ? ' (admin)' : ''}</li>)}</ul>
        </div>
      )}
      {gerer && <GererAcces fermer={() => setGerer(false)} />}

      <p className="self-center text-center text-xs text-gray-600 bg-white/70 rounded-full px-3 py-1 mt-1">
        🔒 Réservé au bureau · les messages sont effacés au bout de 15 mois
      </p>

      {erreur && <Message type="erreur">{erreur}</Message>}
      {erreurReaction && <Message type="erreur">{erreurReaction}</Message>}
      {!messages && !erreur && <Chargement />}
      {messages?.length === 0 && <p className="text-center text-gray-600 py-6">Aucun message pour le moment. Écrivez le premier !</p>}

      {/* Messages */}
      <ol className="sans-selection flex flex-col gap-1 pb-2">
        {lignes.map((l, i) => l.type === 'jour' ? (
          <li key={`j${i}`} className="self-center my-2 text-xs font-bold text-mauve-fonce bg-mauve-clair rounded-full px-3 py-1 first-letter:uppercase">{l.libelle}</li>
        ) : (
          <Bulle key={l.m.id} m={l.m} moi={l.m.auteur_id === profil?.id} nom={l.nom}
            urlMini={l.m.photo ? urls[l.m.photo.replace(/\.jpg$/, '-mini.jpg')] : undefined}
            ouvrirPhoto={() => l.m.photo && urls[l.m.photo] && setVue(urls[l.m.photo])}
            choisi={choisi === l.m.id} choisir={() => setChoisi(choisi === l.m.id ? null : l.m.id)}
            peutEffacer={l.m.auteur_id === profil?.id || role === 'admin'}
            effacer={async () => { await supprimerMessage(l.m); retirer(l.m.id); setChoisi(null) }}
            reactions={reactions.filter((r) => r.message_id === l.m.id)} monId={profil?.id} nomDe={nomDe}
            reagir={(e) => {
              if (!profil) return
              setChoisi(null); setErreurReaction(null)
              reagir(l.m.id, profil.id, e).catch((err: Error) => setErreurReaction(err.message))
            }} />
        ))}
      </ol>
      <div ref={fin} className="h-px" />

      {nouveauxEnBas && (
        <button type="button" onClick={() => descendre(true)}
          className="fixed z-30 left-1/2 -translate-x-1/2 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] rounded-full bg-mauve text-white font-bold text-sm px-4 py-2 shadow-lg">
          ↓ Nouveaux messages
        </button>
      )}

      {session && <Saisie authUserId={session.user.id} apresEnvoi={ajouter} />}
      {vue && <Visionneuse photos={[{ grande: vue }]} depart={0} fermer={() => setVue(null)} />}
    </div>
  )
}

// Appui long (environ une demi-seconde) sur un message : ouvre les réactions et la suppression.
// Un simple toucher ne fait rien (sauf sur une photo, qui s'agrandit) ; faire défiler annule l'appui.
function useAppuiLong(action: () => void) {
  const minuteur = useRef<number | undefined>(undefined)
  const depart = useRef<{ x: number; y: number } | null>(null)
  const [appuye, setAppuye] = useState(false)
  const declenche = useRef(false) // l'appui long a eu lieu : on ignore le « toucher » qui suit
  const annuler = () => { window.clearTimeout(minuteur.current); depart.current = null; setAppuye(false) }
  useEffect(() => () => window.clearTimeout(minuteur.current), [])
  const gestes = {
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.button !== 0) return
      depart.current = { x: e.clientX, y: e.clientY }
      declenche.current = false
      setAppuye(true)
      window.clearTimeout(minuteur.current)
      minuteur.current = window.setTimeout(() => {
        depart.current = null
        declenche.current = true
        setAppuye(false)
        navigator.vibrate?.(30)
        action()
      }, 450)
    },
    onPointerMove: (e: ReactPointerEvent) => {
      const d = depart.current
      if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) annuler()
    },
    onPointerUp: annuler,
    onPointerCancel: annuler,
    onPointerLeave: annuler,
    onClickCapture: (e: ReactMouseEvent) => {
      if (declenche.current) { e.preventDefault(); e.stopPropagation(); declenche.current = false }
    },
    // Pas de menu « Copier / Enregistrer l'image » du téléphone pendant l'appui.
    onContextMenu: (e: ReactMouseEvent) => e.preventDefault(),
  }
  return { appuye, gestes }
}

function Bulle({ m, moi, nom, urlMini, ouvrirPhoto, choisi, choisir, peutEffacer, effacer, reactions, monId, nomDe, reagir }: {
  m: MessageBureau; moi: boolean; nom: boolean; urlMini?: string; ouvrirPhoto: () => void
  choisi: boolean; choisir: () => void; peutEffacer: boolean; effacer: () => Promise<void>
  reactions: Reaction[]; monId?: string; nomDe: (id: string) => string; reagir: (emoji: string) => void
}) {
  const [erreur, setErreur] = useState(false)
  const [confirmer, setConfirmer] = useState(false)
  const [copie, setCopie] = useState(false)
  const bulle = useRef<HTMLDivElement>(null)
  // La palette s'affiche AU-DESSUS du message, par-dessus les messages précédents (le message
  // ne bouge pas). Si le message est tout en haut de l'écran, elle passe en dessous.
  const [dessous, setDessous] = useState(false)
  const ouvrir = () => {
    window.getSelection()?.removeAllRanges()
    const haut = bulle.current?.getBoundingClientRect().top ?? 999
    const entete = document.querySelector('[data-entete-bureau]')?.getBoundingClientRect().bottom ?? 120
    setDessous(haut - entete < 150)
    setConfirmer(false); setCopie(false)
    choisir()
  }
  const { appuye, gestes } = useAppuiLong(ouvrir)
  // Réactions regroupées par émoticône, dans l'ordre de la palette.
  const groupes = EMOJIS.map((e) => ({ e, qui: reactions.filter((r) => r.emoji === e) })).filter((g) => g.qui.length)
  const mienne = reactions.find((r) => r.profile_id === monId)?.emoji
  const copier = async () => {
    try { await navigator.clipboard.writeText(m.texte ?? ''); setCopie(true) } catch { /* copie impossible sur ce navigateur */ }
  }
  return (
    <li data-message={choisi ? 'ouvert' : undefined}
      className={`relative flex flex-col ${moi ? 'items-end' : 'items-start'} ${nom ? 'mt-1.5' : ''} ${choisi ? 'z-10' : ''}`}>
      {/* Palette d'émoticônes (et copie, suppression) : flotte au-dessus du message, sans le déplacer */}
      {choisi && (
        <div onContextMenu={(e) => e.preventDefault()}
          className={`absolute ${dessous ? 'top-full mt-1' : 'bottom-full mb-1'} ${moi ? 'right-0 items-end' : 'left-0 items-start'} z-10 flex flex-col gap-1 w-max max-w-[calc(100vw-1.5rem)] anim-fondu`}>
          <div className="flex items-center gap-0.5 rounded-full bg-white shadow-xl ring-1 ring-mauve/15 px-1.5 py-1"
            role="toolbar" aria-label="Réagir au message">
            {EMOJIS.map((e) => (
              <button key={e} type="button" onClick={() => reagir(e)} aria-label={`Réagir ${e}`} aria-pressed={mienne === e}
                className={`w-10 h-10 grid place-items-center rounded-full text-2xl active:scale-90 transition ${mienne === e ? 'bg-mauve-clair' : 'hover:bg-mauve-pale'}`}>
                {e}
              </button>
            ))}
            {m.texte && (
              <button type="button" aria-label="Copier le texte" onClick={() => void copier()}
                className="w-10 h-10 grid place-items-center rounded-full text-mauve hover:bg-mauve-pale">
                {copie ? <span className="text-lg font-bold" aria-hidden="true">✓</span> : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" />
                  </svg>
                )}
              </button>
            )}
            {peutEffacer && (
              <button type="button" aria-label="Supprimer ce message" onClick={() => setConfirmer(true)}
                className="w-10 h-10 grid place-items-center rounded-full text-erreur hover:bg-red-50">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                </svg>
              </button>
            )}
          </div>
          {groupes.length > 0 && (
            <p className="rounded-xl bg-white shadow-lg ring-1 ring-mauve/15 px-3 py-1.5 text-xs text-gray-700 max-w-72">
              {groupes.map((g) => `${g.e} ${g.qui.map((r) => nomDe(r.profile_id)).join(', ')}`).join(' · ')}
            </p>
          )}
          {confirmer && (
            <div className="rounded-xl bg-white shadow-lg ring-1 ring-erreur/30 px-3 py-1 flex flex-wrap items-center gap-x-3 text-sm">
              <span className="text-gray-700">Supprimer pour tout le monde ?</span>
              <button type="button" onClick={() => effacer().catch(() => setErreur(true))} className="font-bold text-erreur underline min-h-9">
                {erreur ? 'Échec : vérifiez votre connexion et réessayez' : 'Supprimer'}
              </button>
              <button type="button" onClick={() => setConfirmer(false)} className="font-semibold text-mauve underline min-h-9">Annuler</button>
            </div>
          )}
        </div>
      )}
      <div ref={bulle} role="button" tabIndex={0} {...gestes} onKeyDown={(e) => { if (e.key === 'Enter') ouvrir() }}
        aria-label="Rester appuyé pour réagir, copier ou supprimer"
        className={`max-w-[85%] rounded-2xl px-3 py-1.5 shadow-sm transition-transform duration-300 ${appuye ? 'scale-[.96]' : ''} ${moi
          ? 'bg-mauve text-white rounded-br-md'
          : 'bg-white text-gray-900 ring-1 ring-mauve/10 rounded-bl-md'} ${choisi ? 'ring-2 ring-mauve-fonce' : ''}`}>
        {nom && !moi && <p className="text-xs font-bold text-mauve mb-0.5">{m.auteur_nom}</p>}
        {m.photo && (
          <button type="button" onClick={(e) => { e.stopPropagation(); ouvrirPhoto() }} className="block -mx-1.5 mt-0.5 mb-1"
            aria-label="Agrandir la photo">
            {urlMini
              ? <img src={urlMini} alt="" draggable={false} className="rounded-xl max-h-72 w-auto object-cover" loading="lazy" />
              : <span className="block w-48 h-36 rounded-xl bg-black/10 animate-pulse" />}
          </button>
        )}
        {m.texte && <TexteMessage texte={m.texte} />}
        <p className={`text-[10px] text-right -mb-0.5 ${moi ? 'text-white/75' : 'text-gray-500'}`}>{heureFr.format(new Date(m.created_at))}</p>
      </div>
      {/* Réactions sous la bulle : toucher une pastille ajoute / retire la sienne */}
      {groupes.length > 0 && (
        <div className={`-mt-1.5 flex flex-wrap gap-1 ${moi ? 'mr-2 justify-end' : 'ml-2'}`}>
          {groupes.map((g) => (
            <button key={g.e} type="button" onClick={() => reagir(g.e)} onContextMenu={(e) => e.preventDefault()}
              title={g.qui.map((r) => nomDe(r.profile_id)).join(', ')}
              aria-label={`${g.e} : ${g.qui.map((r) => nomDe(r.profile_id)).join(', ')}`}
              className={`h-7 px-2 rounded-full text-sm flex items-center gap-1 shadow-sm ring-1 ${g.qui.some((r) => r.profile_id === monId)
                ? 'bg-mauve-clair ring-mauve/40' : 'bg-white ring-mauve/15'}`}>
              <span>{g.e}</span>{g.qui.length > 1 && <span className="text-xs font-bold text-mauve-fonce">{g.qui.length}</span>}
            </button>
          ))}
        </div>
      )}
    </li>
  )
}

// Zone de saisie, collée en bas de l'écran (au-dessus de la barre de navigation sur téléphone).
function Saisie({ authUserId, apresEnvoi }: { authUserId: string; apresEnvoi: (m: MessageBureau) => void }) {
  const [texte, setTexte] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [apercu, setApercu] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const zone = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!photo) { setApercu(null); return }
    const u = URL.createObjectURL(photo)
    setApercu(u)
    return () => URL.revokeObjectURL(u)
  }, [photo])

  const choisirPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f?.type.startsWith('image/')) setPhoto(f)
    e.target.value = '' // pour pouvoir reprendre la même photo
  }

  // La zone de texte grandit avec le message (5 lignes au plus).
  useLayoutEffect(() => {
    const z = zone.current
    if (!z) return
    z.style.height = 'auto'
    z.style.height = `${Math.min(z.scrollHeight, 140)}px`
  }, [texte])

  const envoyer = async (e?: FormEvent) => {
    e?.preventDefault()
    if (envoi || (!texte.trim() && !photo)) return
    setEnvoi(true); setErreur(null)
    try {
      const m = await envoyerMessage(texte, photo, authUserId)
      apresEnvoi(m)
      setTexte(''); setPhoto(null)
      zone.current?.focus()
    } catch (err) {
      setErreur((err as Error).message)
    }
    setEnvoi(false)
  }

  // Sur ordinateur : Entrée envoie, Maj + Entrée va à la ligne.
  const touche = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); void envoyer() }
  }

  return (
    <form onSubmit={envoyer}
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + .5rem)' }}
      className="sticky bottom-0 z-20 -mx-4 mt-auto px-3 pt-2 bg-mauve-pale/95 backdrop-blur border-t border-mauve/10">
      {erreur && <p className="text-sm font-semibold text-erreur mb-1" role="alert">{erreur}</p>}
      {apercu && (
        <div className="relative inline-block mb-2">
          <img src={apercu} alt="Photo à envoyer" className="h-24 rounded-xl ring-1 ring-mauve/20" />
          <button type="button" onClick={() => setPhoto(null)} aria-label="Retirer la photo"
            className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-black/70 text-white font-bold">×</button>
        </div>
      )}
      <div className="flex items-end gap-1.5">
        {/* Appareil photo : téléphones et tablettes seulement (sur ordinateur, ce serait le même bouton que la galerie) */}
        <label className="w-11 h-11 shrink-0 hidden pointer-coarse:grid place-items-center rounded-full bg-white text-mauve ring-1 ring-mauve/30 cursor-pointer" aria-label="Prendre une photo">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" />
          </svg>
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={choisirPhoto} />
        </label>
        <label className="w-11 h-11 shrink-0 grid place-items-center rounded-full bg-white text-mauve ring-1 ring-mauve/30 cursor-pointer" aria-label="Choisir une photo de la galerie">
          <IconePhoto taille={22} />
          <input type="file" accept="image/*" className="sr-only" onChange={choisirPhoto} />
        </label>
        <textarea ref={zone} rows={1} value={texte} maxLength={MAX_TEXTE} onChange={(e) => setTexte(e.target.value)} onKeyDown={touche}
          placeholder="Message" aria-label="Votre message"
          className="flex-1 min-h-11 max-h-36 resize-none px-4 py-2.5 rounded-3xl border border-gray-300 bg-white focus:border-mauve focus:ring-2 focus:ring-mauve/20 focus:outline-none" />
        <button type="submit" disabled={envoi || (!texte.trim() && !photo)} aria-label="Envoyer"
          className="w-11 h-11 shrink-0 grid place-items-center rounded-full bg-mauve text-white shadow disabled:opacity-40 active:scale-95">
          {envoi
            ? <span className="w-5 h-5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
            : <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 20l18-8L3 4v6l12 2-12 2z" /></svg>}
        </button>
      </div>
    </form>
  )
}

// Admin : qui a accès à la discussion.
function GererAcces({ fermer }: { fermer: () => void }) {
  const [choisis, setChoisis] = useState<string[] | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  useEffect(() => { void chargerAccesBureau().then(setChoisis) }, [])
  if (!choisis) return <Chargement />
  const enregistrer = async () => {
    setEnvoi(true); setErreur(null)
    try { await enregistrerAccesBureau(choisis); fermer() } catch (e) { setErreur((e as Error).message) }
    setEnvoi(false)
  }
  return (
    <div className="rounded-2xl bg-white ring-1 ring-mauve/10 p-4 flex flex-col gap-3">
      <h2 className="font-extrabold text-mauve">Qui a accès à la discussion ?</h2>
      <p className="text-sm text-gray-600">Vous en faites toujours partie. Les personnes cochées voient tous les messages et reçoivent les notifications.</p>
      <ChoixInvites choisis={choisis} changer={setChoisis} />
      {erreur && <Message type="erreur">{erreur}</Message>}
      <Bouton disabled={envoi} onClick={enregistrer}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</Bouton>
    </div>
  )
}
