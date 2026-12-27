// Alertes de l'administrateur (affichées en rouge) : messages non lus, demandes de compte
// à valider, nouvelles inscriptions en liste d'attente des 12 Heures, photos du mur à valider,
// désinscriptions des membres. Mises à jour en direct.
import { useEffect, useState } from 'react'
import { useAuth } from '../auth/Auth'
import { useActualisation } from './direct'
import { supabase } from './supabase'

export type AlertesAdmin = { messages: number; demandes: number; attente: number; photos: number; desinscriptions: number; total: number }

const AUCUNE: AlertesAdmin = { messages: 0, demandes: 0, attente: 0, photos: 0, desinscriptions: 0, total: 0 }

export function useAlertesAdmin(): AlertesAdmin {
  const { role } = useAuth()
  const [alertes, setAlertes] = useState<AlertesAdmin>(AUCUNE)
  const maj = useActualisation(['contact_messages', 'demandes_compte', 'twelve_hours_waitlist', 'mur_photos', 'desinscriptions'])
  // Relecture aussi au retour sur l'application.
  const reveil = useActualisation('tout')
  useEffect(() => {
    if (role !== 'admin') { setAlertes(AUCUNE); return }
    let actif = true
    const compter = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0)
    Promise.all([
      compter(supabase.from('contact_messages').select('id', { count: 'exact', head: true }).eq('lu', false)),
      compter(supabase.from('demandes_compte').select('id', { count: 'exact', head: true })),
      compter(supabase.from('twelve_hours_waitlist').select('id', { count: 'exact', head: true }).eq('vue', false)),
      compter(supabase.from('mur_photos').select('id', { count: 'exact', head: true }).eq('statut', 'attente')),
      compter(supabase.from('desinscriptions').select('id', { count: 'exact', head: true }).eq('vue', false)),
    ]).then(([messages, demandes, attente, photos, desinscriptions]) => {
      if (actif) setAlertes({ messages, demandes, attente, photos, desinscriptions, total: messages + demandes + attente + photos + desinscriptions })
    })
    return () => { actif = false }
  }, [role, maj, reveil])
  return alertes
}

