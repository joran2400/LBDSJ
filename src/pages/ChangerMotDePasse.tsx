// Changement du mot de passe.
// À la première connexion, il est obligatoire : on ne peut rien faire d'autre avant.
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { supabase } from '../lib/supabase'
import { Bouton, Champ, Message, Titre } from '../components/ui'

export function ChangerMotDePasse() {
  const { profil, rechargerProfil, seDeconnecter } = useAuth()
  const naviguer = useNavigate()
  const [mdp, setMdp] = useState('')
  const [mdp2, setMdp2] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const obligatoire = !!profil?.doit_changer_mdp

  const valider = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null)
    if (mdp.length < 8) { setErreur('Le mot de passe doit faire au moins 8 caractères.'); return }
    if (mdp !== mdp2) { setErreur('Les deux mots de passe ne sont pas identiques.'); return }
    setEnvoi(true)
    const { error } = await supabase.auth.updateUser({ password: mdp })
    if (error) {
      setEnvoi(false)
      setErreur(/different/i.test(error.message)
        ? 'C\'est déjà votre mot de passe actuel : choisissez-en un autre (différent du mot de passe provisoire).'
        : /weak|pwned|leaked/i.test(error.message)
          ? 'Ce mot de passe est trop facile à deviner. Choisissez-en un autre (mélangez lettres et chiffres).'
          : /fetch|network|load failed/i.test(error.message) || !navigator.onLine
            ? 'Pas de connexion internet : votre mot de passe n\'a pas été changé. Réessayez une fois connecté.'
            : /session|jwt|expired|reauth/i.test(error.message)
              ? 'Votre session a expiré. Déconnectez-vous, reconnectez-vous avec le mot de passe provisoire, puis recommencez.'
              : 'Le changement n\'a pas abouti. Réessayez dans un instant.')
      return
    }
    // Nouveau mot de passe enregistré : la base lève d'elle-même l'obligation de le changer.
    // (Appel gardé par sécurité, avec un deuxième essai en cas de souci passager.)
    const { error: e1 } = await supabase.rpc('mot_de_passe_change')
    if (e1) await supabase.rpc('mot_de_passe_change')
    await rechargerProfil()
    setEnvoi(false)
    naviguer('/', { replace: true, state: { message: 'Votre mot de passe a été changé.' } })
  }

  return (
    <div className="max-w-md mx-auto px-4 py-8">
      {obligatoire && <img src="/logo.jpg" alt="" className="w-24 h-24 mx-auto mb-4 object-contain" />}
      <Titre>Choisir mon mot de passe</Titre>
      {obligatoire && (
        <p className="mb-4">
          Bienvenue {profil?.prenom} ! Pour votre sécurité, choisissez votre propre mot de passe
          (au moins 8 caractères). Notez-le dans un endroit sûr.
        </p>
      )}
      <form onSubmit={valider} className="flex flex-col gap-4" noValidate>
        <Champ libelle="Nouveau mot de passe" type="password" autoComplete="new-password"
          value={mdp} onChange={(e) => setMdp(e.target.value)} />
        <Champ libelle="Retapez le nouveau mot de passe" type="password" autoComplete="new-password"
          value={mdp2} onChange={(e) => setMdp2(e.target.value)} />
        {erreur && <Message type="erreur">{erreur}</Message>}
        <Bouton type="submit" pleineLargeur disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</Bouton>
        {obligatoire ? (
          <Bouton variante="secondaire" pleineLargeur onClick={() => { void seDeconnecter() }}>Se déconnecter</Bouton>
        ) : (
          <Bouton variante="secondaire" pleineLargeur onClick={() => naviguer(-1)}>Annuler</Bouton>
        )}
      </form>
    </div>
  )
}
