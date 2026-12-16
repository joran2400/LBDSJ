// Mur des photos : visible par tout le monde (visiteurs compris), les plus récentes d'abord.
// Les licenciés et sociétaires déposent leurs photos avec une légende ; elles apparaissent
// après validation par l'administrateur.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useAuth } from '../auth/Auth'
import { Visionneuse, type PhotoVue } from '../components/Visionneuse'
import { Bouton, Carte, Chargement, Message, Titre } from '../components/ui'
import { useVu } from '../lib/nouveautes'
import { MAX_LEGENDE, MAX_PHOTOS, deposer, retirer, urlPhotoMur, useMur, type PostMur } from '../lib/mur'

const formatDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })

export function Mur() {
  const { role, profil } = useAuth()
  const { posts, erreur } = useMur()
  const [vue, setVue] = useState<{ photos: PhotoVue[]; depart: number } | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const depuis = useVu('mur') // photos arrivées depuis ma dernière visite : « Nouveau »

  const validees = (posts ?? []).filter((p) => p.statut === 'validee')
  // Mes dépôts en attente (l'admin les gère dans son espace).
  const mesAttentes = (posts ?? []).filter((p) => p.statut === 'attente' && p.auteur_id === profil?.id)

  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <Titre>Mur des photos</Titre>
      <p className="text-gray-700 -mt-2">Les plus beaux moments du club, partagés par ses membres.</p>

      {role !== 'invite'
        ? <FormulaireDepot apres={(m) => setMessage(m)} />
        : <Message type="info">Licenciés et sociétaires : connectez-vous pour partager vos photos.</Message>}
      {message && <Message type="succes">{message}</Message>}

      {mesAttentes.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-mauve">En attente de validation</h2>
          {mesAttentes.map((p) => <CartePost key={p.id} post={p} ouvrir={setVue} attente />)}
        </section>
      )}

      {erreur && <Message type="erreur">{erreur}</Message>}
      {!posts && !erreur && <Chargement />}
      {posts && validees.length === 0 && <Message type="info">Aucune photo pour le moment.</Message>}
      <div className="flex flex-col gap-3">
        {validees.map((p) => <CartePost key={p.id} post={p} ouvrir={setVue}
          nouveau={!!depuis && !!p.valide_at && p.valide_at > depuis && p.auteur_id !== profil?.id} />)}
      </div>

      {vue && <Visionneuse photos={vue.photos} depart={vue.depart} fermer={() => setVue(null)} />}
    </div>
  )
}

export function CartePost({ post: p, ouvrir, attente = false, actions, nouveau = false }: {
  post: PostMur; ouvrir: (v: { photos: PhotoVue[]; depart: number }) => void; attente?: boolean; actions?: ReactNode; nouveau?: boolean
}) {
  const { role, profil } = useAuth()
  const [confirmer, setConfirmer] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const photos: PhotoVue[] = p.photos.map((c) => ({ grande: urlPhotoMur(c), legende: p.legende }))
  const peutRetirer = !actions && (role === 'admin' || p.auteur_id === profil?.id)
  const n = p.photos.length

  return (
    <Carte className={`flex flex-col gap-2.5 !p-3 ${attente ? 'ring-2 ring-amber-300' : ''}`}>
      <div className={`grid gap-1 ${n === 1 ? 'grid-cols-1' : n === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {p.photos.slice(0, n > 6 ? 5 : 6).map((c, i) => (
          <button key={c} type="button" onClick={() => ouvrir({ photos, depart: i })}
            className={`relative overflow-hidden rounded-xl bg-mauve-pale ${n === 1 ? 'aspect-[4/3]' : 'aspect-square'}`}
            aria-label={`Agrandir la photo ${i + 1} sur ${n}`}>
            <img src={urlPhotoMur(c, n > 1)} alt="" loading="lazy" className="w-full h-full object-cover" />
          </button>
        ))}
        {n > 6 && (
          <button type="button" onClick={() => ouvrir({ photos, depart: 5 })}
            className="aspect-square rounded-xl bg-mauve text-white font-extrabold text-xl">+{n - 5}</button>
        )}
      </div>
      {nouveau && <span className="self-start inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold bg-erreur text-white"><span className="w-1.5 h-1.5 rounded-full bg-white" />Nouveau</span>}
      <p className="whitespace-pre-line">{p.legende}</p>
      <p className="text-sm text-gray-600">
        {attente ? <span className="font-bold text-amber-700">⏳ En attente de validation · </span> : null}
        Par {p.auteur_nom} · {formatDate.format(new Date(p.valide_at ?? p.created_at))}
      </p>
      {actions}
      {peutRetirer && !confirmer && (
        <button type="button" onClick={() => setConfirmer(true)} className="self-start text-sm text-erreur underline min-h-8">
          Retirer {attente ? 'mon dépôt' : 'cette publication'}
        </button>
      )}
      {confirmer && (
        <div className="flex flex-wrap gap-2">
          <Bouton variante="danger" onClick={() => retirer(p).catch((e) => setErreur((e as Error).message))}>Oui, retirer</Bouton>
          <Bouton variante="secondaire" onClick={() => setConfirmer(false)}>Annuler</Bouton>
        </div>
      )}
      {erreur && <Message type="erreur">{erreur}</Message>}
    </Carte>
  )
}

function FormulaireDepot({ apres }: { apres: (message: string) => void }) {
  const { session, role } = useAuth()
  const [ouvert, setOuvert] = useState(false)
  const [fichiers, setFichiers] = useState<File[]>([])
  const [legende, setLegende] = useState('')
  const [envoi, setEnvoi] = useState<number | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  if (!ouvert) {
    return <Bouton className="self-start" onClick={() => setOuvert(true)}>📸 Partager des photos</Bouton>
  }

  const choisir = (liste: FileList | null) => {
    setErreur(null)
    const images = [...(liste ?? [])].filter((f) => f.type.startsWith('image/'))
    const tout = [...fichiers, ...images]
    if (tout.length > MAX_PHOTOS) setErreur(`${MAX_PHOTOS} photos au maximum : les suivantes sont ignorées.`)
    setFichiers(tout.slice(0, MAX_PHOTOS))
  }

  const envoyer = async (ev: FormEvent) => {
    ev.preventDefault()
    setErreur(null)
    if (!session) return
    setEnvoi(0)
    try {
      await deposer(fichiers, legende, session.user.id, setEnvoi)
      setFichiers([]); setLegende(''); setOuvert(false)
      apres(role === 'admin'
        ? 'Photos envoyées : validez-les dans l’espace administrateur pour les publier.'
        : 'Merci ! Vos photos seront visibles sur le mur dès que l’administrateur les aura validées. Vous serez prévenu.')
    } catch (e) {
      setErreur((e as Error).message)
    }
    setEnvoi(null)
  }

  return (
    <Carte>
      <form onSubmit={envoyer} className="flex flex-col gap-3" noValidate>
        <h2 className="text-lg font-extrabold text-mauve">Partager des photos</h2>
        <label className="inline-flex items-center justify-center self-start min-h-11 px-4 rounded-xl font-semibold bg-white text-mauve ring-1 ring-inset ring-mauve/40 hover:bg-mauve-clair cursor-pointer">
          {fichiers.length ? '+ Ajouter d’autres photos' : 'Choisir des photos'}
          <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { choisir(e.target.files); e.target.value = '' }} />
        </label>
        {fichiers.length > 0 && (
          <ul className="grid grid-cols-4 gap-1.5">
            {fichiers.map((f, i) => (
              <li key={i} className="relative aspect-square rounded-lg overflow-hidden bg-mauve-pale">
                <Apercu fichier={f} />
                <button type="button" onClick={() => setFichiers(fichiers.filter((_, j) => j !== i))}
                  aria-label="Retirer cette photo" className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 text-white font-bold">×</button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-1">
          <label htmlFor="legende-mur" className="font-semibold text-sm text-gray-800">Légende *</label>
          <textarea id="legende-mur" rows={3} maxLength={MAX_LEGENDE} value={legende} onChange={(e) => setLegende(e.target.value)}
            placeholder="Ex. Finale du concours de printemps, bravo à tous !"
            className="w-full min-h-11 px-3.5 py-2 rounded-xl border border-gray-300 bg-white focus:border-mauve focus:ring-2 focus:ring-mauve/20 focus:outline-none" />
          <p className="text-xs text-gray-500 text-right">{legende.length}/{MAX_LEGENDE}</p>
        </div>
        <p className="text-sm text-gray-600">Les photos sont publiées après validation par l'administrateur, et visibles par tout le monde.</p>
        {erreur && <Message type="erreur">{erreur}</Message>}
        <div className="flex flex-wrap gap-2">
          <Bouton type="submit" disabled={envoi !== null || !fichiers.length || !legende.trim()}>
            {envoi !== null ? `Envoi… ${envoi}/${fichiers.length}` : 'Envoyer'}
          </Bouton>
          <Bouton variante="secondaire" disabled={envoi !== null} onClick={() => { setOuvert(false); setFichiers([]); setErreur(null) }}>Annuler</Bouton>
        </div>
      </form>
    </Carte>
  )
}

function Apercu({ fichier }: { fichier: File }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const u = URL.createObjectURL(fichier)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [fichier])
  if (!url) return null
  return <img src={url} alt="" className="w-full h-full object-cover" />
}
