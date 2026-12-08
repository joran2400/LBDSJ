// Actualité de l'accueil : l'administrateur met en avant une ligne du journal des
// modifications (nouvel événement, inscriptions ouvertes, date modifiée, nouvel article…).
import { useEffect, useState } from 'react'
import { prevenirTousLesAbonnes } from './notifications'
import { supabase } from './supabase'
import { useActualisation } from './direct'

export type EntreeJournal = {
  id: string
  created_at: string
  objet: 'evenement' | 'archive' | 'douze_heures'
  ref_id: string | null
  quoi: string
  titre: string
  detail: string | null
}

// L'entrée du journal choisie (null = pas d'actualité ; undefined = chargement).
export function useActualite(): { entree: EntreeJournal | null | undefined; recharger: () => void } {
  const [entree, setEntree] = useState<EntreeJournal | null | undefined>(undefined)
  const [version, setVersion] = useState(0)
  const maj = useActualisation(['actualite', 'journal', 'events', 'archives'])
  useEffect(() => {
    let actif = true
    supabase.from('actualite').select('journal:journal_id (*)').eq('id', 1).maybeSingle().then(({ data }) => {
      if (actif) setEntree(((data as { journal: EntreeJournal | null } | null)?.journal) ?? null)
    })
    return () => { actif = false }
  }, [version, maj])
  return { entree, recharger: () => setVersion((v) => v + 1) }
}

export async function chargerJournal(nombre = 40): Promise<EntreeJournal[]> {
  const { data } = await supabase.from('journal').select('*').order('created_at', { ascending: false }).limit(nombre)
  return (data ?? []) as EntreeJournal[]
}

export async function definirActualite(journalId: string | null): Promise<boolean> {
  const { error } = await supabase.from('actualite').update({ journal_id: journalId }).eq('id', 1)
  return !error
}

// Après la création d'un événement ou d'un article : notification et / ou mise à la une.
// Renvoie un avertissement si quelque chose n'a pas marché (l'enregistrement, lui, est fait).
export async function apresPublication(
  objet: 'evenement' | 'archive', id: string, options: { prevenir: boolean; aLaUne: boolean },
): Promise<string | null> {
  const pb: string[] = []
  if (options.aLaUne) {
    const { data } = await supabase.from('journal').select('id').eq('ref_id', id)
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (!data || !(await definirActualite(data.id))) pb.push("la mise en actualité sur l'accueil")
  }
  if (options.prevenir) {
    try { await prevenirTousLesAbonnes(objet, id) } catch { pb.push('la notification') }
  }
  return pb.length ? `Enregistré, mais ${pb.join(' et ')} n'a pas fonctionné.` : null
}
