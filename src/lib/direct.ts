// Mise à jour en direct : l'écran se rafraîchit tout seul, sans recharger la page.
//  - Supabase Realtime prévient dès qu'un événement, un article, l'actualité ou la page
//    12 Heures change (tables publiques) ;
//  - quand on revient sur l'application (téléphone rallumé, retour d'une autre appli)
//    ou quand le réseau revient, tout est relu.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export type Sujet = 'events' | 'actualite' | 'journal' | 'archives' | 'twelve_hours_page'
  | 'contact_messages' | 'demandes_compte' | 'twelve_hours_waitlist'
  | 'prets_materiel' | 'materiel_responsables' | 'documents' | 'mur_photos' | 'bureau_messages' | 'reservations_boulodrome' | 'ouvertures_boulodrome' | 'desinscriptions' | 'tout'

// Les trois dernières ne sont lisibles (et donc reçues) que par l'administrateur.
const TABLES_EN_DIRECT: Exclude<Sujet, 'tout'>[] = [
  'events', 'actualite', 'journal', 'archives', 'twelve_hours_page',
  'contact_messages', 'demandes_compte', 'twelve_hours_waitlist',
  'prets_materiel', 'materiel_responsables', // prêt de matériel : personnes choisies et admin
  'documents',
  'mur_photos', // mur des photos : validées pour tous, en attente pour l'admin et l'auteur
  'bureau_messages', // discussion du bureau : reçue seulement par les membres du groupe
  'reservations_boulodrome', 'ouvertures_boulodrome', // boulodrome : réservations (membres)
  'desinscriptions', // désinscriptions des membres (admin)
]
const ecouteurs = new Set<(s: Sujet) => void>()
let demarre = false

function prevenir(s: Sujet) {
  for (const f of ecouteurs) f(s)
}

export function demarrerDirect() {
  if (demarre) return
  demarre = true
  let canal = supabase.channel('lbdsj-direct')
  for (const table of TABLES_EN_DIRECT) {
    canal = canal.on('postgres_changes', { event: '*', schema: 'public', table }, () => prevenir(table))
  }
  canal.subscribe()

  // Retour sur l'application : on relit tout (au plus une fois toutes les 5 secondes).
  let dernier = Date.now()
  const reveil = () => {
    if (document.visibilityState !== 'visible' || Date.now() - dernier < 5000) return
    dernier = Date.now()
    prevenir('tout')
  }
  document.addEventListener('visibilitychange', reveil)
  window.addEventListener('focus', reveil)
  window.addEventListener('online', () => { dernier = 0; reveil() })
}

// Renvoie un compteur qui augmente quand une des tables indiquées change :
// à mettre dans les dépendances de l'effet qui charge les données.
export function useActualisation(sujets: Exclude<Sujet, 'tout'>[] | 'tout'): number {
  const [n, setN] = useState(0)
  const cle = sujets === 'tout' ? 'tout' : sujets.join(',')
  useEffect(() => {
    const liste = cle === 'tout' ? null : cle.split(',')
    let minuterie: ReturnType<typeof setTimeout> | undefined
    const f = (s: Sujet) => {
      if (s !== 'tout' && liste && !liste.includes(s)) return
      // Plusieurs changements d'un coup : un seul rechargement.
      clearTimeout(minuterie)
      minuterie = setTimeout(() => setN((x) => x + 1), 300)
    }
    ecouteurs.add(f)
    return () => { ecouteurs.delete(f); clearTimeout(minuterie) }
  }, [cle])
  return n
}
