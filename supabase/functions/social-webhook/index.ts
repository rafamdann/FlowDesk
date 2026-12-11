// Innoweb Social → FlowDesk: signed events about posts made for Streamline videos (deployed with JWT checking
// off: Innoweb Social signs every delivery instead).
//
//   post.scheduled    a person pressed Schedule (or the time changed)  → Scheduled, with the time
//   post.unscheduled  back to a draft                                   → Draft
//   post.published    published everywhere (or on some: PARTIAL)       → Published, with the link
//   post.failed       nothing published                                 → Failed, with the reason
//
// The signature is X-Innoweb-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">, checked with
// INNOWEB_WEBHOOK_SECRET; deliveries more than 5 minutes off, unsigned or altered are refused. Each delivery is
// applied once (Innoweb Social retries with the same X-Innoweb-Delivery id).

import { createClient } from 'jsr:@supabase/supabase-js@2'

const TOLERANCE_SECONDS = 300
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

async function hmacHex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function verified(secret: string, body: string, header: string | null): Promise<boolean> {
  if (!header) return false
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=', 2)))
  const t = Number(parts.t)
  if (!Number.isFinite(t) || !parts.v1 || Math.abs(Date.now() / 1000 - t) > TOLERANCE_SECONDS) return false
  return sameText(await hmacHex(secret, `${t}.${body}`), parts.v1)
}

const STATUS: Record<string, string> = { PUBLISHED: 'published', PARTIAL: 'partial', FAILED: 'failed' }

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
  const secret = Deno.env.get('INNOWEB_WEBHOOK_SECRET')
  if (!secret) return json({ error: 'INNOWEB_WEBHOOK_SECRET is not set' }, 503)
  const body = await req.text()
  if (!(await verified(secret, body, req.headers.get('X-Innoweb-Signature')))) return json({ error: 'Bad signature' }, 401)

  let event: Record<string, any>
  try {
    event = JSON.parse(body)
  } catch {
    return json({ error: 'Body must be JSON' }, 400)
  }
  const post = event.post ?? {}
  const videoId = typeof post.externalId === 'string' && /^[0-9a-f-]{36}$/i.test(post.externalId) ? post.externalId : null
  const deliveryId = String(event.id ?? req.headers.get('X-Innoweb-Delivery') ?? '')
  if (!deliveryId) return json({ error: 'No delivery id' }, 400)

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: video } = videoId ? await db.from('streamline_videos').select('id').eq('id', videoId).maybeSingle() : { data: null }

  // Once per delivery: a repeat finds its id already there.
  const { error: seen } = await db
    .from('streamline_social_events')
    .insert({ delivery_id: deliveryId, video_id: video?.id ?? null, event: String(event.event ?? ''), payload: event })
  if (seen) return json({ ok: true, duplicate: true })
  if (!video) return json({ ok: true, ignored: 'unknown video' })

  const now = new Date().toISOString()
  let patch: Record<string, unknown>
  switch (event.event) {
    case 'post.scheduled':
      patch = { social_status: 'scheduled', social_scheduled_at: post.scheduledAt ?? null, social_error: null }
      break
    case 'post.unscheduled':
      patch = { social_status: 'draft', social_error: null }
      break
    case 'post.published':
      patch = { social_status: STATUS[post.status] ?? 'published', social_url: post.permalink ?? null, social_error: post.error ?? null }
      break
    case 'post.failed':
      patch = { social_status: 'failed', social_error: post.error ?? 'Publishing failed.' }
      break
    default:
      return json({ ok: true, ignored: event.event })
  }
  const { error } = await db
    .from('streamline_videos')
    .update({ ...patch, social_post_id: post.id ?? null, social_updated_at: now })
    .eq('id', video.id)
  if (error) {
    // Not applied: forget the delivery so Innoweb Social's retry (sent after a non-2xx) is applied.
    await db.from('streamline_social_events').delete().eq('delivery_id', deliveryId)
    return json({ error: error.message }, 500)
  }
  return json({ ok: true })
})
