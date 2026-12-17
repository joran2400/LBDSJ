// =====================================================================
// Edge Function "bureau" : notifications de la discussion du bureau.
//
// Actions :
//   nouveau   : appelée par la base à chaque nouveau message (déclencheur bureau_prevenir) :
//               notification à tous les membres du groupe, sauf l'auteur
//   entretien : appelée toutes les 5 minutes (tâche pg_cron « lbdsj-bureau ») :
//               renvoie les notifications qui n'ont pas pu partir, et efface les messages
//               (et leurs photos) de plus de 15 mois ; une fois par heure, retire aussi les
//               photos qui ne sont plus reliées à aucun message
//
// Sans secret : chaque message n'est notifié qu'une seule fois (colonne « notifie »),
// donc un appel en trop n'a aucun effet.
// =====================================================================
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { CORS, cleServeur, reponse } from '../_commun/outils.ts'
import { notifier } from '../_commun/push.ts'

const DUREE_CONSERVATION_MOIS = 15

// Date limite de conservation : il y a 15 mois, jour pour jour.
function limiteConservation(maintenant: number): string {
  const d = new Date(maintenant)
  d.setUTCMonth(d.getUTCMonth() - DUREE_CONSERVATION_MOIS)
  return d.toISOString()
}

// Photos du stockage qui ne sont plus reliées à aucun message (messages effacés en direct
// dans la base, par exemple lors de la remise à zéro de la discussion).
async function photosOrphelines(base: SupabaseClient): Promise<number> {
  const { data: dossiers } = await base.storage.from('bureau').list('', { limit: 1000 })
  const fichiers: string[] = []
  for (const d of dossiers ?? []) {
    if (d.id) continue // un fichier à la racine (pas un dossier)
    const { data } = await base.storage.from('bureau').list(d.name, { limit: 1000 })
    for (const f of data ?? []) {
      // Fichiers de moins d'une heure ignorés : une photo peut être envoyée juste avant son message.
      if (f.created_at && Date.now() - new Date(f.created_at).getTime() < 3600_000) continue
      fichiers.push(`${d.name}/${f.name}`)
    }
  }
  if (!fichiers.length) return 0
  const { data: messages } = await base.from('bureau_messages').select('photo').not('photo', 'is', null)
  const gardes = new Set((messages ?? []).flatMap((m) => [m.photo as string, (m.photo as string).replace(/\.jpg$/, '-mini.jpg')]))
  const aRetirer = fichiers.filter((f) => !gardes.has(f))
  for (let i = 0; i < aRetirer.length; i += 100) await base.storage.from('bureau').remove(aRetirer.slice(i, i + 100))
  return aRetirer.length
}

type Message = { id: string; auteur_id: string | null; auteur_nom: string; texte: string | null; photo: string | null }

// Comptes de connexion des membres du groupe (admin compris).
async function comptesDuGroupe(base: SupabaseClient): Promise<{ profil: string; compte: string }[]> {
  const { data: membres } = await base.from('bureau_membres').select('profile_id')
  const ids = (membres ?? []).map((m) => m.profile_id as string)
  const { data } = await base.from('profiles').select('id, auth_user_id, role, actif')
    .eq('actif', true).not('auth_user_id', 'is', null)
    .or(`role.eq.admin${ids.length ? `,id.in.(${ids.join(',')})` : ''}`)
  return (data ?? []).map((p) => ({ profil: p.id as string, compte: p.auth_user_id as string }))
}

async function prevenir(base: SupabaseClient, m: Message): Promise<number> {
  const groupe = await comptesDuGroupe(base)
  const comptes = groupe.filter((g) => g.profil !== m.auteur_id).map((g) => g.compte)
  if (!comptes.length) return 0
  const prenom = m.auteur_nom.split(' ')[0]
  return notifier(base, { comptes }, {
    titre: `💬 Bureau · ${prenom}`,
    texte: m.texte ? m.texte.slice(0, 180) : '📷 Photo',
    url: '/bureau',
  })
}

// Réserve le message (notifie = vrai) AVANT d'envoyer : jamais deux notifications pour le même.
async function reserver(base: SupabaseClient, id: string): Promise<Message | null> {
  const { data } = await base.from('bureau_messages').update({ notifie: true })
    .eq('id', id).eq('notifie', false).select('id, auteur_id, auteur_nom, texte, photo').maybeSingle()
  return (data as Message | null) ?? null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const base = createClient(Deno.env.get('SUPABASE_URL')!, cleServeur(), { auth: { persistSession: false } })
  let corps: Record<string, unknown> = {}
  try { corps = await req.json() } catch { /* corps vide */ }

  if (corps.action === 'nouveau' && typeof corps.id === 'string') {
    const m = await reserver(base, corps.id)
    return reponse({ envoyes: m ? await prevenir(base, m) : 0 })
  }

  if (corps.action === 'entretien') {
    // 1) Notifications en retard (messages de plus de 30 s, de moins de 6 h).
    const maintenant = Date.now()
    const { data: enRetard } = await base.from('bureau_messages').select('id').eq('notifie', false)
      .lt('created_at', new Date(maintenant - 30_000).toISOString())
      .gt('created_at', new Date(maintenant - 6 * 3600_000).toISOString())
    let envoyes = 0
    for (const { id } of enRetard ?? []) {
      const m = await reserver(base, id as string)
      if (m) envoyes += await prevenir(base, m)
    }
    // 2) Messages de plus de 15 mois : photos puis messages effacés.
    const limite = limiteConservation(maintenant)
    const { data: vieux } = await base.from('bureau_messages').select('id, photo').lt('created_at', limite).limit(500)
    const photos = (vieux ?? []).map((v) => v.photo as string | null).filter((p): p is string => !!p)
      .flatMap((p) => [p, p.replace(/\.jpg$/, '-mini.jpg')])
    if (photos.length) await base.storage.from('bureau').remove(photos)
    if (vieux?.length) await base.from('bureau_messages').delete().in('id', vieux.map((v) => v.id))
    // 3) Une fois par heure : photos qui ne correspondent plus à aucun message.
    const orphelines = new Date(maintenant).getUTCMinutes() < 5 ? await photosOrphelines(base).catch(() => 0) : 0
    return reponse({ envoyes, effaces: vieux?.length ?? 0, orphelines })
  }

  return reponse({ erreur: 'Action inconnue.' }, 400)
})
