// « Mot de passe oublié ? » : demande d'un nouveau mot de passe à l'administrateur.
// La demande arrive dans ses messages (affichée en rouge, avec une notification) ;
// il donne un mot de passe provisoire depuis Admin → Comptes.
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ChampPiege, envoyerFormulairePublic } from '../components/FormulairePublic'
import { Bouton, Champ, Message, ZoneTexte } from '../components/ui'

// Début du message : reconnu par l'admin (étiquette rouge) et dans la notification.
export const MARQUE_MOT_DE_PASSE = '🔑 Demande de nouveau mot de passe'
const CLE_JETON = 'lbdsj-jeton-contact'

export function MotDePasseOublie() {
  const [f, setF] = useState({ nom: '', prenom: '', email: '', precision: '' })
  const [piege, setPiege] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [envoye, setEnvoye] = useState(false)
  const maj = (cle: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [cle]: e.target.value })

  const valider = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null)
    if (!f.nom.trim() || !f.prenom.trim()) return setErreur('Indiquez votre nom et votre prénom.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return setErreur('Indiquez l\'adresse e-mail de votre compte.')
    setEnvoi(true)
    try {
      // Même jeton que la page Contact : la réponse du club y apparaîtra aussi.
      let jeton = localStorage.getItem(CLE_JETON)
      if (!jeton) {
        jeton = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '')
        localStorage.setItem(CLE_JETON, jeton)
      }
      const message = `${MARQUE_MOT_DE_PASSE} pour le compte ${f.email.trim()}.` +
        (f.precision.trim() ? `\n\n${f.precision.trim()}` : '')
      await envoyerFormulairePublic('contact', { nom: f.nom, prenom: f.prenom, contact: f.email.trim(), message }, piege, undefined, jeton)
      setEnvoye(true)
    } catch (err) {
      setErreur((err as Error).message)
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="min-h-dvh flex flex-col bg-mauve-pale">
      <div className="bg-gradient-to-b from-mauve-nuit via-mauve-fonce to-mauve text-white px-4 pb-14 rounded-b-[2.5rem]"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
        <Link to="/connexion" className="inline-flex items-center h-9 -ml-1 px-2 rounded-full text-sm font-bold text-white/90 hover:bg-white/15">‹ Connexion</Link>
        <div className="flex items-center gap-3 mt-3">
          <img src="/logo.jpg" alt="" className="w-14 h-14 rounded-full bg-white object-contain ring-2 ring-white/40" />
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Mot de passe oublié</h1>
            <p className="text-white/80 text-sm font-semibold">Demandez-en un nouveau à l'administrateur</p>
          </div>
        </div>
      </div>

      <div className="w-full max-w-md mx-auto px-4 -mt-8 pb-8">
        {envoye ? (
          <div className="rounded-3xl bg-white p-5 shadow-xl shadow-mauve-nuit/10 ring-1 ring-mauve/10 flex flex-col gap-4">
            <Message type="succes">
              Votre demande a bien été envoyée. L'administrateur vous communiquera un nouveau mot de passe
              provisoire (par e-mail ou par téléphone) ; vous le changerez à votre prochaine connexion.
            </Message>
            <Link to="/connexion" className="text-center text-mauve font-bold underline min-h-11 flex items-center justify-center">
              Retour à la connexion
            </Link>
          </div>
        ) : (
          <form onSubmit={valider} className="rounded-3xl bg-white p-5 shadow-xl shadow-mauve-nuit/10 ring-1 ring-mauve/10 flex flex-col gap-3.5 relative" noValidate>
            <p className="text-sm text-gray-700">
              Indiquez qui vous êtes : l'administrateur recevra votre demande et vous donnera un nouveau mot de passe.
            </p>
            <ChampPiege valeur={piege} onChange={setPiege} />
            <div className="grid grid-cols-2 gap-3">
              <Champ libelle="Nom" required value={f.nom} onChange={maj('nom')} autoComplete="family-name" />
              <Champ libelle="Prénom" required value={f.prenom} onChange={maj('prenom')} autoComplete="given-name" />
            </div>
            <Champ libelle="E-mail de votre compte" required type="email" inputMode="email" autoComplete="email"
              value={f.email} onChange={maj('email')} />
            <ZoneTexte libelle="Précision (facultatif)" rows={3} maxLength={1000} value={f.precision} onChange={maj('precision')} />
            {erreur && <Message type="erreur">{erreur}</Message>}
            <Bouton type="submit" pleineLargeur disabled={envoi}>{envoi ? 'Envoi…' : 'Envoyer la demande'}</Bouton>
          </form>
        )}
      </div>
    </div>
  )
}
