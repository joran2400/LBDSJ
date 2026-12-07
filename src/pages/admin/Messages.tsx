// Messages de contact reçus (administrateur). Tous les messages sont gardés ici,
// même si l'envoi de l'e-mail a échoué.
import { useCallback, useEffect, useState } from 'react'
import { Bouton, Carte, Chargement, Etiquette, Message, Titre } from '../../components/ui'
import { dateCourte } from '../../lib/dates'
import { supabase } from '../../lib/supabase'

type Msg = { id: string; nom: string; prenom: string; contact: string; message: string; email_envoye: boolean; lu: boolean; created_at: string }

export function Messages() {
  const [messages, setMessages] = useState<Msg[] | null>(null)
  const [aSupprimer, setASupprimer] = useState<string | null>(null)

  const charger = useCallback(() => {
    supabase.from('contact_messages').select('*').order('created_at', { ascending: false })
      .then(({ data }) => setMessages((data ?? []) as Msg[]))
  }, [])
  useEffect(charger, [charger])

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
      <p className="text-base">{nonLus} message(s) non lu(s) sur {messages.length}.</p>
      {messages.length === 0 && <Message type="info">Aucun message pour le moment.</Message>}
      {messages.map((m) => (
        <Carte key={m.id} className={`flex flex-col gap-2 ${m.lu ? '' : 'border-mauve'}`}>
          <div className="flex flex-wrap gap-2">
            {!m.lu && <Etiquette>Nouveau</Etiquette>}
            {!m.email_envoye && <Etiquette couleur="gris">E-mail non envoyé</Etiquette>}
          </div>
          <p className="font-bold text-base">{m.prenom} {m.nom}</p>
          <p className="text-gray-700">Le {dateCourte(m.created_at.slice(0, 10))} · Répondre à : <span className="break-all font-semibold">{m.contact}</span></p>
          <p className="whitespace-pre-line">{m.message}</p>
          <div className="flex flex-wrap gap-2">
            <Bouton variante="secondaire" onClick={() => marquer(m)}>{m.lu ? 'Marquer comme non lu' : 'Marquer comme lu'}</Bouton>
            {aSupprimer === m.id ? (
              <>
                <Bouton variante="danger" onClick={() => supprimer(m.id)}>Confirmer</Bouton>
                <Bouton variante="secondaire" onClick={() => setASupprimer(null)}>Annuler</Bouton>
              </>
            ) : (
              <Bouton variante="danger" onClick={() => setASupprimer(m.id)}>Supprimer</Bouton>
            )}
          </div>
        </Carte>
      ))}
    </div>
  )
}
