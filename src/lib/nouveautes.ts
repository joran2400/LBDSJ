// Points rouges « nouveau » : ce qui a été ajouté depuis ma dernière visite d'une rubrique.
// Pour tout le monde (invités compris), sans notification : la date de dernière visite de chaque
// rubrique est gardée sur le téléphone (par compte). À la toute première ouverture, rien n'est
// marqué nouveau (sinon tout serait en rouge).
//
//   calendrier     : nouveaux événements, inscriptions ouvertes
//   archives       : nouveaux articles, nouvelles photos d'un article
//   mur            : nouvelles photos du mur (validées, d'un autre membre)
//   douze_*        : tirage, repas, tombola des 12 Heures publiés ou modifiés ;
//                    douze_page : autre contenu de la page (blocs, affiche, dates, horaires)
//   boulodrome     : nouvelle réservation d'un créneau (membres)
//   materiel       : nouveau prêt de matériel (personnes autorisées)
//   admin_inscriptions : nouvelles inscriptions aux concours (admin)
import { createContext, useEffect, useState, useSyncExternalStore } from 'react'
import { useAuth } from '../auth/Auth'
import { useActualisation } from './direct'
import { supabase } from './supabase'

export type CleNouveaute = 'calendrier' | 'archives' | 'mur' | 'douze_tirage' | 'douze_repas' | 'douze_tombola' | 'douze_page'
  | 'boulodrome' | 'materiel' | 'admin_inscriptions'

const CLES: CleNouveaute[] = ['calendrier', 'archives', 'mur', 'douze_tirage', 'douze_repas', 'douze_tombola', 'douze_page',
  'boulodrome', 'materiel', 'admin_inscriptions']

export type Nouveautes = Record<CleNouveaute, number>
const ZERO: Nouveautes = Object.fromEntries(CLES.map((c) => [c, 0])) as Nouveautes

// ---------- Dates de dernière visite (sur le téléphone) ----------
let qui = 'invite'
const stockage = (cle: string) => `lbdsj-vu:${qui}:${cle}`

// Dernière visite ; à la première fois, c'est maintenant (rien de « nouveau »).
export function lireVu(cle: string, parDefaut?: string): string {
  const v = localStorage.getItem(stockage(cle))
  if (v) return v
  const d = parDefaut ?? new Date().toISOString()
  localStorage.setItem(stockage(cle), d)
  return d
}
export function ecrireVu(cle: string, quand = new Date().toISOString()) {
  localStorage.setItem(stockage(cle), quand)
}

// ---------- Compteurs partagés par tous les écrans ----------
let etat: Nouveautes = ZERO
const abonnes = new Set<() => void>()
const ouvertes = new Map<CleNouveaute, number>() // rubriques affichées en ce moment
let calcul = 0

function publier(e: Nouveautes) {
  etat = e
  abonnes.forEach((f) => f())
}

async function compter(q: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
  try {
    const r = await q
    return r.error ? 0 : r.count ?? 0
  } catch {
    return 0
  }
}

type Contexte = { profilId: string | null; role: string }
let contexte: Contexte = { profilId: null, role: 'invite' }

async function calculer() {
  const numero = ++calcul
  const { profilId, role } = contexte
  // Une rubrique ouverte à l'écran est « vue » au fur et à mesure.
  for (const c of ouvertes.keys()) ecrireVu(c)
  const v = Object.fromEntries(CLES.map((c) => [c, lireVu(c)])) as Record<CleNouveaute, string>
  const membre = role !== 'invite' && !!profilId
  const tete = { count: 'exact' as const, head: true }

  const [calendrier, archives, mur, page, boulodrome, materiel, inscriptions] = await Promise.all([
    compter(supabase.from('journal').select('id', tete).eq('objet', 'evenement')
      .in('quoi', ['Nouvel événement', 'Inscriptions ouvertes']).gt('created_at', v.calendrier)),
    compter(supabase.from('journal').select('id', tete).eq('objet', 'archive')
      .in('quoi', ['Nouvel article', 'Nouvelles photos']).gt('created_at', v.archives)),
    (() => {
      let q = supabase.from('mur_photos').select('id', tete).eq('statut', 'validee').gt('valide_at', v.mur)
      if (profilId) q = q.neq('auteur_id', profilId)
      return compter(q)
    })(),
    Promise.resolve(supabase.from('twelve_hours_page').select('*').eq('id', 1).maybeSingle())
      .then((r) => (r.data ?? {}) as Record<string, string | null>, () => ({} as Record<string, string | null>)),
    membre
      ? compter(supabase.from('reservations_boulodrome').select('id', tete).gt('created_at', v.boulodrome).neq('profile_id', profilId!))
      : 0,
    membre
      ? compter(supabase.from('prets_materiel').select('id', tete).gt('created_at', v.materiel)
        .or(`cree_par.is.null,cree_par.neq.${profilId}`))
      : 0,
    role === 'admin'
      ? compter(supabase.from('registrations').select('id', tete).gt('created_at', v.admin_inscriptions)
        .or(`cree_par.is.null,cree_par.neq.${profilId}`))
      : 0,
  ])
  if (numero !== calcul) return
  const nouveau = (champ: string, cle: CleNouveaute) => (page[champ] && page[champ]! > v[cle] ? 1 : 0)
  publier({
    calendrier, archives, mur, boulodrome, materiel, admin_inscriptions: inscriptions,
    douze_tirage: nouveau('tirage_maj', 'douze_tirage'),
    douze_repas: nouveau('repas_maj', 'douze_repas'),
    douze_tombola: nouveau('tombola_maj', 'douze_tombola'),
    douze_page: nouveau('contenu_maj', 'douze_page'),
  })
}

// À placer une seule fois (cadre de l'application) : compte et recompte en direct.
export function useSuiviNouveautes() {
  const { profil, role } = useAuth()
  const profilId = role === 'invite' ? null : profil?.id ?? null
  // Réglé dès l'affichage (avant les écrans des rubriques, qui lisent leur date de visite).
  qui = profilId ?? 'invite'
  const maj =useActualisation(['events', 'journal', 'archives', 'mur_photos', 'twelve_hours_page', 'prets_materiel', 'reservations_boulodrome'])
  const reveil = useActualisation('tout')
  const [minute, setMinute] = useState(0)
  useEffect(() => {
    // Réservations du boulodrome et inscriptions : relues toutes les 2 minutes.
    const t = setInterval(() => setMinute((m) => m + 1), 120_000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    qui = profilId ?? 'invite'
    contexte = { profilId, role }
    void calculer()
  }, [profilId, role, maj, reveil, minute])
}

export function useNouveautes(): Nouveautes & { douze: number; boulodromeTout: number } {
  const e = useSyncExternalStore(
    (f) => { abonnes.add(f); return () => { abonnes.delete(f) } },
    () => etat,
    () => etat,
  )
  return { ...e, douze: e.douze_tirage + e.douze_repas + e.douze_tombola + e.douze_page, boulodromeTout: e.boulodrome + e.materiel }
}

// Écran d'une rubrique : la marque « vue » (à l'ouverture, pendant l'affichage et en sortant).
// Renvoie la date de la visite précédente, pour signaler les éléments nouveaux dans la liste.
export function useVu(cle: CleNouveaute | null): string | null {
  const [depuis] = useState(() => (cle ? lireVu(cle) : null))
  useEffect(() => {
    if (!cle) return
    ouvertes.set(cle, (ouvertes.get(cle) ?? 0) + 1)
    ecrireVu(cle)
    publier({ ...etat, [cle]: 0 })
    return () => {
      const n = (ouvertes.get(cle) ?? 1) - 1
      if (n <= 0) ouvertes.delete(cle); else ouvertes.set(cle, n)
      ecrireVu(cle)
    }
  }, [cle])
  return depuis
}

// Marque une rubrique « vue » tout de suite (ex. ouverture du tirage des 12 Heures).
export function marquerVu(cle: CleNouveaute) {
  ecrireVu(cle)
  publier({ ...etat, [cle]: 0 })
}

// Rubrique (adresse du menu) → nombre de nouveautés à signaler par un point rouge.
export function nouveautesDe(vers: string, n: ReturnType<typeof useNouveautes>): number {
  switch (vers) {
    case '/calendrier': return n.calendrier
    case '/archives': return n.archives
    case '/mur': return n.mur
    case '/12-heures': return n.douze
    case '/boulodrome': return n.boulodromeTout
    default: return 0
  }
}

// Éléments nouveaux de la liste affichée (événements, articles) : marqués « Nouveau ».
export const IdsNouveaux = createContext<Set<string>>(new Set())

// Journal des nouveautés depuis une date : identifiants des événements / articles concernés.
export function useIdsNouveaux(objet: 'evenement' | 'archive', depuis: string | null): Set<string> {
  const [ids, setIds] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!depuis) return
    const quoi = objet === 'evenement' ? ['Nouvel événement', 'Inscriptions ouvertes'] : ['Nouvel article', 'Nouvelles photos']
    void Promise.resolve(supabase.from('journal').select('ref_id').eq('objet', objet).in('quoi', quoi).gt('created_at', depuis))
      .then(({ data }) => setIds(new Set((data ?? []).map((r: { ref_id: string | null }) => r.ref_id).filter((x): x is string => !!x))))
      .catch(() => undefined)
  }, [objet, depuis])
  return ids
}
