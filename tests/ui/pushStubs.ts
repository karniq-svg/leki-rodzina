import { vi } from 'vitest'

type Perm = NotificationPermission

/** Fakes the browser push APIs: permission, a service worker registration and its push subscription. */
export function stubPush(opts: { permission: Perm; subscribed?: boolean; grantOnRequest?: Perm }) {
  let permission = opts.permission
  let sub: { endpoint: string; toJSON: () => PushSubscriptionJSON } | null = null
  const makeSub = () => ({
    endpoint: 'https://push.example/phone-1',
    toJSON: () => ({ endpoint: 'https://push.example/phone-1', keys: { p256dh: 'p', auth: 'a' } }),
  })
  if (opts.subscribed) sub = makeSub()
  const subscribe = vi.fn(async (_o: PushSubscriptionOptionsInit) => { sub = makeSub(); return sub })
  const reg = { pushManager: { getSubscription: async () => sub, subscribe } }
  vi.stubGlobal('Notification', {
    get permission() { return permission },
    requestPermission: vi.fn(async () => { permission = opts.grantOnRequest ?? permission; return permission }),
  })
  vi.stubGlobal('PushManager', function PushManager() {})
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: async () => reg, ready: Promise.resolve(reg) },
  })
  return { subscribe }
}

export function unstubPush() {
  vi.unstubAllGlobals()
  delete (navigator as { serviceWorker?: unknown }).serviceWorker
}
