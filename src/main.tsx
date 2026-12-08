// Point de départ de l'application.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { FournisseurAuth } from './auth/Auth'
import App from './App'
import './index.css'
import { registerSW } from 'virtual:pwa-register'
import { demarrerDirect } from './lib/direct'

// Données en direct (le calendrier, l'actualité… se mettent à jour tout seuls).
demarrerDirect()

// Nouvelle version de l'application : vérifiée au retour sur l'appli et toutes les 15 minutes,
// installée et rechargée automatiquement.
registerSW({
  immediate: true,
  onRegisteredSW(_url, enregistrement) {
    if (!enregistrement) return
    const verifier = () => { if (navigator.onLine) void enregistrement.update() }
    setInterval(verifier, 15 * 60 * 1000)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifier() })
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <FournisseurAuth>
        <App />
      </FournisseurAuth>
    </BrowserRouter>
  </StrictMode>,
)
