import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  addDays, addMonths, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, parseISO, startOfMonth, startOfWeek,
} from 'date-fns'
import {
  AlertTriangle, Ban, CalendarClock, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Download, ExternalLink, FileText, Loader2,
  MessageSquare, Pencil, Send, Undo2, X, Workflow,
} from 'lucide-react'
import { useT } from '../../i18n/useT'
import { useAuthStore } from '../../store/authStore'
import { useEmployeeStore } from '../../store/employeeStore'
import {
  useStreamlineStore, type DriveSync, type StreamlineClient, type StreamlineVideo,
} from '../../store/streamlineStore'
import type { TranslationKey } from '../../i18n/translations'
import { SocialEditorModal } from '../../components/streamline/SocialEditor'

const inputCls =
  'w-full h-9 px-2.5 rounded-lg border border-border bg-surface text-xs text-text-main placeholder:text-text-subtle focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20'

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
 * The streamline process: a tab per client, and under it every batch of that
 * client in date order, from its earliest up to next month, scrolled rather
 * than paged. A batch is a card of four steps worked left to right: the
 * recording date (set and approved), the content plan, the recording/editing
 * plan, then the videos and their approval. Admins only.
 */
export function StreamlineProcess() {
  const { t } = useT()
  const { clients, loaded, error, load, clearError } = useStreamlineStore()
  const batches = useStreamlineStore((s) => s.batches)

  useEffect(() => {
    if (!loaded) load()
  }, [loaded, load])
  // Innoweb Social's webhooks change the videos (scheduled, published, failed): shown as they land.
  useEffect(() => useStreamlineStore.getState().watchVideos(), [])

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

  // From the client's earliest batch (or this month) up to next month.
  const thisMonth = startOfMonth(new Date())
  const earliest = batches
    .filter((b) => b.clientId === client?.id)
    .reduce((min, b) => (b.month < min ? b.month : min), monthKey(thisMonth))
  const months: Date[] = []
  for (let m = parseISO(earliest); m <= addMonths(thisMonth, 1); m = addMonths(m, 1)) months.push(m)

  // A missing table reads as a setup step, not as a broken page.
  const notRun = !!error && /does not exist|schema cache|relation/i.test(error)

  return (
    <div className="animate-fade-in max-w-[1500px]">
      {/* One slim row, as on the Social page: the title and a small client selector. The clients are fixed:
          no adding from here. */}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-4">
        <div className="w-9 h-9 rounded-xl bg-primary-light text-primary flex items-center justify-center flex-shrink-0" title={t('sl_subtitle')}>
          <Workflow size={18} />
        </div>
        <h1 className="text-text-main font-semibold text-lg">{t('sl_title')}</h1>
        {clients.length > 0 && (
          <div className="relative">
            <select
              value={client?.id ?? ''}
              onChange={(e) => setClientId(e.target.value)}
              className="h-9 pl-3 pr-8 rounded-lg border border-border bg-surface text-sm font-medium text-text-main appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-subtle pointer-events-none" />
          </div>
        )}
      </header>

      {error && (
        <div className="mb-4 flex items-start gap-2 px-3 py-2 rounded-lg bg-danger/10 text-danger text-xs">
          <span className="flex-1">{notRun ? t('sl_notRun') : error}</span>
          <button onClick={clearError} className="p-0.5" title={t('ui_close')}>
            <X size={12} />
          </button>
        </div>
      )}

      {!loaded ? null : !client ? (
        <p className="text-text-muted text-sm py-8 text-center">{t('sl_noClients')}</p>
      ) : (
        <ClientSection key={client.id} client={client} months={months} />
      )}
      <SocialEditorModal />
    </div>
  )
}

// ─── One client: its name, then its batches in date order ──────────────────

function ClientSection({ client, months }: { client: StreamlineClient; months: Date[] }) {
  const { dateLocale } = useT()
  return (
    <section>
      {/* In date order: a month's first half, then its second, then the next month. */}
      <div className="space-y-3">
        {months.flatMap((m) =>
          ([1, 2] as const).map((half) => (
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
    </section>
  )
}

// ─── One batch: four panels, one per step ───────────────────────────────────

function BatchFlow({
  client, month, half, monthLabel,
}: { client: StreamlineClient; month: string; half: 1 | 2; monthLabel: string }) {
  const { t, dateLocale } = useT()
  const batch = useStreamlineStore((s) =>
    s.batches.find((b) => b.clientId === client.id && b.month === month && b.half === half),
  )
  const allVideos = useStreamlineStore((s) => s.videos)
  const videos = batch ? allVideos.filter((v) => v.batchId === batch.id).sort((a, b) => a.position - b.position) : []
  const { updateBatch, setVideoUrl, syncDrive, pdfUrl } = useStreamlineStore()
  const driveBusy = useStreamlineStore((s) => (batch ? !!s.busy[batch.id] : false))
  const plan = useStreamlineStore((s) => (batch ? s.plans.find((p) => p.batchId === batch.id) : undefined))
  const allPlanVideos = useStreamlineStore((s) => s.planVideos)
  const planVideos = plan ? allPlanVideos.filter((v) => v.planId === plan.id) : []
  const planApproved = planVideos.filter((v) => v.status === 'approved').length
  /** The content plan's reference video for each number, to compare with the new one. */
  const referenceOf = (position: number) => planVideos.find((p) => p.position === position)?.link || null
  const navigate = useNavigate()
  const openBuilder = () => navigate(`/admin/streamline/plan/${client.id}/${month}/${half}`)
  const me = useAuthStore((s) => s.currentUser?.id ?? null)
  const save = (patch: Parameters<typeof updateBatch>[3]) => updateBatch(client.id, month, half, patch)

  const [openVideo, setOpenVideo] = useState<string | null>(null)

  const internalCount = videos.filter((v) => v.internalApprovedAt).length
  const externalCount = videos.filter((v) => v.externalApprovedAt).length

  const done = [
    // The date is set and approved, in one step.
    !!batch?.recordingDate && !!batch?.recordingApprovedAt,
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

  // Every control in a step is the same height, so the steps line up across the card.
  const primaryBtn =
    'w-full h-9 flex items-center justify-center gap-1.5 px-3 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary-dark transition-colors disabled:opacity-40 disabled:cursor-not-allowed'
  const secondaryBtn =
    'w-full h-9 flex items-center justify-center gap-1.5 px-3 rounded-lg border border-border bg-surface text-xs font-medium text-text-main hover:bg-surface-2 transition-colors'
  const quietBox = 'w-full h-9 flex items-center justify-center px-3 rounded-lg bg-surface-2 text-xs text-text-muted'

  // Half a batch's videos in each column, read down then across.
  const rows = Math.ceil(videos.length / 2)

  const steps: { title: string; body: React.ReactNode }[] = [
    {
      title: t('sl_step_date'),
      body: (
        <div className="space-y-2">
          {batch?.recordingDate && batch.recordingApprovedAt ? (
            // Approved: one box, the same size as every other, with the pencil
            // to move it to a new date.
            <div className="w-full h-9 flex items-center justify-center gap-1.5 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800 whitespace-nowrap">
              <Check size={13} strokeWidth={2.5} className="flex-shrink-0" />
              <span>{t('sl_approvedDate').replace('{date}', format(parseISO(batch.recordingDate), 'd MMM yyyy', dateLocale))}</span>
              <DateField
                asPencil
                value={batch.recordingDate}
                month={month}
                onChange={(d) => {
                  if (!d || d === batch.recordingDate) return
                  // The approved date is kept, greyed out; the new one waits for approval.
                  save({
                    recordingHistory: [
                      ...(batch.recordingHistory ?? []),
                      { date: batch.recordingDate!, approvedAt: batch.recordingApprovedAt, replacedAt: new Date().toISOString() },
                    ],
                    recordingDate: d,
                    recordingApprovedAt: null,
                    recordingApprovedBy: null,
                  })
                }}
              />
            </div>
          ) : (
            <>
              <DateField
                value={batch?.recordingDate ?? null}
                month={month}
                onChange={(d) => save({ recordingDate: d, recordingApprovedAt: null, recordingApprovedBy: null })}
              />
              {/* Under the date: clicked, the two become "Approved {date}". */}
              <button
                disabled={!batch?.recordingDate}
                onClick={() => save({ recordingApprovedAt: new Date().toISOString(), recordingApprovedBy: me })}
                className="w-full h-9 flex items-center justify-center gap-1.5 px-3 rounded-lg border border-emerald-600/40 bg-surface text-xs font-medium text-emerald-700 hover:bg-emerald-600 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-surface disabled:hover:text-emerald-700"
                title={batch?.recordingDate ? undefined : t('sl_setDateFirst')}
              >
                <Check size={13} strokeWidth={2.5} />
                {t('sl_markApproved')}
              </button>
            </>
          )}
          {/* Dates it had before, greyed out, under the current one. */}
          {(batch?.recordingHistory ?? []).map((h, i) => (
            <p
              key={i}
              className="flex items-center justify-center gap-1.5 text-[11px] text-text-subtle"
              title={t('sl_replacedOn').replace('{date}', format(parseISO(h.replacedAt), 'd MMM', dateLocale))}
            >
              <span className="line-through decoration-text-subtle/60">{format(parseISO(h.date), 'd MMM yyyy', dateLocale)}</span>
              {h.approvedAt && <span>· {t('sl_wasApproved')}</span>}
            </p>
          ))}
        </div>
      ),
    },
    {
      title: t('sl_step_contentPlan'),
      body: (
        <div className="space-y-2">
          {plan?.pdfPath ? (
            // Built: "PDF ready", and the whole of it downloads.
            <button
              onClick={async () => {
                const file = plan.pdfPath!.split('/').pop() ?? 'plano.pdf'
                const url = await pdfUrl(plan.pdfPath!, file)
                if (url) window.location.assign(url)
              }}
              className="w-full h-9 flex items-center gap-1.5 px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800 hover:bg-emerald-100 transition-colors"
              title={t('cp_download')}
            >
              <Check size={13} strokeWidth={2.5} className="flex-shrink-0" />
              <span className="flex-1 text-left">{t('cp_pdfReady')}</span>
              <Download size={14} className="flex-shrink-0" />
            </button>
          ) : (
            <p className={quietBox}>
              {plan && planVideos.length > 0
                ? t('cp_approvedCount').replace('{n}', String(planApproved)).replace('{total}', String(planVideos.length))
                : t('cp_noPlan')}
            </p>
          )}
          {/* Bold only when the content plan is the step being worked on. */}
          <button onClick={openBuilder} className={stateOf(1) === 'current' ? primaryBtn : secondaryBtn}>
            <FileText size={13} />
            {t('cp_openBuilder')}
          </button>
          {/* Plans linked before the builder existed stay reachable. */}
          {batch?.contentPlanUrl && (
            <div>
              <p className="text-[10px] text-text-subtle mb-1">{t('cp_oldLink')}</p>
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
        <div className="space-y-3">
          {/* One folder from the videographer fills every video's link. */}
          <div>
            <LinkField
              value={batch?.driveUrl ?? null}
              placeholder={t('sl_driveFolder')}
              onSave={async (url) => {
                await save({ driveUrl: url })
                const id = useStreamlineStore.getState().batches.find(
                  (b) => b.clientId === client.id && b.month === month && b.half === half,
                )?.id
                if (url && id) await syncDrive(id)
              }}
            />
            {batch?.driveUrl && (
              <DriveStatus
                sync={batch.driveSync}
                busy={driveBusy}
                linked={videos.filter((v) => v.url).length}
                total={videos.length}
                onSync={() => syncDrive(batch.id)}
              />
            )}
          </div>
          {videos.length === 0 ? (
            <p className="text-xs text-text-subtle">{t('sl_videosFromPlan')}</p>
          ) : (
            <div>
              {/* Each video: its number in a circle coloured by where it stands,
                  its title, and its open notes. Clicking opens everything else. */}
              <ol
                className="grid grid-flow-col grid-cols-1 sm:grid-cols-2 gap-2"
                style={{ gridTemplateRows: `repeat(${rows}, auto)` }}
              >
                {videos.map((v, i) => {
                  const state = videoState(v)
                  return (
                    <li key={v.id} className="min-w-0">
                      <button
                        onClick={() => setOpenVideo(v.id)}
                        className={`w-full h-9 flex items-center gap-2.5 pl-1.5 pr-2.5 rounded-lg border text-xs text-left transition-colors ${VIDEO_STATE_ROW[state]}`}
                        title={`${v.title} · ${t(VIDEO_STATE_LABEL[state])}`}
                      >
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-[11px] font-semibold tabular-nums ${VIDEO_STATE_BADGE[state]}`}
                        >
                          {i + 1}
                        </span>
                        <span className={`flex-1 min-w-0 truncate ${VIDEO_STATE_TEXT[state]}`}>{v.title}</span>
                        <SocialMark video={v} />
                        <NotesMark videoId={v.id} />
                      </button>
                    </li>
                  )
                })}
              </ol>
              <UnmatchedFiles sync={batch?.driveSync ?? null} videos={videos} onAssign={(id, link) => setVideoUrl(id, link)} />
            </div>
          )}
        </div>
      ),
    },
  ]

  const video = openVideo ? videos.find((v) => v.id === openVideo) : undefined

  return (
    <div className={`bg-surface rounded-xl border p-5 ${complete ? 'border-emerald-200' : 'border-border'}`}>
      <div className="flex items-center gap-2.5 mb-5">
        <h3 className="text-[15px] font-semibold text-text-main capitalize">{monthLabel}</h3>
        <span className="px-2 py-0.5 rounded-full bg-surface-2 text-[11px] font-medium text-text-muted">
          {half === 1 ? t('sl_half1') : t('sl_half2')}
        </span>
        <span className="ml-auto">
          {complete ? (
            <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-[11px] font-medium text-emerald-700">
              <Check size={12} strokeWidth={2.5} />
              {t('sl_complete')}
            </span>
          ) : (
            <span className="text-[11px] text-text-muted">
              {t('sl_nextStep')} <span className="font-medium text-text-main">{steps[currentIdx].title}</span>
            </span>
          )}
        </span>
      </div>
      {/* Four steps: the date narrow (but always wide enough for its
          approved date), the two plans the same width, the videos widest.
          They fit the page, never scroll sideways, and fall into two rows on a
          narrow window. */}
      <div className="grid gap-x-6 gap-y-6 grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(230px,0.9fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,2.2fr)]">
        {steps.map((step, i) => (
          <StepPanel key={i} n={i + 1} state={stateOf(i)} title={step.title}>
            {step.body}
          </StepPanel>
        ))}
      </div>
      {video && (
        <VideoDialog
          video={video}
          number={videos.findIndex((v) => v.id === video.id) + 1}
          reference={referenceOf(video.position)}
          onClose={() => setOpenVideo(null)}
        />
      )}
    </div>
  )
}

type VideoState = 'none' | 'internal' | 'client' | 'rejected'

/** Where a video stands: rejected, approved by the client (and inside), approved inside only, or not yet. */
const videoState = (v: StreamlineVideo): VideoState =>
  v.rejectedAt ? 'rejected' : v.externalApprovedAt ? 'client' : v.internalApprovedAt ? 'internal' : 'none'

// Green, amber and red that can never be mistaken for one another. The amber
// is written out: the app's theme replaces Tailwind's amber scale with one colour.
const VIDEO_STATE_ROW: Record<VideoState, string> = {
  none: 'border-border bg-surface hover:bg-surface-2',
  internal: 'border-[#FCD34D] bg-[#FFFBEB] hover:bg-[#FEF3C7]',
  client: 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100',
  rejected: 'border-red-200 bg-red-50 hover:bg-red-100',
}
const VIDEO_STATE_BADGE: Record<VideoState, string> = {
  none: 'bg-surface-2 text-text-muted',
  internal: 'bg-[#F59E0B] text-white',
  client: 'bg-emerald-600 text-white',
  rejected: 'bg-red-500 text-white',
}
const VIDEO_STATE_TEXT: Record<VideoState, string> = {
  none: 'text-text-main',
  internal: 'text-text-main',
  client: 'text-emerald-900',
  rejected: 'text-red-700',
}
const VIDEO_STATE_LABEL: Record<VideoState, TranslationKey> = {
  none: 'sl_stateNone',
  internal: 'sl_stateInternal',
  client: 'sl_stateClient',
  rejected: 'sl_rejected',
}

/** A post's time as it is in Luanda, where the clients post, whatever this computer's clock says. */
const luandaTime = (iso: string, lang: string) =>
  new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    timeZone: 'Africa/Luanda', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso))

/** Where the video's post stands in Innoweb Social, as a small mark: drafted, scheduled, published or failed. */
function SocialMark({ video }: { video: StreamlineVideo }) {
  const { t, lang } = useT()
  const s = video.socialStatus
  if (!s || s === 'cancelled') return null
  const at = video.socialScheduledAt ? luandaTime(video.socialScheduledAt, lang) : ''
  const [icon, cls, label] =
    s === 'scheduled'
      ? [<CalendarClock size={12} />, 'text-sky-600', t('soc_scheduled').replace('{date}', at)]
      : s === 'published' || s === 'partial'
        ? [<Send size={12} />, 'text-emerald-700', t(s === 'published' ? 'soc_published' : 'soc_partial')]
        : s === 'failed'
          ? [<AlertTriangle size={12} />, 'text-red-600', t('soc_failed')]
          : [<Pencil size={11} />, 'text-text-subtle', at ? t('soc_draftFor').replace('{date}', at) : t('soc_draft')]
  return (
    <span className={`flex items-center flex-shrink-0 ${cls}`} title={`${t('soc_title')}: ${label}`}>
      {icon}
    </span>
  )
}

/** A video's open editing notes, when it has any: a small mark with the count. */
function NotesMark({ videoId }: { videoId: string }) {
  const { t } = useT()
  // Open notes only: once every note is resolved, the mark goes.
  const count = useStreamlineStore((s) => s.feedback.filter((f) => f.videoId === videoId && !f.resolvedAt).length)
  if (!count) return null
  return (
    <span className="flex items-center gap-0.5 text-[11px] text-text-muted flex-shrink-0" title={t('sl_feedback')}>
      <MessageSquare size={12} />
      {count}
    </span>
  )
}

/**
 * One step of a batch. A bar along its top (green done, colour current, grey
 * to come) makes the four read as one progress track; under it the step's
 * number or tick, its title, then what it needs.
 */
function StepPanel({
  n, state, title, children,
}: { n: number; state: StepState; title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 flex flex-col">
      <div
        className={`h-1 rounded-full mb-3 ${state === 'done' ? 'bg-emerald-500' : state === 'current' ? 'bg-primary' : 'bg-border'}`}
        aria-hidden
      />
      <div className="flex items-center gap-2 mb-3">
        <span
          className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 text-[10px] font-semibold ${
            state === 'done'
              ? 'bg-emerald-500 text-white'
              : state === 'current'
                ? 'bg-primary text-white'
                : 'bg-surface text-text-subtle border border-border'
          }`}
        >
          {state === 'done' ? <Check size={11} strokeWidth={3} /> : n}
        </span>
        <span
          className={`text-xs font-semibold truncate ${
            state === 'current' ? 'text-primary' : state === 'done' ? 'text-text-main' : 'text-text-muted'
          }`}
        >
          {title}
        </span>
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

/**
 * A date, chosen from a small calendar in the app's own style rather than the
 * browser's. Monday first; every day is a working day, so none is greyed.
 */
function DateField({
  value, month, approved, asPencil, onChange,
}: {
  value: string | null
  month: string
  approved?: boolean
  /** Opened from a small pencil (to change a date already approved) instead of a box. */
  asPencil?: boolean
  onChange: (date: string | null) => void
}) {
  const { t, dateLocale } = useT()
  const selected = value ? parseISO(value) : null
  // With no date yet, the calendar opens on the batch's own month.
  const startView = () => startOfMonth(selected ?? parseISO(month))
  const [open, setOpen] = useState(false)
  const [view, setView] = useState(startView)
  const [at, setAt] = useState<{ top: number; left: number } | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const outside = (e: MouseEvent) => {
      const target = e.target as Node
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    // Placed on the page, not inside the panel, so nothing clips it; a
    // scroll would leave it floating, so it closes instead.
    const scrolled = (e: Event) => {
      if (!panel.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', key)
    window.addEventListener('scroll', scrolled, true)
    return () => {
      document.removeEventListener('mousedown', outside)
      document.removeEventListener('keydown', key)
      window.removeEventListener('scroll', scrolled, true)
    }
  }, [open])

  const toggle = () => {
    if (open) return setOpen(false)
    const r = button.current?.getBoundingClientRect()
    // Below the field, or above it when the window has no room underneath.
    const height = 340
    if (r) {
      const top = r.bottom + 6 + height > window.innerHeight ? Math.max(8, r.top - 6 - height) : r.bottom + 6
      setAt({ top, left: Math.min(r.left, window.innerWidth - 272) })
    }
    setView(startView())
    setOpen(true)
  }
  const pick = (d: Date | null) => {
    onChange(d ? format(d, 'yyyy-MM-dd') : null)
    setOpen(false)
  }

  const days: Date[] = []
  for (
    let d = startOfWeek(startOfMonth(view), { weekStartsOn: 1 });
    d <= endOfWeek(endOfMonth(view), { weekStartsOn: 1 });
    d = addDays(d, 1)
  ) {
    days.push(d)
  }
  const today = new Date()

  return (
    <>
      {asPencil ? (
        <button
          ref={button}
          type="button"
          onClick={toggle}
          className="p-1 rounded text-emerald-700/70 hover:text-emerald-900 hover:bg-emerald-100 flex-shrink-0"
          title={t('sl_changeDate')}
        >
          <Pencil size={11} />
        </button>
      ) : (
      <button
        ref={button}
        type="button"
        onClick={toggle}
        className={`w-full h-9 flex items-center gap-2 px-2.5 rounded-lg border text-xs transition-colors ${
          approved ? 'justify-center bg-success-bg border-success/40 text-success' : 'bg-surface text-left'
        } ${open ? 'border-primary ring-2 ring-primary/20' : approved ? '' : 'border-border hover:border-primary/40'}`}
      >
        {!approved && <CalendarDays size={14} className={selected ? 'text-primary' : 'text-text-subtle'} />}
        <span className={`min-w-0 truncate ${selected ? `font-medium capitalize ${approved ? 'text-success' : 'text-text-main'}` : 'text-text-subtle'}`}>
          {selected ? format(selected, 'EEE, d MMM yyyy', dateLocale) : t('sl_chooseDate')}
        </span>
      </button>
      )}
      {open && at && (
        <div
          ref={panel}
          className="fixed z-50 w-64 rounded-xl border border-border bg-surface shadow-xl p-3"
          style={{ top: at.top, left: at.left }}
        >
          <div className="flex items-center justify-between mb-2">
            <button onClick={() => setView((v) => addMonths(v, -1))} className="p-1.5 rounded-md text-text-muted hover:bg-surface-2" title={t('sl_prev')}>
              <ChevronLeft size={14} />
            </button>
            <span className="text-sm font-semibold text-text-main capitalize">{format(view, 'MMMM yyyy', dateLocale)}</span>
            <button onClick={() => setView((v) => addMonths(v, 1))} className="p-1.5 rounded-md text-text-muted hover:bg-surface-2" title={t('sl_next')}>
              <ChevronRight size={14} />
            </button>
          </div>
          <div className="grid grid-cols-7 mb-1">
            {days.slice(0, 7).map((d) => (
              <span key={d.toISOString()} className="text-center text-[10px] font-medium uppercase text-text-subtle py-1">
                {format(d, 'EEEEEE', dateLocale)}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {days.map((d) => {
              const isSel = !!selected && isSameDay(d, selected)
              const isToday = isSameDay(d, today)
              const inMonth = isSameMonth(d, view)
              return (
                <button
                  key={d.toISOString()}
                  onClick={() => pick(d)}
                  className={`h-8 rounded-lg text-xs tabular-nums transition-colors ${
                    isSel
                      ? 'bg-primary text-white font-semibold'
                      : isToday
                        ? 'text-primary font-semibold ring-1 ring-inset ring-primary/40 hover:bg-primary-light'
                        : inMonth
                          ? 'text-text-main hover:bg-surface-2'
                          : 'text-text-subtle/50 hover:bg-surface-2'
                  }`}
                >
                  {format(d, 'd')}
                </button>
              )
            })}
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-border">
            <button onClick={() => pick(today)} className="px-2 py-1 rounded-md text-xs font-medium text-primary hover:bg-primary-light">
              {t('sl_dateToday')}
            </button>
            {selected && (
              <button onClick={() => pick(null)} className="px-2 py-1 rounded-md text-xs text-text-muted hover:bg-surface-2">
                {t('sl_clearDate')}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )
}

/** What the Drive folder gave: how many videos it linked, or why it could not. */
function DriveStatus({
  sync, busy, linked, total, onSync,
}: { sync: DriveSync | null; busy: boolean; linked: number; total: number; onSync: () => void }) {
  const { t } = useT()
  if (busy) return <p className="mt-1 text-[11px] text-text-muted">{t('sl_driveReading')}</p>
  const again = (
    <button onClick={onSync} className="ml-1.5 underline underline-offset-2 hover:no-underline">
      {t('sl_driveSyncAgain')}
    </button>
  )
  if (!sync) return <p className="mt-1 text-[11px] text-text-muted">{again}</p>
  if (sync.status === 'ok') {
    return (
      <p className="mt-1 text-[11px] text-text-muted">
        {t('sl_driveLinked').replace('{n}', String(linked)).replace('{total}', String(total))}
        {again}
      </p>
    )
  }
  const key: TranslationKey =
    sync.status === 'no_key'
      ? 'sl_driveNoKey'
      : sync.status === 'not_shared'
        ? 'sl_driveNotShared'
        : sync.status === 'bad_link'
          ? 'sl_driveBadLink'
          : sync.status === 'empty'
            ? 'sl_driveEmpty'
            : 'sl_driveFailed'
  return (
    <p className="mt-1 px-2 py-1 rounded-md bg-warning-bg text-warning text-[11px]">
      {t(key)}
      {sync.status === 'failed' && sync.message ? ` (${sync.message})` : ''}
      {again}
    </p>
  )
}

/** Files in the folder that no video took, each with a way to give it to one. */
function UnmatchedFiles({
  sync, videos, onAssign,
}: { sync: DriveSync | null; videos: StreamlineVideo[]; onAssign: (videoId: string, link: string) => void }) {
  const { t } = useT()
  if (!sync || sync.status !== 'ok' || !sync.files?.length) return null
  const used = new Set(videos.map((v) => v.url).filter(Boolean))
  const left = sync.files.filter((f) => !used.has(f.link))
  if (!left.length) return null
  return (
    <div className="mt-1.5 px-2 py-1.5 rounded-md bg-surface-2">
      <p className="text-[10px] font-medium text-text-muted mb-1">{t('sl_driveUnmatched')}</p>
      <ul className="space-y-1">
        {left.map((f) => (
          <li key={f.id} className="flex items-center gap-1.5 text-[11px]">
            <a href={f.link} target="_blank" rel="noreferrer" className="flex-1 min-w-0 truncate text-primary hover:underline" title={f.name}>
              {f.name}
            </a>
            <select
              value=""
              onChange={(e) => e.target.value && onAssign(e.target.value, f.link)}
              className="w-28 flex-shrink-0 px-1 py-0.5 rounded border border-border bg-bg text-[11px] text-text-main"
            >
              <option value="">{t('sl_driveAssign')}</option>
              {videos.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.position}. {v.title}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
    </div>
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
      // The pencil sits inside the box, so the box is as wide as every other.
      <div className="relative w-full min-w-0">
        <a
          href={value}
          target="_blank"
          rel="noreferrer"
          className="w-full h-9 flex items-center gap-2 min-w-0 pl-2.5 pr-10 rounded-lg border border-border bg-surface text-xs text-primary font-medium hover:border-primary/40"
          title={value}
        >
          <ExternalLink size={13} className="flex-shrink-0" />
          <span className="truncate">{label}</span>
        </a>
        <button
          onClick={() => {
            setDraft(value)
            setEditing(true)
          }}
          className="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-md text-text-subtle hover:text-text-main hover:bg-surface-2"
          title={t('ui_edit')}
        >
          <Pencil size={12} />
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

// ─── One video: approvals, rejection, editing notes ──────────────────────────────────────

function VideoDialog({
  video, number, reference, onClose,
}: { video: StreamlineVideo; number: number; reference: string | null; onClose: () => void }) {
  const { t, dateLocale } = useT()
  const { setApproval, addFeedback, setRejected, setVideoUrl, setNoteResolved, prepareSocialPost } = useStreamlineStore()
  const client = useStreamlineStore((s) => {
    const batch = s.batches.find((b) => b.id === video.batchId)
    return s.clients.find((c) => c.id === batch?.clientId)
  })
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [editingLink, setEditingLink] = useState(false)
  const allFeedback = useStreamlineStore((s) => s.feedback)
  const feedback = allFeedback.filter((f) => f.videoId === video.id)
  const employees = useEmployeeStore((s) => s.employees)
  const currentUser = useAuthStore((s) => s.currentUser)
  const [body, setBody] = useState('')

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
        onClick={async () => {
          await setApproval(video.id, kind, !at)
          // The client's approval makes the post: written from the content plan, then Innoweb Social's editor
          // opens on it for a person to check and schedule. Never again once it is scheduled or out. When it
          // cannot be made (client not linked, no video link yet), the pop-up says why instead of nothing.
          const ready = useStreamlineStore.getState().videos.find((v) => v.id === video.id)
          if (
            kind === 'external' && !at && ready?.externalApprovedAt &&
            !['scheduled', 'published', 'partial'].includes(ready.socialStatus ?? '')
          )
            prepareSocialPost(video.id)
        }}
        className={`flex-1 flex flex-col items-center justify-center px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
          at
            ? kind === 'internal'
              ? // The same amber as the list's "approved internally".
                'bg-[#F59E0B] text-white border-[#F59E0B] hover:bg-[#D97706]'
              : 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
            : 'border-border text-text-muted hover:border-primary/50 hover:text-text-main'
        }`}
      >
        <span className="flex items-center gap-1.5">
          <Check size={13} />
          {at ? doneLabel : label}
        </span>
        {/* The day it was approved, on its own line. */}
        {at && <span className="text-[10px] font-normal opacity-85 mt-0.5">{format(parseISO(at), 'd MMM yyyy', dateLocale)}</span>}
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
          <h3 className="flex-1 min-w-0 truncate px-2 py-1 text-text-main font-semibold text-base">{video.title}</h3>
          <button onClick={onClose} className="text-text-subtle hover:text-text-main p-1 rounded" title={t('ui_close')}>
            <X size={16} />
          </button>
        </div>

        {/* The reference from the content plan beside the new video, whose link is pasted here or
            filled by the batch's Drive folder. */}
        <div className="grid grid-cols-2 gap-2 mb-4">
          <div>
            <span className="block text-[11px] font-medium text-text-muted mb-1">{t('sl_reference')}</span>
            {reference ? (
              <a
                href={reference}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-2 text-xs text-text-main hover:text-primary"
              >
                <ExternalLink size={12} />
                {t('sl_open')}
              </a>
            ) : (
              <span className="block px-3 py-1.5 rounded-lg bg-surface-2 text-xs text-text-subtle text-center">{t('sl_noReference')}</span>
            )}
          </div>
          <div>
            <span className="flex items-center gap-1 text-[11px] font-medium text-text-muted mb-1">
              {t('sl_newVideo')}
              {video.url && !editingLink && (
                <button onClick={() => setEditingLink(true)} className="p-0.5 rounded text-text-subtle hover:text-text-main" title={t('ui_edit')}>
                  <Pencil size={10} />
                </button>
              )}
            </span>
            {video.url && !editingLink ? (
              <a
                href={video.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-light text-xs text-primary font-medium hover:underline"
              >
                <ExternalLink size={12} />
                {t('sl_open')}
              </a>
            ) : (
              // No link yet (or changing it): paste it here. The batch's Drive folder fills it too.
              <input
                autoFocus={editingLink}
                defaultValue={video.url ?? ''}
                placeholder={t('sl_pasteLink')}
                onBlur={(e) => {
                  const url = normaliseUrl(e.target.value)
                  if (url !== video.url) setVideoUrl(video.id, url)
                  setEditingLink(false)
                }}
                onPaste={(e) => {
                  const box = e.currentTarget
                  window.setTimeout(() => box.blur(), 0)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                  if (e.key === 'Escape') setEditingLink(false)
                }}
                className={`${inputCls} py-1.5`}
              />
            )}
          </div>
        </div>

        {video.rejectedAt ? (
          <div className="mb-4 flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
            <Ban size={13} className="flex-shrink-0" />
            <span className="flex-1">
              {t('sl_rejectedOn').replace('{date}', format(parseISO(video.rejectedAt), 'd MMM', dateLocale))} {t('sl_rejectedWaiting')}
            </span>
            <button onClick={() => setRejected(video.id, false)} className="flex items-center gap-1 underline underline-offset-2 hover:no-underline">
              <Undo2 size={12} />
              {t('sl_undoReject')}
            </button>
          </div>
        ) : rejecting ? (
          <form
            className="mb-4 space-y-2"
            onSubmit={(e) => {
              e.preventDefault()
              setRejected(video.id, true, reason).then(() => {
                setRejecting(false)
                setReason('')
              })
            }}
          >
            <textarea
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              placeholder={t('sl_rejectReason')}
              className="w-full px-3 py-2 rounded-lg border border-danger/40 bg-bg text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-danger/20 resize-none"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejecting(false)} className="px-2.5 py-1.5 rounded-lg border border-border text-xs text-text-muted">
                {t('ui_cancel')}
              </button>
              <button type="submit" className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-danger text-white text-xs font-medium">
                <Ban size={12} />
                {t('sl_reject')}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex gap-2 mb-4">
            {approval('internal')}
            {approval('external')}
            <button
              onClick={() => setRejecting(true)}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-border text-text-muted hover:border-danger/50 hover:text-danger"
            >
              <Ban size={13} />
              {t('sl_reject')}
            </button>
          </div>
        )}

        <SocialSection video={video} clientName={client?.name ?? ''} linked={!!client?.socialBrandId} />

        <h4 className="text-text-main text-sm font-medium mb-2">{t('sl_feedback')}</h4>
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2 mb-3">
          {feedback.length === 0 ? (
            <p className="text-xs text-text-subtle">{t('sl_noFeedback')}</p>
          ) : (
            // Open notes first, then the resolved ones, faded, each in the order written.
            [...feedback.filter((f) => !f.resolvedAt), ...feedback.filter((f) => f.resolvedAt)].map((f) => (
              <div
                key={f.id}
                className={`group px-3 py-2 rounded-lg ${f.resolvedAt ? 'bg-surface-2/50 opacity-60' : 'bg-surface-2'}`}
              >
                <div className="flex items-center gap-2 mb-0.5">
                  <p className="flex-1 min-w-0 text-[11px] text-text-subtle truncate">
                    {nameOf(f.authorId)} · {format(parseISO(f.createdAt), 'd MMM HH:mm', dateLocale)}
                    {f.resolvedAt && (
                      <span className="ml-1.5 inline-flex items-center gap-0.5 text-emerald-700 font-medium">
                        <Check size={10} />
                        {t('sl_noteResolved')}
                      </span>
                    )}
                  </p>
                  <button
                    onClick={() => setNoteResolved(f.id, !f.resolvedAt)}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium flex-shrink-0 transition-colors ${
                      f.resolvedAt
                        ? 'text-text-muted hover:bg-surface hover:text-text-main'
                        : 'text-emerald-700 hover:bg-emerald-50'
                    }`}
                  >
                    {f.resolvedAt ? <Undo2 size={11} /> : <Check size={11} />}
                    {f.resolvedAt ? t('sl_noteReopen') : t('sl_noteResolve')}
                  </button>
                </div>
                <p className={`text-sm whitespace-pre-wrap ${f.resolvedAt ? 'text-text-muted line-through decoration-text-subtle/40' : 'text-text-main'}`}>
                  {f.body}
                </p>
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

      </div>
    </div>
  )
}

// ─── The video's post in Innoweb Social ───────────────────────────────────────────────

function SocialSection({ video, clientName, linked }: { video: StreamlineVideo; clientName: string; linked: boolean }) {
  const { t, lang } = useT()
  const { prepareSocialPost, openSocialEditor, cancelSocialPost } = useStreamlineStore()
  const busy = useStreamlineStore((s) => s.busy[video.id] === 'social')
  const s = video.socialStatus === 'cancelled' ? null : video.socialStatus

  const btn = 'h-9 flex items-center justify-center gap-1.5 px-3 rounded-lg text-xs font-medium border transition-colors'
  let body: React.ReactNode
  if (!linked) {
    body = <p className="text-xs text-text-subtle">{t('soc_notLinked').replace('{client}', clientName)}</p>
  } else if (!s && !video.externalApprovedAt) {
    body = <p className="text-xs text-text-subtle">{t('soc_afterClient')}</p>
  } else if (!s) {
    body = (
      <button onClick={() => prepareSocialPost(video.id)} disabled={busy || !video.url} className={`${btn} w-full border-primary bg-primary text-white hover:bg-primary-dark disabled:opacity-50`}>
        {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
        {t('soc_prepare')}
      </button>
    )
  } else {
    const at = video.socialScheduledAt ? `${luandaTime(video.socialScheduledAt, lang)} (Luanda)` : ''
    const live = s === 'published' || s === 'partial'
    const tone =
      s === 'scheduled'
        ? 'bg-sky-50 border-sky-200 text-sky-800'
        : live
          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
          : s === 'failed'
            ? 'bg-red-50 border-red-200 text-red-700'
            : 'bg-surface-2 border-border text-text-muted'
    const label =
      s === 'scheduled'
        ? t('soc_scheduled').replace('{date}', at)
        : s === 'published'
          ? t('soc_published')
          : s === 'partial'
            ? t('soc_partial')
            : s === 'failed'
              ? t('soc_failed')
              : at
                ? t('soc_draftFor').replace('{date}', at)
                : t('soc_draft')
    body = (
      <div className="space-y-2">
        <div className={`flex items-start gap-2 px-3 py-2 rounded-lg border text-xs ${tone}`}>
          {s === 'scheduled' ? <CalendarClock size={13} className="mt-px flex-shrink-0" /> : live ? <Send size={13} className="mt-px flex-shrink-0" /> : s === 'failed' ? <AlertTriangle size={13} className="mt-px flex-shrink-0" /> : <Pencil size={12} className="mt-px flex-shrink-0" />}
          <span className="flex-1 min-w-0">
            <span className="font-medium">{label}</span>
            {video.socialError && (s === 'failed' || s === 'partial') && <span className="block mt-0.5 whitespace-pre-wrap">{video.socialError}</span>}
          </span>
        </div>
        <div className="flex gap-2">
          {live ? (
            video.socialUrl && (
              <a href={video.socialUrl} target="_blank" rel="noreferrer" className={`${btn} flex-1 border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700`}>
                <ExternalLink size={13} />
                {t('soc_viewPost')}
              </a>
            )
          ) : (
            <>
              <button onClick={() => openSocialEditor(video.id)} disabled={busy} className={`${btn} flex-1 border-primary bg-primary text-white hover:bg-primary-dark disabled:opacity-50`}>
                <Pencil size={12} />
                {t('soc_openEditor')}
              </button>
              <button
                onClick={() => {
                  if (window.confirm(t('soc_takeOffConfirm'))) cancelSocialPost(video.id)
                }}
                disabled={busy}
                className={`${btn} border-border text-text-muted hover:border-danger/50 hover:text-danger disabled:opacity-50`}
              >
                {busy ? <Loader2 size={13} className="animate-spin" /> : <X size={13} />}
                {t('soc_takeOff')}
              </button>
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="mb-4">
      <h4 className="text-text-main text-sm font-medium mb-2">{t('soc_post')}</h4>
      {body}
    </div>
  )
}
