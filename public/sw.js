/* Kharcha service worker.
 * Purpose: make the app installable and show reminder notifications (Android Chrome only
 * allows notifications through a service worker). It deliberately caches nothing, so a new
 * deploy is always picked up immediately and no stale version is ever served.
 */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

// Tapping a notification focuses the open app (or opens it) on the right page.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL(event.notification.data?.url || './', self.registration.scope).href
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        if (client.url.startsWith(self.registration.scope)) {
          await client.focus()
          if ('navigate' in client) {
            try {
              await client.navigate(target)
            } catch {
              /* cross-origin or not allowed — focusing is enough */
            }
          }
          return
        }
      }
      await self.clients.openWindow(target)
    })(),
  )
})
