import { create } from 'zustand'
import { supabase } from '../lib/supabaseClient'
import { useAuthStore } from './authStore'

// The streamline process: per client, two batches a month, each a flow of
// steps. See supabase/migrations/20261210030000_streamline_process.sql.

export interface StreamlineClient {
  id: string
  name: string
  position: number
}

export interface StreamlineBatch {
  id: string
  clientId: string
  /** First day of the month, yyyy-MM-01. */
  month: string
  half: 1 | 2
  recordingDate: string | null
  recordingApprovedAt: string | null
  recordingApprovedBy: string | null
  contentPlanUrl: string | null
  editPlanUrl: string | null
  driveUrl: string | null
}

export interface StreamlineVideo {
  id: string
  batchId: string
  position: number
  title: string
  internalApprovedAt: string | null
  internalApprovedBy: string | null
  externalApprovedAt: string | null
  externalApprovedBy: string | null
}

export interface StreamlineFeedback {
  id: string
  videoId: string
  authorId: string | null
  body: string
  createdAt: string
}

export type BatchPatch = Partial<
  Pick<StreamlineBatch, 'recordingDate' | 'recordingApprovedAt' | 'recordingApprovedBy' | 'contentPlanUrl' | 'editPlanUrl' | 'driveUrl'>
>

/* eslint-disable @typescript-eslint/no-explicit-any */
const toClient = (r: any): StreamlineClient => ({ id: r.id, name: r.name, position: r.position })
const toBatch = (r: any): StreamlineBatch => ({
  id: r.id,
  clientId: r.client_id,
  month: r.month,
  half: r.half,
  recordingDate: r.recording_date,
  recordingApprovedAt: r.recording_approved_at,
  recordingApprovedBy: r.recording_approved_by,
  contentPlanUrl: r.content_plan_url,
  editPlanUrl: r.edit_plan_url,
  driveUrl: r.drive_url,
})
const toVideo = (r: any): StreamlineVideo => ({
  id: r.id,
  batchId: r.batch_id,
  position: r.position,
  title: r.title,
  internalApprovedAt: r.internal_approved_at,
  internalApprovedBy: r.internal_approved_by,
  externalApprovedAt: r.external_approved_at,
  externalApprovedBy: r.external_approved_by,
})
const toFeedback = (r: any): StreamlineFeedback => ({
  id: r.id,
  videoId: r.video_id,
  authorId: r.author_id,
  body: r.body,
  createdAt: r.created_at,
})
/* eslint-enable @typescript-eslint/no-explicit-any */

const batchColumns: Record<keyof BatchPatch, string> = {
  recordingDate: 'recording_date',
  recordingApprovedAt: 'recording_approved_at',
  recordingApprovedBy: 'recording_approved_by',
  contentPlanUrl: 'content_plan_url',
  editPlanUrl: 'edit_plan_url',
  driveUrl: 'drive_url',
}

const me = () => useAuthStore.getState().currentUser?.id ?? null

interface StreamlineState {
  clients: StreamlineClient[]
  batches: StreamlineBatch[]
  videos: StreamlineVideo[]
  feedback: StreamlineFeedback[]
  loaded: boolean
  /** The last thing that failed to save or load, said on the page, not swallowed. */
  error: string | null
  clearError: () => void
  load: () => Promise<void>
  addClient: (name: string) => Promise<void>
  renameClient: (id: string, name: string) => Promise<void>
  /** Saves part of a batch, making the batch first if this is its first entry. */
  updateBatch: (clientId: string, month: string, half: 1 | 2, patch: BatchPatch) => Promise<void>
  addVideo: (clientId: string, month: string, half: 1 | 2, title: string) => Promise<void>
  renameVideo: (id: string, title: string) => Promise<void>
  removeVideo: (id: string) => Promise<void>
  setApproval: (videoId: string, kind: 'internal' | 'external', approved: boolean) => Promise<void>
  addFeedback: (videoId: string, body: string) => Promise<void>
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

  return {
    clients: [],
    batches: [],
    videos: [],
    feedback: [],
    loaded: false,
    error: null,
    clearError: () => set({ error: null }),

    load: async () => {
      const [c, b, v, f] = await Promise.all([
        supabase.from('streamline_clients').select('*').order('position').order('created_at'),
        supabase.from('streamline_batches').select('*'),
        supabase.from('streamline_videos').select('*').order('position'),
        supabase.from('streamline_feedback').select('*').order('created_at'),
      ])
      const err = c.error ?? b.error ?? v.error ?? f.error
      if (err) {
        fail('could not load', err.message)
        set({ loaded: true })
        return
      }
      set({
        clients: (c.data ?? []).map(toClient),
        batches: (b.data ?? []).map(toBatch),
        videos: (v.data ?? []).map(toVideo),
        feedback: (f.data ?? []).map(toFeedback),
        loaded: true,
      })
    },

    addClient: async (name) => {
      name = name.trim()
      if (!name) return
      const position = Math.max(0, ...get().clients.map((c) => c.position)) + 1
      const { data, error } = await supabase.from('streamline_clients').insert({ name, position }).select('*').single()
      if (error || !data) return fail('could not add the client', error?.message ?? 'no row')
      set((s) => ({ clients: [...s.clients, toClient(data)] }))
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

    addVideo: async (clientId, month, half, title) => {
      title = title.trim()
      if (!title) return
      const batchId = await ensureBatch(clientId, month, half)
      if (!batchId) return
      const position = Math.max(0, ...get().videos.filter((v) => v.batchId === batchId).map((v) => v.position)) + 1
      const { data, error } = await supabase
        .from('streamline_videos')
        .insert({ batch_id: batchId, title, position })
        .select('*')
        .single()
      if (error || !data) return fail('could not add the video', error?.message ?? 'no row')
      set((s) => ({ videos: [...s.videos, toVideo(data)] }))
    },

    renameVideo: async (id, title) => {
      title = title.trim()
      if (!title) return
      const prev = get().videos
      set({ videos: prev.map((v) => (v.id === id ? { ...v, title } : v)) })
      const { error } = await supabase.from('streamline_videos').update({ title }).eq('id', id)
      if (error) {
        set({ videos: prev })
        fail('could not rename the video', error.message)
      }
    },

    removeVideo: async (id) => {
      const prev = get()
      set({ videos: prev.videos.filter((v) => v.id !== id), feedback: prev.feedback.filter((f) => f.videoId !== id) })
      const { error } = await supabase.from('streamline_videos').delete().eq('id', id)
      if (error) {
        set({ videos: prev.videos, feedback: prev.feedback })
        fail('could not remove the video', error.message)
      }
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
  }
})
