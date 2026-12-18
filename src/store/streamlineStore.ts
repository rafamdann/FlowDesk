import { create } from 'zustand'
import { supabase } from '../lib/supabaseClient'
import { useAuthStore } from './authStore'

// The streamline process: per client, two batches a month, each a flow of
// steps. See supabase/migrations/20261210030000_streamline_process.sql.

export type PlanTheme = 'okulya' | 'bessangana' | 'espaco-luanda' | 'sra-tasca' | 'oluango' | 'dermevet' | 'cfmoto' | 'primepet'

export interface StreamlineClient {
  id: string
  name: string
  position: number
  /** Which client's PDF design the content plan uses. */
  theme: PlanTheme | null
  /** One rule per line; the AI refuses a video that breaks one. */
  rules: string
  /** One fact per line; the only facts about the client the AI may use. */
  facts: string
  defaultTime: string | null
  defaultLocation: string | null
  defaultVideographer: string | null
  /** The client's brand in Innoweb Social; null until linked in the Social tab. */
  socialBrandId: string | null
  /** On the Social tab (some clients are on the Streamline process only). */
  social: boolean
  /** The accounts its videos go to; null: every connected account that takes video. */
  socialAccountIds: string[] | null
}

export interface NeedItem {
  text: string
  videos: number[]
}
export interface PlanNeeds {
  pessoas: NeedItem[]
  produtos: NeedItem[]
  espaco: NeedItem[]
}

/** A batch's content plan. See 20261210040000_streamline_content_plans.sql. */
/** One of a plan's four LinkedIn posts: its title, and what its image shows and what it is about. */
export interface LinkedInPost {
  title: string
  description: string
}

export interface StreamlinePlan {
  id: string
  batchId: string
  recordingTime: string | null
  location: string | null
  videographer: string | null
  note: string
  summary: string
  needs: PlanNeeds | null
  pdfPath: string | null
  pdfBuiltAt: string | null
  imported: boolean
  /** The PDF's design where it is not the client's own (DermeVet's plans in Prime Pet's); null is the client's. */
  design: PlanTheme | null
  /** The four LinkedIn posts, typed in the builder; empty ones are left off the PDF. */
  linkedin: LinkedInPost[]
}

export interface Finding {
  rule?: string
  kind?: string
  reason?: string
  message?: string
}

/** Where a video's picture came from. */
export type CoverSource = 'cover' | 'frame' | 'screenshot'

/** The last lookup of a reel through Apify, as the content-plan function saved it. */
export interface ReelLookup {
  status: 'ok' | 'no_cover' | 'not_found' | 'failed' | 'no_token' | 'bad_link'
  message?: string
  at?: string
  username?: string
  fullName?: string | null
  likes?: number | null
  likesHidden?: boolean
  isVideo?: boolean | null
  needsFrame?: boolean
  runId?: string
  costUsd?: number | null
  candidates?: { field: string; w: number | null; h: number | null }[]
  coverField?: string
  coverWidth?: number
  coverHeight?: number
  /** The creative's post: a still image, a carousel or a video. */
  mediaType?: 'image' | 'carousel' | 'video'
  /** How many pictures a carousel has (1 for anything else). */
  slides?: number
}

/** A plan's 8 videos, and the one creative (an image or carousel) after them. */
export type PlanItemKind = 'video' | 'creative'

export interface StreamlinePlanVideo {
  id: string
  planId: string
  position: number
  kind: PlanItemKind
  link: string
  screenshotPath: string | null
  coverSource: CoverSource | null
  lookup: ReelLookup | null
  description: string
  analysis: string
  purpose: string | null
  subject: string | null
  status: 'draft' | 'refused' | 'approved'
  verdict: { refusals?: Finding[]; warnings?: Finding[]; reviewedAt?: string } | null
  approvedBy: string | null
  approvedAt: string | null
  account: string
  metric: string
  title: string
  idea: string
  why: string
  needs: string
  rewrittenAt: string | null
}

/** The fields a person types in; changing one means the video is reviewed again. */
export const RAW_FIELDS = ['link', 'screenshotPath', 'description', 'analysis', 'purpose', 'subject'] as const

/** Videos in every content plan. */
export const PLAN_SIZE = 8
/** The creative's number: straight after the videos. */
export const CREATIVE_POSITION = PLAN_SIZE + 1

export interface StreamlineBatch {
  id: string
  clientId: string
  /** First day of the month, yyyy-MM-01. */
  month: string
  half: 1 | 2
  recordingDate: string | null
  recordingApprovedAt: string | null
  recordingApprovedBy: string | null
  /** Earlier recording dates, oldest first: each replaced by the next. */
  recordingHistory: RecordingHistoryEntry[]
  contentPlanUrl: string | null
  editPlanUrl: string | null
  /** The Google Drive folder with the batch's finished videos. */
  driveUrl: string | null
  driveSync: DriveSync | null
}

/** The last listing of the batch's Drive folder, as the content-plan function saved it. */
export interface DriveSync {
  status: 'ok' | 'empty' | 'bad_link' | 'no_key' | 'not_shared' | 'failed'
  at: string
  message?: string
  files?: { id: string; name: string; link: string }[]
  /** Video number → file id. */
  matched?: Record<string, string>
}

export interface StreamlineVideo {
  id: string
  batchId: string
  position: number
  title: string
  /** The link to the video itself, to watch before approving. */
  url: string | null
  /** Rejected: waiting for a new version, which arrives as a new link. */
  rejectedAt: string | null
  rejectedBy: string | null
  internalApprovedAt: string | null
  internalApprovedBy: string | null
  externalApprovedAt: string | null
  externalApprovedBy: string | null
  /** Its post in Innoweb Social, made when the client approves it. */
  socialPostId: string | null
  socialStatus: SocialStatus | null
  socialScheduledAt: string | null
  /** The published post's link. */
  socialUrl: string | null
  /** Why it failed, in Innoweb Social's words. */
  socialError: string | null
}

export type SocialStatus = 'draft' | 'scheduled' | 'published' | 'partial' | 'failed' | 'cancelled'

/** An Innoweb Social brand and its accounts, to link a client to. */
export interface SocialBrand {
  id: string
  name: string
  accounts: { id: string; platform: string; name: string; handle: string | null; status: string; video: boolean }[]
}

/** Innoweb Social's editor (or calendar) open in FlowDesk's pop-up. */
export interface SocialEditor {
  videoId: string | null
  /** The one-time link; null while the draft is being made. */
  url: string | null
  /** What went wrong making it, said in the pop-up. */
  error: string | null
}

export interface RecordingHistoryEntry {
  date: string
  approvedAt: string | null
  replacedAt: string
}

export interface StreamlineFeedback {
  id: string
  videoId: string
  authorId: string | null
  body: string
  createdAt: string
  /** Dealt with: kept in the thread, faded, and no longer counted. */
  resolvedAt: string | null
  resolvedBy: string | null
}

export type BatchPatch = Partial<
  Pick<
    StreamlineBatch,
    'recordingDate' | 'recordingApprovedAt' | 'recordingApprovedBy' | 'recordingHistory' | 'contentPlanUrl' | 'editPlanUrl' | 'driveUrl'
  >
>

/* eslint-disable @typescript-eslint/no-explicit-any */
const toClient = (r: any): StreamlineClient => ({
  id: r.id,
  name: r.name,
  position: r.position,
  theme: r.theme ?? null,
  rules: r.rules ?? '',
  facts: r.facts ?? '',
  defaultTime: r.default_time ?? null,
  defaultLocation: r.default_location ?? null,
  defaultVideographer: r.default_videographer ?? null,
  socialBrandId: r.social_brand_id ?? null,
  social: r.social ?? true,
  socialAccountIds: r.social_account_ids ?? null,
})
const toPlan = (r: any): StreamlinePlan => ({
  id: r.id,
  batchId: r.batch_id,
  recordingTime: r.recording_time,
  location: r.location,
  videographer: r.videographer,
  note: r.note ?? '',
  summary: r.summary ?? '',
  needs: r.needs ?? null,
  pdfPath: r.pdf_path,
  pdfBuiltAt: r.pdf_built_at,
  imported: !!r.imported,
  design: r.design ?? null,
  linkedin: Array.isArray(r.linkedin) ? r.linkedin : [],
})
const toPlanVideo = (r: any): StreamlinePlanVideo => ({
  id: r.id,
  planId: r.plan_id,
  position: r.position,
  kind: r.kind === 'creative' ? 'creative' : 'video',
  link: r.link ?? '',
  screenshotPath: r.screenshot_path,
  coverSource: r.cover_source ?? null,
  lookup: r.lookup ?? null,
  description: r.description ?? '',
  analysis: r.analysis ?? '',
  purpose: r.purpose,
  subject: r.subject,
  status: r.status,
  verdict: r.verdict,
  approvedBy: r.approved_by,
  approvedAt: r.approved_at,
  account: r.account ?? '',
  metric: r.metric ?? '',
  title: r.title ?? '',
  idea: r.idea ?? '',
  why: r.why ?? '',
  needs: r.needs ?? '',
  rewrittenAt: r.rewritten_at,
})
const toBatch = (r: any): StreamlineBatch => ({
  id: r.id,
  clientId: r.client_id,
  month: r.month,
  half: r.half,
  recordingDate: r.recording_date,
  recordingApprovedAt: r.recording_approved_at,
  recordingApprovedBy: r.recording_approved_by,
  recordingHistory: Array.isArray(r.recording_history) ? r.recording_history : [],
  contentPlanUrl: r.content_plan_url,
  editPlanUrl: r.edit_plan_url,
  driveUrl: r.drive_url,
  driveSync: r.drive_sync ?? null,
})
const toVideo = (r: any): StreamlineVideo => ({
  id: r.id,
  batchId: r.batch_id,
  position: r.position,
  title: r.title,
  url: r.url ?? null,
  rejectedAt: r.rejected_at ?? null,
  rejectedBy: r.rejected_by ?? null,
  internalApprovedAt: r.internal_approved_at,
  internalApprovedBy: r.internal_approved_by,
  externalApprovedAt: r.external_approved_at,
  externalApprovedBy: r.external_approved_by,
  socialPostId: r.social_post_id ?? null,
  socialStatus: r.social_status ?? null,
  socialScheduledAt: r.social_scheduled_at ?? null,
  socialUrl: r.social_url ?? null,
  socialError: r.social_error ?? null,
})
const toFeedback = (r: any): StreamlineFeedback => ({
  id: r.id,
  videoId: r.video_id,
  authorId: r.author_id,
  body: r.body,
  createdAt: r.created_at,
  resolvedAt: r.resolved_at ?? null,
  resolvedBy: r.resolved_by ?? null,
})
/* eslint-enable @typescript-eslint/no-explicit-any */

const batchColumns: Record<keyof BatchPatch, string> = {
  recordingDate: 'recording_date',
  recordingApprovedAt: 'recording_approved_at',
  recordingApprovedBy: 'recording_approved_by',
  recordingHistory: 'recording_history',
  contentPlanUrl: 'content_plan_url',
  editPlanUrl: 'edit_plan_url',
  driveUrl: 'drive_url',
}

const me = () => useAuthStore.getState().currentUser?.id ?? null

/**
 * Reel lookups, one after another. Apify's plan allows 5 runs at a time, and
 * opening a plan once started one per video at once; the rest failed.
 */
let lookupQueue: Promise<unknown> = Promise.resolve()

export type ClientPatch = Partial<
  Pick<StreamlineClient, 'rules' | 'facts' | 'defaultTime' | 'defaultLocation' | 'defaultVideographer' | 'theme'>
>
const clientColumns: Record<keyof ClientPatch, string> = {
  rules: 'rules',
  facts: 'facts',
  defaultTime: 'default_time',
  defaultLocation: 'default_location',
  defaultVideographer: 'default_videographer',
  theme: 'theme',
}

export type PlanPatch = Partial<Pick<StreamlinePlan, 'recordingTime' | 'location' | 'videographer' | 'note' | 'summary' | 'needs' | 'design' | 'linkedin'>>
const planColumns: Record<keyof PlanPatch, string> = {
  recordingTime: 'recording_time',
  location: 'location',
  videographer: 'videographer',
  note: 'note',
  summary: 'summary',
  needs: 'needs',
  design: 'design',
  linkedin: 'linkedin',
}

export type PlanVideoPatch = Partial<
  Pick<
    StreamlinePlanVideo,
    'link' | 'screenshotPath' | 'coverSource' | 'description' | 'analysis' | 'purpose' | 'subject' | 'account' | 'metric' | 'title' | 'idea' | 'why' | 'needs'
  >
>
const planVideoColumns: Record<keyof PlanVideoPatch, string> = {
  link: 'link',
  screenshotPath: 'screenshot_path',
  coverSource: 'cover_source',
  description: 'description',
  analysis: 'analysis',
  purpose: 'purpose',
  subject: 'subject',
  account: 'account',
  metric: 'metric',
  title: 'title',
  idea: 'idea',
  why: 'why',
  needs: 'needs',
}

/** The real reason an edge function failed; supabase-js only says "non-2xx". */
async function functionError(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response }).context
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = await ctx.clone().json()
      if (body?.error) return String(body.error)
    } catch {
      // Not JSON; fall through.
    }
    if (ctx.status === 404) return 'The content-plan function is not deployed yet.'
  }
  return (error as Error)?.message ?? 'The AI call failed.'
}

/**
 * The first frame of a video, as a JPEG. Used only when the lookup found no
 * 9:16 cover: a reel's custom cover can differ from its first frame.
 */
async function firstFrame(url: string): Promise<Blob> {
  const video = document.createElement('video')
  video.crossOrigin = 'anonymous'
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = url
  const wait = (event: 'loadeddata' | 'seeked') =>
    new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('The video took too long to load.')), 45_000)
      video.addEventListener(event, () => { window.clearTimeout(timer); resolve() }, { once: true })
      video.addEventListener('error', () => { window.clearTimeout(timer); reject(new Error('The video could not be opened.')) }, { once: true })
    })
  await wait('loadeddata')
  video.currentTime = 0.05
  await wait('seeked')
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height)
  video.removeAttribute('src')
  video.load()
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not take the frame.'))), 'image/jpeg', 0.9),
  )
}

/** A picture, as a JPEG no taller than 1400px, so react-pdf can draw it. */
async function toJpeg(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('That file is not a picture this browser can open.'))
      el.src = url
    })
    const scale = Math.min(1, 1400 / img.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not convert the picture.'))), 'image/jpeg', 0.88),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}

interface StreamlineState {
  clients: StreamlineClient[]
  batches: StreamlineBatch[]
  videos: StreamlineVideo[]
  feedback: StreamlineFeedback[]
  plans: StreamlinePlan[]
  planVideos: StreamlinePlanVideo[]
  /** Signed addresses of frames, by storage path. */
  frameUrls: Record<string, string>
  /** What the AI is doing per video or plan id: 'review' | 'approve' | 'rewrite' | 'summary'. */
  busy: Record<string, string>
  loaded: boolean
  /** The last thing that failed to save or load, said on the page, not swallowed. */
  error: string | null
  clearError: () => void
  load: () => Promise<void>
  renameClient: (id: string, name: string) => Promise<void>
  /** Saves part of a batch, making the batch first if this is its first entry. */
  updateBatch: (clientId: string, month: string, half: 1 | 2, patch: BatchPatch) => Promise<void>
  setVideoUrl: (id: string, url: string | null) => Promise<void>
  /** Rejects a video (both approvals cleared, the note added to its editing notes), or lifts it. */
  setRejected: (id: string, rejected: boolean, note?: string) => Promise<void>
  /** Lists the batch's Drive folder and gives each video the link of its file. */
  syncDrive: (batchId: string) => Promise<void>
  /** Reads a batch's list again: the database fills it from the content plan. */
  reloadVideos: (batchId: string) => Promise<void>
  setApproval: (videoId: string, kind: 'internal' | 'external', approved: boolean) => Promise<void>
  addFeedback: (videoId: string, body: string) => Promise<void>
  /** Marks an editing note resolved, or opens it again. */
  setNoteResolved: (id: string, resolved: boolean) => Promise<void>
  updateClient: (id: string, patch: ClientPatch) => Promise<void>
  /** The batch's plan with its 8 video rows, made on first open. */
  openPlan: (clientId: string, month: string, half: 1 | 2) => Promise<string | null>
  updatePlan: (planId: string, patch: PlanPatch) => Promise<void>
  updatePlanVideo: (id: string, patch: PlanVideoPatch) => Promise<void>
  /** Uploads a picture for the video: a screenshot by hand, or a frame taken from its video. */
  uploadFrame: (videoId: string, file: Blob, source?: CoverSource) => Promise<void>
  /** Fetches the reel's cover, account and likes from its link, through the content-plan function. */
  lookupReel: (videoId: string) => Promise<void>
  frameUrl: (path: string) => Promise<string | null>
  /** Runs the content-plan function; it saves the result itself. */
  runAi: (action: 'review' | 'approve' | 'rewrite' | 'summary', id: string, lang?: string) => Promise<boolean>
  /** Saves the built PDF to the batch and makes its videos the batch's list. */
  savePdf: (planId: string, pdf: Blob, fileName: string) => Promise<boolean>
  pdfUrl: (path: string, download?: string) => Promise<string | null>

  // ─── Innoweb Social ───
  /** The pop-up with Innoweb Social's editor, when open. */
  socialEditor: SocialEditor | null
  /** Makes (or updates) the video's draft from its content plan, then opens the editor on it. */
  prepareSocialPost: (videoId: string) => Promise<void>
  /** Opens the editor on the video's existing post. */
  openSocialEditor: (videoId: string) => Promise<void>
  closeSocialEditor: () => void
  /** Takes a post not yet published off Innoweb Social's calendar. */
  cancelSocialPost: (videoId: string) => Promise<void>
  /** Reads the post's state from Innoweb Social again. */
  refreshSocialPost: (videoId: string) => Promise<void>
  /** Reads a video's post again, when it is one of ours (the calendar saved it). */
  refreshVideoByPost: (videoId: string) => Promise<void>
  /** Marks the video Scheduled at once, as the editor says (the webhook confirms it). */
  markScheduled: (videoId: string, scheduledAt: string | null) => void
  socialBrands: () => Promise<SocialBrand[] | null>
  linkSocialBrand: (clientId: string, brandId: string | null, accountIds: string[] | null) => Promise<boolean>
  /** The one-time link to the client's calendar in Innoweb Social. */
  socialCalendarUrl: (clientId: string) => Promise<string | null>
  /** Live updates of the videos (Innoweb Social's webhooks land there); returns the unsubscribe. */
  watchVideos: () => () => void
}

export const useStreamlineStore = create<StreamlineState>()((set, get) => {
  const fail = (what: string, message: string) => {
    console.warn(`[streamline] ${what}:`, message)
    set({ error: message })
  }

  /** The batch's id, making the row when there is none yet. */
  const ensureBatch = async (clientId: string, month: string, half: 1 | 2): Promise<string | null> => {
    const existing = get().batches.find((b) => b.clientId === clientId && b.month === month && b.half === half)
    if (existing) return existing.id
    const { data, error } = await supabase
      .from('streamline_batches')
      .upsert({ client_id: clientId, month, half }, { onConflict: 'client_id,month,half' })
      .select('*')
      .single()
    if (error || !data) {
      fail('could not start the batch', error?.message ?? 'no row')
      return null
    }
    const batch = toBatch(data)
    set((s) => ({ batches: [...s.batches.filter((b) => b.id !== batch.id), batch] }))
    return batch.id
  }

  /** Calls the social-post function; null (and the reason shown) when it fails. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const social = async (action: string, args: Record<string, unknown>, what: string): Promise<Record<string, any> | null> => {
    const { data, error } = await supabase.functions.invoke('social-post', { body: { action, ...args } })
    if (error) {
      const message = (await functionError(error)).replace('The content-plan function', 'The social-post function')
      fail(what, message)
      return null
    }
    return data
  }
  const putVideo = (row: unknown) => {
    if (!row) return
    const v = toVideo(row)
    set((s) => ({ videos: s.videos.map((x) => (x.id === v.id ? v : x)) }))
  }
  const setBusy = (id: string, what: string | null) =>
    set((s) => {
      const busy = { ...s.busy }
      if (what) busy[id] = what
      else delete busy[id]
      return { busy }
    })

  return {
    clients: [],
    batches: [],
    videos: [],
    feedback: [],
    plans: [],
    planVideos: [],
    frameUrls: {},
    busy: {},
    loaded: false,
    error: null,
    socialEditor: null,
    clearError: () => set({ error: null }),

    load: async () => {
      const [c, b, v, f, p, pv] = await Promise.all([
        supabase.from('streamline_clients').select('*').order('position').order('created_at'),
        supabase.from('streamline_batches').select('*'),
        supabase.from('streamline_videos').select('*').order('position'),
        supabase.from('streamline_feedback').select('*').order('created_at'),
        supabase.from('streamline_plans').select('*'),
        supabase.from('streamline_plan_videos').select('*').order('position'),
      ])
      const err = c.error ?? b.error ?? v.error ?? f.error
      if (err) {
        fail('could not load', err.message)
        set({ loaded: true })
        return
      }
      // The plans' tables come from a later migration: until it is run, the
      // rest of the process still works, and the builder says what to run.
      const planErr = p.error ?? pv.error
      if (planErr) fail('could not load the content plans', planErr.message)
      set({
        clients: (c.data ?? []).map(toClient),
        batches: (b.data ?? []).map(toBatch),
        videos: (v.data ?? []).map(toVideo),
        feedback: (f.data ?? []).map(toFeedback),
        plans: (p.data ?? []).map(toPlan),
        planVideos: (pv.data ?? []).map(toPlanVideo),
        loaded: true,
      })
    },

    renameClient: async (id, name) => {
      name = name.trim()
      const prev = get().clients
      if (!name) return
      set({ clients: prev.map((c) => (c.id === id ? { ...c, name } : c)) })
      const { error } = await supabase.from('streamline_clients').update({ name }).eq('id', id)
      if (error) {
        set({ clients: prev })
        fail('could not rename the client', error.message)
      }
    },

    updateBatch: async (clientId, month, half, patch) => {
      const id = await ensureBatch(clientId, month, half)
      if (!id) return
      const prev = get().batches
      set({ batches: prev.map((b) => (b.id === id ? { ...b, ...patch } : b)) })
      const row: Record<string, unknown> = { updated_at: new Date().toISOString() }
      for (const [k, v] of Object.entries(patch)) row[batchColumns[k as keyof BatchPatch]] = v
      const { error } = await supabase.from('streamline_batches').update(row).eq('id', id)
      if (error) {
        set({ batches: prev })
        fail('could not save the batch', error.message)
      }
    },

    setVideoUrl: async (id, url) => {
      const prev = get().videos
      const current = prev.find((v) => v.id === id)
      // A different link is a new version: a rejected video stops waiting.
      const lift = !!current?.rejectedAt && !!url && url !== current.url
      set({ videos: prev.map((v) => (v.id === id ? { ...v, url, ...(lift ? { rejectedAt: null, rejectedBy: null } : {}) } : v)) })
      const row: Record<string, unknown> = { url }
      if (lift) Object.assign(row, { rejected_at: null, rejected_by: null })
      const { error } = await supabase.from('streamline_videos').update(row).eq('id', id)
      if (error) {
        set({ videos: prev })
        fail('could not save the link', error.message)
      }
    },

    setRejected: async (id, rejected, note) => {
      const prev = get().videos
      const at = rejected ? new Date().toISOString() : null
      const by = rejected ? me() : null
      const patch = rejected
        ? { rejectedAt: at, rejectedBy: by, internalApprovedAt: null, internalApprovedBy: null, externalApprovedAt: null, externalApprovedBy: null }
        : { rejectedAt: null, rejectedBy: null }
      set({ videos: prev.map((v) => (v.id === id ? { ...v, ...patch } : v)) })
      const row = rejected
        ? { rejected_at: at, rejected_by: by, internal_approved_at: null, internal_approved_by: null, external_approved_at: null, external_approved_by: null }
        : { rejected_at: null, rejected_by: null }
      const { error } = await supabase.from('streamline_videos').update(row).eq('id', id)
      if (error) {
        set({ videos: prev })
        return fail('could not save the rejection', error.message)
      }
      if (rejected && note?.trim()) await get().addFeedback(id, note)
    },

    syncDrive: async (batchId) => {
      set((s) => ({ busy: { ...s.busy, [batchId]: 'drive' } }))
      try {
        const { data, error } = await supabase.functions.invoke('content-plan', { body: { action: 'drive', batchId } })
        if (error) return fail('could not read the Drive folder', await functionError(error))
        if (data?.batch) {
          const b = toBatch(data.batch)
          set((s) => ({ batches: s.batches.map((x) => (x.id === b.id ? b : x)) }))
        }
        if (Array.isArray(data?.videos)) {
          const rows = (data.videos as unknown[]).map(toVideo)
          set((s) => ({ videos: [...s.videos.filter((v) => v.batchId !== batchId), ...rows] }))
        }
      } finally {
        set((s) => {
          const busy = { ...s.busy }
          delete busy[batchId]
          return { busy }
        })
      }
    },

    reloadVideos: async (batchId) => {
      const { data, error } = await supabase.from('streamline_videos').select('*').eq('batch_id', batchId).order('position')
      if (error) return fail('could not load the videos', error.message)
      const rows = (data ?? []).map(toVideo)
      set((st) => ({ videos: [...st.videos.filter((v) => v.batchId !== batchId), ...rows] }))
    },

    setApproval: async (videoId, kind, approved) => {
      const at = approved ? new Date().toISOString() : null
      const by = approved ? me() : null
      const prev = get().videos
      set({
        videos: prev.map((v) =>
          v.id !== videoId
            ? v
            : kind === 'internal'
              ? { ...v, internalApprovedAt: at, internalApprovedBy: by }
              : { ...v, externalApprovedAt: at, externalApprovedBy: by },
        ),
      })
      const row =
        kind === 'internal'
          ? { internal_approved_at: at, internal_approved_by: by }
          : { external_approved_at: at, external_approved_by: by }
      const { error } = await supabase.from('streamline_videos').update(row).eq('id', videoId)
      if (error) {
        set({ videos: prev })
        fail('could not save the approval', error.message)
      }
    },

    addFeedback: async (videoId, body) => {
      body = body.trim()
      if (!body) return
      const { data, error } = await supabase
        .from('streamline_feedback')
        .insert({ video_id: videoId, body, author_id: me() })
        .select('*')
        .single()
      if (error || !data) return fail('could not add the feedback', error?.message ?? 'no row')
      set((s) => ({ feedback: [...s.feedback, toFeedback(data)] }))
    },

    setNoteResolved: async (id, resolved) => {
      const prev = get().feedback
      const at = resolved ? new Date().toISOString() : null
      const by = resolved ? me() : null
      set({ feedback: prev.map((f) => (f.id === id ? { ...f, resolvedAt: at, resolvedBy: by } : f)) })
      const { error } = await supabase.from('streamline_feedback').update({ resolved_at: at, resolved_by: by }).eq('id', id)
      if (error) {
        set({ feedback: prev })
        fail('could not save the note', error.message)
      }
    },

    updateClient: async (id, patch) => {
      const prev = get().clients
      set({ clients: prev.map((c) => (c.id === id ? { ...c, ...patch } : c)) })
      const row: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(patch)) row[clientColumns[k as keyof ClientPatch]] = v
      const { error } = await supabase.from('streamline_clients').update(row).eq('id', id)
      if (error) {
        set({ clients: prev })
        fail('could not save the client', error.message)
      }
    },

    openPlan: async (clientId, month, half) => {
      const batchId = await ensureBatch(clientId, month, half)
      if (!batchId) return null
      let plan = get().plans.find((p) => p.batchId === batchId)
      if (!plan) {
        const client = get().clients.find((c) => c.id === clientId)
        const { error: insErr } = await supabase.from('streamline_plans').upsert(
          {
            batch_id: batchId,
            recording_time: client?.defaultTime ?? null,
            location: client?.defaultLocation ?? null,
            videographer: client?.defaultVideographer ?? null,
          },
          { onConflict: 'batch_id', ignoreDuplicates: true },
        )
        const { data, error } = await supabase.from('streamline_plans').select('*').eq('batch_id', batchId).single()
        if (insErr || error || !data) {
          fail('could not start the plan', insErr?.message ?? error?.message ?? 'no row')
          return null
        }
        plan = toPlan(data)
        const made = plan
        set((s) => ({ plans: [...s.plans.filter((p) => p.id !== made.id), made] }))
      }
      const rows = get().planVideos.filter((v) => v.planId === plan.id)
      const have = new Set(rows.map((v) => v.position))
      const missing = Array.from({ length: PLAN_SIZE }, (_, i) => i + 1).filter((n) => !have.has(n))
      // The creative, after the videos. Imported plans are history and stay as they were.
      const needsCreative = !rows.some((v) => v.kind === 'creative') && !have.has(CREATIVE_POSITION)
      if ((missing.length || needsCreative) && !plan.imported) {
        await supabase
          .from('streamline_plan_videos')
          .upsert(
            [
              ...missing.map((position) => ({ plan_id: plan.id, position, kind: 'video' })),
              ...(needsCreative ? [{ plan_id: plan.id, position: CREATIVE_POSITION, kind: 'creative' }] : []),
            ],
            { onConflict: 'plan_id,position', ignoreDuplicates: true },
          )
        const { data, error } = await supabase.from('streamline_plan_videos').select('*').eq('plan_id', plan.id)
        if (error) fail('could not start the plan', error.message)
        else {
          const fresh = (data ?? []).map(toPlanVideo)
          set((s) => ({ planVideos: [...s.planVideos.filter((v) => v.planId !== plan.id), ...fresh] }))
        }
      }
      await get().reloadVideos(plan.batchId)
      return plan.id
    },

    updatePlan: async (planId, patch) => {
      const prev = get().plans
      set({ plans: prev.map((p) => (p.id === planId ? { ...p, ...patch } : p)) })
      const row: Record<string, unknown> = { updated_at: new Date().toISOString() }
      for (const [k, v] of Object.entries(patch)) row[planColumns[k as keyof PlanPatch]] = v
      const { error } = await supabase.from('streamline_plans').update(row).eq('id', planId)
      if (error) {
        set({ plans: prev })
        fail('could not save the plan', error.message)
      }
    },

    updatePlanVideo: async (id, patch) => {
      const prev = get().planVideos
      const current = prev.find((v) => v.id === id)
      if (!current) return
      // A change to what was reviewed means it is reviewed again.
      const rawChanged = RAW_FIELDS.some((k) => k in patch && patch[k] !== current[k])
      const reset = rawChanged && current.status !== 'draft'
      const next: StreamlinePlanVideo = {
        ...current,
        ...patch,
        ...(reset ? { status: 'draft' as const, approvedAt: null, approvedBy: null } : {}),
      }
      set({ planVideos: prev.map((v) => (v.id === id ? next : v)) })
      const row: Record<string, unknown> = { updated_at: new Date().toISOString() }
      for (const [k, v] of Object.entries(patch)) row[planVideoColumns[k as keyof PlanVideoPatch]] = v
      if (reset) Object.assign(row, { status: 'draft', approved_at: null, approved_by: null })
      const { error } = await supabase.from('streamline_plan_videos').update(row).eq('id', id)
      if (error) {
        set({ planVideos: prev })
        fail('could not save the video', error.message)
        return
      }
      if ('title' in patch) {
        const plan = get().plans.find((p) => p.id === current.planId)
        if (plan) await get().reloadVideos(plan.batchId)
      }
    },

    uploadFrame: async (videoId, file, source = 'screenshot') => {
      const video = get().planVideos.find((v) => v.id === videoId)
      if (!video) return
      let jpeg: Blob
      try {
        jpeg = await toJpeg(file)
      } catch (e) {
        return fail('could not read the picture', (e as Error).message)
      }
      const path = `frames/${video.planId}/${video.position}-${Date.now()}.jpg`
      const { error } = await supabase.storage.from('streamline').upload(path, jpeg, { contentType: 'image/jpeg' })
      if (error) return fail('could not upload the picture', error.message)
      const old = video.screenshotPath
      await get().updatePlanVideo(videoId, { screenshotPath: path, coverSource: source })
      if (old) await supabase.storage.from('streamline').remove([old])
    },

    lookupReel: (videoId) => {
      const job = async () => {
      const setBusy = (what: string | null) =>
        set((s) => {
          const busy = { ...s.busy }
          if (what) busy[videoId] = what
          else delete busy[videoId]
          return { busy }
        })
      setBusy('lookup')
      let frame: { path: string; url: string | null } | null = null
      try {
        const { data, error } = await supabase.functions.invoke('content-plan', { body: { action: 'lookup', videoId } })
        if (error) return fail('the reel lookup failed', await functionError(error))
        if (data?.video) {
          const v = toPlanVideo(data.video)
          set((s) => ({ planVideos: s.planVideos.map((x) => (x.id === v.id ? v : x)) }))
        }
        frame = data?.frame ?? null
        // No 9:16 cover came back: take the video's first frame here, where a
        // video can be drawn, then the video file goes.
        if (frame?.url) {
          setBusy('frame')
          try {
            await get().uploadFrame(videoId, await firstFrame(frame.url), 'frame')
          } catch (e) {
            fail('could not take a frame from the video', (e as Error).message)
          }
        }
      } finally {
        if (frame?.path) await supabase.storage.from('streamline').remove([frame.path])
        setBusy(null)
      }
      }
      // Queued behind any lookup already running, and shown as under way at once.
      set((s) => ({ busy: { ...s.busy, [videoId]: 'lookup' } }))
      const run = lookupQueue.then(job)
      lookupQueue = run.catch(() => {})
      return run
    },

    frameUrl: async (path) => {
      const cached = get().frameUrls[path]
      if (cached) return cached
      const { data, error } = await supabase.storage.from('streamline').createSignedUrl(path, 60 * 60)
      if (error || !data) return null
      set((s) => ({ frameUrls: { ...s.frameUrls, [path]: data.signedUrl } }))
      return data.signedUrl
    },

    runAi: async (action, id, lang) => {
      set((s) => ({ busy: { ...s.busy, [id]: action } }))
      try {
        const body = action === 'summary' ? { action, planId: id } : { action, videoId: id, lang }
        const { data, error } = await supabase.functions.invoke('content-plan', { body })
        if (error) {
          fail('the AI could not finish', await functionError(error))
          return false
        }
        if (data?.video) {
          const v = toPlanVideo(data.video)
          set((s) => ({ planVideos: s.planVideos.map((x) => (x.id === v.id ? v : x)) }))
          // A new title shows in the batch's list too.
          const plan = get().plans.find((p) => p.id === v.planId)
          if (plan) await get().reloadVideos(plan.batchId)
        }
        if (data?.plan) {
          const p = toPlan(data.plan)
          set((s) => ({ plans: s.plans.map((x) => (x.id === p.id ? p : x)) }))
        }
        return true
      } finally {
        set((s) => {
          const busy = { ...s.busy }
          delete busy[id]
          return { busy }
        })
      }
    },

    savePdf: async (planId, pdf, fileName) => {
      const plan = get().plans.find((p) => p.id === planId)
      if (!plan) return false
      const path = `plans/${plan.batchId}/${fileName}`
      const { error } = await supabase.storage
        .from('streamline')
        .upload(path, pdf, { contentType: 'application/pdf', upsert: true })
      if (error) {
        fail('could not save the PDF', error.message)
        return false
      }
      const builtAt = new Date().toISOString()
      const { error: upErr } = await supabase
        .from('streamline_plans')
        .update({ pdf_path: path, pdf_built_at: builtAt, updated_at: builtAt })
        .eq('id', planId)
      if (upErr) {
        fail('could not save the PDF', upErr.message)
        return false
      }
      set((s) => ({ plans: s.plans.map((p) => (p.id === planId ? { ...p, pdfPath: path, pdfBuiltAt: builtAt } : p)) }))

      return true
    },

    pdfUrl: async (path, download) => {
      const { data, error } = await supabase.storage
        .from('streamline')
        .createSignedUrl(path, 60 * 10, download ? { download } : undefined)
      if (error || !data) {
        fail('could not open the PDF', error?.message ?? 'no link')
        return null
      }
      return data.signedUrl
    },

    prepareSocialPost: async (videoId) => {
      // The pop-up opens at once and says what is happening: writing the caption takes a few seconds.
      set({ socialEditor: { videoId, url: null, error: null } })
      setBusy(videoId, 'social')
      try {
        const { data, error } = await supabase.functions.invoke('social-post', { body: { action: 'draft', videoId } })
        if (get().socialEditor?.videoId !== videoId) return // closed meanwhile
        if (error) {
          const message = await functionError(error)
          set({ socialEditor: { videoId, url: null, error: message } })
          return
        }
        putVideo(data?.video)
        set({ socialEditor: { videoId, url: data?.url ?? null, error: data?.url ? null : 'Innoweb Social gave no link to its editor.' } })
      } finally {
        setBusy(videoId, null)
      }
    },

    openSocialEditor: async (videoId) => {
      set({ socialEditor: { videoId, url: null, error: null } })
      const { data, error } = await supabase.functions.invoke('social-post', { body: { action: 'open', videoId } })
      if (get().socialEditor?.videoId !== videoId) return
      if (error) return set({ socialEditor: { videoId, url: null, error: await functionError(error) } })
      set({ socialEditor: { videoId, url: data?.url ?? null, error: null } })
    },

    closeSocialEditor: () => {
      const videoId = get().socialEditor?.videoId
      set({ socialEditor: null })
      // Whatever was done in the editor (saved, rescheduled), read it back.
      if (videoId && get().videos.find((v) => v.id === videoId)?.socialPostId) get().refreshSocialPost(videoId)
    },

    cancelSocialPost: async (videoId) => {
      setBusy(videoId, 'social')
      try {
        const data = await social('cancel', { videoId }, 'could not cancel the post')
        if (data?.cancelled)
          set((s) => ({
            videos: s.videos.map((v) =>
              v.id === videoId
                ? { ...v, socialPostId: null, socialStatus: 'cancelled', socialScheduledAt: null, socialUrl: null, socialError: null }
                : v,
            ),
          }))
      } finally {
        setBusy(videoId, null)
      }
    },

    refreshSocialPost: async (videoId) => {
      const data = await social('refresh', { videoId }, 'could not read the post from Innoweb Social')
      putVideo(data?.video)
    },

    refreshVideoByPost: async (videoId) => {
      if (get().videos.some((v) => v.id === videoId && v.socialPostId)) await get().refreshSocialPost(videoId)
    },

    markScheduled: (videoId, scheduledAt) =>
      set((s) => ({
        videos: s.videos.map((v) =>
          v.id === videoId ? { ...v, socialStatus: 'scheduled', socialScheduledAt: scheduledAt ?? v.socialScheduledAt, socialError: null } : v,
        ),
      })),

    socialBrands: async () => {
      const data = await social('brands', {}, 'could not read the brands from Innoweb Social')
      return data ? ((data.brands ?? []) as SocialBrand[]) : null
    },

    linkSocialBrand: async (clientId, brandId, accountIds) => {
      const data = await social('link', { clientId, brandId, accountIds }, 'could not link the client')
      if (!data?.client) return false
      set((s) => ({
        clients: s.clients.map((c) =>
          c.id === clientId ? { ...c, socialBrandId: data.client.social_brand_id ?? null, socialAccountIds: data.client.social_account_ids ?? null } : c,
        ),
      }))
      return true
    },

    socialCalendarUrl: async (clientId) => {
      const data = await social('calendar', { clientId }, 'could not open the calendar')
      return data?.url ?? null
    },

    watchVideos: () => {
      const channel = supabase
        .channel('streamline-videos')
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'streamline_videos' }, (payload) => {
          const row = payload.new as { id?: string }
          if (row?.id && get().videos.some((v) => v.id === row.id)) putVideo(row)
        })
        .subscribe()
      return () => {
        supabase.removeChannel(channel)
      }
    },
  }
})
