/**
 * Phone / system notifications through the browser.
 * Android Chrome only shows notifications from a service worker, so we always try that first.
 * Notifications can only be raised while the app is open or was used recently — browsers do
 * not let a web page schedule one for later. Closed-app reminders need a push server.
 */

const swUrl = () => new URL('sw.js', document.baseURI).href

export function notificationSupport() {
  if (typeof window === 'undefined' || !('Notification' in window)) return { supported: false, reason: 'This browser does not support notifications.' }
  if (!window.isSecureContext) return { supported: false, reason: 'Notifications need the app to be opened over HTTPS (or localhost).' }
  if (!('serviceWorker' in navigator)) return { supported: false, reason: 'This browser does not support background workers needed for notifications.' }
  return { supported: true, reason: null }
}

export const notificationPermission = () => (notificationSupport().supported ? Notification.permission : 'unsupported')

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return null
  try {
    return await navigator.serviceWorker.register(swUrl(), { scope: './' })
  } catch (err) {
    console.warn('Service worker registration failed', err)
    return null
  }
}

export async function requestNotificationPermission() {
  const support = notificationSupport()
  if (!support.supported) return 'unsupported'
  if (Notification.permission !== 'default') return Notification.permission
  return Notification.requestPermission()
}

async function readyRegistration(timeoutMs = 4000) {
  if (!('serviceWorker' in navigator)) return null
  const existing = (await navigator.serviceWorker.getRegistration()) || (await registerServiceWorker())
  if (existing?.active) return existing
  return Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(existing), timeoutMs))])
}

/** Show a notification. Returns true when it was handed to the system. */
export async function showNotification(title, { body, tag, url = './' } = {}) {
  if (notificationPermission() !== 'granted') return false
  const options = {
    body,
    tag, // same tag replaces the previous notification instead of stacking
    renotify: false,
    icon: new URL('icon-192.png', document.baseURI).href,
    badge: new URL('badge-96.png', document.baseURI).href,
    data: { url },
  }
  try {
    const reg = await readyRegistration()
    if (reg?.showNotification) {
      await reg.showNotification(title, options)
      return true
    }
  } catch (err) {
    console.warn('Service worker notification failed', err)
  }
  try {
    // Desktop fallback (not allowed on Android, hence the service worker path above).
    new Notification(title, options) // eslint-disable-line no-new
    return true
  } catch {
    return false
  }
}
