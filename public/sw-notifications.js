// Ajouté au service worker de l'application : affiche les notifications reçues
// et ouvre le bon écran quand on touche la notification.
self.addEventListener('push', (event) => {
  let n = { titre: 'La Boule du St Joseph', texte: '', url: '/' }
  try { n = { ...n, ...event.data.json() } } catch { /* message vide */ }
  // Discussion du bureau : pastille sur l'icône de l'application (+1 par message reçu).
  if (n.url === '/bureau' && self.navigator.setAppBadge) {
    event.waitUntil((async () => {
      try {
        const cache = await caches.open('lbdsj-config')
        const r = await cache.match('/badge')
        const total = (r ? Number(await r.text()) || 0 : 0) + 1
        await cache.put('/badge', new Response(String(total)))
        await self.navigator.setAppBadge(total)
      } catch { /* pas grave */ }
    })())
  }
  const options = {
    body: n.texte,
    icon: '/pwa-192.png',
    // Petite icône de la barre d'état (Android) : silhouette blanche du logo (boules + raisin).
    badge: '/badge-96.png',
    data: { url: n.url },
    // Messages du bureau : vibration pour qu'ils se remarquent (Android).
    ...(n.url === '/bureau' ? { vibrate: [200, 100, 200] } : {}),
  }
  event.waitUntil((async () => {
    let erreur = null
    try {
      await self.registration.showNotification(n.titre, options)
    } catch (e) {
      // Certains navigateurs refusent une option : on réessaie avec le strict minimum.
      erreur = String((e && e.message) || e)
      try { await self.registration.showNotification(n.titre, { body: n.texte, icon: '/pwa-192.png', data: { url: n.url } }); erreur = null }
      catch (e2) { erreur = String((e2 && e2.message) || e2) }
    }
    // Prévenir l'application ouverte (diagnostic « Tester ») que la notification est bien arrivée.
    try {
      const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const f of fenetres) f.postMessage({ type: 'lbdsj-push', titre: n.titre, erreur })
    } catch { /* pas grave */ }
  })())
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

// Le navigateur renouvelle parfois tout seul l'abonnement aux notifications (après une longue
// période sans ouvrir l'application, ou une mise à jour). Sans cela, le serveur garderait
// l'ancienne adresse et plus rien n'arriverait : on lui envoie la nouvelle, reliée au même compte.
// (L'adresse du serveur est rangée par l'application dans le cache « lbdsj-config ».)
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open('lbdsj-config')
    const r = await cache.match('/config-notifications')
    if (!r) return
    const { url, cle } = await r.json()
    const appeler = (corps) => fetch(`${url}/functions/v1/notifications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: cle, Authorization: `Bearer ${cle}` },
      body: JSON.stringify(corps),
    })
    const ancien = event.oldSubscription
    let nouveau = event.newSubscription
    if (!nouveau) {
      let cleServeur = ancien && ancien.options && ancien.options.applicationServerKey
      if (!cleServeur) {
        const rep = await appeler({ action: 'cle' })
        const b = (await rep.json()).cle.replace(/-/g, '+').replace(/_/g, '/')
        const brut = atob(b + '='.repeat((4 - (b.length % 4)) % 4))
        cleServeur = Uint8Array.from(brut, (c) => c.charCodeAt(0))
      }
      nouveau = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleServeur })
    }
    await appeler({ action: 'renouveler', ancien: ancien ? ancien.endpoint : null, abonnement: nouveau.toJSON() })
  })())
})
