// Web Push sender for the Deno edge functions.
import webpush from 'web-push'
import type { PushPayload, PushSub } from './tick-core.ts'

export type Vapid = { publicKey: string; privateKey: string; subject: string }

export function vapidFromEnv(): Vapid {
  const get = (k: string) => {
    const v = Deno.env.get(k)
    if (!v) throw new Error(`missing secret ${k}`)
    return v
  }
  return { publicKey: get('VAPID_PUBLIC_KEY'), privateKey: get('VAPID_PRIVATE_KEY'), subject: get('VAPID_SUBJECT') }
}

export async function sendWebPush(sub: PushSub, payload: PushPayload, vapid: Vapid): Promise<'ok' | 'gone' | 'error'> {
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { vapidDetails: vapid, TTL: 60 * 60, urgency: 'high' },
    )
    return 'ok'
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode
    if (status === 404 || status === 410) return 'gone'
    console.error('push failed', status, e)
    return 'error'
  }
}
