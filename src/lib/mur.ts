// Mur des photos : les licenciés et sociétaires déposent des photos avec une légende,
// l'admin les valide (elles deviennent visibles par tous, visiteurs compris) ou les refuse
// (le dépôt est effacé). L'auteur est prévenu par notification.
import { useEffect, useState } from 'react'
import { useActualisation } from './direct'
import { reduirePhoto } from './archives'
import { prevenirDepotPhoto } from './notifications'
import { erreurEnregistrement, supabase } from './supabase'

const BUCKET = 'mur'
export const MAX_PHOTOS = 10
export const MAX_LEGENDE = 500

export type PostMur = {
  id: string
  auteur_id: string
  auteur_nom: string
  legende: string
  photos: string[]
  statut: 'attente' | 'validee'
  created_at: string
  valide_at: string | null
}

export function urlPhotoMur(chemin: string, mini = false): string {
  return supabase.storage.from(BUCKET).getPublicUrl(mini ? chemin.replace(/\.jpg$/, '-mini.jpg') : chemin).data.publicUrl
}

// Photos visibles : validées (pour tous) + mes dépôts en attente + tout pour l'admin.
// Les plus récentes d'abord.
export function useMur() {
  const maj = useActualisation(['mur_photos'])
  const [posts, setPosts] = useState<PostMur[] | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  useEffect(() => {
    let actif = true
    supabase.from('mur_photos').select('*').order('created_at', { ascending: false }).limit(300).then(({ data, error }) => {
      if (!actif) return
      if (error) setErreur('Impossible de charger le mur. Vérifiez votre connexion.')
      else { setErreur(null); setPosts(data as PostMur[]) }
    })
    return () => { actif = false }
  }, [maj])
  return { posts, erreur }
}

// Dépôt : photos réduites sur le téléphone (grande + vignette), puis la fiche.
export async function deposer(fichiers: File[], legende: string, authUserId: string, avancement?: (n: number) => void): Promise<void> {
  if (!fichiers.length) throw new Error('Choisissez au moins une photo.')
  if (fichiers.length > MAX_PHOTOS) throw new Error(`${MAX_PHOTOS} photos au maximum par dépôt.`)
  if (!legende.trim()) throw new Error('Ajoutez une légende.')
  const chemins: string[] = []
  try {
    for (const [i, f] of fichiers.entries()) {
      const chemin = `${authUserId}/${crypto.randomUUID()}.jpg`
      // Compressée à chaque envoi : 1280 px de large au plus (≈ 150–250 Ko au lieu de 3 à 5 Mo) + vignette.
      const [grande, mini] = await Promise.all([reduirePhoto(f, 1280, 0.72), reduirePhoto(f, 400, 0.7)])
      const r1 = await supabase.storage.from(BUCKET).upload(chemin, grande, { contentType: 'image/jpeg' })
      if (r1.error) throw r1.error
      chemins.push(chemin)
      const r2 = await supabase.storage.from(BUCKET).upload(chemin.replace(/\.jpg$/, '-mini.jpg'), mini, { contentType: 'image/jpeg' })
      if (r2.error) throw r2.error
      avancement?.(i + 1)
    }
    const { data, error } = await supabase.from('mur_photos').insert({ legende: legende.trim(), photos: chemins }).select('id').single()
    if (error || !data) throw error ?? new Error()
    // L'admin est prévenu (pas grave si ça échoue : il voit le dépôt dans son espace).
    await prevenirDepotPhoto(data.id).catch(() => undefined)
  } catch (e) {
    await effacerPhotos(chemins)
    throw new Error(erreurEnregistrement(e as { message?: string }, "L'envoi des photos a échoué"))
  }
}

async function effacerPhotos(chemins: string[]) {
  const liste = chemins.flatMap((c) => [c, c.replace(/\.jpg$/, '-mini.jpg')])
  if (liste.length) await supabase.storage.from(BUCKET).remove(liste)
}

// L'auteur (ou l'admin) retire un dépôt.
export async function retirer(p: PostMur) {
  const { error } = await supabase.from('mur_photos').delete().eq('id', p.id)
  if (error) throw new Error('La suppression a échoué.')
  await effacerPhotos(p.photos)
}
