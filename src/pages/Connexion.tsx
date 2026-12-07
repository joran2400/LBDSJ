// Écran de connexion : e-mail + mot de passe, ou « Entrer en invité ».
import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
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
    <div className="min-h-dvh flex flex-col items-center px-4 py-8 bg-white">
      <img src="/logo.jpg" alt="Logo de La Boule du St Joseph, Mauves" className="w-44 h-44 object-contain" />
      <h1 className="text-2xl font-bold text-mauve text-center mt-3">La Boule du St Joseph</h1>
      <p className="text-gray-700 mb-6">Mauves</p>

      <form onSubmit={valider} className="w-full max-w-md flex flex-col gap-4" noValidate>
        {session && profil && !profil.actif && (
          <Message type="erreur">Ce compte est désactivé. Contactez l'administrateur.</Message>
        )}
        <Champ libelle="Adresse e-mail" type="email" autoComplete="email" inputMode="email"
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <Champ libelle="Mot de passe" type={voir ? 'text' : 'password'} autoComplete="current-password"
          value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} />
        <button type="button" onClick={() => setVoir(!voir)} className="self-start min-h-12 text-mauve font-semibold underline">
          {voir ? 'Cacher le mot de passe' : 'Afficher le mot de passe'}
        </button>
        {erreur && <Message type="erreur">{erreur}</Message>}
        <Bouton type="submit" pleineLargeur disabled={envoi}>{envoi ? 'Connexion…' : 'Se connecter'}</Bouton>
        <p className="text-gray-700">
          Mot de passe oublié ? Demandez-en un nouveau à l'administrateur (page Contact).
        </p>
      </form>

      <div className="w-full max-w-md mt-8 pt-6 border-t-2 border-mauve-clair flex flex-col gap-2">
        <p className="text-center">Pas de compte ? Vous pouvez consulter les calendriers.</p>
        <Bouton variante="secondaire" pleineLargeur onClick={invite}>Entrer en invité</Bouton>
      </div>
    </div>
  )
}
