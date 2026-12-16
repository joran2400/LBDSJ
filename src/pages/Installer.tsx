// « Installer l'application » : étapes adaptées au navigateur utilisé (Chrome, Safari, Samsung
// Internet, Firefox, Edge, Opera, navigateur intégré d'un lecteur de QR code…).
// Accessible sans être connecté (adresse /installer, idéale pour le QR code de l'affiche).
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { Bouton, Message } from '../components/ui'
import { detecterNavigateur, etapesInstallation, useInstallation, type Nom } from '../lib/navigateur'

const AUTRES: { nom: Nom; libelle: string; ios?: boolean; android?: boolean }[] = [
  { nom: 'chrome', libelle: 'Chrome (Android)', android: true },
  { nom: 'samsung', libelle: 'Samsung Internet', android: true },
  { nom: 'firefox', libelle: 'Firefox (Android)', android: true },
  { nom: 'edge', libelle: 'Edge (Android)', android: true },
  { nom: 'safari', libelle: 'iPhone / iPad (Safari)', ios: true },
  { nom: 'chrome', libelle: 'iPhone (Chrome, Edge, Firefox)', ios: true },
  { nom: 'chrome', libelle: 'Ordinateur (Chrome, Edge)' },
]

export function Installer() {
  const { session, invite } = useAuth()
  const nav = detecterNavigateur()
  const { installee, directe, installer } = useInstallation()
  const [resultat, setResultat] = useState<string | null>(null)
  const [autre, setAutre] = useState<number | null>(null)
  const [adresseCopiee, setAdresseCopiee] = useState(false)
  useEffect(() => { document.title = "Installer l'application – Boule du St Joseph" }, [])

  const etapes = etapesInstallation(nav)
  const adresse = window.location.origin
  const copier = async () => {
    try { await navigator.clipboard.writeText(adresse); setAdresseCopiee(true) } catch { /* copie impossible */ }
  }

  return (
    <div className="min-h-dvh bg-mauve-pale">
      <div className="bg-gradient-to-b from-mauve-nuit via-mauve-fonce to-mauve text-white px-4 pb-12 rounded-b-[2rem]"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.25rem)' }}>
        <Link to={session || invite ? '/' : '/connexion'} className="inline-flex items-center h-9 -ml-1 px-2 rounded-full text-sm font-bold text-white/90 hover:bg-white/15">
          ‹ {session || invite ? 'Accueil' : 'Connexion'}
        </Link>
        <div className="flex items-center gap-3 mt-2">
          <img src="/logo.jpg" alt="" className="w-14 h-14 rounded-full bg-white object-contain ring-2 ring-white/40" />
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Installer l'application</h1>
            <p className="text-white/80 text-sm font-semibold">Une icône LBDSJ sur votre écran d'accueil</p>
          </div>
        </div>
      </div>

      <div className="w-full max-w-md mx-auto px-4 -mt-7 pb-10 flex flex-col gap-4">
        <div className="rounded-3xl bg-white p-5 shadow-xl shadow-mauve-nuit/10 ring-1 ring-mauve/10 flex flex-col gap-3">
          {installee ? (
            <Message type="succes">L'application est déjà installée : vous l'utilisez en ce moment depuis son icône.</Message>
          ) : (
            <>
              <p className="text-sm text-gray-600">
                Vous utilisez <strong className="text-mauve-nuit">{nav.nom === 'autre' ? 'un navigateur peu courant' : nav.libelle}</strong>
                {nav.ios ? ' sur iPhone / iPad' : nav.android ? ' sur Android' : ''}.
              </p>
              {directe && (
                <Bouton pleineLargeur onClick={async () => {
                  const ok = await installer()
                  setResultat(ok ? "C'est fait ! L'icône LBDSJ est sur votre écran d'accueil." : null)
                }}>📲 Installer maintenant</Bouton>
              )}
              {resultat && <Message type="succes">{resultat}</Message>}
              {directe && <p className="text-xs text-gray-600 text-center">Le bouton ne marche pas ? Suivez les étapes ci-dessous.</p>}
              <ol className="flex flex-col gap-2.5">
                {etapes.map((e, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="w-7 h-7 shrink-0 rounded-full bg-mauve text-white text-sm font-bold grid place-items-center">{i + 1}</span>
                    <span className="pt-0.5">{e}</span>
                  </li>
                ))}
              </ol>
              {nav.nom === 'integre' && (
                <Bouton variante="secondaire" onClick={copier}>{adresseCopiee ? '✓ Adresse copiée' : `Copier l'adresse (${adresse.replace(/^https?:\/\//, '')})`}</Bouton>
              )}
            </>
          )}
        </div>

        {nav.nom === 'samsung' && (
          <Message type="info">
            <strong>Couleurs bizarres ou écran sombre ?</strong> Samsung Internet assombrit parfois les sites. Touchez ≡ →
            désactivez le <strong>« Mode sombre »</strong> (ou ≡ → Paramètres → Labs → « Utiliser le thème sombre du site »).
          </Message>
        )}

        <details className="rounded-2xl bg-white p-4 ring-1 ring-mauve/10">
          <summary className="font-bold text-mauve cursor-pointer min-h-8">Voir les étapes pour un autre téléphone ou navigateur</summary>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {AUTRES.map((a, i) => (
              <button key={i} type="button" onClick={() => setAutre(autre === i ? null : i)} aria-pressed={autre === i}
                className={`min-h-9 px-3 rounded-full text-sm font-semibold ring-1 ${autre === i ? 'bg-mauve text-white ring-mauve' : 'bg-white text-mauve ring-mauve/30'}`}>
                {a.libelle}
              </button>
            ))}
          </div>
          {autre !== null && (
            <ol className="mt-3 flex flex-col gap-2 list-decimal pl-5 text-sm">
              {etapesInstallation({ nom: AUTRES[autre].nom, libelle: AUTRES[autre].libelle, ios: !!AUTRES[autre].ios, android: !!AUTRES[autre].android })
                .map((e, i) => <li key={i}>{e}</li>)}
            </ol>
          )}
        </details>

        <p className="text-sm text-gray-600 text-center">
          Après l'installation, ouvrez l'application depuis son icône, puis activez les notifications
          (page <strong>Mon compte</strong>, ou le bandeau 🔔 de l'accueil).
        </p>
        {!session && !invite && (
          <Link to="/connexion" className="text-center font-bold text-mauve underline min-h-11 flex items-center justify-center">Aller à la connexion</Link>
        )}
      </div>
    </div>
  )
}
