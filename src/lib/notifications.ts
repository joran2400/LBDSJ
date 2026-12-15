// Notifications sur le téléphone (Web Push).
// Le téléphone s'abonne une fois ; ensuite le club peut le prévenir même application fermée :
// nouvel événement, nouvel article, compte validé, et (admin) message ou demande de compte reçus.
// Sur iPhone : il faut d'abord installer l'application sur l'écran d'accueil (iOS 16.4 ou plus).
import { useCallback, useEffect, useState } from 'react'
import { appelerFonction } from './supabase'

export type EtatNotifications = 'indisponible' | 'iphone-a-installer' | 'refusees' | 'inactives' | 'actives'

export function notificationsPossibles(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

function estIphoneNonInstalle(): boolean {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  const installe = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone
  return ios && !installe
}

async function enregistrement(): Promise<ServiceWorkerRegistration | null> {
  if (!notificationsPossibles()) return null
  // Le service worker est installé par la PWA au chargement ; on attend qu'il soit prêt (5 s au plus).
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((ok) => setTimeout(() => ok(null), 5000)),
  ])
}

export async function abonnementActuel(): Promise<PushSubscription | null> {
  const reg = await enregistrement()
  return reg ? reg.pushManager.getSubscription() : null
}

export async function etatNotifications(): Promise<EtatNotifications> {
  if (!notificationsPossibles()) return estIphoneNonInstalle() ? 'iphone-a-installer' : 'indisponible'
  if (Notification.permission === 'denied') return 'refusees'
  const abo = Notification.permission === 'granted' ? await abonnementActuel() : null
  return abo ? 'actives' : 'inactives'
}

function versUint8(base64: string): Uint8Array<ArrayBuffer> {
  const b = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const brut = atob(b)
  const tab = new Uint8Array(new ArrayBuffer(brut.length))
  for (let i = 0; i < brut.length; i++) tab[i] = brut.charCodeAt(i)
  return tab
}

// Demande l'autorisation et abonne ce téléphone. Renvoie l'abonnement (ou une erreur en français).
export async function creerAbonnement(): Promise<PushSubscription> {
  if (!notificationsPossibles()) {
    throw new Error(estIphoneNonInstalle()
      ? "Sur iPhone, installez d'abord l'application sur l'écran d'accueil (Partager → Sur l'écran d'accueil), puis ouvrez-la depuis l'icône."
      : 'Ce navigateur ne permet pas les notifications.')
  }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error('Les notifications ont été refusées. Vous pouvez les autoriser dans les réglages du téléphone (site ou application LBDSJ).')
  }
  const reg = await enregistrement()
  if (!reg) throw new Error("L'application n'est pas encore prête. Rechargez la page et réessayez.")
  const existant = await reg.pushManager.getSubscription()
  if (existant) return existant
  const { cle } = await appelerFonction<{ cle: string }>('notifications', { action: 'cle' })
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: versUint8(cle) })
}

export async function activerNotifications(): Promise<void> {
  const abo = await creerAbonnement()
  await appelerFonction('notifications', { action: 'abonner', abonnement: abo.toJSON() })
}

// Notification d'essai : le serveur l'envoie 10 secondes plus tard, le temps de fermer l'application.
export async function testerNotifications(): Promise<void> {
  const abo = await abonnementActuel()
  if (!abo) throw new Error("Les notifications ne sont pas activées sur ce téléphone.")
  // On (ré)enregistre d'abord l'abonnement, au cas où le serveur l'aurait perdu.
  await appelerFonction('notifications', { action: 'abonner', abonnement: abo.toJSON() })
  await appelerFonction('notifications', { action: 'tester', endpoint: abo.endpoint })
}

export async function desactiverNotifications(): Promise<void> {
  const abo = await abonnementActuel()
  if (!abo) return
  await appelerFonction('notifications', { action: 'desabonner', endpoint: abo.endpoint }).catch(() => undefined)
  await abo.unsubscribe()
}

// Après une connexion / déconnexion : l'abonnement de ce téléphone suit le compte.
export async function relierAbonnement(): Promise<void> {
  try {
    if (!notificationsPossibles() || Notification.permission !== 'granted') return
    const abo = await abonnementActuel()
    if (abo) await appelerFonction('notifications', { action: 'abonner', abonnement: abo.toJSON() })
  } catch { /* pas grave : ce sera refait à la prochaine connexion */ }
}

// Admin : prévenir tout le monde d'un nouvel événement ou d'un nouvel article.
export async function prevenirTousLesAbonnes(type: 'evenement' | 'archive', id: string): Promise<number> {
  const r = await appelerFonction<{ envoyes: number }>('notifications', { action: 'envoyer', type, id })
  return r.envoyes
}

// Admin : programme ou tirage ajouté (prévient les inscrits, ou les licenciés s'il n'y a pas d'inscription).
export async function prevenirPiece(id: string, piece: 'programme' | 'tirage'): Promise<number> {
  const r = await appelerFonction<{ envoyes: number }>('notifications', { action: 'envoyer', type: piece, id })
  return r.envoyes
}

// Membre : photo déposée sur le mur (prévient l'admin).
export async function prevenirDepotPhoto(id: string): Promise<void> {
  await appelerFonction('notifications', { action: 'mur_depot', id })
}

// Admin : photo du mur validée ou refusée (l'auteur est prévenu).
export async function deciderPhoto(id: string, decision: 'valider' | 'refuser', motif = ''): Promise<void> {
  await appelerFonction('notifications', { action: 'mur_decision', id, decision, motif })
}

// Admin : inscriptions d'un concours ouvertes ou fermées (prévient ceux qui peuvent s'inscrire).
export async function prevenirInscriptions(id: string): Promise<number> {
  const r = await appelerFonction<{ envoyes: number }>('notifications', { action: 'envoyer', type: 'inscriptions', id })
  return r.envoyes
}

// Admin : notification d'un autre ajout (document, fermeture du boulodrome, 12 Heures…).
export type Public = 'tous' | 'membres' | 'licencies' | 'societaires'
export async function prevenirLibre(n: { titre: string; texte?: string; url: string; pour: Public }): Promise<number> {
  const r = await appelerFonction<{ envoyes: number }>('notifications', { action: 'envoyer', type: 'libre', ...n })
  return r.envoyes
}

export function useEtatNotifications() {
  const [etat, setEtat] = useState<EtatNotifications | null>(null)
  const actualiser = useCallback(() => { void etatNotifications().then(setEtat) }, [])
  useEffect(actualiser, [actualiser])
  return { etat, actualiser }
}
