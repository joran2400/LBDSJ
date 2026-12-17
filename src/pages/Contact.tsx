// Contact : un formulaire, enregistré (et envoyé par e-mail à l'administrateur).
// Chaque message ouvre une CONVERSATION avec le club (« Mes messages ») : l'administrateur
// répond dans l'application, la personne peut répondre à son tour, et ainsi de suite.
// La personne reçoit une notification à chaque réponse du club si elle l'a demandé.
// Un visiteur est reconnu grâce à un jeton secret gardé sur ce téléphone.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/Auth'
import { ChampPiege, envoyerFormulairePublic } from '../components/FormulairePublic'
import { Bouton, Champ, Message, Titre, ZoneTexte } from '../components/ui'
import { dateCourte } from '../lib/dates'
import { useActualisation } from '../lib/direct'
import { creerAbonnement, notificationsPossibles } from '../lib/notifications'
import { appelerFonction } from '../lib/supabase'

type Reponse = { id: string; texte: string; created_at: string; de_admin: boolean }
type MonMessage = { id: string; created_at: string; message: string; reponses_messages: Reponse[] }

const CLE_JETON = 'lbdsj-jeton-contact'

// Jeton secret de ce téléphone (créé au premier message).
function jetonDuTelephone(creer: boolean): string | null {
  let j = localStorage.getItem(CLE_JETON)
  if (!j && creer) {
    j = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '')
    localStorage.setItem(CLE_JETON, j)
  }
  return j
}

const heureFr = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(iso)).replace(':', 'h')

export function Contact() {
  const { profil } = useAuth()
  // Pour un membre connecté, nom / prénom / e-mail sont préremplis.
  const depart = { nom: profil?.nom ?? '', prenom: profil?.prenom ?? '', contact: profil?.email ?? '', message: '' }
  const [d, setD] = useState(depart)
  const [piege, setPiege] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [succes, setSucces] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [mesMessages, setMesMessages] = useState<MonMessage[]>([])
  const maj = (champs: Partial<typeof depart>) => setD({ ...d, ...champs })

  const actualisation = useActualisation('tout')
  const charger = useCallback(() => {
    const jeton = jetonDuTelephone(false)
    if (!jeton && !profil) { setMesMessages([]); return }
    appelerFonction<{ messages: MonMessage[] }>('formulaire-public', { action: 'mes_messages', jeton })
      .then((r) => setMesMessages(r.messages ?? []))
      .catch(() => undefined)
  }, [profil])
  useEffect(charger, [charger, actualisation])

  const envoyer = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null)
    if (!d.nom.trim() || !d.prenom.trim()) { setErreur('Indiquez votre nom et votre prénom.'); return }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.contact.trim())) {
      setErreur('Indiquez une adresse e-mail valide pour qu\'on puisse vous répondre.'); return
    }
    if (d.message.trim().length < 2) { setErreur('Écrivez votre message.'); return }
    setEnvoi(true)
    try {
      let abonnement: PushSubscriptionJSON | undefined
      // Notification automatique de la réponse : ce téléphone est abonné d'office
      // (le téléphone peut demander l'autorisation la première fois ; si elle est refusée, le message part quand même).
      if (notificationsPossibles()) {
        try { abonnement = (await creerAbonnement({ attente: 12_000 })).toJSON() } catch { /* refusé : le message part quand même */ }
      }
      await envoyerFormulairePublic('contact', d, piege, abonnement, jetonDuTelephone(true)!)
      setSucces(true)
      charger()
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
          <Message type="succes">
            Merci, votre message a bien été envoyé. La réponse du club apparaîtra ci-dessous, dans « Mes messages ».
          </Message>
          <Bouton variante="secondaire" className="self-start" onClick={() => { setSucces(false); setD({ ...d, message: '' }) }}>
            Écrire un autre message
          </Bouton>
        </>
      ) : (
        <form onSubmit={envoyer} className="flex flex-col gap-4 relative" noValidate>
          <p className="font-semibold text-mauve-nuit">Contacter le secrétariat de LBDSJ</p>
          <ChampPiege valeur={piege} onChange={setPiege} />
          <Champ libelle="Nom" required value={d.nom} onChange={(e) => maj({ nom: e.target.value })} autoComplete="family-name" />
          <Champ libelle="Prénom" required value={d.prenom} onChange={(e) => maj({ prenom: e.target.value })} autoComplete="given-name" />
          <Champ libelle="E-mail pour vous répondre" required type="email" inputMode="email" autoComplete="email" value={d.contact}
            onChange={(e) => maj({ contact: e.target.value })} />
          <ZoneTexte libelle="Votre message" required rows={6} maxLength={3000} value={d.message}
            onChange={(e) => maj({ message: e.target.value })} />
          {notificationsPossibles() && (
            <p className="text-sm text-gray-600">🔔 Vous recevrez une notification sur ce téléphone dès que le club vous répondra.</p>
          )}
          {erreur && <Message type="erreur">{erreur}</Message>}
          <Bouton type="submit" pleineLargeur disabled={envoi}>{envoi ? 'Envoi…' : 'Envoyer'}</Bouton>
        </form>
      )}

      {mesMessages.length > 0 && (
        <section aria-label="Mes messages" className="flex flex-col gap-3 mt-2">
          <h2 className="text-lg font-extrabold text-mauve-nuit">Mes messages</h2>
          {mesMessages.map((m) => <Conversation key={m.id} m={m} apres={charger} />)}
        </section>
      )}
    </div>
  )
}

// Une conversation : mon premier message, puis les échanges dans l'ordre, et une zone pour répondre.
function Conversation({ m, apres }: { m: MonMessage; apres: () => void }) {
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const echanges = [...m.reponses_messages].sort((a, b) => a.created_at.localeCompare(b.created_at))
  const clubARepondu = echanges.some((r) => r.de_admin)

  const repondre = async (e: FormEvent) => {
    e.preventDefault()
    if (!texte.trim()) return
    setEnvoi(true); setErreur(null)
    try {
      await appelerFonction('formulaire-public', { action: 'repondre', message_id: m.id, texte: texte.trim(), jeton: jetonDuTelephone(false) })
      setTexte('')
      apres()
    } catch (err) {
      setErreur((err as Error).message)
    }
    setEnvoi(false)
  }

  return (
    <article className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-mauve/10">
      <p className="text-xs font-bold text-gray-500">Conversation commencée le {dateCourte(m.created_at.slice(0, 10))}</p>
      <Bulle moi texte={m.message} quand={m.created_at} />
      {echanges.map((r) => <Bulle key={r.id} moi={!r.de_admin} texte={r.texte} quand={r.created_at} />)}
      {!clubARepondu && <p className="text-sm text-gray-600">En attente de réponse du club…</p>}
      {clubARepondu && (
        <form onSubmit={repondre} className="flex flex-col gap-2 border-t border-mauve/10 pt-3 mt-1">
          <ZoneTexte libelle="Répondre au club" rows={2} maxLength={3000} value={texte}
            onChange={(e) => setTexte(e.target.value)} placeholder="Votre réponse…" />
          {erreur && <Message type="erreur">{erreur}</Message>}
          <Bouton type="submit" className="self-end" disabled={envoi || !texte.trim()}>{envoi ? 'Envoi…' : 'Envoyer'}</Bouton>
        </form>
      )}
    </article>
  )
}

function Bulle({ moi, texte, quand }: { moi: boolean; texte: string; quand: string }) {
  return (
    <div className={`max-w-[88%] flex flex-col gap-0.5 ${moi ? 'self-end items-end' : 'self-start'}`}>
      <p className={`text-xs font-bold ${moi ? 'text-gray-500' : 'text-mauve'}`}>
        {moi ? 'Moi' : 'La Boule du St Joseph'} · {dateCourte(quand.slice(0, 10))} à {heureFr(quand)}
      </p>
      <p className={`whitespace-pre-line rounded-2xl px-3 py-2 ${moi ? 'rounded-br-md bg-mauve-pale' : 'rounded-bl-md bg-mauve text-white'}`}>{texte}</p>
    </div>
  )
}
