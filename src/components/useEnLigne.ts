// Indique si le téléphone est connecté à internet (pour afficher un bandeau sinon).
import { useEffect, useState } from 'react'

export function useEnLigne(): boolean {
  const [enLigne, setEnLigne] = useState(() => navigator.onLine)
  useEffect(() => {
    const oui = () => setEnLigne(true)
    const non = () => setEnLigne(false)
    window.addEventListener('online', oui)
    window.addEventListener('offline', non)
    return () => {
      window.removeEventListener('online', oui)
      window.removeEventListener('offline', non)
    }
  }, [])
  return enLigne
}
