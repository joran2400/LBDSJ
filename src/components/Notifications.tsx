// Activer / couper les notifications sur ce téléphone.
//  - BlocNotifications : réglage complet (page « Mon compte »)
//  - BandeauNotifications : invitation discrète sur l'accueil, qu'on peut masquer
import { useState } from 'react'
import { useAuth } from '../auth/Auth'
import { activerNotifications, desactiverNotifications, testerNotifications, useEtatNotifications } from '../lib/notifications'
import { Bouton, Carte, CaseACocher, Message } from './ui'

function texteQuoi(admin: boolean): string {
  return admin
    ? 'Nouveaux événements, nouveaux articles, messages reçus, demandes de compte et photos à valider.'
    : 'Nouveaux événements et articles du club, programmes et tirages, et un rappel la veille de vos concours.'
}

export function BlocNotifications() {
  const { role } = useAuth()
  const { etat, actualiser } = useEtatNotifications()
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [test, setTest] = useState(false)

  const tester = async () => {
    setOccupe(true); setErreur(null); setTest(false)
    try {
      await testerNotifications()
      setTest(true)
    } catch (e) {
      setErreur((e as Error).message)
    }
    setOccupe(false)
  }

  const agir = async (activer: boolean) => {
    setOccupe(true); setErreur(null)
    try {
      if (activer) await activerNotifications()
      else await desactiverNotifications()
    } catch (e) {
      setErreur((e as Error).message)
    }
    setOccupe(false)
    actualiser()
  }

  return (
    <Carte className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-xl bg-mauve-clair text-mauve grid place-items-center text-xl" aria-hidden="true">🔔</span>
        <div className="flex-1 min-w-0">
          <h2 className="font-bold">Notifications sur ce téléphone</h2>
          <p className="text-sm text-gray-600">{texteQuoi(role === 'admin')}</p>
        </div>
      </div>
      {etat === 'actives' && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-succes">✓ Activées</span>
          <Bouton variante="secondaire" disabled={occupe} onClick={tester}>Tester</Bouton>
          <Bouton variante="secondaire" disabled={occupe} onClick={() => agir(false)}>Couper</Bouton>
        </div>
      )}
      {test && (
        <Message type="succes">
          C'est parti ! Fermez l'application maintenant (ou éteignez l'écran) : une notification de test arrive dans
          10 secondes. Si elle n'arrive qu'en rouvrant l'application, voyez les conseils ci-dessous.
        </Message>
      )}
      {etat === 'actives' && (
        <details className="text-sm text-gray-700">
          <summary className="font-semibold text-mauve cursor-pointer">Les notifications arrivent en retard ?</summary>
          <ul className="list-disc pl-5 mt-1 flex flex-col gap-1">
            <li><strong>Android</strong> : Paramètres → Applications → <strong>Chrome</strong> (et LBDSJ s'il apparaît) →
              Batterie → choisir <strong>« Non restreinte »</strong> (ou « Pas d'optimisation »).</li>
            <li><strong>Samsung</strong> : Paramètres → Batterie → Limites d'utilisation en arrière-plan → retirer Chrome des
              applications « en veille » ou « en veille prolongée ».</li>
            <li>Vérifier que les notifications de Chrome sont autorisées et que le mode « Ne pas déranger » est coupé.</li>
            <li><strong>iPhone</strong> : l'application doit être ouverte depuis l'icône de l'écran d'accueil, pas depuis Safari.</li>
          </ul>
        </details>
      )}
      {etat === 'inactives' && <Bouton disabled={occupe} onClick={() => agir(true)} className="self-start">Activer les notifications</Bouton>}
      {etat === 'refusees' && (
        <Message type="info">
          Les notifications sont bloquées pour l'application. Pour les autoriser : réglages du téléphone → Notifications
          (ou, dans le navigateur, le cadenas à côté de l'adresse → Notifications).
        </Message>
      )}
      {etat === 'iphone-a-installer' && (
        <Message type="info">
          Sur iPhone, installez d'abord l'application : bouton Partager → « Sur l'écran d'accueil », puis ouvrez-la depuis l'icône.
        </Message>
      )}
      {etat === 'indisponible' && <Message type="info">Ce navigateur ne permet pas les notifications.</Message>}
      {erreur && <Message type="erreur">{erreur}</Message>}
    </Carte>
  )
}

const CLE_MASQUE = 'lbdsj-bandeau-notifications-masque'

export function BandeauNotifications() {
  const { etat, actualiser } = useEtatNotifications()
  const [masque, setMasque] = useState(() => localStorage.getItem(CLE_MASQUE) === '1')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  if (masque || etat !== 'inactives') return null

  const activer = async () => {
    setOccupe(true); setErreur(null)
    try { await activerNotifications() } catch (e) { setErreur((e as Error).message) }
    setOccupe(false)
    actualiser()
  }
  const masquer = () => { localStorage.setItem(CLE_MASQUE, '1'); setMasque(true) }

  return (
    <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-mauve/15 flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <span className="text-2xl" aria-hidden="true">🔔</span>
        <p className="flex-1 text-sm"><b>Être prévenu des nouveautés ?</b> Nouveaux concours, articles du club…</p>
      </div>
      <div className="flex gap-2 justify-end">
        <Bouton variante="secondaire" onClick={masquer} className="!min-h-10">Plus tard</Bouton>
        <Bouton onClick={activer} disabled={occupe} className="!min-h-10">Activer</Bouton>
      </div>
      {erreur && <Message type="erreur">{erreur}</Message>}
    </div>
  )
}

// Admin, à la création d'un événement ou d'un article : prévenir tout le monde ? mettre à la une ?
export function OptionsPublication({ prevenir, aLaUne, changer }: {
  prevenir: boolean; aLaUne: boolean; changer: (o: { prevenir: boolean; aLaUne: boolean }) => void
}) {
  return (
    <fieldset className="flex flex-col gap-1 bg-white shadow-sm ring-1 ring-mauve/10 rounded-2xl p-4">
      <legend className="font-bold text-mauve px-1">Faire savoir</legend>
      <CaseACocher libelle="🔔 Prévenir par notification" coche={prevenir} onChange={(v) => changer({ prevenir: v, aLaUne })}
        aide="Envoyée aux téléphones qui ont activé les notifications." />
      <CaseACocher libelle="⭐ Mettre en actualité sur l'accueil" coche={aLaUne} onChange={(v) => changer({ prevenir, aLaUne: v })} />
    </fieldset>
  )
}
