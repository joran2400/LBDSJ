// Dessin des affiches A4 (200 points par pouce) sur un « canvas » :
//  - dessinerEvenement : date, club, titre, horaire, lieu, logo et QR code ;
//  - dessinerTarifs    : les prix de la buvette, par catégories.
// Les deux acceptent un style (police, couleur, fond) et des éléments libres (images, textes) posés par-dessus.
import qrcode from 'qrcode-generator'
import anton from '@fontsource/anton/files/anton-latin-400-normal.woff2?url'
import caveat from '@fontsource/caveat/files/caveat-latin-700-normal.woff2?url'
import pacifico from '@fontsource/pacifico/files/pacifico-latin-400-normal.woff2?url'
import playfair from '@fontsource/playfair-display/files/playfair-display-latin-800-normal.woff2?url'

export const L = 1654, H = 2339
const MARGE = 90

// ---------- Style ----------
export type CodePolice = 'moderne' | 'affiche' | 'elegante' | 'festive' | 'craie'
type Police = { code: CodePolice; libelle: string; famille: string; fichier?: string; graisse: number; capitales: boolean; echelle: number } // echelle : ces lettres sont plus ou moins hautes
const SYSTEME = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
export const POLICES: Police[] = [
  { code: 'moderne', libelle: 'Moderne', famille: SYSTEME, graisse: 900, capitales: true, echelle: 1 },
  { code: 'affiche', libelle: 'Affiche', famille: 'Anton', fichier: anton, graisse: 400, capitales: true, echelle: 0.85 },
  { code: 'elegante', libelle: 'Élégante', famille: 'Playfair Display', fichier: playfair, graisse: 800, capitales: true, echelle: 1 },
  { code: 'festive', libelle: 'Festive', famille: 'Pacifico', fichier: pacifico, graisse: 400, capitales: false, echelle: 0.72 },
  { code: 'craie', libelle: 'Manuscrite', famille: 'Caveat', fichier: caveat, graisse: 700, capitales: false, echelle: 1.15 },
]
export const COULEURS = ['#7B2D8E', '#1F4E9E', '#0F766E', '#2E7D32', '#C2410C', '#B91C1C', '#1F2937']
export type Fond = 'blanc' | 'creme' | 'ardoise'
export const FONDS: { code: Fond; libelle: string; couleur: string }[] = [
  { code: 'blanc', libelle: 'Blanc', couleur: '#FFFFFF' },
  { code: 'creme', libelle: 'Crème', couleur: '#FBF4E4' },
  { code: 'ardoise', libelle: 'Ardoise', couleur: '#23282B' },
]
export type Style = { police: CodePolice; couleur: string; fond: Fond }
export const STYLE_CLUB: Style = { police: 'moderne', couleur: '#7B2D8E', fond: 'blanc' }

// Image ou texte libre ; x et y : centre (0 à 1) ; taille : largeur de l'image, ou hauteur des lettres (0 à 1).
export type Element = { id: string; type: 'image' | 'texte'; contenu: string; x: number; y: number; taille: number; couleur?: string }
export type Cadre = { id: string; x: number; y: number; l: number; h: number } // place occupée, de 0 à 1

const rvb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
// Mélange deux couleurs (part = 0 : la première, 1 : la seconde).
export function melange(a: string, b: string, part: number): string {
  const x = rvb(a), y = rvb(b)
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * part).toString(16).padStart(2, '0')).join('')
}
export function estClaire(hex: string): boolean {
  const [r, v, b] = rvb(hex)
  return (r * 299 + v * 587 + b * 114) / 1000 > 150
}

// Toutes les couleurs de l'affiche, toujours lisibles quelle que soit la couleur choisie.
function palette(s: Style) {
  const sombre = s.fond === 'ardoise'
  const accent = sombre ? (estClaire(s.couleur) ? s.couleur : melange(s.couleur, '#ffffff', 0.6))
    : estClaire(s.couleur) ? melange(s.couleur, '#000000', 0.45) : s.couleur
  return {
    fond: FONDS.find((f) => f.code === s.fond)!.couleur,
    texte: sombre ? '#FFFFFF' : '#151515', doux: sombre ? '#D7DBDD' : '#3A3A3A', accent,
    bande: s.couleur, bandeFoncee: melange(s.couleur, '#000000', 0.45),
    surBande: estClaire(melange(s.couleur, '#000000', 0.2)) ? '#151515' : '#FFFFFF',
  }
}

// ---------- Préparation (polices et images) ----------
const chargees = new Map<string, Promise<unknown>>()
const images = new Map<string, HTMLImageElement>()

function chargerPolice(code: CodePolice): Promise<unknown> {
  const p = POLICES.find((x) => x.code === code)!
  if (!p.fichier) return Promise.resolve()
  if (!chargees.has(code)) {
    chargees.set(code, new FontFace(p.famille, `url(${p.fichier})`, { weight: String(p.graisse) }).load()
      .then((f) => { document.fonts.add(f) }, () => { chargees.delete(code) })) // hors connexion : police du téléphone
  }
  return chargees.get(code)!
}
function chargerImage(src: string): Promise<void> {
  if (images.has(src)) return Promise.resolve()
  return new Promise((ok, ko) => {
    const i = new Image()
    i.onload = () => { images.set(src, i); ok() }
    i.onerror = () => ko(new Error('Image illisible'))
    i.src = src
  })
}
export async function preparer(s: Style, elements: Element[]): Promise<void> {
  await Promise.all([chargerPolice(s.police), chargerImage('/logo.jpg'), ...elements.filter((e) => e.type === 'image').map((e) => chargerImage(e.contenu))])
}

// Photo ou logo choisi sur le téléphone : réduit, et la transparence des PNG est gardée.
export async function lireImage(fichier: File): Promise<string> {
  const img = await createImageBitmap(fichier)
  const transparent = fichier.type !== 'image/jpeg'
  const k = Math.min(1, (transparent ? 900 : 1300) / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k))
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  img.close()
  return transparent ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.85)
}

// ---------- Textes ----------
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

// « 2 » → « 2 € », « 2.5 » → « 2,50 € » ; un autre texte (« offert », « 3 € les 2 ») est gardé tel quel.
export function ecrirePrix(p: string): string {
  const t = p.trim().replace(/\s*€$/, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return p.trim()
  const n = Number(t)
  return `${Number.isInteger(n) ? n : n.toFixed(2).replace('.', ',')} €`
}

// ---------- Outils de dessin ----------
function outils(c: CanvasRenderingContext2D, s: Style) {
  const p = POLICES.find((x) => x.code === s.police)!
  const titre = (taille: number) => `${p.graisse} ${taille}px "${p.famille}", ${SYSTEME}`.replace(`"${SYSTEME}", `, '')
  const corps = (taille: number, graisse: number) => p.code === 'craie' ? titre(Math.round(taille * 1.2)) : `${graisse} ${taille}px ${SYSTEME}`
  // Les polices qui imitent l'écriture sont illisibles tout en majuscules.
  const casse = (t: string) => p.capitales ? t.toUpperCase() : t
  const phrase = (t: string) => p.capitales ? t : t.charAt(0) + t.slice(1).toLowerCase()
  // Une ligne aussi grande que possible dans la largeur.
  const ajuste = (texte: string, x: number, y: number, largeur: number, max: number) => {
    let taille = Math.round(max * p.echelle)
    do c.font = titre(taille); while (c.measureText(texte).width > largeur && (taille -= 4) > 20)
    c.fillText(texte, x, y)
  }
  // Un paragraphe centré dans un cadre : la taille baisse jusqu'à ce que tout tienne. Renvoie le bas du texte.
  const bloc = (texte: string, haut: number, hauteur: number, max: number, min: number, police: (t: number) => string, largeur = L - 2 * MARGE) => {
    const inter = p.code === 'festive' ? 1.4 : 1.15
    let taille = max, lignes: string[] = []
    for (;; taille -= 4) {
      c.font = police(taille)
      lignes = couper(texte, largeur, (x) => c.measureText(x).width)
      const tient = lignes.length * taille * inter <= hauteur && lignes.every((x) => c.measureText(x).width <= largeur)
      if (tient || taille <= min) break
    }
    const pas = taille * inter
    lignes = lignes.slice(0, Math.max(1, Math.floor(hauteur / pas)))
    lignes.forEach((x, i) => c.fillText(x, L / 2, haut + pas * (i + 0.5)))
    return haut + pas * lignes.length
  }
  const logo = (cx: number, cy: number, r: number) => {
    c.fillStyle = '#fff'; c.beginPath(); c.arc(cx, cy, r + 14, 0, 7); c.fill()
    const img = images.get('/logo.jpg')
    if (!img) return
    c.save(); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip(); c.drawImage(img, cx - r, cy - r, 2 * r, 2 * r); c.restore()
  }
  const arrondi = (x: number, y: number, l: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, l, h, r); c.fill() }
  return { titre, corps, casse, phrase, ajuste, bloc, logo, arrondi }
}

function commencer(canvas: HTMLCanvasElement, fond: string): CanvasRenderingContext2D {
  if (canvas.width !== L) { canvas.width = L; canvas.height = H }
  const c = canvas.getContext('2d')!
  c.fillStyle = fond; c.fillRect(0, 0, L, H)
  c.textAlign = 'center'; c.textBaseline = 'middle'
  return c
}

// Images et textes libres, par-dessus le reste. Renvoie la place de chacun (pour les déplacer au doigt).
export function dessinerElements(canvas: HTMLCanvasElement, s: Style, elements: Element[]): Cadre[] {
  const c = canvas.getContext('2d')!, o = outils(c, s), p = palette(s)
  c.textAlign = 'center'; c.textBaseline = 'middle'
  return elements.map((e) => {
    let l: number, h: number
    if (e.type === 'image') {
      const img = images.get(e.contenu)
      l = e.taille * L; h = img ? l * img.height / img.width : l
      if (img) c.drawImage(img, e.x * L - l / 2, e.y * H - h / 2, l, h)
    } else {
      const taille = Math.round(e.taille * L), lignes = (e.contenu || ' ').split('\n'), pas = taille * 1.25
      c.font = o.titre(taille); c.fillStyle = e.couleur ?? p.accent
      l = Math.max(...lignes.map((x) => c.measureText(x).width)); h = pas * lignes.length
      lignes.forEach((x, i) => c.fillText(x, e.x * L, e.y * H - h / 2 + pas * (i + 0.5)))
    }
    return { id: e.id, x: e.x - l / L / 2, y: e.y - h / H / 2, l: l / L, h: h / H }
  })
}

// ---------- Affiche d'un événement ----------
export type TexteAffiche = { dates: string[]; titre: string; horaire: string; lieu: string; details: string; invitation: string; lien: string }

export function dessinerEvenement(canvas: HTMLCanvasElement, t: TexteAffiche, s: Style) {
  const p = palette(s), c = commencer(canvas, p.fond), o = outils(c, s)

  // En haut : date à gauche, nom du club à droite.
  const d = c.createLinearGradient(MARGE, MARGE, MARGE + 560, MARGE + 560)
  d.addColorStop(0, p.bande); d.addColorStop(1, p.bandeFoncee)
  c.fillStyle = d; o.arrondi(MARGE, MARGE, 540, 560, 36)
  c.fillStyle = p.surBande
  o.ajuste(o.phrase(t.dates[0]), MARGE + 270, MARGE + 100, 470, 110)
  o.ajuste(o.phrase(t.dates[1]), MARGE + 270, MARGE + 285, 470, 250)
  o.ajuste(o.phrase(t.dates[2]), MARGE + 270, MARGE + 465, 470, 110)
  const xClub = (MARGE + 540 + 40 + L - MARGE) / 2, largeurClub = L - 2 * MARGE - 580
  c.fillStyle = p.texte
  o.ajuste(o.casse('La Boule du'), xClub, MARGE + 90, largeurClub, 130)
  o.ajuste(o.casse('St Joseph'), xClub, MARGE + 230, largeurClub, 160)
  c.fillStyle = p.accent
  o.ajuste(o.casse('Mauves'), xClub, MARGE + 440, largeurClub, 260)

  // Au milieu : titre, horaire, lieu, détails.
  c.fillStyle = p.texte
  let y = o.bloc(o.casse(t.titre), 760, 440, 210, 70, o.titre) + 30
  c.fillStyle = p.accent
  if (t.horaire.trim()) y = o.bloc(t.horaire, y, 130, 110, 50, o.titre) + 15
  c.fillStyle = p.texte
  if (t.lieu.trim()) y = o.bloc(t.lieu, y, 110, 74, 40, (x) => o.corps(x, 700)) + 30
  c.fillStyle = p.doux
  if (t.details.trim()) o.bloc(t.details.trim(), y, 1690 - y, 62, 34, (x) => o.corps(x, 500))

  // En bas : bandeau, logo du club et QR code (toujours noir sur blanc, pour être lu).
  const b = c.createLinearGradient(0, 0, L, 0)
  b.addColorStop(0, p.bandeFoncee); b.addColorStop(1, p.bande)
  c.fillStyle = b; c.fillRect(0, 1960, L, H - 1960)
  o.logo(MARGE + 235, 1960, 235)
  const qr = qrcode(0, 'M'); qr.addData(t.lien); qr.make()
  const cote = 480, xq = L - MARGE - cote, yq = 1725, n = qr.getModuleCount(), bord = 4 // marge blanche de 4 modules
  c.fillStyle = '#fff'; o.arrondi(xq, yq, cote, cote, 28)
  c.strokeStyle = p.bandeFoncee; c.lineWidth = 6; c.stroke()
  const m = Math.floor((cote - 12) / (n + 2 * bord)), dep = Math.round((cote - m * n) / 2)
  c.fillStyle = '#000'
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (qr.isDark(i, j)) c.fillRect(xq + dep + j * m, yq + dep + i * m, m, m)
  c.fillStyle = p.surBande
  o.ajuste(t.invitation, xq + cote / 2, yq + cote + 65, cote + 120, 46)
}

// ---------- Tarifs de la buvette ----------
export type Article = { nom: string; prix: string }
export type Categorie = { titre: string; articles: Article[] }
export type Tarifs = { titre: string; sousTitre: string; categories: Categorie[]; message: string; place: number } // place : part laissée libre en bas (0 à 0,4)

// Partage les catégories en deux colonnes les plus égales possible, sans changer l'ordre : nombre à gauche.
export function couperColonnes(hauteurs: number[]): number {
  let mieux = hauteurs.length, ecart = Infinity
  for (let i = 1; i < hauteurs.length; i++) {
    const g = hauteurs.slice(0, i).reduce((a, b) => a + b, 0), d = hauteurs.slice(i).reduce((a, b) => a + b, 0)
    if (Math.max(g, d) < ecart) { ecart = Math.max(g, d); mieux = i }
  }
  return mieux
}

export function dessinerTarifs(canvas: HTMLCanvasElement, t: Tarifs, s: Style) {
  const p = palette(s), c = commencer(canvas, p.fond), o = outils(c, s)

  // En haut : bandeau avec le logo et le titre.
  const b = c.createLinearGradient(0, 0, L, 480)
  b.addColorStop(0, p.bandeFoncee); b.addColorStop(1, p.bande)
  c.fillStyle = b; c.beginPath(); c.roundRect(0, -60, L, 500, 70); c.fill()
  o.logo(MARGE + 165, 220, 165)
  const xT = (MARGE + 380 + L - MARGE) / 2, lT = L - 2 * MARGE - 400
  c.fillStyle = p.surBande
  const seul = !t.sousTitre.trim()
  o.ajuste(o.casse(t.titre), xT, seul ? 220 : 175, lT, 230)
  if (!seul) o.ajuste(t.sousTitre, xT, 345, lT, 80)

  // En bas : message et nom du club.
  c.fillStyle = b; c.fillRect(0, H - 110, L, 110)
  c.fillStyle = p.surBande; c.font = o.corps(40, 700)
  c.fillText('La Boule du St Joseph – Mauves', L / 2, H - 54)
  let bas = H - 140
  if (t.message.trim()) { c.fillStyle = p.doux; o.bloc(t.message.trim(), H - 210, 90, 36, 24, (x) => o.corps(x, 500)); bas = H - 230 }

  // Au milieu : les catégories, sur une ou deux colonnes, aussi grandes que possible.
  const cats = t.categories.map((k) => ({ titre: k.titre.trim(), articles: k.articles.filter((a) => a.nom.trim()) })).filter((k) => k.titre || k.articles.length)
  if (!cats.length) return
  const haut = 510, dispo = (bas - haut) * (1 - t.place)
  const haute = (k: (typeof cats)[number], x: number) => (k.titre ? x * 2.05 : 0) + k.articles.length * x * 1.5
  const essai = (nbCol: number) => {
    const lc = nbCol === 1 ? L - 2 * MARGE - 160 : (L - 2 * MARGE - 90) / 2
    for (let x = 84; ; x -= 2) {
      const hs = cats.map((k) => haute(k, x)), g = nbCol === 1 ? cats.length : couperColonnes(hs)
      const cols = [cats.slice(0, g), cats.slice(g)].slice(0, nbCol)
      const h = Math.max(...cols.map((col) => col.reduce((a, k) => a + haute(k, x), 0) + Math.max(0, col.length - 1) * x * 0.7))
      const large = cats.every((k) => {
        c.font = o.titre(Math.round(x * 1.05))
        if (k.titre && c.measureText(o.casse(k.titre)).width > lc - x) return false
        c.font = o.corps(x, 700)
        return k.articles.every((a) => c.measureText(a.nom.trim()).width + c.measureText(ecrirePrix(a.prix)).width + x * 1.6 <= lc)
      })
      if ((h <= dispo && large) || x <= 20) return { x, cols, lc, h }
    }
  }
  const un = essai(1), deux = cats.length > 1 ? essai(2) : un
  const { x, cols, lc, h } = deux.x > un.x ? deux : un
  const yDebut = haut + Math.max(0, (dispo - h) / 2) * (t.place ? 0 : 0.6)
  cols.forEach((col, i) => {
    const gauche = cols.length === 1 ? (L - lc) / 2 : MARGE + i * (lc + 90)
    let y = yDebut
    for (const k of col) {
      if (k.titre) {
        c.fillStyle = p.bande; o.arrondi(gauche, y, lc, x * 1.6, x * 0.45)
        c.fillStyle = p.surBande; c.textAlign = 'center'; c.font = o.titre(Math.round(x * 1.05))
        c.fillText(o.casse(k.titre), gauche + lc / 2, y + x * 0.83)
        y += x * 2.05
      }
      for (const a of k.articles) {
        const milieu = y + x * 0.7, prix = ecrirePrix(a.prix), nom = a.nom.trim()
        c.textAlign = 'left'; c.fillStyle = p.texte; c.font = o.corps(x, 600)
        c.fillText(nom, gauche, milieu)
        const fin = gauche + c.measureText(nom).width
        c.textAlign = 'right'; c.fillStyle = p.accent; c.font = o.corps(x, 800)
        c.fillText(prix, gauche + lc, milieu)
        const debutPrix = gauche + lc - c.measureText(prix).width
        c.fillStyle = melange(p.fond, p.accent, 0.45)
        for (let pt = debutPrix - x * 0.4; pt > fin + x * 0.3; pt -= x * 0.34) { c.beginPath(); c.arc(pt, milieu + x * 0.26, x * 0.05, 0, 7); c.fill() }
        y += x * 1.5
      }
      y += x * 0.7
    }
  })
  c.textAlign = 'center'
}
