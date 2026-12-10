import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { addMonths, format, parseISO, startOfMonth } from 'date-fns'
import {
  Ban, Check, ChevronLeft, ChevronRight, Download, ExternalLink, FileText, Pencil, Plus, Undo2, X, MessageSquare, Workflow,
} from 'lucide-react'
import { useT } from '../../i18n/useT'
import { useAuthStore } from '../../store/authStore'
import { useEmployeeStore } from '../../store/employeeStore'
import {
  useStreamlineStore, type DriveSync, type StreamlineClient, type StreamlineVideo,
} from '../../store/streamlineStore'
import type { TranslationKey } from '../../i18n/translations'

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

          {/* One row per batch, in date order: the earlier month first,
              and in each month its second half above its first. Each row
              runs left to right, one step after another. */}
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
  const { updateBatch, setApproval, setVideoUrl, syncDrive, pdfUrl } = useStreamlineStore()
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
              {/* Which box is which, once above the list. */}
              <div className="flex items-center gap-2 px-2 pb-0.5 text-[10px] text-text-subtle">
                <span className="flex-1" />
                <span className="w-10 text-center">{t('sl_colReference')}</span>
                <span className="w-24 text-center">{t('sl_colLink')}</span>
                <span className="w-9 text-center" title={t('sl_approveInternal')}>{t('sl_colInternal')}</span>
                <span className="w-9 text-center" title={t('sl_approveClient')}>{t('sl_colClient')}</span>
                <span className="w-6" />
              </div>
              <ol className="space-y-0.5">
                {videos.map((v, i) => (
                  <li
                    key={v.id}
                    className={`flex items-center gap-2 px-2 py-1 rounded-md text-xs transition-colors ${
                      v.rejectedAt ? 'bg-danger-bg' : 'hover:bg-surface-2'
                    }`}
                  >
                    {/* The title opens the video: editing notes, approvals, rejection. Titles come from the content plan. */}
                    <button
                      onClick={() => setOpenVideo(v.id)}
                      className="flex-1 min-w-0 flex items-center gap-2 text-left"
                      title={v.rejectedAt ? `${v.title}: ${t('sl_rejectedWaiting')}` : v.title}
                    >
                      <span className="text-text-subtle tabular-nums w-4 text-right flex-shrink-0">{i + 1}.</span>
                      <span className={`flex-1 min-w-0 truncate ${v.rejectedAt ? 'text-danger' : 'text-text-main'}`}>
                        {v.title}
                        {v.rejectedAt && <span className="ml-1 text-[10px] font-medium">· {t('sl_rejected')}</span>}
                      </span>
                      <NotesCount videoId={v.id} />
                    </button>
                    <span className="w-10 flex justify-center flex-shrink-0">
                      {referenceOf(v.position) ? (
                        <a
                          href={referenceOf(v.position)!}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-surface-2 text-[10px] text-text-muted hover:text-primary"
                          title={`${t('sl_reference')}: ${referenceOf(v.position)}`}
                        >
                          <ExternalLink size={10} />
                          {t('sl_refShort')}
                        </a>
                      ) : (
                        <span className="text-text-subtle">–</span>
                      )}
                    </span>
                    <span className="w-24 flex-shrink-0">
                      <VideoLink value={v.url} onSave={(url) => setVideoUrl(v.id, url)} />
                    </span>
                    <span className="w-9 flex justify-center">
                      <input
                        type="checkbox"
                        disabled={!!v.rejectedAt}
                        checked={!!v.internalApprovedAt}
                        onChange={(e) => setApproval(v.id, 'internal', e.target.checked)}
                        title={v.rejectedAt ? t('sl_rejectedWaiting') : v.internalApprovedAt ? t('sl_internalApproved') : t('sl_approveInternal')}
                        className="w-3.5 h-3.5 accent-primary cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                      />
                    </span>
                    <span className="w-9 flex justify-center">
                      <input
                        type="checkbox"
                        disabled={!!v.rejectedAt}
                        checked={!!v.externalApprovedAt}
                        onChange={(e) => setApproval(v.id, 'external', e.target.checked)}
                        title={v.rejectedAt ? t('sl_rejectedWaiting') : v.externalApprovedAt ? t('sl_clientApproved') : t('sl_approveClient')}
                        className="w-3.5 h-3.5 accent-success cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                      />
                    </span>
                    {/* Reject: opens the video to say what has to change. */}
                    <span className="w-6 flex justify-center">
                      <button
                        onClick={() => setOpenVideo(v.id)}
                        className={`p-0.5 rounded ${v.rejectedAt ? 'text-danger' : 'text-text-subtle hover:text-danger'}`}
                        title={v.rejectedAt ? t('sl_rejectedWaiting') : t('sl_reject')}
                      >
                        <Ban size={12} />
                      </button>
                    </span>
                  </li>
                ))}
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
          reference={referenceOf(video.position)}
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

/** The link to one video: a small box to paste it in, then an "open" link. */
function VideoLink({ value, onSave }: { value: string | null; onSave: (url: string | null) => void }) {
  const { t } = useT()
  const [editing, setEditing] = useState(false)
  if (value && !editing) {
    return (
      <span className="flex items-center gap-0.5">
        <a
          href={value}
          target="_blank"
          rel="noreferrer"
          className="flex-1 min-w-0 flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface-2 text-[11px] text-primary hover:underline"
          title={value}
        >
          <ExternalLink size={10} className="flex-shrink-0" />
          <span className="truncate">{t('sl_watch')}</span>
        </a>
        <button onClick={() => setEditing(true)} className="p-0.5 rounded text-text-subtle hover:text-text-main" title={t('ui_edit')}>
          <Pencil size={10} />
        </button>
      </span>
    )
  }
  const commit = (raw: string) => {
    const url = normaliseUrl(raw)
    if (url !== value) onSave(url)
    setEditing(false)
  }
  return (
    <input
      autoFocus={editing}
      defaultValue={value ?? ''}
      placeholder={t('sl_pasteLink')}
      onBlur={(e) => commit(e.target.value)}
      onPaste={(e) => {
        const box = e.currentTarget
        window.setTimeout(() => box.blur(), 0)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') setEditing(false)
      }}
      className="w-full px-1.5 py-0.5 rounded border border-border bg-bg text-[11px] text-text-main focus:outline-none focus:ring-1 focus:ring-primary/30"
    />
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
/** How many editing notes a video has: always shown, so the notes can be found. */
function NotesCount({ videoId }: { videoId: string }) {
  const { t } = useT()
  const count = useStreamlineStore((s) => s.feedback.filter((f) => f.videoId === videoId).length)
  return (
    <span
      className={`flex items-center gap-0.5 text-[10px] flex-shrink-0 ${count ? 'text-primary' : 'text-text-subtle'}`}
      title={t('sl_feedback')}
    >
      <MessageSquare size={10} />
      {count || ''}
    </span>
  )
}

// ─── One video: approvals, rejection, editing notes ──────────────────────────────────────

function VideoDialog({
  video, number, reference, onClose,
}: { video: StreamlineVideo; number: number; reference: string | null; onClose: () => void }) {
  const { t, dateLocale } = useT()
  const { setApproval, addFeedback, setRejected } = useStreamlineStore()
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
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
          <h3 className="flex-1 min-w-0 truncate px-2 py-1 text-text-main font-semibold text-base">{video.title}</h3>
          <button onClick={onClose} className="text-text-subtle hover:text-text-main p-1 rounded" title={t('ui_close')}>
            <X size={16} />
          </button>
        </div>

        {/* The reference from the content plan beside the new video. */}
        <div className="flex gap-2 mb-3">
          {reference ? (
            <a href={reference} target="_blank" rel="noreferrer" className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-surface-2 text-xs text-text-main hover:text-primary">
              <ExternalLink size={12} />
              {t('sl_reference')}
            </a>
          ) : (
            <span className="flex-1 px-3 py-2 rounded-lg bg-surface-2 text-xs text-text-subtle text-center">{t('sl_noReference')}</span>
          )}
          {video.url ? (
            <a href={video.url} target="_blank" rel="noreferrer" className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-primary-light text-xs text-primary font-medium hover:underline">
              <ExternalLink size={12} />
              {t('sl_newVideo')}
            </a>
          ) : (
            <span className="flex-1 px-3 py-2 rounded-lg bg-surface-2 text-xs text-text-subtle text-center">{t('sl_noVideoYet')}</span>
          )}
        </div>

        {video.rejectedAt ? (
          <div className="mb-4 flex items-center gap-2 px-3 py-2 rounded-lg bg-danger-bg text-danger text-xs">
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

      </div>
    </div>
  )
}

