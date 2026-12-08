// Charge « mes inscriptions » : celles que j'ai faites, et celles où un coéquipier m'a inscrit.
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/Auth'
import { useActualisation } from './direct'
import { supabase } from './supabase'
import { COLONNES_INSCRIPTION, type Inscription } from './inscriptions'

export function useMesInscriptions() {
  const { profil } = useAuth()
  const [inscriptions, setInscriptions] = useState<Inscription[] | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  const charger = useCallback(async () => {
    if (!profil) { setInscriptions([]); return }
    // 1) les inscriptions où je suis joueur  2) celles que j'ai créées
    const [{ data: commeJoueur, error: e1 }, { data: creees, error: e2 }] = await Promise.all([
      supabase.from('registration_players').select('registration_id').eq('profile_id', profil.id),
      supabase.from('registrations').select('id').eq('cree_par', profil.id),
    ])
    if (e1 || e2) { setErreur('Impossible de charger vos inscriptions. Vérifiez votre connexion internet.'); return }
    const ids = [...new Set([...(commeJoueur ?? []).map((x) => x.registration_id), ...(creees ?? []).map((x) => x.id)])]
    if (ids.length === 0) { setInscriptions([]); return }
    const { data, error } = await supabase.from('registrations').select(COLONNES_INSCRIPTION).in('id', ids)
    if (error) { setErreur('Impossible de charger vos inscriptions.'); return }
    setInscriptions(data as Inscription[])
  }, [profil])

  const maj = useActualisation('tout')
  useEffect(() => { void charger() }, [charger, maj])
  return { inscriptions, erreur, recharger: charger }
}
