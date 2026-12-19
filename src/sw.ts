/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'
import { notificationOptions, type PushPayload as Payload } from './lib/notification.ts'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> }

const ICON = "pwa-192x192.png"

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
self.addEventListener('install', () => { void self.skipWaiting() })
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()) })

self.addEventListener('push', (event) => {
  let p: Payload
  try {
    p = event.data!.json() as Payload
  } catch {
    p = { title: 'Leki rodzinne', body: event.data?.text() ?? '', tag: 'leki', url: '#/dzis', badge: 0 }
  }
  const nav = self.navigator as WorkerNavigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
  const badge = p.badge > 0 ? nav.setAppBadge?.(p.badge) : nav.clearAppBadge?.()
  event.waitUntil(Promise.all([
    self.registration.showNotification(p.title, notificationOptions(p, ICON)),
    Promise.resolve(badge).catch(() => {}),
  ]))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL((event.notification.data as { url?: string } | null)?.url ?? '#/dzis', self.registration.scope).href
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const open = all[0] as WindowClient | undefined
    if (open) {
      await open.focus()
      await open.navigate(target).catch(() => {})
      return
    }
    await self.clients.openWindow(target)
  })())
})
