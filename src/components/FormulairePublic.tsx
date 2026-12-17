// Outils communs aux formulaires ouverts à tous (contact, liste d'attente, demande de compte).
import { appelerFonction } from '../lib/supabase'

// Champ piège anti-robots : invisible et ignoré par les lecteurs d'écran.
// Un humain ne le remplit jamais ; un robot si. Dans ce cas l'envoi est ignoré.
export function ChampPiege({ valeur, onChange }: { valeur: string; onChange: (v: string) => void }) {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
      <label>
        Ne pas remplir
        <input type="text" name="site_web" tabIndex={-1} autoComplete="off" value={valeur} onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  )
}

export async function envoyerFormulairePublic(
  formulaire: 'contact' | 'liste_attente' | 'demande_compte' | 'inscription_officiel', donnees: Record<string, string>, piege: string,
  abonnement?: PushSubscriptionJSON,
  jeton?: string,
): Promise<void> {
  await appelerFonction('formulaire-public', {
    formulaire, donnees, site_web: piege, ...(abonnement ? { abonnement } : {}), ...(jeton ? { jeton } : {}),
  })
}
