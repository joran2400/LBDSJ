// Notifications sur le téléphone (Web Push).
// Le téléphone s'abonne une fois ; ensuite le club peut le prévenir même application fermée :
// nouvel événement, nouvel article, compte validé, et (admin) message ou demande de compte reçus.
// Sur iPhone : il faut d'abord installer l'application sur l'écran d'accueil (iOS 16.4 ou plus).
import { useCallback, useEffect, useState } from 'react'
import { appelerFonction } from './supabase'
import { detecterNavigateur, estInstallee } from './navigateur'

export type EtatNotifications = 'indisponible' | 'iphone-a-installer' | 'refusees' | 'inactives' | 'actives'

export function notificationsPossibles(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

function estIphoneNonInstalle(): boolean {
  return detecterNavigateur().ios && !estInstallee()
}

// Pourquoi les notifications sont impossibles ici (message adapté au navigateur).
export function raisonIndisponible(): string {
  const n = detecterNavigateur()
  if (n.nom === 'integre') {
    return "Vous êtes dans le navigateur d'une autre application (lecteur de QR code, Facebook…). Ouvrez la page dans Chrome, Samsung Internet, Firefox, Edge ou Safari pour recevoir les notifications."
  }
  if (typeof window !== 'undefined' && !('serviceWorker' in navigator)) {
    return 'Les notifications ne marchent pas en navigation privée. Ouvrez la page dans un onglet normal (ou installez l\'application).'
  }
  return `${n.libelle === 'ce navigateur' ? 'Ce navigateur' : n.libelle} ne permet pas les notifications sur cet appareil. Essayez avec Chrome, Samsung Internet, Firefox ou Edge.`
}

// Chaque étape a un délai maximum : certains navigateurs (Samsung Internet notamment) ne répondent
// parfois jamais, et le bouton restait alors grisé pour toujours.
function avecDelai<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((ok, ko) => {
    const t = setTimeout(() => ko(new Error(message)), ms)
    p.then((v) => { clearTimeout(t); ok(v) }, (e) => { clearTimeout(t); ko(e) })
  })
}

// Comment autoriser les notifications à la main, selon le navigateur.
export function commentAutoriser(): string {
  const n = detecterNavigateur()
  const installee = estInstallee()
  if (n.ios) return 'Réglages de l\'iPhone → Notifications → LBDSJ → Autoriser les notifications.'
  if (n.nom === 'samsung') {
    return (installee ? 'Réglages du téléphone → Applications → LBDSJ (ou Samsung Internet) → Notifications → Autoriser. ' : '')
      + 'Dans Samsung Internet : ≡ → Paramètres → Sites et téléchargements (ou Confidentialité) → Notifications → autoriser les demandes, '
      + 'puis Autorisations de site → Notifications → autoriser ce site. Vérifiez aussi : Réglages du téléphone → Applications → Samsung Internet → Notifications → Autoriser.'
  }
  const nav = n.nom === 'autre' || n.nom === 'integre' ? 'votre navigateur' : n.libelle
  return (installee ? 'Réglages du téléphone → Applications → LBDSJ → Notifications → Autoriser. ' : '')
    + `Dans ${nav} : touchez le cadenas (ou ⓘ) à gauche de l'adresse → Autorisations → Notifications → Autoriser. `
    + `Vérifiez aussi : Réglages du téléphone → Applications → ${nav} → Notifications → Autoriser.`
}

// Demande d'autorisation compatible avec les anciens navigateurs (réponse par « rappel »).
function demanderPermission(): Promise<NotificationPermission> {
  return new Promise((ok) => {
    try {
      const r = Notification.requestPermission(ok) as Promise<NotificationPermission> | undefined
      if (r && typeof r.then === 'function') r.then(ok, () => ok(Notification.permission))
    } catch {
      ok(Notification.permission)
    }
  })
}

async function enregistrement(): Promise<ServiceWorkerRegistration | null> {
  if (!notificationsPossibles()) return null
  // Le service worker est installé par la PWA au chargement ; on attend qu'il soit prêt (10 s au plus : plus long sur certains navigateurs).
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((ok) => setTimeout(() => ok(null), 10000)),
  ])
}

export async function abonnementActuel(): Promise<PushSubscription | null> {
  const reg = await enregistrement()
  if (!reg) return null
  // Pas de réponse en 8 s : on considère « pas abonné » (sinon l'écran attendrait pour toujours).
  return Promise.race([reg.pushManager.getSubscription(), new Promise<null>((ok) => setTimeout(() => ok(null), 8000))])
    .catch(() => null)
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
      : raisonIndisponible())
  }
  const permission = await avecDelai(demanderPermission(), 30_000,
    `La demande d'autorisation ne s'est pas affichée. Autorisez les notifications à la main : ${commentAutoriser()} Puis touchez de nouveau « Activer ».`)
  if (permission !== 'granted') {
    const nav = detecterNavigateur().libelle
    void nav
    throw new Error(permission === 'denied'
      ? `Les notifications sont bloquées. Pour les autoriser : ${commentAutoriser()}`
      : 'Vous n\'avez pas répondu à la demande d\'autorisation. Touchez de nouveau « Activer » puis « Autoriser ».')
  }
  const reg = await enregistrement()
  if (!reg) throw new Error("L'application finit de se charger. Patientez quelques secondes, rechargez la page puis réessayez.")
  const existant = await avecDelai(reg.pushManager.getSubscription(), 10_000, 'Le téléphone ne répond pas (abonnement). Fermez complètement l\'application, rouvrez-la et réessayez.')
  if (existant) return existant
  const { cle } = await avecDelai(appelerFonction<{ cle: string }>('notifications', { action: 'cle' }), 20_000,
    'Le serveur du club ne répond pas. Vérifiez votre connexion internet puis réessayez.')
  try {
    return await avecDelai(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: versUint8(cle) }), 25_000,
      'Le service de notifications du téléphone ne répond pas. Vérifiez la connexion internet et que les « Services Google Play » sont à jour, puis réessayez. Si cela continue, activez les notifications depuis Chrome.')
  } catch (e) {
    const n = detecterNavigateur()
    const m = (e as Error).message ?? ''
    if (/ne répond pas/.test(m)) throw e
    if ((e as Error).name === 'NotAllowedError') throw new Error(`Les notifications sont bloquées. Pour les autoriser : ${commentAutoriser()}`)
    if (/push service|registration failed|AbortError|not available/i.test(m + (e as Error).name)) {
      throw new Error(n.nom === 'samsung' || n.nom === 'chrome' || n.nom === 'edge' || n.nom === 'opera'
        ? `Le service de notifications du téléphone ne répond pas. Vérifiez la connexion internet, que les « Services Google Play » sont à jour, puis réessayez. Si cela continue, essayez depuis Chrome.`
        : 'Le service de notifications du navigateur ne répond pas. Vérifiez la connexion internet puis réessayez dans un instant.')
    }
    throw new Error('L\'activation des notifications n\'a pas abouti. Réessayez dans un instant.')
  }
}

export async function activerNotifications(): Promise<void> {
  const abo = await creerAbonnement()
  await avecDelai(appelerFonction('notifications', { action: 'abonner', abonnement: abo.toJSON() }), 20_000,
    'Le serveur du club ne répond pas. Vérifiez votre connexion internet puis réessayez.')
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

// ---------------------------------------------------------------------
// Diagnostic (bouton « Tester ») : vérifie chaque étape séparément pour savoir ce qui bloque.
//   1) le téléphone sait-il AFFICHER une notification ? (sans passer par internet)
//   2) le serveur arrive-t-il à l'ENVOYER ? (réponse du service Google / Mozilla / Apple)
//   3) le téléphone la REÇOIT-il ? (le service worker prévient l'application)
// Un abonnement refusé par le service (périmé, anciennes clés) est refait automatiquement.
// ---------------------------------------------------------------------
export type Diagnostic = {
  affichage: { ok: boolean; detail?: string }
  envoi: { ok: boolean; statut: number | null; service: string; detail: string } | null
  reception: { ok: boolean; erreur?: string | null } | null
  reabonne: boolean
}

type ReponseDiagnostic = { enregistre: boolean; ok?: boolean; statut?: number | null; service?: string; detail?: string }

export async function diagnostiquer(): Promise<Diagnostic> {
  const reg = await enregistrement()
  if (!reg) throw new Error("L'application finit de se charger. Patientez quelques secondes, rechargez la page puis réessayez.")
  const resultat: Diagnostic = { affichage: { ok: false }, envoi: null, reception: null, reabonne: false }

  // 1) Affichage direct, sans internet.
  try {
    await avecDelai(reg.showNotification('Test 1 : affichage ✅', {
      body: 'Ce téléphone sait afficher les notifications de La Boule du St Joseph.',
      icon: '/pwa-192.png', tag: 'lbdsj-test-local',
    }), 8000, "Le téléphone n'a pas répondu.")
    resultat.affichage = { ok: true }
  } catch (e) {
    resultat.affichage = { ok: false, detail: (e as Error).message }
  }

  // 3) (préparé avant l'envoi) écoute de la réception par le service worker.
  const reception = new Promise<{ ok: boolean; erreur?: string | null }>((ok) => {
    const ecoute = (ev: MessageEvent) => {
      if (ev.data?.type !== 'lbdsj-push') return
      navigator.serviceWorker.removeEventListener('message', ecoute)
      clearTimeout(t)
      ok({ ok: true, erreur: ev.data.erreur ?? null })
    }
    navigator.serviceWorker.addEventListener('message', ecoute)
    const t = setTimeout(() => { navigator.serviceWorker.removeEventListener('message', ecoute); ok({ ok: false }) }, 25_000)
  })

  // 2) Envoi par le serveur, tout de suite.
  const envoyer = async (): Promise<ReponseDiagnostic> => {
    const abo = await creerAbonnement()
    await appelerFonction('notifications', { action: 'abonner', abonnement: abo.toJSON() })
    return avecDelai(appelerFonction<ReponseDiagnostic>('notifications', { action: 'diagnostic', endpoint: abo.endpoint }), 25_000,
      'Le serveur du club ne répond pas. Vérifiez votre connexion internet puis réessayez.')
  }
  let r = await envoyer()
  if (!r.ok && [401, 403, 404, 410].includes(r.statut ?? 0)) {
    // Abonnement refusé : on en refait un tout neuf et on réessaie.
    const ancien = await reg.pushManager.getSubscription()
    await ancien?.unsubscribe().catch(() => undefined)
    resultat.reabonne = true
    r = await envoyer()
  }
  resultat.envoi = r.enregistre
    ? { ok: !!r.ok, statut: r.statut ?? null, service: r.service ?? '?', detail: r.detail ?? '' }
    : { ok: false, statut: null, service: '?', detail: "L'abonnement n'a pas été enregistré par le serveur." }

  resultat.reception = resultat.envoi.ok ? await reception : null
  return resultat
}
