// Mon compte : mes informations, changer mon mot de passe, me déconnecter, mes badges (tout en bas).
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { BlocNotifications } from '../components/Notifications'
import { EVENEMENT_VISITE } from '../components/FenetresAccueil'
import { Bouton, BoutonLien, Carte, Titre } from '../components/ui'
import { trierBadges, useMesBadges } from '../lib/badges'
import { LIBELLE_CATEGORIE, LIBELLE_ROLE } from '../lib/types'

export function Compte() {
  const { profil, seDeconnecter } = useAuth()
  const naviguer = useNavigate()
  if (!profil) return null

  const ligne = (titre: string, valeur: string | null) => (
    <div className="py-2 border-b border-mauve-clair last:border-0">
      <dt className="text-gray-700">{titre}</dt>
      <dd className="font-semibold">{valeur || '—'}</dd>
    </div>
  )

  return (
    <div className="flex flex-col gap-4 max-w-md">
      <Titre>Mon compte</Titre>
      <Carte>
        <dl>
          {ligne('Nom', `${profil.prenom} ${profil.nom}`)}
          {ligne('Statut', LIBELLE_ROLE[profil.role])}
          {profil.n_licence && ligne('N° de licence', profil.n_licence)}
          {(profil.categorie || profil.veteran) && ligne('Division', [profil.categorie && LIBELLE_CATEGORIE[profil.categorie], profil.veteran && 'Vétéran'].filter(Boolean).join(' · '))}
          {ligne('E-mail', profil.email)}
          {ligne('Téléphone', profil.telephone)}
        </dl>
      </Carte>
      <BlocNotifications />
      <p className="text-gray-700">Une information est fausse ? Signalez-le à l'administrateur par la page Contact.</p>
      <BoutonLien to="/changer-mot-de-passe" variante="secondaire" pleineLargeur>Changer mon mot de passe</BoutonLien>
      <Bouton variante="danger" pleineLargeur onClick={async () => { await seDeconnecter(); naviguer('/connexion') }}>
        Se déconnecter
      </Bouton>
      <button type="button" onClick={() => window.dispatchEvent(new Event(EVENEMENT_VISITE))} className="self-start min-h-10 font-semibold text-mauve underline">Revoir la visite guidée</button>
      <Badges />
    </div>
  )
}

function Badges() {
  const compteurs = useMesBadges()
  if (!compteurs) return null // hors connexion
  const { obtenus, aGagner } = trierBadges(compteurs)
  return (
    <Carte className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold text-mauve">Badges obtenus{obtenus.length > 0 && ` (${obtenus.length})`}</h2>
      {obtenus.length === 0 && <p className="text-gray-700">Pas encore de badge : à vous de jouer !</p>}
      {obtenus.length > 0 && (
        <ul className="grid grid-cols-2 gap-2.5">
          {obtenus.map((b) => (
            <li key={b.nom} className="flex flex-col items-center text-center gap-1 rounded-2xl p-3 bg-gradient-to-b from-amber-50 to-mauve-pale ring-1 ring-amber-200">
              <span className="text-4xl" aria-hidden="true">{b.icone}</span>
              <span className="font-extrabold leading-tight text-mauve-nuit">{b.nom}</span>
              <span className="text-xs text-gray-600">{b.detail}</span>
            </li>
          ))}
        </ul>
      )}
      {aGagner.length > 0 && (
        <details>
          <summary className="min-h-11 flex items-center cursor-pointer font-bold text-mauve underline">Badges à gagner ({aGagner.length})</summary>
          <ul className="flex flex-col divide-y divide-mauve/10">
            {aGagner.map((b) => (
              <li key={b.nom} className="flex items-center gap-3 py-2">
                <span className="text-2xl grayscale opacity-60" aria-hidden="true">{b.icone}</span>
                <span className="flex-1 min-w-0">
                  <span className="block font-bold leading-tight">{b.nom}</span>
                  <span className="block text-sm text-gray-600">{b.detail}</span>
                </span>
                <span className="text-sm font-bold tabular-nums text-mauve">{b.fait} / {b.seuil}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Carte>
  )
}
