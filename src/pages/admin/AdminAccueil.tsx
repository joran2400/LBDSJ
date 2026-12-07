// Espace administrateur : accès à toutes les rubriques de gestion.
import { BoutonLien, Titre } from '../../components/ui'

export function AdminAccueil() {
  return (
    <div className="flex flex-col gap-3 max-w-xl">
      <Titre>Espace administrateur</Titre>
      <BoutonLien to="/admin/comptes" pleineLargeur>Comptes des membres</BoutonLien>
      <BoutonLien to="/admin/evenements" pleineLargeur>Événements</BoutonLien>
      <BoutonLien to="/admin/inscriptions" pleineLargeur>Inscriptions et exports</BoutonLien>
      {/* Les rubriques suivantes arrivent avec les phase 4. */}
    </div>
  )
}
