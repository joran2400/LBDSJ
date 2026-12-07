// Écran provisoire pour les rubriques qui seront construites dans les phases suivantes.
import { Carte, Titre } from '../components/ui'

export function BientotDisponible({ titre }: { titre: string }) {
  return (
    <div>
      <Titre>{titre}</Titre>
      <Carte><p>Cette rubrique sera bientôt disponible.</p></Carte>
    </div>
  )
}
