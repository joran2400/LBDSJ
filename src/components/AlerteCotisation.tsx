// Sociétaire qui a reçu l'alerte « cotisation à mettre à jour » (envoyée par l'admin depuis sa fiche) :
// une fenêtre s'affiche à chaque ouverture de l'application, tant que l'admin ne l'a pas retirée.
import { useEffect, useState } from 'react'
import { useAuth } from '../auth/Auth'
import { useActualisation } from '../lib/direct'
import { Bouton, Fenetre } from './ui'

const CLE = 'lbdsj-cotisation-lue'

export function AlerteCotisation() {
  const { profil, role, rechargerProfil } = useAuth()
  const alerte = role !== 'invite' ? profil?.alerte_cotisation ?? null : null
  // « J'ai compris » : la fenêtre ne revient qu'à la prochaine ouverture de l'application.
  const [lue, setLue] = useState(() => sessionStorage.getItem(CLE))
  // Retour sur l'application : la fiche est relue (alerte envoyée ou retirée entre-temps).
  const reveil = useActualisation('tout')
  useEffect(() => { if (reveil > 0 && role !== 'invite') void rechargerProfil() }, [reveil]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!alerte || lue === alerte) return null
  const compris = () => { sessionStorage.setItem(CLE, alerte); setLue(alerte) }
  return (
    <Fenetre titre="Cotisation à mettre à jour" icone="⚠️">
      <p>Bonjour {profil?.prenom},</p>
      <p>Votre <strong>cotisation de sociétaire n'est plus à jour</strong>.</p>
      <p>Merci de la régulariser auprès du secrétariat du club. <strong>Sans régularisation, votre accès à l'application sera coupé.</strong></p>
      <Bouton pleineLargeur onClick={compris}>J'ai compris</Bouton>
    </Fenetre>
  )
}
