// Activer / couper les notifications sur ce téléphone.
//  - BlocNotifications : réglage complet (page « Mon compte »)
//  - BandeauNotifications : invitation discrète sur l'accueil, qu'on peut masquer
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import {
  activerNotifications, commentAutoriser, desactiverNotifications, infosTechniques, raisonIndisponible, useEtatNotifications,
} from '../lib/notifications'
import { conseilsRetard, detecterNavigateur } from '../lib/navigateur'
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
          <Bouton variante="secondaire" disabled={occupe} onClick={() => agir(false)}>Couper</Bouton>
        </div>
      )}
      {etat === 'actives' && (
        <details className="text-sm text-gray-700">
          <summary className="font-semibold text-mauve cursor-pointer">Les notifications arrivent en retard ?</summary>
          <ul className="list-disc pl-5 mt-1 flex flex-col gap-1">
            {conseilsRetard(detecterNavigateur()).map((c) => <li key={c}>{c}</li>)}
          </ul>
        </details>
      )}
      {etat === 'inactives' && <Bouton disabled={occupe} onClick={() => agir(true)} className="self-start">{occupe ? 'Activation…' : 'Activer les notifications'}</Bouton>}
      {etat === 'inactives' && occupe && <AideAttente />}
      {etat === 'refusees' && (
        <Message type="info">
          Les notifications sont bloquées pour l'application. Pour les autoriser : {commentAutoriser()} Puis rouvrez l'application.
        </Message>
      )}
      {etat === 'iphone-a-installer' && (
        <Message type="info">
          Sur iPhone, installez d'abord l'application : bouton Partager → « Sur l'écran d'accueil », puis ouvrez-la depuis l'icône.{' '}
          <Link to="/installer" className="font-bold underline">Voir comment faire</Link>
        </Message>
      )}
      {etat === 'indisponible' && <Message type="info">{raisonIndisponible()}</Message>}
      {erreur && <Message type="erreur">{erreur}</Message>}
      {etat === null && <p className="text-sm text-gray-600">Vérification…</p>}
      <InfosTechniques />
    </Carte>
  )
}

const CLE_MASQUE = 'lbdsj-bandeau-notifications-masque'

export function BandeauNotifications() {
  const { etat, actualiser } = useEtatNotifications()
  const [masque, setMasque] = useState(() => localStorage.getItem(CLE_MASQUE) === '1')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  if (masque || !etat || etat === 'actives' || etat === 'indisponible') return null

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
      {etat === 'refusees' && (
        <p className="text-sm text-gray-700">Les notifications sont bloquées pour l'application. Pour les autoriser : {commentAutoriser()}</p>
      )}
      {etat === 'iphone-a-installer' && (
        <p className="text-sm text-gray-700">
          Sur iPhone, installez d'abord l'application sur l'écran d'accueil.{' '}
          <Link to="/installer" className="font-bold text-mauve underline">Voir comment faire</Link>
        </p>
      )}
      <div className="flex gap-2 justify-end">
        <Bouton variante="secondaire" onClick={masquer} className="!min-h-10">Plus tard</Bouton>
        {etat === 'inactives' && <Bouton onClick={activer} disabled={occupe} className="!min-h-10">{occupe ? 'Activation…' : 'Activer'}</Bouton>}
      </div>
      {occupe && <AideAttente />}
      {erreur && (
        <Message type="erreur">
          {erreur} <Link to="/compte" className="font-bold underline">Plus d'aide dans « Mon compte »</Link>
        </Message>
      )}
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

// Pendant l'activation : la demande d'autorisation, et au bout de quelques secondes sans réponse,
// comment autoriser à la main (certains navigateurs n'affichent pas la fenêtre).
function AideAttente() {
  const [long, setLong] = useState(false)
  useEffect(() => { const t = setTimeout(() => setLong(true), 8000); return () => clearTimeout(t) }, [])
  return (
    <p className="text-sm text-gray-700">
      Une fenêtre va vous demander d'autoriser les notifications : touchez « <b>Autoriser</b> ».
      {long && <> Rien ne s'affiche ? Autorisez-les à la main : {commentAutoriser()} Revenez ensuite ici : l'activation se fera toute seule.</>}
    </p>
  )
}

// Détails techniques à envoyer à l'administrateur si les notifications ne marchent pas.
function InfosTechniques() {
  const [lignes, setLignes] = useState<string[] | null>(null)
  const [copie, setCopie] = useState(false)
  const ouvrir = (ouvert: boolean) => { if (ouvert && !lignes) void infosTechniques().then(setLignes, () => setLignes(['Indisponible'])) }
  const copier = async () => {
    try { await navigator.clipboard.writeText((lignes ?? []).join('\n')); setCopie(true) } catch { /* pas grave */ }
  }
  return (
    <details className="text-sm text-gray-600" onToggle={(e) => ouvrir((e.target as HTMLDetailsElement).open)}>
      <summary className="cursor-pointer font-semibold text-mauve min-h-9 flex items-center">Ça ne marche pas ? Informations techniques</summary>
      {!lignes ? <p>Vérification…</p> : (
        <div className="flex flex-col gap-2 mt-1">
          <ul className="rounded-xl bg-mauve-pale p-3 font-mono text-xs flex flex-col gap-0.5 break-all">
            {lignes.map((l) => <li key={l}>{l}</li>)}
          </ul>
          <p>Faites une capture de cet écran et envoyez-la à l'administrateur.</p>
          {'clipboard' in navigator && (
            <button type="button" onClick={copier} className="self-start font-semibold text-mauve underline min-h-9">
              {copie ? 'Copié ✓' : 'Copier ces informations'}
            </button>
          )}
        </div>
      )}
    </details>
  )
}
