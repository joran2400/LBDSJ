// Compatibilité avec les navigateurs plus anciens ou moins courants
// (Samsung Internet pas à jour, Firefox, Edge, navigateurs intégrés aux lecteurs de QR code…).
// Chargé en tout premier, avant le reste de l'application.

// Numéro au hasard (identifiant d'appareil, nom de photo…) : absent des navigateurs anciens.
if (typeof crypto !== 'undefined' && typeof crypto.randomUUID !== 'function' && typeof crypto.getRandomValues === 'function') {
  Object.defineProperty(crypto, 'randomUUID', {
    configurable: true,
    value: () => {
      const o = crypto.getRandomValues(new Uint8Array(16))
      o[6] = (o[6] & 0x0f) | 0x40
      o[8] = (o[8] & 0x3f) | 0x80
      const h = Array.from(o, (x) => x.toString(16).padStart(2, '0')).join('')
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
    },
  })
}

// Navigation privée (ou réglages stricts) : le stockage du téléphone peut être refusé.
// Sans cela, la première lecture faisait planter tout l'écran.
try {
  localStorage.setItem('lbdsj-test', '1')
  localStorage.removeItem('lbdsj-test')
} catch {
  const memoire = new Map<string, string>()
  const remplacant: Storage = {
    get length() { return memoire.size },
    clear: () => memoire.clear(),
    getItem: (k) => memoire.get(k) ?? null,
    key: (i) => [...memoire.keys()][i] ?? null,
    removeItem: (k) => { memoire.delete(k) },
    setItem: (k, v) => { memoire.set(k, String(v)) },
  }
  try { Object.defineProperty(window, 'localStorage', { configurable: true, value: remplacant }) } catch { /* rien à faire */ }
}

export {}
