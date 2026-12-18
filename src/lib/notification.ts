export type PushPayload = { title: string; body: string; tag: string; url: string; badge: number }

/** Options for showNotification. `renotify` makes a repeat reminder (same tag) sound/vibrate again on Android. */
export function notificationOptions(p: PushPayload, icon: string): NotificationOptions & { renotify: boolean } {
  return { body: p.body, tag: p.tag, renotify: true, data: { url: p.url }, icon, badge: icon }
}
