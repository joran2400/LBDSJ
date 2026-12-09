// Ajouté au service worker de l'application : affiche les notifications reçues
// et ouvre le bon écran quand on touche la notification.
self.addEventListener('push', (event) => {
  let n = { titre: 'La Boule du St Joseph', texte: '', url: '/' }
  try { n = { ...n, ...event.data.json() } } catch { /* message vide */ }
  event.waitUntil(self.registration.showNotification(n.titre, {
    body: n.texte,
    icon: '/pwa-192.png',
    // Petite icône de la barre d'état (Android) : silhouette blanche du logo (boules + raisin).
    badge: '/badge-96.png',
    lang: 'fr',
    data: { url: n.url },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const f of fenetres) {
      if (new URL(f.url).origin === self.location.origin) {
        await f.focus()
        return f.navigate(url)
      }
    }
    return self.clients.openWindow(url)
  })())
})
