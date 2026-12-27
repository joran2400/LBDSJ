// « Demander un compte » : pour les sociétaires (les licenciés sont créés par l'admin).
// La personne choisit son e-mail et son mot de passe ; elle pourra se connecter
// dès que l'administrateur aura validé sa demande.
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ChampPiege, envoyerFormulairePublic } from '../components/FormulairePublic'
import { Bouton, CaseACocher, Champ, Fenetre, Message } from '../components/ui'
import { creerAbonnement, notificationsPossibles } from '../lib/notifications'

export function DemandeCompte() {
  const [f, setF] = useState({ nom: '', prenom: '', email: '', telephone: '', mot_de_passe: '', confirmation: '' })
  const [piege, setPiege] = useState('')
  const [voir, setVoir] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [envoye, setEnvoye] = useState(false)
  const [avertir, setAvertir] = useState(false)
  const [prevenir, setPrevenir] = useState(notificationsPossibles())
  const maj = (cle: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [cle]: e.target.value })

  const valider = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null)
    if (!f.nom.trim() || !f.prenom.trim()) return setErreur('Indiquez votre nom et votre prénom.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return setErreur('L\'adresse e-mail n\'est pas valide.')
    if (f.telephone.replace(/[^0-9]/g, '').length < 10) return setErreur('Indiquez votre numéro de téléphone.')
    if (f.mot_de_passe.length < 8) return setErreur('Le mot de passe doit faire au moins 8 caractères.')
    if (f.mot_de_passe !== f.confirmation) return setErreur('Les deux mots de passe ne sont pas identiques.')
    // Avant l'envoi : la personne lit l'avertissement sur la cotisation.
    setAvertir(true)
  }

  const envoyer = async () => {
    setAvertir(false)
    setEnvoi(true)
    try {
      const { confirmation: _c, ...donnees } = f
      // Notification « compte validé » : on abonne ce téléphone (si la personne accepte).
      let abonnement: PushSubscriptionJSON | undefined
      if (prevenir) {
        try { abonnement = (await creerAbonnement({ attente: 12_000 })).toJSON() } catch { /* refusé : la demande part quand même */ }
      }
      await envoyerFormulairePublic('demande_compte', { ...donnees, email: f.email.trim() }, piege, abonnement)
      setEnvoye(true)
    } catch (err) {
      setErreur((err as Error).message)
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="min-h-dvh flex flex-col bg-mauve-pale">
      {avertir && (
        <Fenetre titre="Important : votre cotisation" icone="⚠️">
          <p>Votre accès à l'application est lié à votre <strong>cotisation annuelle de sociétaire</strong>.</p>
          <p>Il vous sera <strong>fermé dès que votre cotisation ne sera plus à jour</strong>. Pensez à la renouveler
            chaque année auprès du secrétariat du club.</p>
          <Bouton pleineLargeur onClick={envoyer}>J'ai compris, envoyer ma demande</Bouton>
          <Bouton variante="secondaire" pleineLargeur onClick={() => setAvertir(false)}>Revenir au formulaire</Bouton>
        </Fenetre>
      )}
      <div className="bg-gradient-to-b from-mauve-nuit via-mauve-fonce to-mauve text-white px-4 pb-14 rounded-b-[2.5rem]"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
        <Link to="/connexion" className="inline-flex items-center h-9 -ml-1 px-2 rounded-full text-sm font-bold text-white/90 hover:bg-white/15">‹ Connexion</Link>
        <div className="flex items-center gap-3 mt-3">
          <img src="/logo.jpg" alt="" className="w-14 h-14 rounded-full bg-white object-contain ring-2 ring-white/40" />
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Demander un compte sociétaire</h1>
            <p className="text-white/80 text-sm font-semibold">Pour les sociétaires du club</p>
          </div>
        </div>
      </div>

      <div className="w-full max-w-md mx-auto px-4 -mt-8 pb-8">
        {envoye ? (
          <div className="rounded-3xl bg-white p-5 shadow-xl shadow-mauve-nuit/10 ring-1 ring-mauve/10 flex flex-col gap-3">
            <Message type="succes">Demande envoyée ! Merci.</Message>
            <p>L'administrateur du club va vérifier votre demande. Dès qu'elle sera validée, vous pourrez vous
              connecter avec <strong>{f.email.trim()}</strong> et le mot de passe que vous avez choisi.</p>
            <Link to="/connexion" className="self-start font-bold text-mauve underline">Retour à la connexion</Link>
          </div>
        ) : (
          <form onSubmit={valider} noValidate
            className="relative rounded-3xl bg-white p-5 shadow-xl shadow-mauve-nuit/10 ring-1 ring-mauve/10 flex flex-col gap-3.5">
            <p className="text-sm text-gray-600">
              Vous êtes <strong>licencié</strong> ? Votre compte est créé par l'administrateur : demandez-le-lui directement.
            </p>
            <ChampPiege valeur={piege} onChange={setPiege} />
            <div className="grid grid-cols-2 gap-3">
              <Champ libelle="Nom" required autoComplete="family-name" value={f.nom} onChange={maj('nom')} />
              <Champ libelle="Prénom" required autoComplete="given-name" value={f.prenom} onChange={maj('prenom')} />
            </div>
            <Champ libelle="Adresse e-mail" required type="email" inputMode="email" autoComplete="email" value={f.email} onChange={maj('email')} />
            <Champ libelle="Téléphone" required type="tel" inputMode="tel" autoComplete="tel" value={f.telephone} onChange={maj('telephone')} />
            <Champ libelle="Mot de passe" required type={voir ? 'text' : 'password'} autoComplete="new-password"
              value={f.mot_de_passe} onChange={maj('mot_de_passe')} aide="Au moins 8 caractères." />
            <Champ libelle="Confirmer le mot de passe" required type={voir ? 'text' : 'password'} autoComplete="new-password"
              value={f.confirmation} onChange={maj('confirmation')} />
            <button type="button" onClick={() => setVoir(!voir)} className="self-start min-h-11 -my-1 text-sm text-mauve font-semibold underline">
              {voir ? 'Cacher les mots de passe' : 'Afficher les mots de passe'}
            </button>
            {notificationsPossibles() && (
              <CaseACocher libelle="Me prévenir sur ce téléphone quand mon compte est validé" coche={prevenir} onChange={setPrevenir} />
            )}
            {erreur && <Message type="erreur">{erreur}</Message>}
            <Bouton type="submit" pleineLargeur disabled={envoi}>{envoi ? 'Envoi…' : 'Envoyer ma demande'}</Bouton>
          </form>
        )}
      </div>
    </div>
  )
}
