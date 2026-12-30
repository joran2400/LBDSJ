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
// Certains navigateurs (Samsung Internet notamment) ne répondent jamais : la promesse reste
// alors en attente, et on vérifie l'autorisation par d'autres moyens (voir attendreAutorisation).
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

// Service worker déjà prêt (gardé dès l'ouverture de l'écran : le toucher « Activer » va plus vite).
let regPrete: ServiceWorkerRegistration | null = null

async function enregistrement(): Promise<ServiceWorkerRegistration | null> {
  if (!notificationsPossibles()) return null
  if (regPrete) return regPrete
  // Le service worker est installé par la PWA au chargement ; on attend qu'il soit prêt (10 s au plus : plus long sur certains navigateurs).
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((ok) => setTimeout(() => ok(null), 10000)),
  ]).catch(() => null)
  if (reg) regPrete = reg
  return reg
}

// Clé publique du serveur, gardée sur le téléphone : l'abonnement part tout de suite au toucher.
const CLE_VAPID = 'lbdsj-cle-vapid'
async function clePublique(): Promise<string> {
  const gardee = localStorage.getItem(CLE_VAPID)
  if (gardee) return gardee
  const { cle } = await avecDelai(appelerFonction<{ cle: string }>('notifications', { action: 'cle' }), 20_000,
    'Le serveur du club ne répond pas. Vérifiez votre connexion internet puis réessayez.')
  localStorage.setItem(CLE_VAPID, cle)
  return cle
}

// À l'affichage d'un écran qui propose les notifications : prépare le service worker et la clé.
export function preparerNotifications() {
  if (!notificationsPossibles()) return
  void enregistrement()
  void appelerFonction<{ cle: string }>('notifications', { action: 'cle' })
    .then((r) => { if (r?.cle) localStorage.setItem(CLE_VAPID, r.cle) }, () => undefined)
}

// « Couper » touché : on ne réabonne plus tout seul ce téléphone.
const CLE_COUPEES = 'lbdsj-notifications-coupees'
const coupees = () => localStorage.getItem(CLE_COUPEES) === '1'

// Autorisation réelle : Samsung Internet (et d'autres) peuvent répondre « pas encore demandé »
// alors que le site est autorisé dans les réglages. On interroge donc aussi les autres sources.
export async function permissionReelle(reg?: ServiceWorkerRegistration | null): Promise<NotificationPermission> {
  if (!notificationsPossibles()) return 'default'
  if (Notification.permission === 'granted') return 'granted'
  let site: string | null = null
  try {
    site = (await avecDelai(navigator.permissions.query({ name: 'notifications' as PermissionName }), 2000, '')).state
  } catch { /* pas disponible */ }
  if (site === 'granted') return 'granted'
  try {
    if (reg && await avecDelai(reg.pushManager.permissionState({ userVisibleOnly: true }), 2000, '') === 'granted') return 'granted'
  } catch { /* pas disponible */ }
  return Notification.permission === 'denied' || site === 'denied' ? 'denied' : 'default'
}

export async function abonnementActuel(): Promise<PushSubscription | null> {
  const reg = await enregistrement()
  if (!reg) return null
  // Pas de réponse en 8 s : on considère « pas abonné » (sinon l'écran attendrait pour toujours).
  return Promise.race([reg.pushManager.getSubscription(), new Promise<null>((ok) => setTimeout(() => ok(null), 8000))])
    .catch(() => null)
}

// Une seule vérification à la fois (elle est relancée à chaque retour dans l'application).
let verification: Promise<EtatNotifications> | null = null
export function etatNotifications(): Promise<EtatNotifications> {
  verification ??= calculerEtat().finally(() => { verification = null })
  return verification
}

async function calculerEtat(): Promise<EtatNotifications> {
  if (!notificationsPossibles()) return estIphoneNonInstalle() ? 'iphone-a-installer' : 'indisponible'
  const reg = await enregistrement()
  const abo = reg ? await abonnementActuel() : null
  const permission = await permissionReelle(reg)
  if (abo && permission !== 'denied') return 'actives'
  if (permission === 'denied') return 'refusees'
  // Autorisé (par exemple à la main dans les réglages) mais pas encore abonné : on abonne tout seul.
  if (permission === 'granted' && reg && !coupees()) {
    try {
      await activerNotifications({ attente: 15_000 })
      return 'actives'
    } catch { /* on laisse le bouton « Activer » */ }
  }
  return 'inactives'
}

function versUint8(base64: string): Uint8Array<ArrayBuffer> {
  const b = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const brut = atob(b)
  const tab = new Uint8Array(new ArrayBuffer(brut.length))
  for (let i = 0; i < brut.length; i++) tab[i] = brut.charCodeAt(i)
  return tab
}

const pause = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))

// Attend la réponse à la demande d'autorisation, OU l'autorisation donnée autrement (fenêtre
// discrète du navigateur, réglages du site…), vérifiée chaque seconde. 'attente' = rien de clair.
async function attendreAutorisation(reponse: () => NotificationPermission | null, reg: ServiceWorkerRegistration, ms: number):
  Promise<NotificationPermission | 'attente'> {
  const fin = Date.now() + ms
  do {
    const r = reponse()
    if (r === 'granted' || r === 'denied') return r
    const reelle = await permissionReelle(reg)
    if (reelle === 'granted' || r === 'default') return reelle
    await pause(1000)
  } while (Date.now() < fin)
  return 'attente'
}

const MSG_SERVICE = 'Le service de notifications du téléphone ne répond pas. Vérifiez la connexion internet et que les « Services Google Play » sont à jour, puis réessayez.'
const bloquees = () => new Error(`Les notifications sont bloquées. Pour les autoriser : ${commentAutoriser()}`)

// Demande l'autorisation et abonne ce téléphone. Renvoie l'abonnement (ou une erreur en français).
// attente : temps laissé à la personne pour répondre (plus court depuis un formulaire).
export async function creerAbonnement(options: { attente?: number } = {}): Promise<PushSubscription> {
  if (!notificationsPossibles()) {
    throw new Error(estIphoneNonInstalle()
      ? "Sur iPhone, installez d'abord l'application sur l'écran d'accueil (Partager → Sur l'écran d'accueil), puis ouvrez-la depuis l'icône."
      : raisonIndisponible())
  }
  const attente = options.attente ?? 60_000
  // 1) La demande d'autorisation part TOUT DE SUITE (encore dans le toucher de la personne).
  let reponse: NotificationPermission | null = Notification.permission === 'granted' ? 'granted' : null
  if (!reponse) void demanderPermission().then((p) => { reponse = p })
  const reg = await enregistrement()
  if (!reg) throw new Error("L'application finit de se charger. Patientez quelques secondes, rechargez la page puis réessayez.")
  const existant = await avecDelai(reg.pushManager.getSubscription(), 10_000, '').catch(() => null)
  if (existant) return existant
  const cle = await clePublique()

  const abonner = async (): Promise<PushSubscription> => {
    const essai = (k: string) => avecDelai(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: versUint8(k) }), 25_000, MSG_SERVICE)
    try {
      return await essai(cle)
    } catch (e) {
      const err = e as Error
      const m = `${err.message ?? ''} ${err.name ?? ''}`
      if (err.message === MSG_SERVICE) throw e
      if (err.name === 'NotAllowedError') throw Object.assign(new Error('refus'), { refus: true })
      if (/applicationServerKey|InvalidAccessError|InvalidStateError/i.test(m)) {
        // Clé gardée périmée (ou ancien abonnement avec une autre clé) : on repart de zéro une fois.
        localStorage.removeItem(CLE_VAPID)
        await (await reg.pushManager.getSubscription().catch(() => null))?.unsubscribe().catch(() => undefined)
        return essai(await clePublique())
      }
      if (/push service|registration failed|AbortError|not available/i.test(m)) {
        const n = detecterNavigateur()
        throw new Error(n.android ? `${MSG_SERVICE} Si cela continue, essayez depuis Chrome.`
          : 'Le service de notifications du navigateur ne répond pas. Vérifiez la connexion internet puis réessayez dans un instant.')
      }
      throw new Error(`L'activation des notifications n'a pas abouti (${err.name || err.message}). Réessayez dans un instant.`)
    }
  }
  const estRefus = (e: unknown) => !!(e as { refus?: boolean }).refus

  // 2) On attend la réponse… mais si rien ne vient en 6 s (Samsung Internet : la fenêtre de
  //    demande peut rester invisible), on tente l'abonnement directement : il réussit si
  //    l'autorisation est en fait déjà donnée, et sinon affiche souvent la demande lui-même.
  let permission = await attendreAutorisation(() => reponse, reg, Math.min(6000, attente))
  if (permission === 'denied') throw bloquees()
  try {
    return await abonner()
  } catch (e) {
    if (!estRefus(e)) throw e
    if (permission === 'granted') throw bloquees()
  }
  // 3) Toujours rien : on laisse encore le temps de répondre (ou d'autoriser à la main).
  if (permission === 'attente') permission = await attendreAutorisation(() => reponse, reg, Math.max(0, attente - 6000))
  if (permission === 'granted') {
    try { return await abonner() } catch (e) { throw estRefus(e) ? bloquees() : e }
  }
  if (permission === 'denied') throw bloquees()
  throw new Error(permission === 'default'
    ? `Vous n'avez pas autorisé les notifications. Touchez de nouveau « Activer » puis « Autoriser ». Si aucune fenêtre ne s'affiche : ${commentAutoriser()}`
    : `La demande d'autorisation ne s'est pas affichée. Autorisez les notifications à la main : ${commentAutoriser()} Revenez ensuite dans l'application : l'activation se fera toute seule.`)
}

export async function activerNotifications(options: { attente?: number } = {}): Promise<void> {
  localStorage.removeItem(CLE_COUPEES)
  const abo = await creerAbonnement(options)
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
  localStorage.setItem(CLE_COUPEES, '1')
  const abo = await abonnementActuel()
  if (!abo) return
  await appelerFonction('notifications', { action: 'desabonner', endpoint: abo.endpoint }).catch(() => undefined)
  await abo.unsubscribe()
}

// Après une connexion / déconnexion : l'abonnement de ce téléphone suit le compte.
export async function relierAbonnement(): Promise<void> {
  try {
    if (!notificationsPossibles() || Notification.permission === 'denied') return
    const abo = await abonnementActuel()
    if (abo) await appelerFonction('notifications', { action: 'abonner', abonnement: abo.toJSON() })
  } catch { /* pas grave : ce sera refait à la prochaine connexion */ }
}

// Informations techniques (pour comprendre un problème sur un téléphone précis).
export async function infosTechniques(): Promise<string[]> {
  const n = detecterNavigateur()
  const version = navigator.userAgent.match(/(SamsungBrowser|EdgA|Edg|OPR|Firefox|Chrome|Version)\/[\d.]+/)?.[0] ?? '?'
  const lignes = [
    `Navigateur : ${n.libelle}${n.android ? ' (Android)' : n.ios ? ' (iPhone)' : ''} · ${version}`,
    `Application installée : ${estInstallee() ? 'oui' : 'non'}`,
    `Notifications possibles : ${notificationsPossibles() ? 'oui' : 'non'}`,
  ]
  if (!notificationsPossibles()) return lignes
  lignes.push(`Autorisation (page) : ${Notification.permission}`)
  try {
    lignes.push(`Autorisation (site) : ${(await avecDelai(navigator.permissions.query({ name: 'notifications' as PermissionName }), 2000, 'pas de réponse')).state}`)
  } catch (e) { lignes.push(`Autorisation (site) : ${(e as Error).message || 'inconnue'}`) }
  const reg = await enregistrement()
  lignes.push(`Service worker : ${reg ? (reg.active ? 'actif' : 'en installation') : 'pas prêt'}`)
  if (reg) {
    try {
      lignes.push(`Autorisation (push) : ${await avecDelai(reg.pushManager.permissionState({ userVisibleOnly: true }), 2000, 'pas de réponse')}`)
    } catch (e) { lignes.push(`Autorisation (push) : ${(e as Error).message || 'inconnue'}`) }
    const abo = await abonnementActuel()
    lignes.push(`Abonnement : ${abo ? `oui (${new URL(abo.endpoint).hostname})` : 'non'}`)
  }
  lignes.push(`Coupées à la main : ${coupees() ? 'oui' : 'non'}`)
  return lignes
}

// Admin : prévenir tout le monde d'un nouvel événement ou d'un nouvel article.
export async function prevenirTousLesAbonnes(type: 'evenement' | 'archive', id: string): Promise<number> {
  const r = await appelerFonction<{ envoyes: number }>('notifications', { action: 'envoyer', type, id })
  return r.envoyes
}

// Admin : programme, tirage, menu ou affiche ajouté (prévient les inscrits, ou les licenciés s'il n'y a pas d'inscription).
export async function prevenirPiece(id: string, piece: 'programme' | 'tirage' | 'menu' | 'affiche'): Promise<number> {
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

// Admin, événement Club : relance « Pensez à répondre » (conviés sans réponse) ou modification
// (conviés, ou seulement les présents). « personnes » : nombre de personnes visées.
export async function prevenirClub(id: string, quoi: 'relance' | 'modification', pour: 'convies' | 'presents' = 'convies'): Promise<{ envoyes: number; personnes: number }> {
  return appelerFonction<{ envoyes: number; personnes: number }>('notifications', { action: 'envoyer', type: `club_${quoi}`, id, pour })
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
  useEffect(() => {
    preparerNotifications()
    actualiser()
    // Retour dans l'application (par exemple après avoir autorisé les notifications dans les
    // réglages) : on revérifie, et l'abonnement se fait tout seul si c'est maintenant autorisé.
    const auRetour = () => { if (document.visibilityState === 'visible') actualiser() }
    document.addEventListener('visibilitychange', auRetour)
    window.addEventListener('focus', auRetour)
    let statut: PermissionStatus | null = null
    navigator.permissions?.query({ name: 'notifications' as PermissionName })
      .then((st) => { statut = st; st.onchange = () => actualiser() }, () => undefined)
    return () => {
      document.removeEventListener('visibilitychange', auRetour)
      window.removeEventListener('focus', auRetour)
      if (statut) statut.onchange = null
    }
  }, [actualiser])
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
