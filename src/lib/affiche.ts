// Dessine l'affiche A4 d'un événement (200 points par pouce) : date, club, titre, horaire, lieu, logo et QR code.
import qrcode from 'qrcode-generator'

export type TexteAffiche = { dates: string[]; titre: string; horaire: string; lieu: string; details: string; invitation: string; lien: string }

const L = 1654, H = 2339, MARGE = 90
const MAUVE = '#7B2D8E', FONCE = '#5E2170', NUIT = '#3E1449'
const police = (taille: number, graisse = 900) => `${graisse} ${taille}px "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`

// Le bloc date de l'affiche : ["SAMEDI", "18", "SEPTEMBRE"], ou ["DU 18", "AU 19", "SEPTEMBRE"] sur plusieurs jours.
export function blocDate(debut: string, fin: string | null): string[] {
  const d = (jour: string, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('fr-FR', { ...o, timeZone: 'Europe/Paris' }).format(new Date(`${jour}T12:00:00Z`)).toUpperCase()
  const num = (jour: string) => String(Number(jour.slice(8)))
  if (!fin || fin === debut) return [d(debut, { weekday: 'long' }), num(debut), d(debut, { month: 'long' })]
  if (debut.slice(0, 7) === fin.slice(0, 7)) return [`DU ${num(debut)}`, `AU ${num(fin)}`, d(fin, { month: 'long' })]
  return [`DU ${num(debut)} ${d(debut, { month: 'short' })}`, `AU ${num(fin)}`, d(fin, { month: 'long' })]
}

// Coupe un texte en lignes qui tiennent dans la largeur donnée (les retours à la ligne sont gardés).
export function couper(texte: string, largeur: number, mesurer: (t: string) => number): string[] {
  return texte.split('\n').flatMap((para) => {
    const lignes: string[] = []
    let l = ''
    for (const mot of para.trim().split(/\s+/)) {
      if (l && mesurer(`${l} ${mot}`) > largeur) { lignes.push(l); l = mot } else l = l ? `${l} ${mot}` : mot
    }
    return [...lignes, l]
  })
}

function image(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('Logo illisible')); i.src = src })
}

export async function dessinerAffiche(t: TexteAffiche): Promise<Blob> {
  const logo = await image('/logo.jpg')
  const canvas = document.createElement('canvas')
  canvas.width = L; canvas.height = H
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff'; c.fillRect(0, 0, L, H)
  c.textAlign = 'center'; c.textBaseline = 'middle'

  // Écrit une ligne aussi grande que possible dans la largeur.
  const ajuste = (texte: string, x: number, y: number, largeur: number, max: number) => {
    let taille = max
    do c.font = police(taille); while (c.measureText(texte).width > largeur && (taille -= 4) > 20)
    c.fillText(texte, x, y)
  }
  // Un paragraphe centré dans un cadre : la taille baisse jusqu'à ce que tout tienne. Renvoie le bas du texte.
  const bloc = (texte: string, haut: number, hauteur: number, max: number, min: number, graisse: number) => {
    let taille = max, lignes: string[] = []
    for (;; taille -= 4) {
      c.font = police(taille, graisse)
      lignes = couper(texte, L - 2 * MARGE, (x) => c.measureText(x).width)
      const tient = lignes.length * taille * 1.15 <= hauteur && lignes.every((x) => c.measureText(x).width <= L - 2 * MARGE)
      if (tient || taille <= min) break
    }
    const pas = taille * 1.15
    lignes = lignes.slice(0, Math.max(1, Math.floor(hauteur / pas)))
    lignes.forEach((x, i) => c.fillText(x, L / 2, haut + pas * (i + 0.5)))
    return haut + pas * lignes.length
  }

  // En haut : date à gauche, nom du club à droite.
  const d = c.createLinearGradient(MARGE, MARGE, MARGE + 560, MARGE + 560)
  d.addColorStop(0, MAUVE); d.addColorStop(1, NUIT)
  c.fillStyle = d
  c.beginPath(); c.roundRect(MARGE, MARGE, 540, 560, 36); c.fill()
  c.fillStyle = '#fff'
  ajuste(t.dates[0], MARGE + 270, MARGE + 100, 470, 110)
  ajuste(t.dates[1], MARGE + 270, MARGE + 285, 470, 250)
  ajuste(t.dates[2], MARGE + 270, MARGE + 465, 470, 110)
  const xClub = (MARGE + 540 + 40 + L - MARGE) / 2, largeurClub = L - 2 * MARGE - 580
  c.fillStyle = NUIT
  ajuste('LA BOULE DU', xClub, MARGE + 90, largeurClub, 130)
  ajuste('ST JOSEPH', xClub, MARGE + 230, largeurClub, 160)
  c.fillStyle = MAUVE
  ajuste('MAUVES', xClub, MARGE + 440, largeurClub, 260)

  // Au milieu : titre, horaire, lieu, détails.
  c.fillStyle = '#111'
  let y = bloc(t.titre.toUpperCase(), 760, 440, 210, 70, 900) + 30
  c.fillStyle = MAUVE
  if (t.horaire.trim()) y = bloc(t.horaire, y, 130, 110, 50, 900) + 15
  c.fillStyle = '#222'
  if (t.lieu.trim()) y = bloc(t.lieu, y, 110, 74, 40, 700) + 30
  c.fillStyle = '#333'
  if (t.details.trim()) bloc(t.details.trim(), y, 1690 - y, 62, 34, 500)

  // En bas : bandeau mauve, logo du club et QR code.
  const b = c.createLinearGradient(0, 0, L, 0)
  b.addColorStop(0, NUIT); b.addColorStop(1, MAUVE)
  c.fillStyle = b; c.fillRect(0, 1960, L, H - 1960)
  const r = 235, cx = MARGE + r, cy = 1960
  c.fillStyle = '#fff'; c.beginPath(); c.arc(cx, cy, r + 14, 0, 7); c.fill()
  c.save(); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip(); c.drawImage(logo, cx - r, cy - r, 2 * r, 2 * r); c.restore()

  const qr = qrcode(0, 'M'); qr.addData(t.lien); qr.make()
  const cote = 480, xq = L - MARGE - cote, yq = 1725, n = qr.getModuleCount(), bord = 4 // marge blanche de 4 modules
  c.fillStyle = '#fff'; c.beginPath(); c.roundRect(xq, yq, cote, cote, 28); c.fill()
  c.strokeStyle = FONCE; c.lineWidth = 6; c.stroke()
  const m = Math.floor((cote - 12) / (n + 2 * bord)), dep = Math.round((cote - m * n) / 2)
  c.fillStyle = '#000'
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (qr.isDark(i, j)) c.fillRect(xq + dep + j * m, yq + dep + i * m, m, m)
  c.fillStyle = '#fff'
  ajuste(t.invitation, xq + cote / 2, yq + cote + 65, cote + 120, 46)

  return new Promise((ok, ko) => canvas.toBlob((x) => (x ? ok(x) : ko(new Error('Affiche impossible à créer'))), 'image/jpeg', 0.92))
}
