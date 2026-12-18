// "Wyślij próbne powiadomienie": sends a test notification to the caller's own phones.
import { createClient } from '@supabase/supabase-js'
import { sendWebPush, vapidFromEnv } from '../_shared/push.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '')
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })
  const { data: user, error } = await db.auth.getUser(token)
  if (error || !user.user) return new Response('unauthorized', { status: 401, headers: cors })

  const { data: member } = await db.from('members').select('id').eq('user_id', user.user.id).maybeSingle()
  if (!member) return new Response('not a member', { status: 403, headers: cors })

  const { data: subs } = await db.from('push_subscriptions').select('*').eq('member_id', member.id)
  const vapid = vapidFromEnv()
  let sent = 0
  for (const s of subs ?? []) {
    const r = await sendWebPush({ id: s.id, memberId: s.member_id, endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }, {
      title: 'Próbne powiadomienie', body: 'Powiadomienia działają na tym telefonie ✓', url: '#/ustawienia', tag: 'test', badge: 0,
    }, vapid)
    if (r === 'ok') sent++
    if (r === 'gone') await db.from('push_subscriptions').delete().eq('id', s.id)
  }
  return Response.json({ sent }, { headers: cors })
})
