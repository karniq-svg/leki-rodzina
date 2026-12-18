import type { FamilyApi } from '../data/api.ts'

export type PushState = 'unsupported' | 'denied' | 'off' | 'on'

const supported = () =>
  typeof window !== 'undefined' && 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator

/** VAPID public key (URL-safe base64, no padding) → bytes for pushManager.subscribe. */
export function urlBase64ToUint8Array(s: string): Uint8Array<ArrayBuffer> {
  const b64 = (s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

export async function pushState(): Promise<PushState> {
  if (!supported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  if (Notification.permission !== 'granted') return 'off'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  return sub ? 'on' : 'off'
}

/**
 * Must run from a click handler (iOS asks for permission only after a tap).
 * 'off' means the permission prompt was dismissed without an answer.
 */
export async function enablePush(api: FamilyApi, vapidPublicKey: string): Promise<'on' | 'denied' | 'off' | 'unsupported'> {
  if (!supported()) return 'unsupported'
  const permission = await Notification.requestPermission()
  if (permission === 'denied') return 'denied'
  if (permission !== 'granted') return 'off'
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) }))
  await api.savePushSubscription(sub.toJSON())
  return 'on'
}

/**
 * If this phone already has a push subscription, save it again on the server (idempotent).
 * The server may have lost it (a failed save, or an expired endpoint it removed) while the phone still shows "on".
 */
export async function resyncPush(api: FamilyApi): Promise<void> {
  if (!supported() || Notification.permission !== 'granted') return
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (sub) await api.savePushSubscription(sub.toJSON())
}
