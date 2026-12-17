// Archives du club : articles de l'ancien blog (2013 → 2026) et nouveaux articles.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useActualisation } from './direct'

export type CategorieArchive =
  | 'actualites' | 'championnats_france' | 'championnat_as' | 'douze_heures' | 'revue_presse' | 'programmes' | 'photos'

export type Document = { nom: string; chemin: string }

export type Article = {
  id: string
  titre: string
  categorie: CategorieArchive
  publie_le: string
  texte: string
  photos: string[]
  documents: Document[]
  videos: string[]
  ancien_lien: string | null
}

// Les rubriques de l'ancien blog, chacune avec sa nuance de violet.
export const CATEGORIES_ARCHIVES: { code: CategorieArchive; libelle: string; couleur: string; clair: string }[] = [
  { code: 'actualites', libelle: 'Actualités', couleur: '#7B2D8E', clair: '#F1E6F5' },
  { code: 'championnats_france', libelle: 'Championnats de France', couleur: '#43308F', clair: '#E9E6F7' },
  { code: 'championnat_as', libelle: 'Championnat des A.S.', couleur: '#A0307F', clair: '#F8E5F1' },
  { code: 'douze_heures', libelle: '12 Heures Boulistes', couleur: '#9C46B3', clair: '#F4E8F8' },
  { code: 'revue_presse', libelle: 'Revue de presse', couleur: '#57409A', clair: '#EEE9F9' },
  { code: 'programmes', libelle: 'Programmes – Calendriers', couleur: '#4E1D54', clair: '#EFE4F0' },
  { code: 'photos', libelle: 'Photos', couleur: '#B2589F', clair: '#F8E9F4' },
]

export function categorieArchive(code: string) {
  return CATEGORIES_ARCHIVES.find((c) => c.code === code) ?? CATEGORIES_ARCHIVES[0]
}

// ---------- Fichiers (photos, PDF) ----------
const BUCKET = 'archives'

export function urlFichier(chemin: string): string {
  if (/^https?:\/\//.test(chemin)) return chemin
  return supabase.storage.from(BUCKET).getPublicUrl(chemin).data.publicUrl
}

// Chaque photo est gardée en deux tailles : « x.jpg » (grande) et « x-mini.jpg » (vignette).
export function urlMiniature(chemin: string): string {
  if (/^https?:\/\//.test(chemin) || !chemin.endsWith('.jpg')) return urlFichier(chemin)
  return urlFichier(chemin.replace(/\.jpg$/, '-mini.jpg'))
}

// Réduit une photo du téléphone (souvent 4000 px et plusieurs Mo) avant de l'envoyer.
export async function reduirePhoto(fichier: Blob, cote: number, qualite: number): Promise<Blob> {
  const image = await createImageBitmap(fichier)
  const echelle = Math.min(1, cote / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * echelle)
  canvas.height = Math.round(image.height * echelle)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return new Promise((ok, ko) =>
    canvas.toBlob((b) => (b ? ok(b) : ko(new Error('Image illisible'))), 'image/jpeg', qualite))
}

function identifiant(): string {
  return crypto.randomUUID()
}

// Envoie une photo (grande + vignette). Renvoie son chemin dans le stockage.
export async function envoyerPhoto(fichier: File): Promise<string> {
  const chemin = `nouveaux/${identifiant()}.jpg`
  const [grande, mini] = await Promise.all([reduirePhoto(fichier, 1600, 0.82), reduirePhoto(fichier, 480, 0.75)])
  const r1 = await supabase.storage.from(BUCKET).upload(chemin, grande, { contentType: 'image/jpeg' })
  if (r1.error) throw r1.error
  const r2 = await supabase.storage.from(BUCKET).upload(chemin.replace(/\.jpg$/, '-mini.jpg'), mini, { contentType: 'image/jpeg' })
  if (r2.error) throw r2.error
  return chemin
}

export async function envoyerDocument(fichier: File): Promise<Document> {
  const propre = fichier.name.replace(/\.pdf$/i, '').normalize('NFD').replace(/[^\w-]+/g, '-').slice(0, 60)
  const chemin = `nouveaux/${identifiant()}-${propre}.pdf`
  const { error } = await supabase.storage.from(BUCKET).upload(chemin, fichier, { contentType: 'application/pdf' })
  if (error) throw error
  return { nom: fichier.name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim(), chemin }
}

// Efface des fichiers du stockage (photos avec leur vignette, PDF).
export async function effacerFichiers(chemins: string[]) {
  const liste = chemins
    .filter((c) => !/^https?:\/\//.test(c))
    .flatMap((c) => (c.endsWith('.jpg') ? [c, c.replace(/\.jpg$/, '-mini.jpg')] : [c]))
  if (liste.length) await supabase.storage.from(BUCKET).remove(liste)
}

// ---------- Vidéos ----------
// Transforme un lien YouTube / Dailymotion (tel que copié) en lecteur intégrable.
export function lecteurVideo(lien: string): string | null {
  const l = lien.trim()
  let m = l.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/)
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}`
  m = l.match(/dailymotion\.com\/(?:embed\/)?video\/([a-z0-9]+)/i) ?? l.match(/dai\.ly\/([a-z0-9]+)/i)
  if (m) return `https://www.dailymotion.com/embed/video/${m[1]}`
  return null
}

// ---------- Texte des articles ----------
// Format volontairement simple, facile à écrire au téléphone :
//   - une ligne vide sépare deux paragraphes ;
//   - une ligne qui commence par « - » est un élément de liste ;
//   - **mots** en gras ; [texte](https://adresse) ou une adresse seule = lien ;
//   - @[Nom d'une rubrique] = bouton vers cette rubrique de l'application (voir liensRubriques).
export type Morceau = { type: 'texte' | 'gras' | 'rubrique'; texte: string } | { type: 'lien'; texte: string; url: string }
export type Bloc = { type: 'paragraphe'; lignes: Morceau[][] } | { type: 'liste'; elements: Morceau[][] }

const MOTIF = /\*\*(.+?)\*\*|\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^)\s]+)\)|((?:https?:\/\/|www\.)[^\s<>]*[^\s<>.,;:!?)"'»])|@\[([^\]\n]{1,60})\]/g

export function morceaux(ligne: string): Morceau[] {
  const res: Morceau[] = []
  let dernier = 0
  for (const m of ligne.matchAll(MOTIF)) {
    if (m.index > dernier) res.push({ type: 'texte', texte: ligne.slice(dernier, m.index) })
    if (m[1] !== undefined) res.push({ type: 'gras', texte: m[1] })
    else if (m[2] !== undefined) res.push({ type: 'lien', texte: m[2], url: m[3] })
    else if (m[5] !== undefined) res.push({ type: 'rubrique', texte: m[5] })
    else res.push({ type: 'lien', texte: m[4], url: m[4].startsWith('www.') ? `https://${m[4]}` : m[4] })
    dernier = m.index + m[0].length
  }
  if (dernier < ligne.length) res.push({ type: 'texte', texte: ligne.slice(dernier) })
  return res
}

export function blocsTexte(texte: string): Bloc[] {
  return texte
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b): Bloc => {
      const lignes = b.split('\n')
      if (lignes.every((l) => /^[-•]\s/.test(l))) {
        return { type: 'liste', elements: lignes.map((l) => morceaux(l.replace(/^[-•]\s+/, ''))) }
      }
      return { type: 'paragraphe', lignes: lignes.map(morceaux) }
    })
}

// Début du texte, sans mise en forme (aperçu dans la liste).
export function extrait(texte: string, longueur = 140): string {
  const brut = texte
    .replace(/@\[([^\]]+)\]/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return brut.length > longueur ? brut.slice(0, longueur).replace(/\s\S*$/, '') + '…' : brut
}

// Pour la recherche : minuscules, sans accents.
export function normaliser(t: string): string {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

// ---------- Chargement ----------
// La liste est gardée en mémoire : revenir d'un article est instantané.
let memoire: Article[] | null = null

export function oublierArchives() {
  memoire = null
}

export function useArchives(): { articles: Article[] | null; erreur: string | null; recharger: () => void } {
  const [articles, setArticles] = useState<Article[] | null>(memoire)
  const [erreur, setErreur] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const maj = useActualisation(['archives'])
  useEffect(() => {
    let actif = true
    supabase
      .from('archives')
      .select('id, titre, categorie, publie_le, texte, photos, documents, videos, ancien_lien')
      .order('publie_le', { ascending: false })
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!actif) return
        if (error) setErreur("Impossible de charger les archives. Vérifiez votre connexion.")
        else {
          memoire = (data ?? []) as Article[]
          setArticles(memoire)
        }
      })
    return () => { actif = false }
  }, [version, maj])
  return { articles, erreur, recharger: () => setVersion((v) => v + 1) }
}
