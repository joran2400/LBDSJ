// Messages de contact reçus (administrateur). Tous les messages sont gardés ici,
// même si l'envoi de l'e-mail a échoué.
//
// Répondre DANS L'APPLICATION (messages envoyés depuis l'application) : la personne
// retrouve la réponse sur sa page Contact et reçoit une notification.
//
// Ou répondre par e-mail / SMS : l'admin écrit sa réponse ici, puis le bouton ouvre SA messagerie
// (e-mail) ou SES SMS, déjà remplis. L'envoi part donc de sa propre adresse ou de son
// propre téléphone : gratuit, et la personne peut lui répondre directement.
// La réponse est gardée dans l'application pour s'en souvenir.
import { useCallback, useEffect, useState } from 'react'
import { Bouton, Carte, Chargement, Etiquette, Message, Titre, ZoneTexte } from '../../components/ui'
import { dateCourte } from '../../lib/dates'
import { appelerFonction, erreurEnregistrement, supabase } from '../../lib/supabase'
import { useActualisation } from '../../lib/direct'

type Msg = {
  id: string; nom: string; prenom: string; contact: string; message: string; email_envoye: boolean; lu: boolean
  created_at: string; repondu_le: string | null; reponse: string | null
  auth_user_id: string | null; jeton_hash: string | null
  reponses_messages: { id: string; texte: string; created_at: string; de_admin: boolean }[]
}

const estEmail = (t: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.trim())
// Garde les chiffres et le « + » d'un numéro de téléphone.
const numero = (t: string) => t.replace(/[^\d+]/g, '')

export function Messages() {
  const [messages, setMessages] = useState<Msg[] | null>(null)
  const [aSupprimer, setASupprimer] = useState<string | null>(null)
  const [enReponse, setEnReponse] = useState<string | null>(null)

  const charger = useCallback(() => {
    supabase.from('contact_messages').select('*, reponses_messages (id, texte, created_at, de_admin)').order('dernier_echange', { ascending: false })
      .then(({ data }) => setMessages((data ?? []) as Msg[]))
  }, [])
  const maj = useActualisation('tout')
  useEffect(charger, [charger, maj])

  const marquer = async (m: Msg) => {
    await supabase.from('contact_messages').update({ lu: !m.lu }).eq('id', m.id)
    charger()
  }
  const supprimer = async (id: string) => {
    await supabase.from('contact_messages').delete().eq('id', id)
    setASupprimer(null)
    charger()
  }

  if (!messages) return <Chargement />
  const nonLus = messages.filter((m) => !m.lu).length

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Titre>Messages reçus</Titre>
      <p className="text-sm text-gray-600">{nonLus} message(s) non lu(s) sur {messages.length}.</p>
      {messages.length === 0 && <Message type="info">Aucun message pour le moment.</Message>}
      {messages.map((m) => (
        <Carte key={m.id} className={`flex flex-col gap-2 ${m.lu ? '' : '!ring-2 !ring-mauve/50'}`}>
          <div className="flex flex-wrap gap-1.5 empty:hidden">
            {m.message.startsWith('🔑') && <Etiquette couleur="rouge">🔑 Mot de passe oublié</Etiquette>}
            {!m.lu && <Etiquette>Nouveau</Etiquette>}
            {m.repondu_le && <Etiquette>Répondu le {dateCourte(m.repondu_le.slice(0, 10))}</Etiquette>}
            {!m.email_envoye && <Etiquette couleur="gris">E-mail non envoyé</Etiquette>}
          </div>
          <p className="font-bold">{m.prenom} {m.nom}</p>
          <p className="text-sm text-gray-600">Le {dateCourte(m.created_at.slice(0, 10))} · Contact : <span className="break-all font-semibold">{m.contact}</span></p>
          {/* Le fil de la conversation : la personne à gauche, vous à droite. */}
          <div className="flex flex-col gap-2">
            <Bulle de={`${m.prenom} ${m.nom}`} admin={false} texte={m.message} quand={m.created_at} />
            {[...m.reponses_messages].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((r) => (
              <Bulle key={r.id} de={r.de_admin ? 'Vous' : `${m.prenom} ${m.nom}`} admin={r.de_admin} texte={r.texte} quand={r.created_at} />
            ))}
          </div>

          {m.reponse && enReponse !== m.id && m.reponses_messages.length === 0 && (
            <div className="rounded-xl border-l-4 border-mauve bg-white p-3 ring-1 ring-mauve/10">
              <p className="text-xs font-bold uppercase tracking-wider text-mauve mb-1">Votre réponse</p>
              <p className="whitespace-pre-line text-sm">{m.reponse}</p>
            </div>
          )}

          {enReponse === m.id
            ? <Reponse m={m} fermer={() => setEnReponse(null)} apres={() => { setEnReponse(null); charger() }} />
            : (
              <div className="flex flex-wrap gap-2">
                <Bouton onClick={() => setEnReponse(m.id)}>{m.repondu_le || m.reponses_messages.length ? 'Répondre à nouveau' : 'Répondre'}</Bouton>
                <Bouton variante="secondaire" onClick={() => marquer(m)}>{m.lu ? 'Marquer non lu' : 'Marquer lu'}</Bouton>
                {aSupprimer === m.id ? (
                  <>
                    <Bouton variante="danger" onClick={() => supprimer(m.id)}>Confirmer</Bouton>
                    <Bouton variante="secondaire" onClick={() => setASupprimer(null)}>Annuler</Bouton>
                  </>
                ) : (
                  <Bouton variante="danger" onClick={() => setASupprimer(m.id)}>Supprimer</Bouton>
                )}
              </div>
            )}
        </Carte>
      ))}
    </div>
  )
}

// Zone de réponse : texte + bouton qui ouvre la messagerie (e-mail) ou les SMS du téléphone.
function Reponse({ m, fermer, apres }: { m: Msg; fermer: () => void; apres: () => void }) {
  // Formule « Bonjour … Sportivement » seulement pour la première réponse de la conversation.
  const [texte, setTexte] = useState(m.reponses_messages.some((r) => r.de_admin) ? '' : `Bonjour ${m.prenom},\n\n\n\nSportivement,\nLa Boule du St Joseph`)
  const parEmail = estEmail(m.contact)
  const tel = numero(m.contact)
  const parTelephone = !parEmail && tel.length >= 8
  // Message envoyé depuis l'application (depuis cette version) : on peut répondre dedans.
  const dansAppli = !!(m.auth_user_id || m.jeton_hash)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const repondreDansAppli = async () => {
    setEnvoi(true); setErreur(null)
    const { error } = await supabase.from('reponses_messages').insert({ message_id: m.id, texte: texte.trim() })
    if (error) { setEnvoi(false); setErreur(erreurEnregistrement(error, "La réponse n'est pas partie")); return }
    await supabase.from('contact_messages')
      .update({ reponse: texte.trim(), repondu_le: new Date().toISOString(), lu: true }).eq('id', m.id)
    // Notification à la personne (si elle l'a acceptée) : sans conséquence si elle échoue.
    await appelerFonction('notifications', { action: 'reponse', id: m.id }).catch(() => undefined)
    setEnvoi(false)
    apres()
  }

  // On garde la réponse dans l'application, puis on ouvre l'application d'envoi.
  const envoyer = async (lien: string) => {
    await supabase.from('contact_messages')
      .update({ reponse: texte.trim(), repondu_le: new Date().toISOString(), lu: true }).eq('id', m.id)
    window.location.href = lien
    apres()
  }

  const sujet = 'Réponse de La Boule du St Joseph'
  const citation = `\n\n--- Votre message du ${dateCourte(m.created_at.slice(0, 10))} ---\n${m.message}`

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-mauve-pale p-3">
      <ZoneTexte libelle={`Réponse à ${m.prenom} ${m.nom}`} rows={7} value={texte} onChange={(e) => setTexte(e.target.value)} />
      {erreur && <Message type="erreur">{erreur}</Message>}
      {!dansAppli && !parEmail && !parTelephone && (
        <Message type="info">Le contact laissé ({m.contact}) n'est ni un e-mail ni un numéro : répondez par un autre moyen.</Message>
      )}
      <div className="flex flex-wrap gap-2">
        {dansAppli && (
          <Bouton disabled={!texte.trim() || envoi} onClick={repondreDansAppli}>
            {envoi ? 'Envoi…' : "Répondre dans l'application"}
          </Bouton>
        )}
        {parEmail && (
          <Bouton variante={dansAppli ? 'secondaire' : 'principal'} disabled={!texte.trim()} onClick={() => envoyer(
            `mailto:${m.contact.trim()}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(texte.trim() + citation)}`)}>
            Envoyer par e-mail
          </Bouton>
        )}
        {parTelephone && (
          <>
            <Bouton variante={dansAppli ? 'secondaire' : 'principal'} disabled={!texte.trim()} onClick={() => envoyer(`sms:${tel}?body=${encodeURIComponent(texte.trim())}`)}>
              Envoyer par SMS
            </Bouton>
            <a href={`tel:${tel}`} className="inline-flex items-center justify-center min-h-11 px-4 rounded-xl font-semibold bg-white text-mauve ring-1 ring-inset ring-mauve/40">
              Appeler
            </a>
          </>
        )}
        <Bouton variante="secondaire" onClick={fermer}>Annuler</Bouton>
      </div>
      <p className="text-xs text-gray-600">
        {dansAppli && "« Répondre dans l'application » : la personne voit la réponse sur sa page Contact et reçoit une notification. "}
        {(parEmail || parTelephone) && <>{dansAppli ? "L'autre bouton" : 'Le bouton'} ouvre votre messagerie {parTelephone ? 'SMS' : 'e-mail'} avec la réponse déjà écrite : il ne reste qu'à appuyer sur « Envoyer ».</>}
      </p>
    </div>
  )
}

const heureFr = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(iso)).replace(':', 'h')

function Bulle({ de, admin, texte, quand }: { de: string; admin: boolean; texte: string; quand: string }) {
  return (
    <div className={`max-w-[88%] flex flex-col gap-0.5 ${admin ? 'self-end items-end' : 'self-start'}`}>
      <p className={`text-xs font-bold ${admin ? 'text-mauve' : 'text-gray-500'}`}>{de} · {dateCourte(quand.slice(0, 10))} à {heureFr(quand)}</p>
      <p className={`whitespace-pre-line rounded-2xl px-3 py-2 text-sm ${admin ? 'rounded-br-md bg-mauve text-white' : 'rounded-bl-md bg-mauve-pale'}`}>{texte}</p>
    </div>
  )
}
