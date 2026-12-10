// The content plan builder's AI, for the Streamline process.
//
// Actions, each saved straight to the database with the caller's own session
// (the tables are owner-only, so the policies do the access check too):
//   review   { videoId, lang }  check one video against the rules; if nothing
//                               refuses it, approve it and rewrite its text.
//   approve  { videoId }        a person approves a refused video anyway; the
//                               text is then rewritten the same way.
//   rewrite  { videoId }        write the finished text again.
//   summary  { planId }         page 1: the summary paragraph and the needs table.
//
// See supabase/migrations/20261210040000_streamline_content_plans.sql.

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'
import OpenAI from 'npm:openai@4.77.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

const MODEL = 'gpt-4o'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>

interface Finding {
  rule?: string
  kind?: string
  reason?: string
  message?: string
}

const MONTHS_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const monthName = (iso: string) => {
  const [y, m] = iso.split('-').map(Number)
  return `${MONTHS_PT[m - 1]} de ${y}`
}

/** The post's short code, or null when the link is not an Instagram post or reel. */
const instagramCode = (link: string): string | null => {
  const m = link
    .trim()
    .match(/^https?:\/\/(?:www\.|m\.)?instagram\.com\/(?:[A-Za-z0-9_.]+\/)?(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i)
  return m ? m[1] : null
}

// ---------------------------------------------------------------------------
// Prompts
// ---------------------------------------------------------------------------

const REVIEW_SYSTEM = (language: string) => `You review one reference video proposed for a restaurant or café's content plan, made by a social media agency in Luanda, Angola. The agency's videographer will recreate the video for the client on one recording day. You get the client's name, rules and known facts; the proposed video (its Instagram link, a screenshot of the post, its purpose and subject tags, an in-depth description and a brief analysis of why it works); the other videos already in this plan; and earlier plans, this client's and other clients'.

Decide whether to REFUSE it and what to WARN about. Any refusal sends the video to a person, who can still approve it. Refuse only for these reasons, and be strict about them:

1. "link": the screenshot is not of an Instagram post or reel that is a video (a still photo, a carousel of photos, a profile page, an error or "unavailable" page, a private account, or something that is not Instagram), or the account name or the like count cannot be read from it.
2. "repeat": the same idea or format was already used for THIS client in an earlier plan, even with a different reference video: the same core mechanic (for example a product in stop motion, a numbered tray where you "can only choose one", one sizzling shot with no cuts, raw-to-plate preparation with only real sound, a voice explaining one ingredient). Name the earlier video and its month.
3. "filmable": the description cannot be filmed as written. It must say what is in the frame, how it is shot (angle, one take or cuts, sound or music, text on screen) and the order of the shots. The test: would the videographer have to ask "what do I film?". Do not refuse a short description that answers those.
4. "analysis": the analysis describes the video but does not explain why people watch, rewatch, comment or share it (a hook, a loop, a situation people recognise, curiosity, real sound...). "Looks beautiful", "lots of likes" or a list of things to copy fail.
5. "client_rule": it breaks one of the client's rules, listed below.
6. "facts": it states facts about the client that nobody gave: a dish, a price, an address, a landmark, opening hours or an ingredient story that is not in the client's facts. Placeholders such as "a dish of your choice" or "the dish of the day" are fine. Facts about the reference video itself are fine.

Never refuse for length, style, spelling or a low like count.

Warn (the video still passes) about:
- "other_client": the same idea or format was used for another client. Say which client and when, so the two go out far apart.
- "not_business": the reference account is a creator, agency, influencer or recipe page rather than a real restaurant, café or bar.
- "low_likes": fewer than about 300 likes.
- "recording_day": it needs more than the recording day gives: a third dish beyond those the plan's other videos use, a person not mentioned anywhere, special equipment, or a timing clash (for example it needs night and the recording is in the morning). Suggest reusing a dish or prop already in the plan.

Read from the screenshot the account name as shown and the like count, written the European Portuguese way: "820 gostos", "2.512 gostos", "21,1 mil gostos", "443 mil gostos". If it shows views or reposts instead of likes, use that: "1.500 republicações", "30 mil visualizações". Use "" for anything you cannot read.

Reply with one JSON object, exactly:
{"account": string, "metric": string, "refusals": [{"rule": string, "reason": string}], "warnings": [{"kind": string, "message": string}]}
Write each reason and message as one short sentence in ${language}. Empty arrays when there is nothing to say.`

const EXAMPLES = `{"title": "Sanduíche em stop motion", "idea": "O sanduíche monta-se e desmonta-se sozinho em stop motion, camada a camada, num ritmo rápido e com música leve. No fim, um plano fechado e cinematográfico mostra-o pronto, de perto.", "why": "Os cortes rápidos do início prendem a atenção logo nos primeiros segundos. O plano final faz o resto: mostra o produto tão de perto que dá fome, e vende sem precisar de uma palavra.", "needs": "1 sanduíche e 1 pessoa para ajudar a preparar e segurar."}
{"title": "Do cru ao prato", "idea": "Um prato limpo, com um ingrediente principal, preparado passo a passo, do cru ao prato. Filmado de um só ângulo, muito perto da comida, sem transições e sem música: só o som real da preparação, quase ASMR.", "why": "Sem música, sem efeitos e sempre do mesmo ângulo, nada distrai da comida. O som e os planos muito fechados prendem quem vê do primeiro corte ao prato pronto, e mostram o cuidado em cada passo.", "needs": "o prato principal da gravação: à escolha da cozinha, simples e limpo, com vários passos de preparação e um ingrediente principal que fique bem de perto. É o mesmo prato dos vídeos 3, 4 e 5."}
{"title": "Só podes escolher um", "idea": "Os bolos e a pastelaria da vitrine, numerados num tabuleiro e filmados de cima, só com as mãos. Texto no ecrã: \\"Só podes escolher um. Qual escolhes?\\"", "why": "Toda a gente tem uma resposta, por isso comenta, e cada comentário leva o vídeo a mais pessoas. E quem escolhe já se está a imaginar no Okulya a pedir aquele doce.", "needs": "os bolos e a pastelaria da vitrine, já usados no vídeo 2, e 1 pessoa para segurar o tabuleiro, só com as mãos."}`

const REWRITE_SYSTEM = `You write one video entry of a content plan that a social media agency in Luanda sends to a restaurant or café. Write in European Portuguese (pt-PT, as in Portugal, never Brazilian), speaking to the client as "vocês". Plain, warm and concrete. No emojis, no exclamation marks, no marketing clichés.

Return one JSON object: {"title": string, "idea": string, "why": string, "needs": string}
- title: 2 to 6 words, sentence case: the video's name.
- idea: follows the bold lead "A ideia." Between 30 and 55 words. What is filmed and how, in the order it happens. Text on screen or spoken lines go in double quotes "...".
- why: follows the bold lead "Porque funciona." Between 35 and 55 words. Why people watch, rewatch, comment or share, and what it does for this client.
- needs: continues the bold lead "Precisamos de", so it starts in lower case (for example "1 sanduíche e 1 pessoa para ajudar a preparar e segurar."). Between 10 and 40 words. The people, products and places the client must have ready. Numbers as digits. Say that something is shared with another video of this plan (for example "O café volta a ser usado no vídeo 2.") only when the plan's other videos, listed below, show it.

Every entry must be about the same length and in the same voice as these finished ones:
${EXAMPLES}

Never add a fact that is not in the input: no dish, price, address, landmark, ingredient story, person or time that the description, the analysis or the client's facts do not give. When the reference is about its own venue or product, adapt it to this client in general terms ("um prato à vossa escolha") instead of inventing one. Keep the meaning of the description and analysis; only the wording, length and style change.`

const SUMMARY_SYSTEM = `You write the first page of a content plan that a social media agency in Luanda sends to a restaurant or café, in European Portuguese (pt-PT, never Brazilian). You get the client, the recording details and the plan's finished videos.

Return one JSON object: {"summary": string, "needs": {"pessoas": [{"text": string, "videos": [number]}], "produtos": [...], "espaco": [...]}}

- summary: between 45 and 75 words. Start with the number of videos in words ("Oito vídeos curtos, gravados num só dia."), then group them by what they do ("Três fazem rir, dois mostram o café como nunca o viram, um põe toda a gente a escolher..."), then one closing sentence that starts "Juntos, mostram o/a <client> como ...". Use no fact that is not in the input.
  Example: "Nove vídeos curtos, gravados num só dia. Quatro levam quem vê para dentro da cozinha, um mostra a comida como arte, dois põem o bar em destaque, um abre as festas de Natal e outro conta a história de um ingrediente. Juntos, mostram o Espaço Luanda como o sítio onde cada prato e cada bebida são feitos com cuidado."
- needs: combine what every video needs ("Precisamos de ...") into short items of at most about 45 characters, each with the numbers of the videos that use it. "pessoas": the people (the chef, a waiter, staff, the manager...). "produtos": food, drinks and props. "espaco": the places in the venue (the dining room, the kitchen, the front, the bar...). Merge items that are the same thing; at most 6 items per group; quantities as digits; each item starts with a capital letter ("1 garçom para servir", "O chef, de manhã", "A cozinha, de manhã"). Leave out what the agency does itself (voices, music, editing, writing the text).`

// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const apiKey = Deno.env.get('OPENAI_API_KEY')
  if (!apiKey) return json({ error: 'OPENAI_API_KEY is not set on this project.' }, 503)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Missing Authorization header' }, 401)

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  })
  const {
    data: { user },
    error: userErr,
  } = await db.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''))
  if (userErr || !user) return json({ error: `Invalid session: ${userErr?.message ?? 'no user'}` }, 401)

  const { data: profile } = await db.from('users').select('is_owner').eq('id', user.id).single()
  if (!profile?.is_owner) return json({ error: 'Only the owner can use the content plan builder.' }, 403)

  let body: Row
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Body must be JSON' }, 400)
  }

  const ai = new OpenAI({ apiKey })
  try {
    switch (body.action) {
      case 'review':
        return json(await review(db, ai, body.videoId, body.lang === 'en' ? 'English' : 'European Portuguese'))
      case 'approve':
        return json(await approve(db, ai, body.videoId, user.id))
      case 'rewrite':
        return json(await rewriteAndSave(db, ai, body.videoId, {}))
      case 'summary':
        return json(await summary(db, ai, body.planId))
      default:
        return json({ error: `Unknown action: ${body.action}` }, 400)
    }
  } catch (e) {
    console.error('[content-plan] failed:', e)
    return json({ error: (e as Error).message }, 502)
  }
})

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

async function must<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p
  if (error || data == null) throw new Error(`Could not load ${what}: ${error?.message ?? 'not found'}`)
  return data
}

/** The video, its plan, batch, client and the plan's other videos. */
async function context(db: SupabaseClient, videoId: string) {
  const video = await must<Row>(db.from('streamline_plan_videos').select('*').eq('id', videoId).single(), 'the video')
  const plan = await must<Row>(db.from('streamline_plans').select('*').eq('id', video.plan_id).single(), 'the plan')
  const batch = await must<Row>(db.from('streamline_batches').select('*').eq('id', plan.batch_id).single(), 'the batch')
  const client = await must<Row>(db.from('streamline_clients').select('*').eq('id', batch.client_id).single(), 'the client')
  const siblings = await must<Row[]>(
    db.from('streamline_plan_videos').select('*').eq('plan_id', plan.id).neq('id', video.id).order('position'),
    'the plan',
  )
  return { video, plan, batch, client, siblings }
}

const clientBlock = (client: Row) => `Client: ${client.name}
Client's rules:
${client.rules?.trim() || '(none)'}
Client's known facts (the only facts about the client you may use):
${client.facts?.trim() || '(none)'}`

const siblingsBlock = (siblings: Row[]) => {
  const filled = siblings.filter((s) => s.title || s.description)
  if (!filled.length) return 'Other videos in this plan: none yet.'
  return `Other videos in this plan:
${filled
  .map((s) => `${s.position}. ${s.title || '(untitled)'} [${s.purpose ?? '?'} / ${s.subject ?? '?'}]: ${s.title ? `${s.idea} Precisamos de ${s.needs}` : s.description}`)
  .join('\n')}`
}

// ---------------------------------------------------------------------------
// Review
// ---------------------------------------------------------------------------

async function review(db: SupabaseClient, ai: OpenAI, videoId: string, language: string) {
  const { video, plan, batch, client, siblings } = await context(db, videoId)
  const refusals: Finding[] = []
  const warnings: Finding[] = []
  const en = language === 'English'

  // The link, checked here rather than guessed at.
  const code = instagramCode(video.link ?? '')
  if (!code) {
    refusals.push({
      rule: 'link',
      reason: en ? 'The link is not an Instagram post or reel.' : 'O link não é de uma publicação ou reel do Instagram.',
    })
  } else {
    try {
      const res = await fetch(video.link, { redirect: 'follow', signal: AbortSignal.timeout(6000) })
      // Instagram answers most requests from servers with a login page, so
      // only a 404 says anything for certain.
      if (res.status === 404) {
        refusals.push({
          rule: 'link',
          reason: en ? 'Instagram says this post does not exist.' : 'O Instagram diz que esta publicação não existe.',
        })
      }
      await res.body?.cancel()
    } catch {
      // Unreachable from here proves nothing.
    }
  }

  // Earlier plans: every approved video outside this plan.
  const { data: past } = await db
    .from('streamline_plan_videos')
    .select('title, link, idea, purpose, subject, status, plan:streamline_plans!inner(id, batch:streamline_batches!inner(month, half, client:streamline_clients!inner(id, name)))')
    .eq('status', 'approved')
    .neq('plan_id', plan.id)
  const history = (past ?? []).map((p: Row) => ({
    title: p.title as string,
    link: p.link as string,
    idea: p.idea as string,
    mine: p.plan.batch.client.id === client.id,
    client: p.plan.batch.client.name as string,
    when: monthName(p.plan.batch.month),
  }))

  if (code) {
    for (const h of history) {
      if (instagramCode(h.link ?? '') !== code) continue
      if (h.mine) {
        refusals.push({
          rule: 'repeat',
          reason: en
            ? `This reference was already used for this client: "${h.title}", ${h.when}.`
            : `Esta referência já foi usada para este cliente: "${h.title}", ${h.when}.`,
        })
      } else {
        warnings.push({
          kind: 'other_client',
          message: en
            ? `Also used for ${h.client} ("${h.title}", ${h.when}): keep the two far apart.`
            : `Também usada para ${h.client} ("${h.title}", ${h.when}): publiquem os dois bem afastados.`,
        })
      }
    }
  }

  const historyBlock = history.length
    ? `Earlier plans:
${history.map((h) => `- ${h.mine ? 'THIS CLIENT' : h.client}, ${h.when}: "${h.title}": ${h.idea}`).join('\n')}`
    : 'Earlier plans: none.'

  const userText = `${clientBlock(client)}

Recording: ${batch.recording_date ?? 'date not set'}, ${plan.recording_time ?? 'time not set'}, ${plan.location ?? client.default_location ?? ''}

Proposed video ${video.position}:
Link: ${video.link}
Purpose: ${video.purpose ?? '(not set)'}
Subject: ${video.subject ?? '(not set)'}
Description:
${video.description}
Analysis (why it is good):
${video.analysis}

${siblingsBlock(siblings)}

${historyBlock}${refusals.length || warnings.length ? `

Already found by the server, do not repeat these:
${[...refusals.map((r) => `- ${r.rule}: ${r.reason}`), ...warnings.map((w) => `- ${w.kind}: ${w.message}`)].join('\n')}` : ''}`

  const content: Row[] = [{ type: 'text', text: userText }]
  if (video.screenshot_path) {
    const { data: blob } = await db.storage.from('streamline').download(video.screenshot_path)
    if (blob) {
      const b64 = encodeBase64(new Uint8Array(await blob.arrayBuffer()))
      content.push({ type: 'image_url', image_url: { url: `data:${blob.type || 'image/jpeg'};base64,${b64}` } })
    }
  } else {
    content[0].text += '\n\nNo screenshot was attached.'
  }

  const out = await ask(ai, REVIEW_SYSTEM(language), content)
  const seen = new Set(refusals.map((r) => r.rule))
  for (const r of (out.refusals ?? []) as Finding[]) {
    if (!r?.reason) continue
    if (r.rule === 'link' && seen.has('link')) continue
    if (r.rule === 'repeat' && seen.has('repeat')) continue
    refusals.push({ rule: String(r.rule ?? ''), reason: String(r.reason) })
  }
  for (const w of (out.warnings ?? []) as Finding[]) {
    if (w?.message) warnings.push({ kind: String(w.kind ?? ''), message: String(w.message) })
  }

  const verdict = { refusals, warnings, reviewedAt: new Date().toISOString() }
  const found = { account: String(out.account ?? '').trim(), metric: String(out.metric ?? '').trim() }

  if (refusals.length) {
    const patch = {
      status: 'refused',
      verdict,
      approved_at: null,
      approved_by: null,
      // Keep anything a person already corrected by hand.
      account: video.account || found.account,
      metric: video.metric || found.metric,
      updated_at: new Date().toISOString(),
    }
    return { video: await save(db, videoId, patch) }
  }
  return rewriteAndSave(db, ai, videoId, {
    status: 'approved',
    verdict,
    approved_at: new Date().toISOString(),
    approved_by: null,
    account: video.account || found.account,
    metric: video.metric || found.metric,
  })
}

async function approve(db: SupabaseClient, ai: OpenAI, videoId: string, userId: string) {
  return rewriteAndSave(db, ai, videoId, {
    status: 'approved',
    approved_at: new Date().toISOString(),
    approved_by: userId,
  })
}

// ---------------------------------------------------------------------------
// Rewrite
// ---------------------------------------------------------------------------

async function rewriteAndSave(db: SupabaseClient, ai: OpenAI, videoId: string, extra: Row) {
  const { video, client, siblings } = await context(db, videoId)
  const out = await ask(
    ai,
    REWRITE_SYSTEM,
    [
      {
        type: 'text',
        text: `${clientBlock(client)}

This is video ${video.position} of the plan.
Purpose: ${video.purpose ?? ''}
Subject: ${video.subject ?? ''}
Reference account: ${extra.account ?? video.account ?? ''}

Description:
${video.description}

Analysis (why it is good):
${video.analysis}

${siblingsBlock(siblings)}`,
      },
    ],
    0.4,
  )
  const clean = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim()
  let needs = clean(out.needs).replace(/^precisamos de\s*/i, '')
  // The lead-in "Precisamos de" carries on into it, so it starts lower case.
  if (needs && /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(needs) && !/^[A-Z]{2}/.test(needs)) needs = needs[0].toLowerCase() + needs.slice(1)
  const patch = {
    ...extra,
    title: clean(out.title).replace(/^["“«]|["”»]$/g, ''),
    idea: clean(out.idea).replace(/^a ideia\.\s*/i, ''),
    why: clean(out.why).replace(/^porque funciona\.\s*/i, ''),
    needs,
    rewritten_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
  return { video: await save(db, videoId, patch) }
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

async function summary(db: SupabaseClient, ai: OpenAI, planId: string) {
  const plan = await must<Row>(db.from('streamline_plans').select('*').eq('id', planId).single(), 'the plan')
  const batch = await must<Row>(db.from('streamline_batches').select('*').eq('id', plan.batch_id).single(), 'the batch')
  const client = await must<Row>(db.from('streamline_clients').select('*').eq('id', batch.client_id).single(), 'the client')
  const videos = await must<Row[]>(
    db.from('streamline_plan_videos').select('*').eq('plan_id', planId).order('position'),
    'the videos',
  )
  const ready = videos.filter((v) => v.status === 'approved' && v.title)
  if (!ready.length) throw new Error('No approved videos to summarise yet.')

  const out = await ask(
    ai,
    SUMMARY_SYSTEM,
    [
      {
        type: 'text',
        text: `${clientBlock(client)}

Recording: ${batch.recording_date ?? ''}, ${plan.recording_time ?? ''}, ${plan.location ?? ''}

Videos:
${ready
  .map((v) => `${v.position}. ${v.title} [${v.purpose} / ${v.subject}]
A ideia. ${v.idea}
Precisamos de ${v.needs}`)
  .join('\n\n')}`,
      },
    ],
    0.4,
  )

  const group = (list: unknown) =>
    (Array.isArray(list) ? list : [])
      .map((i: Row) => ({
        text: String(i?.text ?? '').trim(),
        videos: (Array.isArray(i?.videos) ? i.videos : [])
          .map(Number)
          .filter((n: number) => Number.isInteger(n) && n > 0)
          .sort((a: number, b: number) => a - b),
      }))
      .filter((i) => i.text)
      .slice(0, 8)
  const needs = { pessoas: group(out.needs?.pessoas), produtos: group(out.needs?.produtos), espaco: group(out.needs?.espaco) }
  const patch = { summary: String(out.summary ?? '').replace(/\s+/g, ' ').trim(), needs, updated_at: new Date().toISOString() }
  const { data, error } = await db.from('streamline_plans').update(patch).eq('id', planId).select('*').single()
  if (error || !data) throw new Error(`Could not save the summary: ${error?.message ?? 'no row'}`)
  return { plan: data }
}

// ---------------------------------------------------------------------------

async function ask(ai: OpenAI, system: string, content: Row[], temperature = 0.2): Promise<Row> {
  const completion = await ai.chat.completions.create({
    model: MODEL,
    temperature,
    max_tokens: 2000,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: content as any },
    ],
  })
  const text = completion.choices[0]?.message?.content ?? ''
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('The AI did not return usable JSON. Try again.')
  }
}

async function save(db: SupabaseClient, videoId: string, patch: Row) {
  const { data, error } = await db.from('streamline_plan_videos').update(patch).eq('id', videoId).select('*').single()
  if (error || !data) throw new Error(`Could not save the video: ${error?.message ?? 'no row'}`)
  return data
}
