// Écran de connexion : e-mail + mot de passe, ou « Entrer en visiteur ».
// Tout tient sur un écran de téléphone, sans faire défiler.
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { IconeOeil, IconeOeilBarre } from '../components/Icones'
import { Bouton, Champ, Message } from '../components/ui'
import { detecterNavigateur, estInstallee } from '../lib/navigateur'

export function Connexion() {
  const { session, profil, seConnecter, entrerEnInvite } = useAuth()
  const naviguer = useNavigate()
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [voir, setVoir] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  // Déjà connecté : on va à l'accueil.
  if (session && profil?.actif) return <Navigate to="/" replace />

  const valider = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null)
    if (!email.trim() || !motDePasse) { setErreur('Indiquez votre e-mail et votre mot de passe.'); return }
    setEnvoi(true)
    const err = await seConnecter(email, motDePasse)
    setEnvoi(false)
    if (err) setErreur(err)
    else naviguer('/', { replace: true })
  }

  const visiteur = () => {
    entrerEnInvite()
    naviguer('/', { replace: true })
  }

  return (
    <div className="min-h-dvh flex flex-col bg-mauve-pale [--haut:1rem] [@media(min-height:760px)]:[--haut:3rem]">
      {/* Bandeau mauve avec le logo */}
      <div className="bg-gradient-to-b from-mauve-nuit via-mauve-fonce to-mauve text-white px-4 pb-11 [@media(min-height:760px)]:pb-16 rounded-b-[2rem]"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + var(--haut))' }}>
        <div className="flex items-center justify-center gap-3">
          <img src="/logo.jpg" alt="Logo de La Boule du St Joseph, Mauves"
            className="w-16 h-16 [@media(min-height:760px)]:w-24 [@media(min-height:760px)]:h-24 rounded-full bg-white object-contain ring-4 ring-white/30 shadow-xl" />
          <div>
            <h1 className="text-xl font-extrabold tracking-tight leading-tight">La Boule du St Joseph</h1>
            <p className="text-white/80 text-sm font-semibold">Boule lyonnaise · Mauves</p>
          </div>
        </div>
      </div>

      <div className="w-full max-w-md mx-auto px-4 -mt-8 flex flex-col gap-3 [@media(min-height:760px)]:gap-5 pb-4">
        <form onSubmit={valider} className="rounded-3xl bg-white p-4 [@media(min-height:760px)]:p-5 shadow-xl shadow-mauve-nuit/10 ring-1 ring-mauve/10 flex flex-col gap-3 [@media(min-height:760px)]:gap-4" noValidate>
          <h2 className="text-lg font-extrabold text-mauve-nuit leading-tight">
            Connexion des membres <span className="block text-sm font-semibold text-gray-600">(licenciés et sociétaires)</span>
          </h2>
          {session && profil && !profil.actif && (
            <Message type="erreur">Ce compte est désactivé. Contactez l'administrateur.</Message>
          )}
          <Champ libelle="Adresse e-mail" type="email" autoComplete="email" inputMode="email"
            value={email} onChange={(e) => setEmail(e.target.value)} />
          <div className="flex flex-col gap-1">
            <label htmlFor="mot-de-passe" className="font-semibold text-sm text-gray-800">Mot de passe</label>
            <div className="relative">
              <input id="mot-de-passe" type={voir ? 'text' : 'password'} autoComplete="current-password"
                value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)}
                className="w-full min-h-11 pl-3.5 pr-12 py-2 rounded-xl border border-gray-300 bg-white focus:border-mauve focus:ring-2 focus:ring-mauve/20 focus:outline-none" />
              <button type="button" onClick={() => setVoir(!voir)}
                aria-label={voir ? 'Cacher le mot de passe' : 'Afficher le mot de passe'} aria-pressed={voir}
                className="absolute inset-y-0 right-0 w-12 grid place-items-center text-gray-500 hover:text-mauve rounded-r-xl">
                {voir ? <IconeOeilBarre taille={22} /> : <IconeOeil taille={22} />}
              </button>
            </div>
            <Link to="/mot-de-passe-oublie" className="self-end min-h-9 flex items-center text-sm text-mauve font-semibold underline">
              Mot de passe oublié ?
            </Link>
          </div>
          {erreur && <Message type="erreur">{erreur}</Message>}
          <Bouton type="submit" pleineLargeur disabled={envoi}>{envoi ? 'Connexion…' : 'Se connecter'}</Bouton>
        </form>

        {/* Demande de compte sociétaire */}
        <Link to="/demande-compte"
          className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-md shadow-mauve/10 ring-2 ring-mauve/30 hover:ring-mauve active:scale-[.99] transition">
          <span className="w-10 h-10 shrink-0 rounded-xl bg-mauve text-white grid place-items-center text-2xl font-bold" aria-hidden="true">+</span>
          <span className="flex-1 min-w-0">
            <span className="block font-extrabold text-mauve-nuit leading-tight">Créer mon compte sociétaire</span>
            <span className="block text-xs text-gray-600 leading-snug mt-0.5">
              Pour pouvoir créer votre compte sociétaire, vous devez avoir adhéré auprès du secrétariat et être à jour
              de votre cotisation annuelle. Vous ne pouvez pas faire cette démarche en ligne.
            </span>
          </span>
          <span className="text-mauve text-2xl font-bold" aria-hidden="true">›</span>
        </Link>

        {/* Visiteur : grand bouton bien visible */}
        <button type="button" onClick={visiteur}
          className="w-full min-h-14 rounded-2xl bg-mauve-nuit text-white text-lg font-extrabold shadow-lg shadow-mauve-nuit/20 hover:bg-mauve-fonce active:scale-[.99] transition">
          Entrer en visiteur
        </button>

        {/* Pas encore installée : lien vers les étapes adaptées au navigateur */}
        {!estInstallee() && (
          <Link to="/installer"
            className={`flex items-center gap-3 rounded-2xl p-3 ring-1 active:scale-[.99] transition ${detecterNavigateur().nom === 'integre'
              ? 'bg-red-50 ring-erreur/40' : 'bg-white/70 ring-mauve/20'}`}>
            <span className="text-2xl" aria-hidden="true">📲</span>
            <span className="flex-1 text-sm">
              <b className="text-mauve-nuit">Installer l'application sur mon téléphone</b>
              {detecterNavigateur().nom === 'integre' && (
                <span className="block text-erreur font-semibold">Vous êtes dans le navigateur d'une autre application : ouvrez la page dans votre navigateur habituel.</span>
              )}
            </span>
            <span className="text-mauve text-xl font-bold" aria-hidden="true">›</span>
          </Link>
        )}
      </div>
    </div>
  )
}
