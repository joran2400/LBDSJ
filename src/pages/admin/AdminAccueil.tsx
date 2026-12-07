// Espace administrateur : accès à toutes les rubriques de gestion.
import { BoutonLien, Titre } from '../../components/ui'

export function AdminAccueil() {
  return (
    <div className="flex flex-col gap-3 max-w-xl">
      <Titre>Espace administrateur</Titre>
      <BoutonLien to="/admin/comptes" pleineLargeur>Comptes des membres</BoutonLien>
      {/* Les rubriques suivantes arrivent avec les phases 2 à 4. */}
    </div>
  )
}
