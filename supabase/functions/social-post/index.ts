// Streamline × Innoweb Social: FlowDesk's side of the API (see Innoweb Social's docs/api/flowdesk-integration.md).
//
// Actions (the owner, or employees with the Social tab; the Innoweb Social API key never leaves this function):
//   brands    {}                                 Innoweb Social's brands and their accounts, to link clients
//   link      { clientId, brandId, accountIds? } link a client to its brand (accountIds null: every video account)
//   draft     { videoId }                        write the caption, title and hashtags, set the date, make or
//                                                update the draft, and return the editor's one-time link
//   open      { videoId }                        the editor's one-time link for a video's existing post
//   calendar  { clientId }                       the calendar's one-time link for a client's brand
//   cancel    { videoId }                        take a post not yet published off the calendar
//   refresh   { videoId }                        read the post's state again
//
// Secrets: INNOWEB_SOCIAL_URL (https://app.innoweb.agency), INNOWEB_SOCIAL_API_KEY, OPENAI_API_KEY.

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import OpenAI from 'npm:openai@4.77.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>

class Failure extends Error {
  constructor(message: string, public status = 400) {
    super(message)
  }
}

/** Posting time: 18:00 in Luanda, two posts a week (every 3–4 days), from a week after the recording. */
const POST_HOUR_LUANDA = 18
const LUANDA_OFFSET = '+01:00'

function proposedDate(recordingDate: string | null, position: number): string {
  const day = 86_400_000
  const tomorrow = new Date(Date.now() + day)
  const afterRecording = recordingDate ? new Date(`${recordingDate}T00:00:00${LUANDA_OFFSET}`).getTime() + 7 * day : 0
  const base = new Date(Math.max(afterRecording, tomorrow.getTime()))
  const slot = new Date(base.getTime() + Math.floor((Math.max(position, 1) - 1) * 3.5) * day)
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Luanda', year: 'numeric', month: '2-digit', day: '2-digit' }).format(slot)
  return `${ymd}T${String(POST_HOUR_LUANDA).padStart(2, '0')}:00:00${LUANDA_OFFSET}`
}

const STATUS: Record<string, string> = {
  DRAFT: 'draft',
  PENDING_APPROVAL: 'draft',
  SCHEDULED: 'scheduled',
  PUBLISHING: 'scheduled',
  PUBLISHED: 'published',
  PARTIAL: 'partial',
  FAILED: 'failed',
}

const CAPTION_SYSTEM = `You write the social media caption for a short video of a restaurant or café in Luanda, Angola, posted on Instagram and TikTok. Write in European Portuguese (pt-PT, never Brazilian). You get the client, the facts you may use about it, and what the video is (its title, the idea and why it works, from the agency's content plan).

Return one JSON object: {"description": string, "hashtags": [string], "title": string}
- description: what a follower reads under the video. One to three short sentences, warm and natural, in the client's voice ("nós"), speaking to the follower. It may end with a short invitation (come in, book, which one would you choose?). Do not describe how it was filmed and do not repeat the plan's wording. At most one emoji, or none. No hashtags in it.
- hashtags: 4 to 7, without "#", lowercase, no spaces: about the place, the food or drink, and Luanda. Only names of places or dishes that appear in the facts or the video's description.
- title: 3 to 8 words, for YouTube and Facebook.

Never state a fact that is not in the input: no price, address, opening hours, dish name or offer that the facts or the video do not give.`

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const base = (Deno.env.get('INNOWEB_SOCIAL_URL') ?? 'https://app.innoweb.agency').replace(/\/$/, '')
  const apiKey = Deno.env.get('INNOWEB_SOCIAL_API_KEY')
  if (!apiKey)
    return json({ error: 'FlowDesk is not connected to Innoweb Social yet (INNOWEB_SOCIAL_API_KEY is not set on this project).' }, 503)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Missing Authorization header' }, 401)
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: { user } } = await db.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''))
  if (!user) return json({ error: 'Invalid session' }, 401)
  // The owner, or an employee the owner has given the Social tab to.
  const { data: profile } = await db.from('users').select('is_owner, can_social, is_active').eq('id', user.id).single()
  if (!profile?.is_owner && !(profile?.can_social && profile?.is_active !== false))
    return json({ error: 'You do not have access to the Social tab.' }, 403)

  let body: Row
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Body must be JSON' }, 400)
  }

  /** A call to Innoweb Social's API; its error message is passed on as is. */
  const social = async (method: string, path: string, payload?: unknown) => {
    const res = await fetch(`${base}/api/v1${path}`, {
      method,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: payload === undefined ? undefined : JSON.stringify(payload),
      signal: AbortSignal.timeout(60_000),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Failure(data?.error?.message ?? `Innoweb Social answered ${res.status}`, res.status === 401 ? 502 : res.status)
    return data
  }

  try {
    switch (body.action) {
      case 'brands':
        return json(await social('GET', '/brands'))
      case 'link':
        return json(await link(db, body))
      case 'draft':
        return json(await draft(db, social, body.videoId))
      case 'open': {
        const video = await loadVideo(db, body.videoId)
        if (!video.social_post_id) throw new Failure('This video has no post in Innoweb Social yet.')
        return json(await social('POST', '/embed-sessions', { scope: 'compose', postId: video.social_post_id }))
      }
      case 'calendar': {
        const { data: client } = await db.from('streamline_clients').select('social_brand_id').eq('id', body.clientId).single()
        if (!client?.social_brand_id) throw new Failure('This client is not linked to an Innoweb Social brand yet.')
        return json(await social('POST', '/embed-sessions', { scope: 'calendar', brandId: client.social_brand_id }))
      }
      case 'cancel': {
        const video = await loadVideo(db, body.videoId)
        if (!video.social_post_id) throw new Failure('This video has no post in Innoweb Social.')
        await social('POST', `/posts/${video.social_post_id}/cancel`)
        await save(db, video.id, { social_post_id: null, social_status: 'cancelled', social_scheduled_at: null, social_url: null, social_error: null })
        return json({ cancelled: true })
      }
      case 'refresh': {
        const video = await loadVideo(db, body.videoId)
        if (!video.social_post_id) return json({ video })
        const { post } = await social('GET', `/posts/${video.social_post_id}`)
        return json({ video: await save(db, video.id, fromPost(post)) })
      }
      default:
        return json({ error: `Unknown action: ${body.action}` }, 400)
    }
  } catch (e) {
    const status = e instanceof Failure ? e.status : 502
    console.error('[social-post] failed:', e)
    return json({ error: (e as Error).message }, status)
  }
})

async function loadVideo(db: SupabaseClient, id: string): Promise<Row> {
  const { data, error } = await db.from('streamline_videos').select('*').eq('id', id).single()
  if (error || !data) throw new Failure('No such video.', 404)
  return data
}

async function save(db: SupabaseClient, id: string, patch: Row): Promise<Row> {
  const { data, error } = await db
    .from('streamline_videos')
    .update({ ...patch, social_updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single()
  if (error || !data) throw new Failure(`Could not save the video: ${error?.message ?? 'no row'}`, 500)
  return data
}

/** The video's state, from an Innoweb Social post. */
function fromPost(post: Row): Row {
  const published = (post.targets ?? []).find((t: Row) => t.permalink)
  const failed = (post.targets ?? []).find((t: Row) => t.error)
  return {
    social_post_id: post.id,
    social_status: STATUS[post.status] ?? 'draft',
    social_scheduled_at: post.scheduledAt ?? null,
    social_url: published?.permalink ?? null,
    social_error: post.status === 'FAILED' || post.status === 'PARTIAL' ? (failed?.error ?? null) : null,
  }
}

async function link(db: SupabaseClient, body: Row) {
  const accountIds = Array.isArray(body.accountIds) && body.accountIds.length ? body.accountIds.map(String) : null
  const { data, error } = await db
    .from('streamline_clients')
    .update({ social_brand_id: body.brandId || null, social_account_ids: accountIds })
    .eq('id', body.clientId)
    .select('id, social_brand_id, social_account_ids')
    .single()
  if (error || !data) throw new Failure(`Could not link the client: ${error?.message ?? 'no row'}`, 500)
  return { client: data }
}

async function draft(db: SupabaseClient, social: (m: string, p: string, b?: unknown) => Promise<Row>, videoId: string) {
  const video = await loadVideo(db, videoId)
  const { data: batch } = await db.from('streamline_batches').select('*').eq('id', video.batch_id).single()
  if (!batch) throw new Failure('No such batch.', 404)
  const { data: client } = await db.from('streamline_clients').select('*').eq('id', batch.client_id).single()
  // Everything missing, said at once.
  const missing = [
    !client?.social_brand_id && `${client?.name ?? 'This client'} is not linked to an Innoweb Social brand yet: choose its brand in the Social tab.`,
    !video.url && `Video ${video.position} has no link to the finished video yet: paste it in the video window, or add the batch's Drive folder.`,
  ].filter(Boolean)
  if (missing.length) throw new Failure(missing.join('\n'))

  // What the video is, from the content plan: the same number in the batch's plan.
  const { data: plan } = await db.from('streamline_plans').select('id').eq('batch_id', batch.id).maybeSingle()
  const { data: planVideo } = plan
    ? await db.from('streamline_plan_videos').select('title, idea, why, purpose, subject').eq('plan_id', plan.id).eq('position', video.position).maybeSingle()
    : { data: null }

  const apiKey = Deno.env.get('OPENAI_API_KEY')
  if (!apiKey) throw new Failure('OPENAI_API_KEY is not set on this project.', 503)
  const ai = new OpenAI({ apiKey })
  const completion = await ai.chat.completions.create({
    model: 'gpt-4o',
    temperature: 0.6,
    max_tokens: 600,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: CAPTION_SYSTEM },
      {
        role: 'user',
        content: `Client: ${client.name}
Facts about the client (the only ones you may use):
${client.facts?.trim() || '(none)'}

Video ${video.position}: ${planVideo?.title || video.title}
${planVideo?.idea ? `The idea: ${planVideo.idea}` : ''}
${planVideo?.why ? `Why it works: ${planVideo.why}` : ''}
${planVideo?.purpose ? `Purpose: ${planVideo.purpose}${planVideo.subject ? ` / ${planVideo.subject}` : ''}` : ''}`,
      },
    ],
  })
  let text: Row = {}
  try {
    text = JSON.parse(completion.choices[0]?.message?.content ?? '{}')
  } catch {
    throw new Failure('The AI did not return usable text. Try again.', 502)
  }
  const hashtags = (Array.isArray(text.hashtags) ? text.hashtags : [])
    .map((h: unknown) => String(h).replace(/^#+/, '').replace(/\s+/g, '').toLowerCase())
    .filter(Boolean)
    .slice(0, 8)

  const { post } = await social('PUT', `/posts/external/${video.id}`, {
    brandId: client.social_brand_id,
    videoUrl: video.url,
    text: String(text.description ?? '').trim(),
    hashtags,
    title: String(text.title ?? planVideo?.title ?? video.title).slice(0, 100),
    scheduledAt: proposedDate(batch.recording_date, video.position),
    ...(client.social_account_ids?.length ? { accountIds: client.social_account_ids } : {}),
  })
  const saved = await save(db, video.id, fromPost(post))
  const session = await social('POST', '/embed-sessions', { scope: 'compose', postId: post.id })
  return { ...session, video: saved, media: post.media }
}
