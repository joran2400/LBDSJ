// =====================================================================
// Edge Function "rappels" : la veille d'un concours, à partir de 18 h (heure de Mauves),
// une notification « C'est demain » aux joueurs inscrits — et, pour un événement Club,
// à ceux qui ont répondu « présent ».
//
// Appelée toutes les heures par la base (tâche automatique pg_cron « lbdsj-rappels »).
// Sans secret : elle ne fait rien avant 18 h et n'envoie qu'un seul rappel par événement
// (table rappels_envoyes), donc l'appeler en trop n'a aucun effet.
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2'
import { CORS, cleServeur, reponse } from '../_commun/outils.ts'
import { notifier } from '../_commun/push.ts'

const HEURE_RAPPEL = 18

// Date et heure à Mauves (fuseau Europe/Paris).
function maintenantParis(): { jour: string; heure: number } {
  const morceaux = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date())
  const v = (t: string) => morceaux.find((m) => m.type === t)!.value
  return { jour: `${v('year')}-${v('month')}-${v('day')}`, heure: Number(v('hour')) }
}

function lendemain(jour: string): string {
  const d = new Date(jour + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const { jour, heure } = maintenantParis()
  if (heure < HEURE_RAPPEL) return reponse({ envoyes: 0, raison: 'avant 18 h' })

  const base = createClient(Deno.env.get('SUPABASE_URL')!, cleServeur(), { auth: { persistSession: false } })
  const demain = lendemain(jour)
  const { data: evenements } = await base.from('events').select('id, titre, heure, lieu, rubrique, presence_demandee')
    .eq('date_debut', demain)

  let envoyes = 0
  for (const e of evenements ?? []) {
    // On réserve le rappel AVANT d'envoyer : deux appels en même temps n'envoient pas deux fois.
    const { data: reserve } = await base.from('rappels_envoyes').upsert({ event_id: e.id }, { onConflict: 'event_id', ignoreDuplicates: true })
      .select('event_id')
    if (!reserve?.length) continue

    let comptes: string[] = []
    if (e.rubrique === 'club') {
      if (e.presence_demandee) {
        const { data } = await base.from('presences').select('profiles!inner(auth_user_id)').eq('event_id', e.id).eq('present', true)
        comptes = ((data ?? []) as unknown as { profiles: { auth_user_id: string | null } }[]).map((p) => p.profiles.auth_user_id ?? '')
      }
    } else {
      // Seulement les inscriptions confirmées (concours officiels : pas les demandes en attente).
      const { data } = await base.from('registration_players').select('profiles!inner(auth_user_id), registrations!inner(statut)')
        .eq('event_id', e.id).not('profile_id', 'is', null).eq('registrations.statut', 'confirmee')
      comptes = ((data ?? []) as unknown as { profiles: { auth_user_id: string | null } }[]).map((p) => p.profiles.auth_user_id ?? '')
    }
    if (!comptes.some(Boolean)) continue

    const quand = e.heure ? ` à ${String(e.heure).slice(0, 5).replace(':', 'h')}` : ''
    envoyes += await notifier(base, { comptes }, {
      titre: `C'est demain : ${e.titre}`,
      texte: `Rendez-vous demain${quand}${e.lieu ? ` · ${e.lieu}` : ''}. Bonne partie !`,
      url: `/evenement/${e.id}`,
    })
  }
  return reponse({ envoyes })
})
