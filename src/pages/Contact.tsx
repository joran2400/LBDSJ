// Contact : un formulaire, envoyé par e-mail à l'administrateur et enregistré.
// Aucun numéro de téléphone ni adresse n'est affiché.
import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/Auth'
import { ChampPiege, envoyerFormulairePublic } from '../components/FormulairePublic'
import { Bouton, Champ, Message, Titre, ZoneTexte } from '../components/ui'

export function Contact() {
  const { profil } = useAuth()
  // Pour un membre connecté, nom / prénom / e-mail sont préremplis.
  const depart = { nom: profil?.nom ?? '', prenom: profil?.prenom ?? '', contact: profil?.email ?? profil?.telephone ?? '', message: '' }
  const [d, setD] = useState(depart)
  const [piege, setPiege] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [succes, setSucces] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const maj = (champs: Partial<typeof depart>) => setD({ ...d, ...champs })

  const envoyer = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null)
    if (!d.nom.trim() || !d.prenom.trim()) { setErreur('Indiquez votre nom et votre prénom.'); return }
    if (!d.contact.trim()) { setErreur('Indiquez un e-mail ou un téléphone pour qu\'on puisse vous répondre.'); return }
    if (d.message.trim().length < 2) { setErreur('Écrivez votre message.'); return }
    setEnvoi(true)
    try {
      await envoyerFormulairePublic('contact', d, piege)
      setSucces(true)
    } catch (err) {
      setErreur((err as Error).message)
    }
    setEnvoi(false)
  }

  return (
    <div className="flex flex-col gap-4 max-w-xl">
      <Titre>Contact</Titre>
      {succes ? (
        <>
          <Message type="succes">Merci, votre message a bien été envoyé. Nous vous répondrons dès que possible.</Message>
          <Bouton variante="secondaire" className="self-start" onClick={() => { setSucces(false); setD({ ...d, message: '' }) }}>
            Écrire un autre message
          </Bouton>
        </>
      ) : (
        <form onSubmit={envoyer} className="flex flex-col gap-4 relative" noValidate>
          <p>Une question, une information à signaler ? Écrivez-nous.</p>
          <ChampPiege valeur={piege} onChange={setPiege} />
          <Champ libelle="Nom" required value={d.nom} onChange={(e) => maj({ nom: e.target.value })} autoComplete="family-name" />
          <Champ libelle="Prénom" required value={d.prenom} onChange={(e) => maj({ prenom: e.target.value })} autoComplete="given-name" />
          <Champ libelle="E-mail ou téléphone pour vous répondre" required value={d.contact}
            onChange={(e) => maj({ contact: e.target.value })} />
          <ZoneTexte libelle="Votre message" required rows={6} maxLength={3000} value={d.message}
            onChange={(e) => maj({ message: e.target.value })} />
          {erreur && <Message type="erreur">{erreur}</Message>}
          <Bouton type="submit" pleineLargeur disabled={envoi}>{envoi ? 'Envoi…' : 'Envoyer'}</Bouton>
        </form>
      )}
    </div>
  )
}
