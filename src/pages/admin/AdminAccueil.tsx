// Espace administrateur : accès à toutes les rubriques de gestion.
// Pensé aussi pour l'ordinateur : les boutons se mettent sur deux colonnes sur grand écran.
import { useEffect, useState } from 'react'
import { BoutonLien, Titre } from '../../components/ui'
import { supabase } from '../../lib/supabase'

export function AdminAccueil() {
  const [nonLus, setNonLus] = useState(0)
  useEffect(() => {
    supabase.from('contact_messages').select('id', { count: 'exact', head: true }).eq('lu', false)
      .then(({ count }) => setNonLus(count ?? 0))
  }, [])

  return (
    <div className="flex flex-col gap-4">
      <Titre>Espace administrateur</Titre>
      <div className="grid md:grid-cols-2 gap-3">
        <BoutonLien to="/admin/comptes" pleineLargeur>Comptes des membres</BoutonLien>
        <BoutonLien to="/admin/evenements" pleineLargeur>Événements</BoutonLien>
        <BoutonLien to="/admin/inscriptions" pleineLargeur>Inscriptions et exports</BoutonLien>
        <BoutonLien to="/admin/messages" pleineLargeur>Messages reçus{nonLus > 0 ? ` (${nonLus} nouveau${nonLus > 1 ? 'x' : ''})` : ''}</BoutonLien>
        <BoutonLien to="/admin/12-heures" pleineLargeur variante="secondaire">Page 12 Heures</BoutonLien>
        <BoutonLien to="/admin/liste-attente" pleineLargeur variante="secondaire">Liste d'attente 12 Heures</BoutonLien>
        <BoutonLien to="/benevoles" pleineLargeur variante="secondaire">Coin des bénévoles</BoutonLien>
        <BoutonLien to="/boulodrome" pleineLargeur variante="secondaire">Annonces du boulodrome</BoutonLien>
      </div>
    </div>
  )
}
