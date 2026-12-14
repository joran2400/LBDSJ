// Documents du club (RIB, règlement des remboursements…) : fichiers PRIVÉS.
// La base ne laisse lire un document (et son fichier) qu'aux rôles choisis par l'admin.
import { useEffect, useState } from 'react'
import { useActualisation } from './direct'
import { supabase } from './supabase'

const BUCKET = 'documents'

export type DocumentClub = {
  id: string
  titre: string
  chemin: string
  type_mime: string
  visible_licencies: boolean
  visible_societaires: boolean
  cle: string | null        // 'remboursements' : bouton de « Mes inscriptions »
  created_at: string
}

export const CLE_REMBOURSEMENTS = 'remboursements'
export const TYPES_ACCEPTES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']

// Pour qui ? (texte affiché à l'admin)
export function publicDocument(d: Pick<DocumentClub, 'visible_licencies' | 'visible_societaires'>): string {
  if (d.visible_licencies && d.visible_societaires) return 'Licenciés et sociétaires'
  return d.visible_licencies ? 'Licenciés seulement' : 'Sociétaires seulement'
}

// Liste des documents que je peux voir (mise à jour en direct).
export function useDocuments() {
  const maj = useActualisation(['documents'])
  const [documents, setDocuments] = useState<DocumentClub[] | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  useEffect(() => {
    supabase.from('documents').select('*').order('created_at', { ascending: false }).then(({ data, error }) => {
      if (error) setErreur('Impossible de charger les documents. Vérifiez votre connexion.')
      else { setErreur(null); setDocuments(data as DocumentClub[]) }
    })
  }, [maj])
  return { documents, erreur }
}

// Un document par son id ou par sa clé (ex. 'remboursements'). null : introuvable ou pas autorisé.
export async function chargerDocument(idOuCle: string): Promise<DocumentClub | null> {
  const estId = /^[0-9a-f-]{36}$/i.test(idOuCle)
  const { data } = await supabase.from('documents').select('*').eq(estId ? 'id' : 'cle', idOuCle).maybeSingle()
  return (data as DocumentClub | null) ?? null
}

// Contenu du fichier (lecture protégée par la base : refusée si on n'a pas le droit).
export async function lireFichier(d: DocumentClub): Promise<Blob> {
  const { data, error } = await supabase.storage.from(BUCKET).download(d.chemin)
  if (error || !data) throw new Error('Impossible d\'ouvrir ce document.')
  return data
}

// Admin : dépose un document.
export async function deposerDocument(fichier: File, infos: {
  titre: string; visible_licencies: boolean; visible_societaires: boolean; remboursements: boolean
}): Promise<DocumentClub> {
  const extension = fichier.type === 'application/pdf' ? 'pdf' : fichier.type.split('/')[1]
  const chemin = `${crypto.randomUUID()}.${extension}`
  const envoi = await supabase.storage.from(BUCKET).upload(chemin, fichier, { contentType: fichier.type })
  if (envoi.error) throw new Error('L\'envoi du fichier a échoué. Vérifiez votre connexion.')
  // Un seul « règlement des remboursements » : l'ancien perd sa clé.
  if (infos.remboursements) await supabase.from('documents').update({ cle: null }).eq('cle', CLE_REMBOURSEMENTS)
  const { data, error } = await supabase.from('documents').insert({
    titre: infos.titre.trim(), chemin, type_mime: fichier.type,
    visible_licencies: infos.visible_licencies, visible_societaires: infos.visible_societaires,
    cle: infos.remboursements ? CLE_REMBOURSEMENTS : null,
  }).select('*').single()
  if (error || !data) {
    await supabase.storage.from(BUCKET).remove([chemin])
    throw new Error('L\'enregistrement du document a échoué.')
  }
  return data as DocumentClub
}

// Admin : supprime un document et son fichier.
export async function supprimerDocument(d: DocumentClub) {
  const { error } = await supabase.from('documents').delete().eq('id', d.id)
  if (error) throw new Error('La suppression a échoué.')
  await supabase.storage.from(BUCKET).remove([d.chemin])
}
