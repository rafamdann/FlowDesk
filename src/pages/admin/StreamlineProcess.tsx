import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { addMonths, format, parseISO, startOfMonth } from 'date-fns'
import {
  Check, ChevronLeft, ChevronRight, Download, ExternalLink, FileText, Pencil, Plus, X, MessageSquare, Trash2, Workflow,
} from 'lucide-react'
import { useT } from '../../i18n/useT'
import { useAuthStore } from '../../store/authStore'
import { useEmployeeStore } from '../../store/employeeStore'
import {
  useStreamlineStore, type StreamlineClient, type StreamlineVideo,
} from '../../store/streamlineStore'

const inputCls =
  'w-full px-2.5 py-1.5 rounded-lg border border-border bg-bg text-xs text-text-main focus:outline-none focus:ring-2 focus:ring-primary/30'

/** yyyy-MM-01 for the month a date is in. */
const monthKey = (d: Date) => format(startOfMonth(d), 'yyyy-MM-01')

/** A pasted address, made into one a browser can open. */
const normaliseUrl = (raw: string) => {
  const url = raw.trim()
  if (!url) return null
  return /^https?:\/\//i.test(url) ? url : `https://${url}`
}

type StepState = 'done' | 'current' | 'upcoming'

/**
 * The streamline process: per client, two batches a month, two months on
 * screen. Each batch is a flow chart, one step after another: the recording
 * date, its approval, the content plan, the recording/editing plan, the Drive
 * folder with the numbered videos, then feedback and approval per video,
 * internal and the client's. Admins only.
 */
export function StreamlineProcess() {
  const { t, dateLocale } = useT()
  const { clients, loaded, error, load, clearError, addClient, renameClient } = useStreamlineStore()

  useEffect(() => {
    if (!loaded) load()
  }, [loaded, load])

  // The client open, kept between visits.
  const [clientId, setClientId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('flowdesk:streamlineClient')
    } catch {
      return null
    }
  })
  const client = clients.find((c) => c.id === clientId) ?? clients[0]
  useEffect(() => {
    if (!client) return
    try {
      localStorage.setItem('flowdesk:streamlineClient', client.id)
    } catch {
      // Not kept; nothing else changes.
    }
  }, [client])

  // The first of the two months on screen: this month, until stepped.
  const [start, setStart] = useState(() => startOfMonth(new Date()))
  const months = [start, addMonths(start, 1)]
  const isNow = monthKey(start) === monthKey(new Date())

  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [rename, setRename] = useState('')

  // A missing table reads as a setup step, not as a broken page.
  const notRun = !!error && /does not exist|schema cache|relation/i.test(error)

  return (
    <div className="animate-fade-in">
      <div className="flex items-start gap-3 mb-5">
        <div className="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center flex-shrink-0">
          <Workflow size={20} />
        </div>
        <div>
          <h1 className="text-text-main font-semibold text-xl">{t('sl_title')}</h1>
          <p className="text-text-muted text-sm">{t('sl_subtitle')}</p>
        </div>
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-2 px-3 py-2 rounded-lg bg-danger/10 text-danger text-xs">
          <span className="flex-1">{notRun ? t('sl_notRun') : error}</span>
          <button onClick={clearError} className="p-0.5" title={t('ui_close')}>
            <X size={12} />
          </button>
        </div>
      )}

      {/* One tab per client. */}
      <div className="border-b border-border flex items-end gap-0 mb-4 overflow-x-auto">
        {clients.map((c) => (
          <button
            key={c.id}
            onClick={() => {
              setClientId(c.id)
              setRenaming(false)
            }}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
              client?.id === c.id
                ? 'border-primary text-primary'
                : 'border-transparent text-text-muted hover:text-text-main'
            }`}
          >
            {c.name}
          </button>
        ))}
        {adding ? (
          <form
            className="flex items-center gap-1 px-2 pb-1.5"
            onSubmit={(e) => {
              e.preventDefault()
              addClient(newName).then(() => {
                setNewName('')
                setAdding(false)
              })
            }}
          >
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('sl_clientName')}
              className={`${inputCls} w-44`}
              onKeyDown={(e) => e.key === 'Escape' && setAdding(false)}
            />
            <button type="submit" className="p-1.5 rounded-md text-primary hover:bg-primary-light" title={t('sl_addClient')}>
              <Check size={14} />
            </button>
            <button type="button" onClick={() => setAdding(false)} className="p-1.5 rounded-md text-text-subtle hover:bg-surface-2" title={t('ui_cancel')}>
              <X size={14} />
            </button>
          </form>
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="flex items-center gap-1 px-3 py-2.5 text-xs text-text-subtle hover:text-text-main whitespace-nowrap"
          >
            <Plus size={13} />
            {t('sl_addClient')}
          </button>
        )}
      </div>

      {!loaded ? null : !client ? (
        <p className="text-text-muted text-sm py-8 text-center">{t('sl_noClients')}</p>
      ) : (
        <>
          {/* The client's name, renamable, and the two months on screen. */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {renaming ? (
              <form
                className="flex items-center gap-1"
                onSubmit={(e) => {
                  e.preventDefault()
                  renameClient(client.id, rename).then(() => setRenaming(false))
                }}
              >
                <input autoFocus value={rename} onChange={(e) => setRename(e.target.value)} className={`${inputCls} w-56 text-sm`} />
                <button type="submit" className="p-1.5 rounded-md text-primary hover:bg-primary-light" title={t('ui_save')}>
                  <Check size={14} />
                </button>
                <button type="button" onClick={() => setRenaming(false)} className="p-1.5 rounded-md text-text-subtle hover:bg-surface-2" title={t('ui_cancel')}>
                  <X size={14} />
                </button>
              </form>
            ) : (
              <h2 className="text-text-main font-semibold text-base flex items-center gap-1.5">
                {client.name}
                <button
                  onClick={() => {
                    setRename(client.name)
                    setRenaming(true)
                  }}
                  className="p-1 rounded text-text-subtle hover:text-text-main hover:bg-surface-2"
                  title={t('sl_rename')}
                >
                  <Pencil size={12} />
                </button>
              </h2>
            )}
            <div className="ml-auto flex items-center gap-1">
              <button
                onClick={() => setStart((s) => addMonths(s, -1))}
                className="p-1.5 rounded-md text-text-muted hover:bg-surface-2"
                title={t('sl_prev')}
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-sm font-medium text-text-main px-1 capitalize">
                {format(months[0], 'MMM yyyy', dateLocale)} – {format(months[1], 'MMM yyyy', dateLocale)}
              </span>
              <button
                onClick={() => setStart((s) => addMonths(s, 1))}
                className="p-1.5 rounded-md text-text-muted hover:bg-surface-2"
                title={t('sl_next')}
              >
                <ChevronRight size={16} />
              </button>
              {!isNow && (
                <button
                  onClick={() => setStart(startOfMonth(new Date()))}
                  className="ml-1 px-2.5 py-1 rounded-md text-xs font-medium text-text-muted hover:bg-surface-2 border border-border"
                >
                  {t('sl_today')}
                </button>
              )}
            </div>
          </div>

          {/* One row per batch, the newest at the top: the later month first,
              and in each month its second half above its first. Each row
              runs left to right, one step after another. */}
          <div className="space-y-3">
            {[...months].reverse().flatMap((m) =>
              ([2, 1] as const).map((half) => (
                <BatchFlow
                  key={`${monthKey(m)}-${half}`}
                  client={client}
                  month={monthKey(m)}
                  half={half}
                  monthLabel={format(m, 'MMMM yyyy', dateLocale)}
                />
              )),
            )}
          </div>
        </>
      )}
    </div>
  )
}

// ─── One batch, as a flow chart ─────────────────────────────────────────────

function BatchFlow({
  client, month, half, monthLabel,
}: { client: StreamlineClient; month: string; half: 1 | 2; monthLabel: string }) {
  const { t, dateLocale } = useT()
  const batch = useStreamlineStore((s) =>
    s.batches.find((b) => b.clientId === client.id && b.month === month && b.half === half),
  )
  const allVideos = useStreamlineStore((s) => s.videos)
  const videos = batch ? allVideos.filter((v) => v.batchId === batch.id).sort((a, b) => a.position - b.position) : []
  const { updateBatch, addVideo, setApproval, pdfUrl } = useStreamlineStore()
  const plan = useStreamlineStore((s) => (batch ? s.plans.find((p) => p.batchId === batch.id) : undefined))
  const allPlanVideos = useStreamlineStore((s) => s.planVideos)
  const planVideos = plan ? allPlanVideos.filter((v) => v.planId === plan.id) : []
  const planApproved = planVideos.filter((v) => v.status === 'approved').length
  const navigate = useNavigate()
  const openBuilder = () => navigate(`/admin/streamline/plan/${client.id}/${month}/${half}`)
  const me = useAuthStore((s) => s.currentUser?.id ?? null)
  const save = (patch: Parameters<typeof updateBatch>[3]) => updateBatch(client.id, month, half, patch)

  const [openVideo, setOpenVideo] = useState<string | null>(null)
  const [newVideo, setNewVideo] = useState('')

  const internalCount = videos.filter((v) => v.internalApprovedAt).length
  const externalCount = videos.filter((v) => v.externalApprovedAt).length

  const done = [
    !!batch?.recordingDate,
    !!batch?.recordingApprovedAt,
    // Built in the builder, or from before it (a loaded PDF, or an old link).
    !!plan?.pdfPath || !!plan?.imported || !!batch?.contentPlanUrl,
    !!batch?.editPlanUrl,
    // The last step is done when every video is approved, inside and by the client.
    videos.length > 0 && internalCount === videos.length && externalCount === videos.length,
  ]
  // The first step not done is the one being worked on.
  const currentIdx = done.findIndex((d) => !d)
  const stateOf = (i: number): StepState => (done[i] ? 'done' : i === currentIdx ? 'current' : 'upcoming')
  const complete = currentIdx === -1

  const steps: { title: string; body: React.ReactNode }[] = [
    {
      title: t('sl_step_date'),
      body: (
        <input
          type="date"
          value={batch?.recordingDate ?? ''}
          onChange={(e) =>
            // A new date is a new date to approve.
            save({ recordingDate: e.target.value || null, recordingApprovedAt: null, recordingApprovedBy: null })
          }
          className={inputCls}
        />
      ),
    },
    {
      title: t('sl_step_dateOk'),
      body: batch?.recordingApprovedAt ? (
        <div className="flex items-center gap-2 text-xs text-text-muted">
          <span>{t('sl_approvedOn').replace('{date}', format(parseISO(batch.recordingApprovedAt), 'd MMM', dateLocale))}</span>
          <button
            onClick={() => save({ recordingApprovedAt: null, recordingApprovedBy: null })}
            className="text-text-subtle hover:text-text-main underline-offset-2 hover:underline"
          >
            {t('sl_undo')}
          </button>
        </div>
      ) : (
        <button
          disabled={!batch?.recordingDate}
          onClick={() => save({ recordingApprovedAt: new Date().toISOString(), recordingApprovedBy: me })}
          className="px-2.5 py-1.5 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary-dark transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          title={batch?.recordingDate ? undefined : t('sl_setDateFirst')}
        >
          {t('sl_approveDate')}
        </button>
      ),
    },
    {
      title: t('sl_step_contentPlan'),
      body: (
        <div className="space-y-1.5">
          {plan?.pdfPath ? (
            <button
              onClick={async () => {
                const url = await pdfUrl(plan.pdfPath!)
                if (url) window.open(url, '_blank', 'noopener')
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-success-bg text-xs text-success font-medium hover:underline"
            >
              <Download size={11} />
              {t('cp_pdfReady')}
            </button>
          ) : plan && planVideos.length > 0 ? (
            <p className="text-xs text-text-muted">
              {t('cp_approvedCount').replace('{n}', String(planApproved)).replace('{total}', String(planVideos.length))}
            </p>
          ) : null}
          <button
            onClick={openBuilder}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary-dark transition-colors"
          >
            <FileText size={12} />
            {t('cp_openBuilder')}
          </button>
          {/* Plans linked before the builder existed stay reachable. */}
          {batch?.contentPlanUrl && (
            <div>
              <p className="text-[10px] text-text-subtle mb-0.5">{t('cp_oldLink')}</p>
              <LinkField value={batch.contentPlanUrl} onSave={(url) => save({ contentPlanUrl: url })} />
            </div>
          )}
        </div>
      ),
    },
    {
      title: t('sl_step_editPlan'),
      body: <LinkField value={batch?.editPlanUrl ?? null} onSave={(url) => save({ editPlanUrl: url })} />,
    },
    {
      title: t('sl_step_videos'),
      body: (
        <div className="space-y-2">
          {videos.length > 0 && (
            <div>
              {/* Which box is which, once above the list. */}
              <div className="flex items-center gap-2 px-2 pb-0.5 text-[10px] text-text-subtle">
                <span className="flex-1" />
                <span className="w-9 text-center" title={t('sl_approveInternal')}>{t('sl_colInternal')}</span>
                <span className="w-9 text-center" title={t('sl_approveClient')}>{t('sl_colClient')}</span>
              </div>
              <ol className="space-y-0.5">
                {videos.map((v, i) => (
                  <li key={v.id} className="flex items-center gap-2 px-2 py-1 rounded-md text-xs hover:bg-surface-2 transition-colors">
                    {/* The title opens the video: feedback, renaming, removing. */}
                    <button
                      onClick={() => setOpenVideo(v.id)}
                      className="flex-1 min-w-0 flex items-center gap-2 text-left"
                      title={v.title}
                    >
                      <span className="text-text-subtle tabular-nums w-4 text-right flex-shrink-0">{i + 1}.</span>
                      <span className="flex-1 min-w-0 truncate text-text-main">{v.title}</span>
                      <FeedbackCount videoId={v.id} />
                    </button>
                    <span className="w-9 flex justify-center">
                      <input
                        type="checkbox"
                        checked={!!v.internalApprovedAt}
                        onChange={(e) => setApproval(v.id, 'internal', e.target.checked)}
                        title={v.internalApprovedAt ? t('sl_internalApproved') : t('sl_approveInternal')}
                        className="w-3.5 h-3.5 accent-primary cursor-pointer"
                      />
                    </span>
                    <span className="w-9 flex justify-center">
                      <input
                        type="checkbox"
                        checked={!!v.externalApprovedAt}
                        onChange={(e) => setApproval(v.id, 'external', e.target.checked)}
                        title={v.externalApprovedAt ? t('sl_clientApproved') : t('sl_approveClient')}
                        className="w-3.5 h-3.5 accent-success cursor-pointer"
                      />
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              addVideo(client.id, month, half, newVideo).then(() => setNewVideo(''))
            }}
            className="flex items-center gap-1"
          >
            <input
              value={newVideo}
              onChange={(e) => setNewVideo(e.target.value)}
              placeholder={t('sl_addVideo')}
              className={inputCls}
            />
            <button
              type="submit"
              disabled={!newVideo.trim()}
              className="p-1.5 rounded-md text-primary hover:bg-primary-light disabled:opacity-30 flex-shrink-0"
              title={t('sl_addVideo')}
            >
              <Plus size={14} />
            </button>
          </form>
        </div>
      ),
    },
  ]

  const video = openVideo ? videos.find((v) => v.id === openVideo) : undefined

  return (
    <div className={`bg-surface rounded-xl border p-3 ${complete ? 'border-success/40' : 'border-border'}`}>
      <div className="flex items-center gap-2 mb-3">
        <span className="text-sm font-semibold text-text-main capitalize">{monthLabel}</span>
        <span className="text-xs text-text-muted">· {half === 1 ? t('sl_half1') : t('sl_half2')}</span>
        {complete && (
          <span className="ml-auto flex items-center gap-1 text-[11px] font-medium text-success">
            <Check size={12} />
            {t('sl_complete')}
          </span>
        )}
      </div>
      {/* Padded so the current step's glow is not clipped by the scrolling
          row, with the margin taking the padding back. */}
      {/* Five steps across, the videos' step wider for its list. On a narrow window the row scrolls sideways
          rather than squeezing the steps to nothing. */}
      <ol className="grid grid-cols-[repeat(4,minmax(150px,1fr))_minmax(300px,2fr)] gap-x-3 overflow-x-auto p-1.5 -m-1.5">
        {steps.map((step, i) => (
          <Step key={i} n={i + 1} state={stateOf(i)} title={step.title} last={i === steps.length - 1}>
            {step.body}
          </Step>
        ))}
      </ol>
      {video && (
        <VideoDialog
          video={video}
          number={videos.findIndex((v) => v.id === video.id) + 1}
          onClose={() => setOpenVideo(null)}
        />
      )}
    </div>
  )
}

/** One box of the flow chart, joined to the next by a line to its right. */
function Step({
  n, state, title, last, children,
}: { n: number; state: StepState; title: string; last: boolean; children: React.ReactNode }) {
  return (
    <li className="min-w-0 flex flex-col">
      <div className="flex items-center mb-2">
        <span
          className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-[11px] font-semibold ${
            state === 'done'
              ? 'bg-success text-white'
              : state === 'current'
                ? 'bg-primary text-white ring-4 ring-primary/15'
                : 'bg-surface-2 text-text-subtle border border-border'
          }`}
        >
          {state === 'done' ? <Check size={12} /> : n}
        </span>
        {/* The line on to the next step: coloured once this one is done. It
            runs into the gap so the steps read as one connected flow. */}
        {!last && (
          <span
            className={`flex-1 h-0.5 ml-1.5 -mr-3 ${state === 'done' ? 'bg-success/60' : 'bg-border'}`}
            aria-hidden
          />
        )}
      </div>
      <div className={`min-w-0 ${state === 'upcoming' ? 'opacity-60 focus-within:opacity-100 hover:opacity-100' : ''}`}>
        <p className={`text-xs font-medium mb-1.5 ${state === 'current' ? 'text-primary' : 'text-text-main'}`}>{title}</p>
        {children}
      </div>
    </li>
  )
}

/** A link to a document: pasted once, then opened from here. */
function LinkField({
  value, onSave, placeholder,
}: { value: string | null; onSave: (url: string | null) => void; placeholder?: string }) {
  const { t } = useT()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')

  if (value && !editing) {
    let label = value
    try {
      label = new URL(value).hostname.replace(/^www\./, '')
    } catch {
      // Shown as typed.
    }
    return (
      <div className="flex items-center gap-1 min-w-0">
        <a
          href={value}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1 min-w-0 px-2 py-1 rounded-md bg-surface-2 text-xs text-primary hover:underline"
          title={value}
        >
          <ExternalLink size={11} className="flex-shrink-0" />
          <span className="truncate">{label}</span>
        </a>
        <button
          onClick={() => {
            setDraft(value)
            setEditing(true)
          }}
          className="p-1 rounded text-text-subtle hover:text-text-main hover:bg-surface-2 flex-shrink-0"
          title={t('ui_edit')}
        >
          <Pencil size={11} />
        </button>
      </div>
    )
  }

  const commit = () => {
    const url = normaliseUrl(draft)
    if (url !== value) onSave(url)
    setEditing(false)
  }

  return (
    <input
      autoFocus={editing}
      value={editing ? draft : ''}
      onFocus={() => {
        if (!editing) {
          setDraft('')
          setEditing(true)
        }
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') setEditing(false)
      }}
      placeholder={placeholder ?? t('sl_pasteLink')}
      className={inputCls}
    />
  )
}

/** How much feedback a video has, when it has any. */
function FeedbackCount({ videoId }: { videoId: string }) {
  const count = useStreamlineStore((s) => s.feedback.filter((f) => f.videoId === videoId).length)
  if (!count) return null
  return (
    <span className="flex items-center gap-0.5 text-[10px] text-text-subtle flex-shrink-0">
      <MessageSquare size={10} />
      {count}
    </span>
  )
}

// ─── One video: approvals and feedback ──────────────────────────────────────

function VideoDialog({ video, number, onClose }: { video: StreamlineVideo; number: number; onClose: () => void }) {
  const { t, dateLocale } = useT()
  const { setApproval, addFeedback, renameVideo, removeVideo } = useStreamlineStore()
  const allFeedback = useStreamlineStore((s) => s.feedback)
  const feedback = allFeedback.filter((f) => f.videoId === video.id)
  const employees = useEmployeeStore((s) => s.employees)
  const currentUser = useAuthStore((s) => s.currentUser)
  const [title, setTitle] = useState(video.title)
  const [body, setBody] = useState('')
  const [confirmRemove, setConfirmRemove] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const nameOf = (id: string | null) =>
    !id ? '—' : id === currentUser?.id ? currentUser.name : (employees.find((e) => e.id === id)?.name ?? '—')

  const approval = (kind: 'internal' | 'external') => {
    const at = kind === 'internal' ? video.internalApprovedAt : video.externalApprovedAt
    const label = kind === 'internal' ? t('sl_approveInternal') : t('sl_approveClient')
    const doneLabel = kind === 'internal' ? t('sl_internalApproved') : t('sl_clientApproved')
    return (
      <button
        onClick={() => setApproval(video.id, kind, !at)}
        className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
          at
            ? 'bg-success text-white border-success'
            : 'border-border text-text-muted hover:border-primary/50 hover:text-text-main'
        }`}
      >
        <Check size={13} />
        {at ? `${doneLabel} · ${format(parseISO(at), 'd MMM', dateLocale)}` : label}
      </button>
    )
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-surface rounded-xl border border-border w-full max-w-lg p-5 max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 mb-4">
          <span className="text-text-subtle text-sm tabular-nums">{t('sl_video').replace('{n}', String(number))}</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => title.trim() && title !== video.title && renameVideo(video.id, title)}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            className="flex-1 min-w-0 px-2 py-1 rounded-md bg-transparent text-text-main font-semibold text-base border border-transparent hover:border-border focus:border-border focus:outline-none"
          />
          <button onClick={onClose} className="text-text-subtle hover:text-text-main p-1 rounded" title={t('ui_close')}>
            <X size={16} />
          </button>
        </div>

        <div className="flex gap-2 mb-4">
          {approval('internal')}
          {approval('external')}
        </div>

        <h4 className="text-text-main text-sm font-medium mb-2">{t('sl_feedback')}</h4>
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2 mb-3">
          {feedback.length === 0 ? (
            <p className="text-xs text-text-subtle">{t('sl_noFeedback')}</p>
          ) : (
            feedback.map((f) => (
              <div key={f.id} className="px-3 py-2 rounded-lg bg-surface-2">
                <p className="text-[11px] text-text-subtle mb-0.5">
                  {nameOf(f.authorId)} · {format(parseISO(f.createdAt), 'd MMM HH:mm', dateLocale)}
                </p>
                <p className="text-sm text-text-main whitespace-pre-wrap">{f.body}</p>
              </div>
            ))
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            addFeedback(video.id, body).then(() => setBody(''))
          }}
          className="flex items-end gap-2"
        >
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                if (body.trim()) addFeedback(video.id, body).then(() => setBody(''))
              }
            }}
            rows={2}
            placeholder={t('sl_feedbackPlaceholder')}
            className="flex-1 px-3 py-2 rounded-lg border border-border bg-bg text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
          />
          <button
            type="submit"
            disabled={!body.trim()}
            className="px-3 py-2 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary-dark disabled:opacity-40"
          >
            {t('sl_send')}
          </button>
        </form>

        <div className="mt-4 pt-3 border-t border-border flex items-center justify-end gap-2">
          {confirmRemove ? (
            <>
              <span className="text-xs text-text-muted mr-auto">{t('sl_removeConfirm')}</span>
              <button onClick={() => setConfirmRemove(false)} className="px-2.5 py-1.5 rounded-lg border border-border text-xs text-text-muted">
                {t('ui_cancel')}
              </button>
              <button
                onClick={() => {
                  removeVideo(video.id)
                  onClose()
                }}
                className="px-2.5 py-1.5 rounded-lg bg-danger text-white text-xs font-medium"
              >
                {t('sl_removeVideo')}
              </button>
            </>
          ) : (
            <button
              onClick={() => setConfirmRemove(true)}
              className="flex items-center gap-1 text-xs text-text-subtle hover:text-danger"
            >
              <Trash2 size={12} />
              {t('sl_removeVideo')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

