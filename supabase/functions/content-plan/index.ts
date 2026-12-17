// The content plan builder's AI, for the Streamline process.
//
// Actions, each saved straight to the database with the caller's own session
// (the tables are the owner's and permitted employees', so the policies do the access check too):
//   review   { videoId, lang }  check one video against the rules; if nothing
//                               refuses it, approve it and rewrite its text.
//   approve  { videoId }        a person approves a refused video anyway; the
//                               text is then rewritten the same way.
//   rewrite  { videoId }        write the finished text again.
//   summary  { planId }         page 1: the summary paragraph and the needs table.
//   lookup   { videoId }        fetch the reel's cover, account and likes through
//                               Apify; the cover is copied into our storage.
//                               For the plan's creative (an image or carousel
//                               post) the post's own picture, at its own size.
//   drive    { batchId }        list the batch's Google Drive folder and give
//                               each video the link of its file.
//
// APIFY_TOKEN, GOOGLE_API_KEY and OPENAI_API_KEY are read here and never leave
// the server: no response carries them.
//
// See supabase/migrations/20261210040000_streamline_content_plans.sql and
// 20261213100000_streamline_plan_creative.sql (the creative, kind 'creative').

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

// ---------------------------------------------------------------------------
// The client's kind of business: the prompts are written for it
// ---------------------------------------------------------------------------

/**
 * Restaurants and cafés, or a pet business. DermeVet sells pet care products,
 * and some of its plans are made for Prime Pet, a pet store that sells them:
 * its references can come from any kind of account, and its videos can be the
 * agency's own idea with no reference at all (the user's choice, 2026-12-17).
 */
const PET_THEMES = ['dermevet']
const ORIGINAL_THEMES = ['dermevet']
const isPet = (client: Row) => PET_THEMES.includes(client.theme)
/** A video with no link, where the client allows one: the agency's own idea. */
const isOriginal = (client: Row, video: Row) => ORIGINAL_THEMES.includes(client.theme) && !String(video.link ?? '').trim()

/** Turns the restaurant wording of a prompt into a pet business's. */
const forPet = (text: string) =>
  text
    .replace("for a restaurant or café's content plan", 'for the content plan of a pet store and pet products business')
    .replace('sends to a restaurant or café', 'sends to a pet store and pet products business')
    .replace(
      'a dish, a price, an address, a landmark, opening hours or an ingredient story',
      'a product, a price, an address, a landmark, opening hours, a health or medical claim or a product claim',
    )
    .replace('Placeholders such as "a dish of your choice" or "the dish of the day" are fine.', 'Placeholders such as "a product of your choice" or "a calm dog" are fine.')
    .replace('no dish, price, address, landmark, ingredient story, person or time', 'no product, price, address, landmark, health or product claim, person or time')
    .replace('("um prato à vossa escolha")', '("um produto à vossa escolha")')

/** Added to the review of a pet business's video. */
const PET_REFERENCES = `

This client is a pet store and pet products business, not a restaurant or café. References can come from any kind of account: a restaurant, a café, another shop, a pet owner, a creator. Judge only whether the idea can be made for this client, with its products, its shop and its pets. Never refuse, and never warn, because the reference is not about pets or is not from a pet business.`

/** Added to the review of a video that is the agency's own idea. */
const ORIGINAL_REVIEW = `

This video has NO reference: it is the agency's own idea, so it has no link and no picture. Never refuse "link" and never warn "low_likes" or "not_business". Judge the description and the analysis on their own, exactly as strictly: the description must still say what is filmed and how (rule 3), and the analysis must still say why people will watch, rewatch, comment or share it (rule 4). Leave "account" and "metric" empty.`

/** The summary's needs, for a pet business. */
const PET_NEEDS = `- needs: combine what every video needs ("Precisamos de ...") into short items of at most about 45 characters, each with the numbers of the videos that use it. "pessoas": the people and animals (the shop assistant, a calm dog, the manager...). "produtos": products, food, accessories and props. "espaco": the places in the shop (the counter, the shelves, the entrance, the floor...). Merge items that are the same thing; at most 6 items per group; quantities as digits; each item starts with a capital letter ("A atendente", "1 cão calmo", "O balcão e a bancada"). Leave out what the agency does itself (voices, music, editing, writing the text).`

const REVIEW_INTRO_VIDEO = `You review one reference video proposed for a restaurant or café's content plan, made by a social media agency in Luanda, Angola. The agency's videographer will recreate the video for the client on one recording day. You get the client's name, rules and known facts; the proposed video (its Instagram link, a screenshot of the post, its purpose and subject tags, an in-depth description and a brief analysis of why it works); the other videos already in this plan; and earlier plans, this client's and other clients'.`

const REVIEW_INTRO_CREATIVE = `You review the creative proposed for a restaurant or café's content plan, made by a social media agency in Luanda, Angola: one reference post that is a still image or a carousel of images, NOT a video. The agency will recreate it for the client on the plan's recording day. You get the client's name, rules and known facts; the proposed creative (its Instagram link, its picture, its purpose and subject tags, an in-depth description and a brief analysis of why it works); the plan's videos; and earlier plans, this client's and other clients'. Below, "the video" means this creative.`

const LINK_RULE_VIDEO = `1. "link": only when the image is a SCREENSHOT of the post: it is not of an Instagram post or reel that is a video (a still photo, a carousel of photos, a profile page, an error or "unavailable" page, a private account, or something that is not Instagram), or the account name or the like count cannot be read from it. When the image is the reel's COVER or a frame from it, the account and likes were already looked up: never refuse "link" because of the image.`

const LINK_RULE_CREATIVE = `1. "link": only when the image is a SCREENSHOT that is not of an Instagram post at all (a profile page, an error or "unavailable" page, a private account, or something that is not Instagram), or the account name or the like count cannot be read from it. A still photo, a carousel or a video post are all fine. When the image is the post's own picture, the account and likes were already looked up: never refuse "link" because of the image.`

const MAKE_RULE_VIDEO = `3. "filmable": the description cannot be filmed as written. It must say what is in the frame, how it is shot (angle, one take or cuts, sound or music, text on screen) and the order of the shots. The test: would the videographer have to ask "what do I film?". Do not refuse a short description that answers those.`

const MAKE_RULE_CREATIVE = `3. "filmable": the description cannot be made as written. It must say what is in the picture and how it is shot or designed (angle, light, composition, text on the image) and, for a carousel, what each slide shows, in order. The test: would the photographer or designer have to ask "what do I make?". Do not refuse a short description that answers those.`

const REVIEW_SYSTEM = (language: string, creative = false) => `${creative ? REVIEW_INTRO_CREATIVE : REVIEW_INTRO_VIDEO}

Decide whether to REFUSE it and what to WARN about. Any refusal sends the video to a person, who can still approve it. Refuse only for these reasons, and be strict about them:

${creative ? LINK_RULE_CREATIVE : LINK_RULE_VIDEO}
2. "repeat": the same idea or format was already used for THIS client in an earlier plan, even with a different reference video: the same core mechanic (for example a product in stop motion, a numbered tray where you "can only choose one", one sizzling shot with no cuts, raw-to-plate preparation with only real sound, a voice explaining one ingredient). Only lines marked THIS CLIENT count; a use for any other client is a warning, never a refusal. Name the earlier video and its month, and give its line's code (for example "H3") as "ref".
${creative ? MAKE_RULE_CREATIVE : MAKE_RULE_VIDEO}
4. "analysis": the analysis describes the video but does not explain why people watch, rewatch, comment or share it (a hook, a loop, a situation people recognise, curiosity, real sound...). "Looks beautiful", "lots of likes" or a list of things to copy fail.
5. "client_rule": it breaks one of the client's rules, listed below.
6. "facts": it states facts about the client that nobody gave: a dish, a price, an address, a landmark, opening hours or an ingredient story that is not in the client's facts. Placeholders such as "a dish of your choice" or "the dish of the day" are fine. Facts about the reference video itself are fine.

Never refuse for length, style, spelling or a low like count.

Warn (the video still passes) about:
- "other_client": the same idea or format was used for another client. Say which client and when, so the two go out far apart.
- "not_business": the reference account is a creator, agency, influencer or recipe page rather than a real restaurant, café or bar.
- "low_likes": fewer than about 300 likes. Not when the likes are hidden.
- "recording_day": it needs more than the recording day gives: a third dish beyond those the plan's other videos use, a person not mentioned anywhere, special equipment, or a timing clash (for example it needs night and the recording is in the morning). Suggest reusing a dish or prop already in the plan.

When the image is a screenshot, read from it the account name as shown and the like count, written the European Portuguese way: "820 gostos", "2.512 gostos", "21,1 mil gostos", "443 mil gostos". If it shows views or reposts instead of likes, use that: "1.500 republicações", "30 mil visualizações". Use "" for anything you cannot read, and "" for both when the image is a cover or a frame.

Reply with one JSON object, exactly:
{"account": string, "metric": string, "refusals": [{"rule": string, "reason": string, "ref": string}], "warnings": [{"kind": string, "message": string}]}
("ref" only for "repeat".)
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

/** Added to the rewrite when the entry is the plan's creative. */
const REWRITE_CREATIVE = `

This entry is the plan's creative: one still image or a carousel post, NOT a video. The examples above are videos; write this one the same length and voice, but about a picture: say "a imagem" or "o carrossel", never "o vídeo". "idea" says what is in the picture and how it is shot or designed (angle, light, composition, text on the image); for a carousel, what each slide shows, in order. "why" says why people stop, save, share or comment on it.`

const SUMMARY_SYSTEM = `You write the first page of a content plan that a social media agency in Luanda sends to a restaurant or café, in European Portuguese (pt-PT, never Brazilian). You get the client, the recording details and the plan's finished videos.

Return one JSON object: {"summary": string, "needs": {"pessoas": [{"text": string, "videos": [number]}], "produtos": [...], "espaco": [...]}}

- summary: between 45 and 75 words. Start with the number of videos in words ("Oito vídeos curtos, gravados num só dia."), then group them by what they do ("Três fazem rir, dois mostram o café como nunca o viram, um põe toda a gente a escolher..."), then one closing sentence that starts "Juntos, mostram o/a <client> como ...". Use no fact that is not in the input.
  Example: "Nove vídeos curtos, gravados num só dia. Quatro levam quem vê para dentro da cozinha, um mostra a comida como arte, dois põem o bar em destaque, um abre as festas de Natal e outro conta a história de um ingrediente. Juntos, mostram o Espaço Luanda como o sítio onde cada prato e cada bebida são feitos com cuidado."
- needs: combine what every video needs ("Precisamos de ...") into short items of at most about 45 characters, each with the numbers of the videos that use it. "pessoas": the people (the chef, a waiter, staff, the manager...). "produtos": food, drinks and props. "espaco": the places in the venue (the dining room, the kitchen, the front, the bar...). Merge items that are the same thing; at most 6 items per group; quantities as digits; each item starts with a capital letter ("1 garçom para servir", "O chef, de manhã", "A cozinha, de manhã"). Leave out what the agency does itself (voices, music, editing, writing the text).`

// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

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

  // The owner, or an employee the owner has given the Streamline process to.
  const { data: profile } = await db.from('users').select('is_owner, can_streamline, is_active').eq('id', user.id).single()
  if (!profile?.is_owner && !(profile?.can_streamline && profile?.is_active !== false))
    return json({ error: 'You do not have access to the Streamline process.' }, 403)

  let body: Row
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Body must be JSON' }, 400)
  }

  try {
    // The lookup needs Apify, not OpenAI.
    if (body.action === 'lookup') return json(await lookup(db, body.videoId))
    if (body.action === 'drive') return json(await driveFolder(db, body.batchId))

    const apiKey = Deno.env.get('OPENAI_API_KEY')
    if (!apiKey) return json({ error: 'OPENAI_API_KEY is not set on this project.' }, 503)
    const ai = new OpenAI({ apiKey })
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
  // The creative is a picture, not a video: named "O criativo", never by number.
  const label = (s: Row) => (s.kind === 'creative' ? 'O criativo (an image or carousel, not a video)' : `${s.position}.`)
  return `Other videos in this plan:
${filled
  .map((s) => `${label(s)} ${s.title || '(untitled)'} [${s.purpose ?? '?'} / ${s.subject ?? '?'}]: ${s.title ? `${s.idea} Precisamos de ${s.needs}` : s.description}`)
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
  const creative = video.kind === 'creative'
  const original = isOriginal(client, video)

  // The link, checked here rather than guessed at. The agency's own idea has none.
  const code = original ? null : instagramCode(video.link ?? '')
  if (original) {
    // Nothing to check: no link, no picture.
  } else if (!code) {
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
${history.map((h, i) => `[H${i + 1}] ${h.mine ? 'THIS CLIENT' : h.client}, ${h.when}: "${h.title}": ${h.idea}`).join('\n')}`
    : 'Earlier plans: none.'

  const userText = `${clientBlock(client)}

Recording: ${batch.recording_date ?? 'date not set'}, ${plan.recording_time ?? 'time not set'}, ${plan.location ?? client.default_location ?? ''}

${creative ? 'Proposed creative (an image or carousel post, not a video):' : `Proposed video ${video.position}:`}
Link: ${original ? "none: the agency's own idea, with no reference" : video.link}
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

  // What the picture is, and what the lookup already knows.
  const looked = video.lookup?.status === 'ok' ? video.lookup : null
  const slides = Number(looked?.slides) || 0
  const imageNote = original
    ? 'There is no image: the idea is the agency\'s own.'
    : creative
    ? video.cover_source === 'cover'
      ? `The attached image is the post's own picture${slides > 1 ? ` (the first of a carousel of ${slides})` : ''}, not a screenshot.${
          looked ? ` Looked up: account "${looked.username ?? ''}", ${looked.likesHidden ? 'likes hidden' : `${looked.likes ?? '?'} likes`}.` : ''
        }`
      : 'The attached image is a SCREENSHOT of the post.'
    : video.cover_source === 'cover' || video.cover_source === 'frame'
      ? `The attached image is the reel's ${video.cover_source === 'cover' ? 'COVER' : 'FRAME from the video'}, not a screenshot of the post.${
          looked ? ` Looked up: account "${looked.username ?? ''}", ${looked.likesHidden ? 'likes hidden' : `${looked.likes ?? '?'} likes`}, ${looked.isVideo === false ? 'NOT a video' : 'a video'}.` : ''
        }`
      : 'The attached image is a SCREENSHOT of the post.'
  const content: Row[] = [{ type: 'text', text: `${userText}\n\n${imageNote}` }]
  if (!original && !creative && looked?.isVideo === false && !refusals.some((r) => r.rule === 'link')) {
    refusals.push({
      rule: 'link',
      reason: en ? 'This post is not a video.' : 'Esta publicação não é um vídeo.',
    })
  }
  if (video.screenshot_path) {
    const { data: blob } = await db.storage.from('streamline').download(video.screenshot_path)
    if (blob) {
      const b64 = encodeBase64(new Uint8Array(await blob.arrayBuffer()))
      content.push({ type: 'image_url', image_url: { url: `data:${blob.type || 'image/jpeg'};base64,${b64}` } })
    }
  } else if (!original) {
    content[0].text += '\n\nNo screenshot was attached.'
  }

  const pet = isPet(client)
  const system = REVIEW_SYSTEM(language, creative)
  const out = await ask(ai, (pet ? forPet(system) + PET_REFERENCES : system) + (original ? ORIGINAL_REVIEW : ''), content)
  const seen = new Set(refusals.map((r) => r.rule))
  for (const r of (out.refusals ?? []) as (Finding & { ref?: string })[]) {
    if (!r?.reason) continue
    if (r.rule === 'link' && (seen.has('link') || original)) continue
    if (r.rule === 'repeat' && seen.has('repeat')) continue
    if (r.rule === 'repeat') {
      // Checked, not trusted: a repeat has to be this client's own earlier
      // video. One for another client is the "other_client" warning.
      const n = Number(String(r.ref ?? '').replace(/\D/g, ''))
      const cited = n >= 1 && n <= history.length ? history[n - 1] : null
      const namesOther = history.some((h) => !h.mine && String(r.reason).includes(h.client))
      if ((cited && !cited.mine) || (!cited && namesOther && !String(r.reason).includes(client.name))) {
        warnings.push({ kind: 'other_client', message: String(r.reason) })
        continue
      }
    }
    refusals.push({ rule: String(r.rule ?? ''), reason: String(r.reason) })
  }
  for (const w of (out.warnings ?? []) as Finding[]) {
    if (!w?.message) continue
    // A pet business's references can be from anyone; an own idea has no reference.
    if ((pet || original) && w.kind === 'not_business') continue
    if (original && w.kind === 'low_likes') continue
    warnings.push({ kind: String(w.kind ?? ''), message: String(w.message) })
  }

  const verdict = { refusals, warnings, reviewedAt: new Date().toISOString() }
  const found = original ? { account: '', metric: '' } : { account: String(out.account ?? '').trim(), metric: String(out.metric ?? '').trim() }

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
// Lookup: the reel's cover, account and likes, through Apify
// ---------------------------------------------------------------------------

const ACTOR = 'apify~instagram-reel-scraper'
const APIFY = 'https://api.apify.com/v2'
/** How long to wait for Apify before giving up, inside the function's own limit. */
const APIFY_DEADLINE_MS = 95_000
/** Leftover video files (a frame never taken) older than this are removed. */
const TMP_MAX_AGE_MS = 15 * 60_000

/** Width and height read from a JPEG, PNG or WebP file's header. */
function imageSize(b: Uint8Array): { w: number; h: number } | null {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const v = new DataView(b.buffer, b.byteOffset)
    return { w: v.getUint32(16), h: v.getUint32(20) }
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue }
      const marker = b[i + 1]
      const len = (b[i + 2] << 8) | b[i + 3]
      // Start-of-frame markers carry the size; C4, C8 and CC are not frames.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] }
      }
      i += 2 + len
    }
    return null
  }
  if (b.length > 30 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') {
    const kind = String.fromCharCode(...b.slice(12, 16))
    if (kind === 'VP8X') return { w: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), h: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) }
    if (kind === 'VP8 ') return { w: (b[26] | (b[27] << 8)) & 0x3fff, h: (b[28] | (b[29] << 8)) & 0x3fff }
    if (kind === 'VP8L') {
      const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)
      return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 }
    }
  }
  return null
}

/** Every image address the actor returned, with the field it came from. */
function imageCandidates(item: Row): { field: string; url: string }[] {
  const out: { field: string; url: string }[] = []
  const isUrl = (v: unknown): v is string => typeof v === 'string' && /^https?:\/\//.test(v)
  const add = (field: string, v: unknown) => {
    if (isUrl(v)) out.push({ field, url: v })
    else if (Array.isArray(v)) v.forEach((x, i) => add(`${field}[${i}]`, x))
    else if (v && typeof v === 'object') {
      for (const k of ['url', 'src', 'displayUrl']) if (isUrl((v as Row)[k])) out.push({ field: `${field}.${k}`, url: (v as Row)[k] })
    }
  }
  for (const [key, value] of Object.entries(item)) {
    // Pictures of the post only: not the video, the audio, the owner's
    // profile picture or the post's own address.
    if (!/display|thumb|image|cover|resource/i.test(key)) continue
    if (/profile|video|audio/i.test(key)) continue
    add(key, value)
  }
  const seen = new Set<string>()
  return out.filter((c) => (seen.has(c.url) ? false : (seen.add(c.url), true)))
}

/** "820 gostos", "2.512 gostos", "21,1 mil gostos", "443 mil gostos": as the plans write them. */
function formatLikes(n: number): string {
  if (n === 1) return '1 gosto'
  if (n < 10_000) return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} gostos`
  if (n < 1_000_000) {
    const k = n / 1000
    const s = k >= 100 ? String(Math.round(k)) : String(Math.round(k * 10) / 10).replace('.', ',')
    return `${s} mil gostos`
  }
  const m = Math.round(n / 100_000) / 10
  return `${String(m).replace('.', ',')} ${m === 1 ? 'milhão' : 'milhões'} de gostos`
}

/** What the run cost, from Apify's own record of it: events charged × their price. */
function runCost(run: Row): number | null {
  const counts: Row = run?.chargedEventCounts ?? {}
  const events: Row = run?.pricingInfo?.pricingPerEvent?.actorChargeEvents ?? {}
  let total = 0
  let priced = false
  for (const [event, n] of Object.entries(counts)) {
    const e = events[event]
    const price =
      typeof e?.eventPriceUsd === 'number'
        ? e.eventPriceUsd
        : typeof e?.eventTieredPricingUsd?.FREE?.tieredEventPriceUsd === 'number'
          ? e.eventTieredPricingUsd.FREE.tieredEventPriceUsd
          : null
    if (price != null && typeof n === 'number') {
      total += price * n
      priced = true
    }
  }
  if (priced) return Math.round(total * 1e6) / 1e6
  return typeof run?.usageTotalUsd === 'number' ? run.usageTotalUsd : null
}

async function apify(token: string, path: string, init?: RequestInit): Promise<Row> {
  const res = await fetch(`${APIFY}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  })
  const text = await res.text()
  if (!res.ok) {
    let message = text.slice(0, 200)
    try {
      message = JSON.parse(text)?.error?.message ?? message
    } catch {
      // Not JSON.
    }
    throw new Error(`Apify ${res.status}: ${message}`)
  }
  return JSON.parse(text)
}

async function download(url: string, maxBytes: number): Promise<{ bytes: Uint8Array; type: string } | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
    if (!res.ok) return null
    const size = Number(res.headers.get('content-length') ?? 0)
    if (size > maxBytes) {
      await res.body?.cancel()
      return null
    }
    const bytes = new Uint8Array(await res.arrayBuffer())
    if (bytes.length > maxBytes) return null
    return { bytes, type: (res.headers.get('content-type') ?? '').split(';')[0] }
  } catch {
    return null
  }
}

/** Removes video files left behind by frames that were never taken. */
async function sweepTmp(db: SupabaseClient) {
  const { data } = await db.storage.from('streamline').list('tmp', { limit: 100 })
  const stale = (data ?? [])
    .filter((f) => f.created_at && Date.now() - new Date(f.created_at).getTime() > TMP_MAX_AGE_MS)
    .map((f) => `tmp/${f.name}`)
  if (stale.length) await db.storage.from('streamline').remove(stale)
}

type LookupFailed = (status: 'not_found' | 'failed' | 'no_token' | 'bad_link', message: string, extra?: Row) => Promise<{ video: Row }>

/**
 * Starts an actor, waits for it within the function's own time limit, and
 * reads its items and what the run cost.
 */
async function runActor(
  token: string,
  actor: string,
  input: Row,
  /** The actor's charge event for one item: what a run is priced at, at least. */
  itemEvent: string,
): Promise<{ ok: true; items: Row[]; costInfo: Row } | { ok: false; message: string; extra?: Row }> {
  let run: Row
  try {
    run = (await apify(token, `/acts/${actor}/runs?waitForFinish=60`, { method: 'POST', body: JSON.stringify(input) })).data
    const started = Date.now()
    while (!['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'].includes(run.status)) {
      if (Date.now() - started > APIFY_DEADLINE_MS) {
        await apify(token, `/actor-runs/${run.id}/abort`, { method: 'POST' }).catch(() => {})
        return { ok: false, message: 'Apify took too long.', extra: { runId: run.id } }
      }
      run = (await apify(token, `/actor-runs/${run.id}?waitForFinish=30`)).data
    }
  } catch (e) {
    return { ok: false, message: (e as Error).message }
  }
  const runInfo = { runId: run.id, actor }
  if (run.status !== 'SUCCEEDED') return { ok: false, message: `The Apify run ended ${run.status}.`, extra: runInfo }

  const items = await apify(token, `/datasets/${run.defaultDatasetId}/items?clean=true&format=json`).catch(() => []) as Row[]
  // The run's final record: what was charged is counted as the run ends.
  const final = (await apify(token, `/actor-runs/${run.id}`).catch(() => ({ data: run }))).data ?? run
  const recorded = runCost(final) ?? 0
  // Apify counts the item itself a moment after the run ends, so the record
  // can still show only the start fee; what the run is priced at is the floor.
  const prices: Row = final?.pricingInfo?.pricingPerEvent?.actorChargeEvents ?? {}
  const itemCount = Array.isArray(items) ? items.filter((i) => i && !i.error).length : 0
  const priced =
    (typeof prices['actor-start']?.eventPriceUsd === 'number' ? prices['actor-start'].eventPriceUsd : 0) +
    itemCount * (typeof prices[itemEvent]?.eventPriceUsd === 'number' ? prices[itemEvent].eventPriceUsd : 0)
  const cost = Math.round(Math.max(recorded, priced) * 1e6) / 1e6 || null
  return {
    ok: true,
    items: Array.isArray(items) ? items : [],
    costInfo: {
      ...runInfo,
      costUsd: cost,
      chargedEventCounts: final.chargedEventCounts ?? null,
      usageTotalUsd: final.usageTotalUsd ?? null,
    },
  }
}

/** The post scraper: images and carousels, which the reel scraper does not read. */
const POST_ACTOR = 'apify~instagram-scraper'

/**
 * The creative's lookup: the post's own picture (a carousel's first slide) at
 * its own size, never cut to a reel's shape, with the account and likes.
 * Tried on 2026-12-13: a post link gives one item, type "Image", "Sidecar"
 * (carousel, every slide in childPosts) or "Video"; displayUrl is the full
 * picture (1439x1047 for a 1439x1047 post). $0.0027 a post.
 */
async function lookupCreative(db: SupabaseClient, video: Row, code: string, token: string, failed: LookupFailed) {
  const at = new Date().toISOString()
  const ran = await runActor(
    token,
    POST_ACTOR,
    { directUrls: [`https://www.instagram.com/p/${code}/`], resultsType: 'posts', resultsLimit: 1, addParentData: false },
    'result',
  )
  if (!ran.ok) return failed('failed', ran.message, ran.extra)
  const { items, costInfo } = ran
  const item =
    items.find((i) => i && !i.error && (i.shortCode === code || String(i.url ?? '').includes(code))) ??
    items.find((i) => i && !i.error && i.ownerUsername)
  if (!item) {
    const said = items.map((i) => i?.error ?? i?.errorDescription).filter(Boolean)[0]
    return failed('not_found', said ? String(said) : 'No public post came back: the account may be private, or the post deleted.', costInfo)
  }

  const likesRaw = item.likesCount
  const hiddenFlag = Object.entries(item).some(([k, v]) => /likeAndViewCountsDisabled|likesHidden|hideLike/i.test(k) && v === true)
  const likesHidden = hiddenFlag || typeof likesRaw !== 'number' || likesRaw <= 0
  const metric = likesHidden ? 'gostos ocultos' : formatLikes(likesRaw)
  const username = String(item.ownerUsername ?? '').trim()
  const children: Row[] = Array.isArray(item.childPosts) ? item.childPosts : []
  const images: string[] = Array.isArray(item.images) ? item.images.filter((u: unknown) => typeof u === 'string') : []
  const slides = item.type === 'Sidecar' ? Math.max(children.length, images.length, 1) : 1
  const mediaType = item.type === 'Sidecar' ? 'carousel' : item.type === 'Video' ? 'video' : 'image'

  // The first picture that downloads, as it is: its shape is the creative's.
  const candidates = [item.displayUrl, children[0]?.displayUrl, images[0]].filter(
    (u): u is string => typeof u === 'string' && /^https?:\/\//.test(u),
  )
  let picture: { bytes: Uint8Array; type: string; w: number; h: number } | null = null
  for (const url of candidates) {
    const got = await download(url, 15 * 1024 * 1024)
    const size = got ? imageSize(got.bytes) : null
    if (got && size) {
      picture = { ...got, ...size }
      break
    }
  }

  const base = {
    status: 'ok',
    at,
    username,
    fullName: item.ownerFullName ?? null,
    likes: likesHidden ? null : likesRaw,
    likesHidden,
    isVideo: mediaType === 'video',
    mediaType,
    slides,
    mediaWidth: Number(item.dimensionsWidth) || null,
    mediaHeight: Number(item.dimensionsHeight) || null,
    ...costInfo,
  }
  const settled = video.status !== 'draft'
  const account = settled && video.account ? video.account : username
  const likesText = settled && video.metric ? video.metric : metric

  if (!picture) {
    return {
      video: await save(db, video.id, {
        account,
        metric: likesText,
        lookup: { ...base, status: 'no_cover', message: 'The post was found, but its picture could not be fetched.' },
        updated_at: at,
      }),
    }
  }
  const ext = picture.type.includes('png') ? 'png' : picture.type.includes('webp') ? 'webp' : 'jpg'
  const path = `frames/${video.plan_id}/${video.position}-${Date.now()}.${ext}`
  const { error } = await db.storage.from('streamline').upload(path, picture.bytes, { contentType: picture.type || 'image/jpeg' })
  if (error) return failed('failed', `Could not store the picture: ${error.message}`, costInfo)
  const saved = await save(db, video.id, {
    screenshot_path: path,
    cover_source: 'cover',
    account,
    metric: likesText,
    lookup: { ...base, coverWidth: picture.w, coverHeight: picture.h },
    updated_at: at,
  })
  const old = video.screenshot_path as string | null
  if (old && old !== path) await db.storage.from('streamline').remove([old])
  return { video: saved }
}

async function lookup(db: SupabaseClient, videoId: string) {
  const video = await must<Row>(db.from('streamline_plan_videos').select('*').eq('id', videoId).single(), 'the video')
  const at = new Date().toISOString()

  /** A lookup that did not work: said on the video, and the screenshot upload stays. */
  const failed: LookupFailed = async (status, message, extra = {}) => ({
    video: await save(db, videoId, { lookup: { status, message, at, ...extra }, updated_at: at }),
  })

  const code = instagramCode(video.link ?? '')
  if (!code) return failed('bad_link', 'The link is not an Instagram post or reel.')
  const token = Deno.env.get('APIFY_TOKEN')
  if (!token) return failed('no_token', 'APIFY_TOKEN is not set on this project.')

  await sweepTmp(db).catch(() => {})
  if (video.kind === 'creative') return lookupCreative(db, video, code, token, failed)
  const url = `https://www.instagram.com/reel/${code}/`

  // Only the reel itself. The actor's add-ons (its own video download at
  // $0.02 per MB, transcripts, share counts) are off unless asked for, and
  // are not asked for. The first real run was $0.0036: $0.0026 for the
  // reel and $0.001 to start the run.
  const ran = await runActor(token, ACTOR, { username: [url], resultsLimit: 1 }, 'reel')
  if (!ran.ok) return failed('failed', ran.message, ran.extra)
  const { items, costInfo } = ran

  const item = items.find(
    (i) => i && !i.error && (i.shortCode === code || String(i.url ?? '').includes(code)),
  ) ?? items.find((i) => i && !i.error && i.ownerUsername)
  if (!item) {
    const said = items.map((i) => i?.error ?? i?.errorDescription).filter(Boolean)[0]
    return failed('not_found', said ? String(said) : 'No public reel came back: the account may be private, or the post deleted.', costInfo)
  }

  // Likes: hidden by the owner comes back as -1, 0 or nothing.
  const likesRaw = item.likesCount
  const hiddenFlag = Object.entries(item).some(([k, v]) => /likeAndViewCountsDisabled|likesHidden|hideLike/i.test(k) && v === true)
  const likesHidden = hiddenFlag || typeof likesRaw !== 'number' || likesRaw <= 0
  const metric = likesHidden ? 'gostos ocultos' : formatLikes(likesRaw)
  const username = String(item.ownerUsername ?? '').trim()
  const isVideo = item.type ? item.type === 'Video' : item.productType ? item.productType === 'clips' : null

  // The cover: every image field measured, the one matching the reel's own
  // shape kept. Reels are 9:16; the media's own size says if this one is not.
  // On the first real run (2026-12-10) displayUrl was the full 9:16 cover
  // (720x1280 for a 1080x1920 reel); thumbnailUrl did not exist and images
  // was empty. All of them are still measured, in case that changes.
  const mediaW = Number(item.originalWidth) || Number(item.dimensionsWidth) || 0
  const mediaH = Number(item.originalHeight) || Number(item.dimensionsHeight) || 0
  const target = mediaW && mediaH ? mediaH / mediaW : 16 / 9
  const measured: Row[] = []
  let best: { field: string; bytes: Uint8Array; type: string; w: number; h: number } | null = null
  for (const c of imageCandidates(item)) {
    const got = await download(c.url, 15 * 1024 * 1024)
    const size = got ? imageSize(got.bytes) : null
    measured.push({ field: c.field, w: size?.w ?? null, h: size?.h ?? null, type: got?.type ?? null })
    if (!got || !size) continue
    const matches = Math.abs(size.h / size.w - target) / target < 0.03
    if (matches && (!best || size.w * size.h > best.w * best.h)) best = { field: c.field, ...got, ...size }
  }

  const base = {
    status: 'ok',
    at,
    username,
    fullName: item.ownerFullName ?? null,
    likes: likesHidden ? null : likesRaw,
    likesHidden,
    isVideo,
    mediaWidth: mediaW || null,
    mediaHeight: mediaH || null,
    candidates: measured,
    ...costInfo,
  }

  // The previous picture goes once the new one is in.
  const old = video.screenshot_path as string | null
  // A lookup only adds the picture and fills in the source. It never changes
  // a video's approval, and once a video is approved its account and likes
  // stay as they were approved (the PDF's, for a plan already sent).
  const settled = video.status !== 'draft'
  const account = settled && video.account ? video.account : username
  const likesText = settled && video.metric ? video.metric : metric

  if (best) {
    const ext = best.type.includes('png') ? 'png' : best.type.includes('webp') ? 'webp' : 'jpg'
    const path = `frames/${video.plan_id}/${video.position}-${Date.now()}.${ext}`
    const { error } = await db.storage
      .from('streamline')
      .upload(path, best.bytes, { contentType: best.type || 'image/jpeg' })
    if (error) return failed('failed', `Could not store the cover: ${error.message}`, costInfo)
    const saved = await save(db, videoId, {
      screenshot_path: path,
      cover_source: 'cover',
      account,
      metric: likesText,
      lookup: { ...base, coverField: best.field, coverWidth: best.w, coverHeight: best.h },
      updated_at: at,
    })
    if (old && old !== path) await db.storage.from('streamline').remove([old])
    return { video: saved }
  }

  // No 9:16 cover: the video goes into storage just long enough for the
  // browser to take its first frame, then it is deleted.
  const videoUrl = typeof item.videoUrl === 'string' ? item.videoUrl : null
  const clip = videoUrl ? await download(videoUrl, 45 * 1024 * 1024) : null
  if (!clip) {
    return {
      video: await save(db, videoId, {
        account,
        metric: likesText,
        lookup: { ...base, status: 'no_cover', message: 'No 9:16 cover came back, and the video could not be fetched.' },
        updated_at: at,
      }),
    }
  }
  const tmpPath = `tmp/${videoId}-${Date.now()}.mp4`
  const { error: tmpErr } = await db.storage.from('streamline').upload(tmpPath, clip.bytes, { contentType: 'video/mp4' })
  if (tmpErr) return failed('failed', `Could not hold the video for a frame: ${tmpErr.message}`, costInfo)
  const { data: signed } = await db.storage.from('streamline').createSignedUrl(tmpPath, 10 * 60)
  const saved = await save(db, videoId, {
    account,
    metric: likesText,
    lookup: { ...base, status: 'ok', needsFrame: true },
    updated_at: at,
  })
  return { video: saved, frame: { path: tmpPath, url: signed?.signedUrl ?? null } }
}

// ---------------------------------------------------------------------------
// Drive folder: one link for the batch, a link for every video
// ---------------------------------------------------------------------------

/** The folder's id from any of the shapes Drive shares it in. */
function driveFolderId(link: string): string | null {
  const m =
    link.match(/\/folders\/([A-Za-z0-9_-]{10,})/) ??
    link.match(/[?&]id=([A-Za-z0-9_-]{10,})/) ??
    link.trim().match(/^([A-Za-z0-9_-]{25,})$/)
  return m ? m[1] : null
}

/** Lower case, no accents, no file extension, words only. */
function plainWords(s: string): string[] {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,4}$/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
}

/** The video number a file name starts with: "1 - Onde.mp4", "01_onde", "Vídeo 3", "V4". */
function leadingNumber(name: string): number | null {
  const words = plainWords(name)
  if (!words.length) return null
  let i = 0
  if (/^(v|vid|video|clip|reel)$/.test(words[0]) && words[1] && /^\d{1,2}$/.test(words[1])) i = 1
  else if (/^v\d{1,2}$/.test(words[0])) return Number(words[0].slice(1))
  const m = words[i].match(/^0*(\d{1,2})$/)
  return m ? Number(m[1]) : null
}

/** How alike a file name is to a title: shared words over all words (0 to 1). */
function likeness(name: string, title: string): number {
  const skip = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'e', 'em', 'no', 'na', 'um', 'uma', 'final', 'edit', 'editado', 'v', 'video', 'mp4', 'mov'])
  const a = new Set(plainWords(name).filter((w) => !skip.has(w) && !/^\d+$/.test(w)))
  const b = new Set(plainWords(title).filter((w) => !skip.has(w) && !/^\d+$/.test(w)))
  if (!a.size || !b.size) return 0
  let shared = 0
  for (const w of a) if (b.has(w)) shared++
  return (2 * shared) / (a.size + b.size)
}

interface DriveFile {
  id: string
  name: string
  link: string
  /** ISO time the file last changed: of two files for one video, the newer wins. */
  modified?: string
}

/**
 * Which file goes to which video: a file named with a video's number first,
 * then, for what is left, the file closest to the title (at least half its
 * words in common). One file per video, one video per file.
 */
function matchFiles(files: DriveFile[], videos: { position: number; title: string }[]): Map<number, DriveFile> {
  const out = new Map<number, DriveFile>()
  const used = new Set<string>()
  const positions = new Set(videos.map((v) => v.position))
  // Newest first: a re-edit uploaded beside the rejected cut is the one taken.
  const newestFirst = [...files].sort((x, y) => (y.modified ?? '').localeCompare(x.modified ?? '') || x.name.localeCompare(y.name))
  for (const f of newestFirst) {
    const n = leadingNumber(f.name)
    if (n != null && positions.has(n) && !out.has(n)) {
      out.set(n, f)
      used.add(f.id)
    }
  }
  const pairs: { position: number; file: DriveFile; score: number }[] = []
  for (const v of videos) {
    if (out.has(v.position) || /^v[ií]deo \d+$/i.test(v.title.trim())) continue
    for (const f of newestFirst) {
      if (used.has(f.id)) continue
      const score = likeness(f.name, v.title)
      if (score >= 0.5) pairs.push({ position: v.position, file: f, score })
    }
  }
  // Best match first; equal scores keep the newer file (stable sort over newestFirst).
  pairs.sort((x, y) => y.score - x.score)
  for (const p of pairs) {
    if (out.has(p.position) || used.has(p.file.id)) continue
    out.set(p.position, p.file)
    used.add(p.file.id)
  }
  return out
}

async function driveFolder(db: SupabaseClient, batchId: string) {
  const batch = await must<Row>(db.from('streamline_batches').select('*').eq('id', batchId).single(), 'the batch')
  const at = new Date().toISOString()
  const done = async (sync: Row) => {
    const { data, error } = await db.from('streamline_batches').update({ drive_sync: sync, updated_at: at }).eq('id', batchId).select('*').single()
    if (error || !data) throw new Error(`Could not save the folder: ${error?.message ?? 'no row'}`)
    const { data: videos } = await db.from('streamline_videos').select('*').eq('batch_id', batchId).order('position')
    return { batch: data, videos: videos ?? [] }
  }

  const folderId = driveFolderId(batch.drive_url ?? '')
  if (!folderId) return done({ status: 'bad_link', at })
  const key = Deno.env.get('GOOGLE_API_KEY')
  if (!key) return done({ status: 'no_key', at })

  // Every file in the folder, a page at a time. Only works for folders shared
  // as "Anyone with the link"; Google answers 404 for any other.
  const files: (DriveFile & { mimeType: string })[] = []
  let pageToken = ''
  do {
    const params = new URLSearchParams({
      q: `'${folderId}' in parents and trashed = false`,
      fields: 'nextPageToken, files(id, name, mimeType, webViewLink, modifiedTime)',
      pageSize: '200',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
      key,
    })
    if (pageToken) params.set('pageToken', pageToken)
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      const reason = body?.error?.errors?.[0]?.reason ?? body?.error?.status ?? ''
      const status = res.status === 404 || reason === 'notFound' ? 'not_shared' : 'failed'
      return done({ status, at, message: String(body?.error?.message ?? res.statusText).slice(0, 200) })
    }
    const page = await res.json()
    for (const f of page.files ?? []) {
      files.push({
        id: f.id,
        name: f.name,
        mimeType: f.mimeType ?? '',
        link: f.webViewLink ?? `https://drive.google.com/file/d/${f.id}/view`,
        modified: f.modifiedTime ?? '',
      })
    }
    pageToken = page.nextPageToken ?? ''
  } while (pageToken && files.length < 1000)

  // The videos; anything else in the folder (a cover, a note) only if there are no videos.
  const isVideo = (f: { mimeType: string; name: string }) =>
    f.mimeType.startsWith('video/') || /\.(mp4|mov|m4v|avi|mkv|webm)$/i.test(f.name)
  const pool = files.some(isVideo) ? files.filter(isVideo) : files.filter((f) => f.mimeType !== 'application/vnd.google-apps.folder')

  const { data: videoRows } = await db.from('streamline_videos').select('*').eq('batch_id', batchId).order('position')
  const videos = (videoRows ?? []) as Row[]
  const matched = matchFiles(pool, videos.map((v) => ({ position: v.position, title: v.title ?? '' })))

  // A link typed in by hand stays; one this folder put there before is updated.
  const previous = new Set<string>(((batch.drive_sync?.files ?? []) as Row[]).map((f) => f.link))
  for (const v of videos) {
    const file = matched.get(v.position)
    if (!file || v.url === file.link) continue
    if (v.url && !previous.has(v.url)) continue
    // A new link is a new version: a rejected video is waiting for one, so the
    // rejection is lifted and the video goes back to waiting for approval.
    const { error } = await db
      .from('streamline_videos')
      .update({ url: file.link, rejected_at: null, rejected_by: null })
      .eq('id', v.id)
    if (error) throw new Error(`Could not save video ${v.position}'s link: ${error.message}`)
  }

  return done({
    status: pool.length ? 'ok' : 'empty',
    at,
    files: pool.map((f) => ({ id: f.id, name: f.name, link: f.link })),
    matched: Object.fromEntries([...matched].map(([n, f]) => [n, f.id])),
  })
}

// ---------------------------------------------------------------------------
// Rewrite
// ---------------------------------------------------------------------------

async function rewriteAndSave(db: SupabaseClient, ai: OpenAI, videoId: string, extra: Row) {
  const { video, client, siblings } = await context(db, videoId)
  const creative = video.kind === 'creative'
  const rewriteSystem = isPet(client) ? forPet(REWRITE_SYSTEM) : REWRITE_SYSTEM
  const original = isOriginal(client, video)
  const out = await ask(
    ai,
    creative ? rewriteSystem + REWRITE_CREATIVE : rewriteSystem,
    [
      {
        type: 'text',
        text: `${clientBlock(client)}

${creative ? "This is the plan's creative: an image or carousel post, not a video." : `This is video ${video.position} of the plan.`}
Purpose: ${video.purpose ?? ''}
Subject: ${video.subject ?? ''}
${original ? "No reference: the agency's own idea." : `Reference account: ${extra.account ?? video.account ?? ''}`}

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
  // The videos only: the creative has its own page.
  const ready = videos.filter((v) => v.kind !== 'creative' && v.status === 'approved' && v.title)
  if (!ready.length) throw new Error('No approved videos to summarise yet.')

  // A pet business's first page: its own words, and its own kind of needs.
  const needsLine = SUMMARY_SYSTEM.slice(SUMMARY_SYSTEM.indexOf('- needs:'))
  const summarySystem = isPet(client) ? forPet(SUMMARY_SYSTEM).replace(needsLine, PET_NEEDS) : SUMMARY_SYSTEM
  const out = await ask(
    ai,
    summarySystem,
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
