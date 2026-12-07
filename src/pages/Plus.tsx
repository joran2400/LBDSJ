// Page « Plus » : les autres rubriques, présentées comme de gros boutons.
import { useAuth } from '../auth/Auth'
import { BoutonLien, Titre } from '../components/ui'

export function Plus() {
  const { role } = useAuth()
  return (
    <div className="flex flex-col gap-3 max-w-md">
      <Titre>Plus</Titre>
      {role === 'admin' && <BoutonLien to="/mes-inscriptions" pleineLargeur variante="secondaire">Mes inscriptions</BoutonLien>}
      <BoutonLien to="/benevoles" pleineLargeur variante="secondaire">Coin des bénévoles</BoutonLien>
      <BoutonLien to="/boulodrome" pleineLargeur variante="secondaire">Occupation du boulodrome</BoutonLien>
      <BoutonLien to="/contact" pleineLargeur variante="secondaire">Contact</BoutonLien>
      <BoutonLien to="/compte" pleineLargeur variante="secondaire">Mon compte</BoutonLien>
    </div>
  )
}
