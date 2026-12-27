// Désinscriptions (administrateur) : membres qui ont annulé leur inscription à un concours,
// ou qui sont passés de « présent » à « absent » sur un événement Club.
// Les nouvelles sont en rouge (accueil, bouton Admin) jusqu'à l'ouverture de cette page.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bouton, Carte, Chargement, Message, Titre } from '../../components/ui'
import { dateCourte, dateLongue } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { useActualisation } from '../../lib/direct'

type Desinscription = {
  id: string; created_at: string; quoi: 'concours' | 'club'; event_id: string | null
  titre: string; date_evenement: string | null; qui: string; vue: boolean
}

export function Desinscriptions() {
  const [liste, setListe] = useState<Desinscription[] | null>(null)
  // Nouvelles à l'ouverture de la page : marquées « Nouveau » pendant cette visite.
  const [nouvelles, setNouvelles] = useState<Set<string>>(new Set())

  const charger = useCallback(() => {
    supabase.from('desinscriptions').select('*').order('created_at', { ascending: false }).limit(300).then(({ data }) => {
      const l = (data ?? []) as Desinscription[]
      setListe(l)
      const pasVues = l.filter((d) => !d.vue).map((d) => d.id)
      if (pasVues.length) {
        setNouvelles((avant) => new Set([...avant, ...pasVues]))
        void supabase.from('desinscriptions').update({ vue: true }).in('id', pasVues).then(() => undefined)
      }
    })
  }, [])
  const maj = useActualisation(['desinscriptions'])
  useEffect(charger, [charger, maj])

  const supprimer = async (id: string) => {
    await supabase.from('desinscriptions').delete().eq('id', id)
    charger()
  }
  const toutEffacer = async () => {
    if (!liste?.length) return
    await supabase.from('desinscriptions').delete().in('id', liste.map((d) => d.id))
    charger()
  }

  if (!liste) return <Chargement />
  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Titre>Désinscriptions</Titre>
      <p className="text-gray-700">Concours annulés par un membre, et « présent » devenu « absent » sur un événement Club. Vous êtes aussi prévenu par notification.</p>
      {liste.length === 0 && <Message type="info">Aucune désinscription.</Message>}
      <ul className="flex flex-col gap-2">
        {liste.map((d) => (
          <li key={d.id}>
            <Carte className={`flex items-start gap-3 ${nouvelles.has(d.id) ? '!ring-2 !ring-erreur bg-red-50' : ''}`}>
              <span className="text-2xl" aria-hidden="true">{d.quoi === 'club' ? '🎉' : '🏆'}</span>
              <div className="flex-1 min-w-0">
                <p className="font-bold">
                  {d.qui}
                  {nouvelles.has(d.id) && <span className="ml-2 inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold bg-erreur text-white align-middle">Nouveau</span>}
                </p>
                <p className="text-sm">{d.quoi === 'club' ? 'Ne viendra plus (absent)' : 'Inscription annulée'} :{' '}
                  {d.event_id ? <Link to={`/evenement/${d.event_id}`} className="font-semibold text-mauve underline">{d.titre}</Link> : <strong>{d.titre}</strong>}
                  {d.date_evenement && <span className="first-letter:uppercase"> · {dateLongue(d.date_evenement)}</span>}
                </p>
                <p className="text-xs text-gray-600">Le {dateCourte(d.created_at.slice(0, 10))} à {new Date(d.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })}</p>
              </div>
              <button type="button" onClick={() => supprimer(d.id)} className="text-sm text-erreur font-semibold underline min-h-8">Effacer</button>
            </Carte>
          </li>
        ))}
      </ul>
      {liste.length > 1 && <Bouton variante="danger" className="self-start" onClick={toutEffacer}>Tout effacer</Bouton>}
    </div>
  )
}
