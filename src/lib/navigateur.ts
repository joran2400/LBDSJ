// Quel navigateur ? L'application est-elle installée ? Comment l'installer ?
// Sert aux conseils d'installation et de notifications, adaptés à chaque navigateur
// (Chrome, Safari, Samsung Internet, Firefox, Edge, Opera, et navigateurs intégrés
// aux applications comme les lecteurs de QR code, Facebook, Messenger…).
import { useEffect, useState } from 'react'

export type Nom = 'samsung' | 'firefox' | 'edge' | 'opera' | 'chrome' | 'safari' | 'integre' | 'autre'
export type Navigateur = { nom: Nom; libelle: string; ios: boolean; android: boolean }

export function detecterNavigateur(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): Navigateur {
  const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)
  const android = /android/i.test(ua)
  const r = (nom: Nom, libelle: string): Navigateur => ({ nom, libelle, ios, android })
  // Navigateurs intégrés à une autre application : ni installation, ni notifications.
  if (/FBAN|FBAV|FB_IAB|Instagram|Messenger|Snapchat|Line\/|MicroMessenger|TikTok|musical_ly|Twitter|LinkedInApp|GSA\//i.test(ua)) {
    return r('integre', 'le navigateur intégré')
  }
  if (android && /;\s*wv\)/i.test(ua)) return r('integre', 'le navigateur intégré')
  if (/SamsungBrowser/i.test(ua)) return r('samsung', 'Samsung Internet')
  if (/Firefox|FxiOS/i.test(ua)) return r('firefox', 'Firefox')
  if (/Edg(e|A|iOS)?\//i.test(ua)) return r('edge', 'Edge')
  if (/OPR\/|OPiOS|Opera/i.test(ua)) return r('opera', 'Opera')
  if (/CriOS|Chrome\//i.test(ua)) return r('chrome', 'Chrome')
  if (ios && !/Safari\//i.test(ua)) return r('integre', 'le navigateur intégré')
  if (/Safari\//i.test(ua)) return r('safari', 'Safari')
  return r('autre', 'ce navigateur')
}

export function estInstallee(): boolean {
  if (typeof window === 'undefined') return false
  return !!(window.matchMedia?.('(display-mode: standalone)').matches
    || window.matchMedia?.('(display-mode: fullscreen)').matches
    || window.matchMedia?.('(display-mode: minimal-ui)').matches
    || (navigator as { standalone?: boolean }).standalone)
}

// ---------- Bouton « Installer » (Chrome, Edge, Samsung Internet, Opera sur Android et ordinateur) ----------
// Le navigateur propose l'installation par l'événement « beforeinstallprompt » ; on le garde
// pour le déclencher quand la personne touche notre bouton.
type InvitationInstallation = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let invitation: InvitationInstallation | null = null
const abonnes = new Set<() => void>()
const prevenir = () => abonnes.forEach((f) => f())

export function ecouterInstallation() {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    invitation = e as InvitationInstallation
    prevenir()
  })
  window.addEventListener('appinstalled', () => { invitation = null; prevenir() })
}

export function useInstallation() {
  const [, setN] = useState(0)
  useEffect(() => {
    const f = () => setN((x) => x + 1)
    abonnes.add(f)
    return () => { abonnes.delete(f) }
  }, [])
  return {
    installee: estInstallee(),
    // Vrai quand le navigateur peut installer en un toucher.
    directe: !!invitation,
    installer: async (): Promise<boolean> => {
      if (!invitation) return false
      const inv = invitation
      await inv.prompt()
      const { outcome } = await inv.userChoice
      invitation = null
      prevenir()
      return outcome === 'accepted'
    },
  }
}

// Étapes d'installation, selon le navigateur (affichées sur la page « Installer l'application »).
export function etapesInstallation(n: Navigateur): string[] {
  if (n.nom === 'integre') {
    return [
      "Vous êtes dans le navigateur d'une autre application (lecteur de QR code, Facebook, Messenger…) : on ne peut pas y installer l'application.",
      n.ios
        ? 'Touchez le bouton « Ouvrir dans Safari » (ou ⋯ puis « Ouvrir dans le navigateur »).'
        : 'Touchez ⋮ (en haut à droite) puis « Ouvrir dans Chrome » / « Ouvrir dans le navigateur ».',
      'Ou copiez l\'adresse de la page et collez-la dans Chrome, Safari, Samsung Internet, Firefox ou Edge.',
    ]
  }
  if (n.ios) {
    const partager = n.nom === 'safari'
      ? 'Touchez le bouton Partager (carré avec une flèche vers le haut, en bas de l\'écran).'
      : n.nom === 'chrome' || n.nom === 'edge'
        ? 'Touchez le bouton Partager (carré avec une flèche, en haut à droite à côté de l\'adresse).'
        : n.nom === 'firefox'
          ? 'Touchez ☰ (en bas à droite), puis « Partager ».'
          : 'Ouvrez le menu de partage du navigateur.'
    return [
      partager,
      'Faites défiler et touchez « Sur l\'écran d\'accueil » (si besoin : « Modifier les actions » pour l\'ajouter).',
      'Touchez « Ajouter » en haut à droite.',
      'Ouvrez ensuite l\'application depuis la nouvelle icône LBDSJ de l\'écran d\'accueil (obligatoire sur iPhone pour recevoir les notifications).',
    ]
  }
  switch (n.nom) {
    case 'samsung':
      return [
        'Touchez l\'icône ⬇ (téléchargement) dans la barre d\'adresse si elle apparaît. Sinon :',
        'Touchez ≡ (en bas à droite) puis « Ajouter la page à » → « Écran d\'accueil » (ou « Ajouter à l\'écran d\'accueil »).',
        'Confirmez avec « Ajouter ». L\'icône LBDSJ apparaît sur l\'écran d\'accueil.',
      ]
    case 'firefox':
      return n.android
        ? [
          'Touchez ⋮ (à côté de l\'adresse, en haut ou en bas selon votre réglage).',
          'Touchez « Ajouter à l\'écran d\'accueil » (ou « Installer »).',
          'Confirmez avec « Ajouter ». L\'icône LBDSJ apparaît sur l\'écran d\'accueil.',
        ]
        : [
          'Sur ordinateur, Firefox ne sait pas installer d\'application : gardez simplement la page en favori (Ctrl + D).',
          'Pour une vraie application, ouvrez l\'adresse dans Chrome ou Edge.',
        ]
    case 'edge':
      return n.android
        ? ['Touchez ⋯ (en bas au milieu).', 'Touchez « Ajouter au téléphone » (ou « Ajouter à l\'écran d\'accueil »).', 'Confirmez avec « Installer ».']
        : ['Cliquez sur l\'icône « Application disponible » dans la barre d\'adresse (ou ⋯ → Applications → « Installer ce site en tant qu\'application »).', 'Cliquez sur « Installer ».']
    case 'opera':
      return ['Touchez ⋮ (en haut à droite).', 'Touchez « Ajouter à » puis « Écran d\'accueil ».', 'Confirmez avec « Ajouter ».']
    case 'chrome':
      return n.android
        ? ['Touchez ⋮ (en haut à droite).', 'Touchez « Installer l\'application » (ou « Ajouter à l\'écran d\'accueil » puis « Installer »).', 'Confirmez avec « Installer ».']
        : ['Cliquez sur l\'icône d\'installation à droite de la barre d\'adresse (écran avec une flèche).', 'Cliquez sur « Installer ».']
    default:
      return [
        'Ouvrez le menu du navigateur (⋮, ⋯ ou ≡).',
        'Cherchez « Installer », « Ajouter à l\'écran d\'accueil » ou « Écran d\'accueil ».',
        'Si rien de tel n\'existe, ouvrez l\'adresse dans Chrome, Samsung Internet, Firefox, Edge ou Safari.',
      ]
  }
}

// Notifications arrivées en retard : conseils pour le téléphone et le navigateur utilisés.
export function conseilsRetard(n: Navigateur): string[] {
  if (n.ios) return ['L\'application doit être ouverte depuis l\'icône de l\'écran d\'accueil, pas depuis le navigateur.', 'Réglages → Notifications → LBDSJ : autoriser, et vérifier que la concentration (« Ne pas déranger ») est coupée.']
  const nav = n.nom === 'samsung' ? 'Samsung Internet' : n.nom === 'firefox' ? 'Firefox' : n.nom === 'edge' ? 'Edge' : n.nom === 'opera' ? 'Opera' : 'Chrome'
  const liste = [
    `Paramètres du téléphone → Applications → ${nav} (et LBDSJ s'il apparaît) → Batterie → « Non restreinte » (ou « Pas d'optimisation »).`,
    `Vérifier que les notifications de ${nav} sont autorisées et que le mode « Ne pas déranger » est coupé.`,
  ]
  if (/samsung/i.test(navigator.userAgent) || n.nom === 'samsung') {
    liste.splice(1, 0, `Samsung : Paramètres → Batterie → Limites d'utilisation en arrière-plan → retirer ${nav} des applications « en veille » ou « en veille prolongée ».`)
  }
  if (n.nom === 'firefox') liste.push('Firefox : ⋮ → Paramètres → Notifications → autoriser.')
  return liste
}
