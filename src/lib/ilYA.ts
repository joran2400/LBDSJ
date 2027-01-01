// « Il y a 1 an, 2 ans… » : articles des archives parus le même jour, une année passée (bandeau de l'accueil).
import { useEffect, useState } from 'react'
import { aujourdhui } from './dates'
import { supabase } from './supabase'

const PREMIERE_ANNEE = 2012

// Essai demandé par le club : les 1er et 2 janvier 2027, s'il n'y a pas d'article ce jour-là,
// on montre ceux du 1er janvier (marqués « Exemple »).
const EXEMPLE: Record<string, string> = { '2027-01-01': '2027-01-01', '2027-01-02': '2027-01-01' }

// Même jour, chaque année passée (un 29 février n'existe que les années bissextiles).
export function memesJours(jour: string): string[] {
  const annee = Number(jour.slice(0, 4)), reste = jour.slice(4)
  const liste: string[] = []
  for (let a = annee - 1; a >= PREMIERE_ANNEE; a--) {
    const d = `${a}${reste}`
    if (new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d) liste.push(d)
  }
  return liste
}

export type Souvenir = { id: string; titre: string; ans: number; exemple: boolean }

async function chercher(jour: string, exemple: boolean): Promise<Souvenir[]> {
  const { data } = await supabase.from('archives').select('id, titre, publie_le')
    .in('publie_le', memesJours(jour)).order('publie_le', { ascending: false })
  return ((data ?? []) as { id: string; titre: string; publie_le: string }[])
    .map((a) => ({ id: a.id, titre: a.titre, ans: Number(jour.slice(0, 4)) - Number(a.publie_le.slice(0, 4)), exemple }))
}

export function useSouvenirs(): Souvenir[] {
  const [liste, setListe] = useState<Souvenir[]>([])
  useEffect(() => {
    let actif = true
    const jour = aujourdhui()
    void (async () => {
      let l = await chercher(jour, false)
      if (!l.length && EXEMPLE[jour]) l = await chercher(EXEMPLE[jour], true)
      if (actif) setListe(l)
    })()
    return () => { actif = false }
  }, [])
  return liste
}
