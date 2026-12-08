// Écran de connexion : e-mail + mot de passe, ou « Entrer en invité ».
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { Bouton, Champ, Message } from '../components/ui'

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

  const invite = () => {
    entrerEnInvite()
    naviguer('/', { replace: true })
  }

  return (
    <div className="min-h-dvh flex flex-col bg-mauve-pale">
      {/* Bandeau mauve avec le logo */}
      <div className="bg-gradient-to-b from-mauve-nuit via-mauve-fonce to-mauve text-white text-center px-4 pt-10 pb-16 rounded-b-[2.5rem]"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 2.5rem)' }}>
        <img src="/logo.jpg" alt="Logo de La Boule du St Joseph, Mauves"
          className="w-28 h-28 mx-auto rounded-full bg-white object-contain ring-4 ring-white/30 shadow-xl" />
        <h1 className="text-2xl font-extrabold tracking-tight mt-4">La Boule du St Joseph</h1>
        <p className="text-white/80 text-sm font-semibold">Boule lyonnaise · Mauves</p>
      </div>

      <div className="w-full max-w-md mx-auto px-4 -mt-10 flex flex-col gap-4 pb-8">
        <form onSubmit={valider} className="rounded-3xl bg-white p-5 shadow-xl shadow-mauve-nuit/10 ring-1 ring-mauve/10 flex flex-col gap-3.5" noValidate>
          <h2 className="text-lg font-extrabold text-mauve-nuit">Connexion des membres</h2>
          {session && profil && !profil.actif && (
            <Message type="erreur">Ce compte est désactivé. Contactez l'administrateur.</Message>
          )}
          <Champ libelle="Adresse e-mail" type="email" autoComplete="email" inputMode="email"
            value={email} onChange={(e) => setEmail(e.target.value)} />
          <Champ libelle="Mot de passe" type={voir ? 'text' : 'password'} autoComplete="current-password"
            value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} />
          <button type="button" onClick={() => setVoir(!voir)} className="self-start min-h-11 -my-1 text-sm text-mauve font-semibold underline">
            {voir ? 'Cacher le mot de passe' : 'Afficher le mot de passe'}
          </button>
          {erreur && <Message type="erreur">{erreur}</Message>}
          <Bouton type="submit" pleineLargeur disabled={envoi}>{envoi ? 'Connexion…' : 'Se connecter'}</Bouton>
          <p className="text-sm text-gray-600">
            Mot de passe oublié ? Demandez-en un nouveau à l'administrateur (page Contact).
          </p>
        </form>

        <div className="flex flex-col gap-3">
          {/* Demande de compte sociétaire, bien visible */}
          <Link to="/demande-compte"
            className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-md shadow-mauve/10 ring-2 ring-mauve/30 hover:ring-mauve active:scale-[.99] transition">
            <span className="w-12 h-12 shrink-0 rounded-xl bg-mauve text-white grid place-items-center text-2xl font-bold" aria-hidden="true">+</span>
            <span className="flex-1 min-w-0">
              <span className="block text-lg font-extrabold text-mauve-nuit leading-tight">Créer mon compte sociétaire</span>
              <span className="block text-sm text-gray-600">Vous êtes sociétaire et n'avez pas encore de compte ? C'est ici.</span>
            </span>
            <span className="text-mauve text-2xl font-bold" aria-hidden="true">›</span>
          </Link>
          <Bouton variante="secondaire" pleineLargeur onClick={invite}>Entrer en invité</Bouton>
        </div>
      </div>
    </div>
  )
}
