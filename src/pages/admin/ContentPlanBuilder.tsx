import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import {
  AlertTriangle, ArrowLeft, Check, Download, ExternalLink, FileText, Image as ImageIcon, ImagePlus, Loader2, Plus,
  RefreshCw, Settings2, Sparkles, Trash2, X,
} from 'lucide-react'
import { useT } from '../../i18n/useT'
import { useArea } from '../../components/streamline/area'
import { designLists } from '../../components/streamline/designLists'
import type { TranslationKey } from '../../i18n/translations'
import {
  useStreamlineStore, PLAN_SIZE, type NeedItem, type PlanNeeds, type PlanTheme, type StreamlineClient,
  type StreamlinePlan, type StreamlinePlanVideo, type LinkedInPost,
} from '../../store/streamlineStore'

// What each video is for, and what it shows: fixed lists, so the PDF's
// legend and tags always read the same.
/** A list with the value already chosen in it, so changing a plan's design never blanks a video. */
const withCurrent = (list: string[], value: string | null) => (value && !list.includes(value) ? [...list, value] : list)
/** No purpose may cover more than this many videos of a plan. */
const MAX_PER_PURPOSE = 4

/** An Instagram post or reel address, the only kind the lookup can fetch. */
const isInstagramPost = (link: string) =>
  /^https?:\/\/(?:www\.|m\.)?instagram\.com\/(?:[A-Za-z0-9_.]+\/)?(?:p|reel|reels|tv)\/[A-Za-z0-9_-]+/i.test(link.trim())

const THEMES: { id: PlanTheme; label: string }[] = [
  { id: 'okulya', label: 'Okulya Café' },
  { id: 'bessangana', label: 'Bessangana' },
  { id: 'espaco-luanda', label: 'Espaço Luanda' },
  { id: 'sra-tasca', label: 'Sra. Tasca' },
  { id: 'oluango', label: 'Oluango Rentals' },
  { id: 'dermevet', label: 'DermeVet' },
  { id: 'cfmoto', label: 'CFMOTO Angola' },
]

/**
 * A second design a client's plans can be exported in, from the toggle by the
 * PDF button: DermeVet's plans in Prime Pet's. The client stays the same
 * everywhere else.
 */
const ALT_DESIGN: Partial<Record<PlanTheme, { id: PlanTheme; label: string }>> = {
  dermevet: { id: 'primepet', label: 'Prime Pet' },
}

/**
 * Clients whose videos may have no reference at all: the agency's own idea,
 * with only a description and why it works (DermeVet, the user's choice). The
 * AI judges those as strictly; the content-plan function has the same list.
 */
const ORIGINAL_OK: PlanTheme[] = ['dermevet']

/**
 * Clients whose plans can be exported part-finished (DermeVet, both its builds:
 * the user's choice, 2026-12-17). Only finished videos go in, the creative only
 * when finished, and page 1 can be written once any video is approved. Every
 * other client's plan needs everything approved first.
 */
const PARTIAL_OK: PlanTheme[] = ['dermevet']

/** A video, or the creative, with everything its PDF page shows. */
const finished = (v: StreamlinePlanVideo) => v.status === 'approved' && !!v.title && !!v.idea && !!v.why && !!v.needs && !!v.purpose

const inputCls =
  'w-full px-2.5 py-1.5 rounded-lg border border-border bg-bg text-xs text-text-main focus:outline-none focus:ring-2 focus:ring-primary/30'
const labelCls = 'block text-[11px] font-medium text-text-muted mb-1'
const btnPrimary =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary-dark transition-colors disabled:opacity-40 disabled:cursor-not-allowed'
const btnSecondary =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-text-main hover:bg-surface-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed'

/**
 * A text box that saves when it loses focus. Keyed on the stored value by
 * its callers' use of `key`, so an AI rewrite shows up straight away.
 */
function SavedField({
  value, onSave, multiline, rows = 3, placeholder, className, saveOnPaste,
}: {
  value: string
  onSave: (v: string) => void
  multiline?: boolean
  rows?: number
  placeholder?: string
  className?: string
  /** Save as soon as something is pasted, rather than when the box is left. */
  saveOnPaste?: boolean
}) {
  const commit = (v: string) => {
    if (v !== value) onSave(v)
  }
  return multiline ? (
    <textarea
      key={value}
      defaultValue={value}
      rows={rows}
      placeholder={placeholder}
      onBlur={(e) => commit(e.target.value)}
      className={`${inputCls} resize-y leading-relaxed ${className ?? ''}`}
    />
  ) : (
    <input
      key={value}
      defaultValue={value}
      placeholder={placeholder}
      onBlur={(e) => commit(e.target.value.trim())}
      onPaste={
        saveOnPaste
          ? (e) => {
              const box = e.currentTarget
              // After the paste has landed in the box.
              window.setTimeout(() => box.blur(), 0)
            }
          : undefined
      }
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      className={`${inputCls} ${className ?? ''}`}
    />
  )
}

/** The content plan builder for one batch: 8 videos and the creative, the AI's review, page 1, the PDF. */
export function ContentPlanBuilder() {
  const { clientId = '', month = '', half: halfParam = '1' } = useParams()
  const half = (halfParam === '2' ? 2 : 1) as 1 | 2
  const { t, lang, dateLocale } = useT()
  // Back to the Streamline page on whichever side this was opened from.
  const area = useArea()
  const loaded = useStreamlineStore((s) => s.loaded)
  const load = useStreamlineStore((s) => s.load)
  const openPlan = useStreamlineStore((s) => s.openPlan)
  const error = useStreamlineStore((s) => s.error)
  const clearError = useStreamlineStore((s) => s.clearError)
  const client = useStreamlineStore((s) => s.clients.find((c) => c.id === clientId))
  const batch = useStreamlineStore((s) =>
    s.batches.find((b) => b.clientId === clientId && b.month === month && b.half === half),
  )
  const plan = useStreamlineStore((s) => (batch ? s.plans.find((p) => p.batchId === batch.id) : undefined))
  const allPlanVideos = useStreamlineStore((s) => s.planVideos)
  // Everything in the plan: the videos, then the creative.
  const items = useMemo(
    () => (plan ? allPlanVideos.filter((v) => v.planId === plan.id).sort((a, b) => a.position - b.position) : []),
    [allPlanVideos, plan],
  )
  const videos = useMemo(() => items.filter((v) => v.kind !== 'creative'), [items])
  const creative = items.find((v) => v.kind === 'creative')
  const [showRules, setShowRules] = useState(false)

  useEffect(() => {
    if (!loaded) load()
  }, [loaded, load])

  // The plan, its 8 videos and the creative, made the first time the builder is opened.
  const opened = useRef(false)
  useEffect(() => {
    if (!loaded || !client || opened.current) return
    opened.current = true
    openPlan(client.id, month, half)
  }, [loaded, client, month, half, openPlan])

  const notRun = !!error && /does not exist|schema cache|relation/i.test(error)
  const monthDate = month ? parseISO(month) : new Date()

  const approved = items.filter((v) => v.status === 'approved').length
  // The plan-wide check: no purpose over 4 videos.
  const heavy = useMemo(() => {
    const counts = new Map<string, number>()
    for (const v of videos) if (v.purpose) counts.set(v.purpose, (counts.get(v.purpose) ?? 0) + 1)
    return [...counts].filter(([, n]) => n > MAX_PER_PURPOSE)
  }, [videos])

  return (
    <div className="animate-fade-in max-w-5xl">
      <Link to={`${area}/streamline`} className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-text-main mb-3">
        <ArrowLeft size={13} />
        {t('cp_back')}
      </Link>

      <div className="flex flex-wrap items-start gap-3 mb-5">
        <div className="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center flex-shrink-0">
          <FileText size={20} />
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-text-main font-semibold text-xl">
            {t('cp_title')}: {client?.name ?? '…'}
          </h1>
          <p className="text-text-muted text-sm">
            <span className="capitalize">{format(monthDate, 'MMMM yyyy', dateLocale)}</span> · {half === 1 ? t('sl_half1') : t('sl_half2')}
            {items.length > 0 &&
              ` · ${t('cp_approvedCount').replace('{n}', String(approved)).replace('{total}', String(items.length))}`}
          </p>
        </div>
        {client && (
          <button onClick={() => setShowRules(true)} className={btnSecondary}>
            <Settings2 size={13} />
            {t('cp_rules')}
          </button>
        )}
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-2 px-3 py-2 rounded-lg bg-danger/10 text-danger text-xs">
          <span className="flex-1">{notRun ? t('cp_notRun') : error}</span>
          <button onClick={clearError} className="p-0.5" title={t('ui_close')}>
            <X size={12} />
          </button>
        </div>
      )}

      {plan && client && (
        <div className="space-y-4">
          {plan.imported && (
            <p className="px-3 py-2 rounded-lg bg-surface-2 text-xs text-text-muted">{t('cp_imported')}</p>
          )}

          <RecordingCard plan={plan} recordingDate={batch?.recordingDate ?? null} />

          {heavy.map(([purpose, n]) => (
            <div key={purpose} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-warning-bg text-warning text-xs">
              <AlertTriangle size={13} className="flex-shrink-0" />
              {t('cp_purposeHeavy').replace('{purpose}', purpose).replace('{n}', String(n)).replace('{total}', String(videos.length))}
            </div>
          ))}

          {videos.map((v) => (
            <VideoSlot key={v.id} video={v} lang={lang} autoLookup={!plan.imported} />
          ))}
          {creative && <VideoSlot key={creative.id} video={creative} lang={lang} autoLookup={!plan.imported} />}
          <LinkedInCard plan={plan} />

          <PageOneCard plan={plan} videos={videos} partial={!!client.theme && PARTIAL_OK.includes(client.theme)} />
          <PdfCard
            client={client}
            plan={plan}
            videos={videos}
            creative={creative}
            month={month}
            half={half}
            recordingDate={batch?.recordingDate ?? null}
          />
        </div>
      )}

      {showRules && client && <RulesDialog client={client} onClose={() => setShowRules(false)} />}
    </div>
  )
}

// ─── Recording details ──────────────────────────────────────────────────────

function RecordingCard({ plan, recordingDate }: { plan: StreamlinePlan; recordingDate: string | null }) {
  const { t, dateLocale } = useT()
  const updatePlan = useStreamlineStore((s) => s.updatePlan)
  return (
    <section className="bg-surface rounded-xl border border-border p-4">
      <h2 className="text-sm font-semibold text-text-main mb-3">{t('cp_recording')}</h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div>
          <span className={labelCls}>{t('cp_date')}</span>
          <p className="text-xs text-text-main py-1.5">
            {recordingDate ? format(parseISO(recordingDate), 'EEEE, d MMM', dateLocale) : <span className="text-text-subtle">{t('cp_dateUnset')}</span>}
          </p>
        </div>
        <label>
          <span className={labelCls}>{t('cp_time')}</span>
          <SavedField value={plan.recordingTime ?? ''} onSave={(v) => updatePlan(plan.id, { recordingTime: v || null })} placeholder="08:30" />
        </label>
        <label>
          <span className={labelCls}>{t('cp_location')}</span>
          <SavedField value={plan.location ?? ''} onSave={(v) => updatePlan(plan.id, { location: v || null })} />
        </label>
        <label>
          <span className={labelCls}>{t('cp_videographer')}</span>
          <SavedField value={plan.videographer ?? ''} onSave={(v) => updatePlan(plan.id, { videographer: v || null })} />
        </label>
      </div>
    </section>
  )
}

// ─── One video ──────────────────────────────────────────────────────────────

function StatusChip({ video, busy }: { video: StreamlinePlanVideo; busy?: string }) {
  const { t } = useT()
  if (busy) {
    const key: TranslationKey =
      busy === 'review'
        ? 'cp_reviewing'
        : busy === 'approve'
          ? 'cp_approving'
          : busy === 'lookup'
            ? video.kind === 'creative'
              ? 'cp_lookingUpPost'
              : 'cp_lookingUp'
            : busy === 'frame'
              ? 'cp_takingFrame'
              : 'cp_rewriting'
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-light text-primary text-[11px] font-medium">
        <Loader2 size={11} className="animate-spin" />
        {t(key)}
      </span>
    )
  }
  if (video.status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-bg text-success text-[11px] font-medium">
        <Check size={11} />
        {video.approvedBy ? t('cp_status_person') : t('cp_status_ai')}
      </span>
    )
  }
  if (video.status === 'refused') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-danger-bg text-danger text-[11px] font-medium">
        <X size={11} />
        {t('cp_status_refused')}
      </span>
    )
  }
  return <span className="px-2 py-0.5 rounded-full bg-surface-2 text-text-muted text-[11px] font-medium">{t('cp_status_draft')}</span>
}

function Frame({ video }: { video: StreamlinePlanVideo }) {
  const { t } = useT()
  const frameUrl = useStreamlineStore((s) => s.frameUrl)
  const uploadFrame = useStreamlineStore((s) => s.uploadFrame)
  const [url, setUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const path = video.screenshotPath
  // A video's frame is 9:16; the creative's picture keeps its own shape.
  const creative = video.kind === 'creative'
  const shown = !!(path && url)
  const slides = creative && video.coverSource === 'cover' && video.lookup?.mediaType === 'carousel' ? video.lookup.slides ?? 0 : 0

  useEffect(() => {
    let live = true
    if (path) frameUrl(path).then((u) => live && setUrl(u))
    return () => {
      live = false
    }
  }, [path, frameUrl])

  const take = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    await uploadFrame(video.id, file)
    setUploading(false)
  }

  return (
    <div className="w-[118px] flex-shrink-0">
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          take(e.dataTransfer.files[0])
        }}
        className={`relative w-[118px] ${creative ? (shown ? '' : 'aspect-[4/5]') : 'aspect-[9/16]'} rounded-lg overflow-hidden border flex items-center justify-center text-center transition-colors ${
          over ? 'border-primary bg-primary-light' : 'border-dashed border-border bg-surface-2 hover:border-primary/50'
        }`}
        title={t(creative ? 'cp_creativeFrameHint' : 'cp_frameHint')}
      >
        {shown && creative ? (
          <img src={url!} alt="" className="block w-full h-auto" />
        ) : shown ? (
          <img src={url!} alt="" className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-1.5 px-2 text-[10px] text-text-subtle leading-snug">
            <ImagePlus size={18} />
            {t(creative ? 'cp_creativeFrameHint' : 'cp_frameHint')}
          </span>
        )}
        {slides > 1 && (
          <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded-full bg-black/60 text-white text-[9px] font-semibold">
            1/{slides}
          </span>
        )}
        {uploading && (
          <span className="absolute inset-0 bg-black/40 flex items-center justify-center">
            <Loader2 size={18} className="animate-spin text-white" />
          </span>
        )}
      </button>
      {/* Where the picture came from: a frame can differ from the reel's own cover. */}
      {path && video.coverSource && (
        <p
          className={`mt-1 text-center text-[10px] font-medium ${video.coverSource === 'frame' ? 'text-warning' : 'text-text-subtle'}`}
          title={video.coverSource === 'frame' ? t('cp_coverFrameHint') : undefined}
        >
          {video.coverSource === 'cover'
            ? creative
              ? slides > 1
                ? t('cp_carousel').replace('{n}', String(slides))
                : t('cp_coverPost')
              : t('cp_coverReel')
            : video.coverSource === 'frame'
              ? t('cp_coverFrame')
              : t('cp_coverScreenshot')}
        </p>
      )}
      <button type="button" onClick={() => input.current?.click()} className="mt-0.5 w-full text-[11px] text-primary hover:underline">
        {path ? t('cp_replace') : t('cp_upload')}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          take(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </div>
  )
}

function VideoSlot({ video, lang, autoLookup }: { video: StreamlinePlanVideo; lang: string; autoLookup: boolean }) {
  const { t } = useT()
  const update = useStreamlineStore((s) => s.updatePlanVideo)
  const runAi = useStreamlineStore((s) => s.runAi)
  const lookupReel = useStreamlineStore((s) => s.lookupReel)
  const busy = useStreamlineStore((s) => s.busy[video.id])
  const save = (patch: Parameters<typeof update>[1]) => update(video.id, patch)
  // The purposes and subjects of the design the plan is exported in.
  const design = useStreamlineStore((s) => {
    const plan = s.plans.find((p) => p.id === video.planId)
    const batch = plan ? s.batches.find((b) => b.id === plan.batchId) : undefined
    const client = batch ? s.clients.find((c) => c.id === batch.clientId) : undefined
    return plan?.design ?? client?.theme ?? null
  })
  const lists = designLists(design)
  const clientTheme = useStreamlineStore((s) => {
    const plan = s.plans.find((p) => p.id === video.planId)
    const batch = plan ? s.batches.find((b) => b.id === plan.batchId) : undefined
    return (batch ? s.clients.find((c) => c.id === batch.clientId)?.theme : null) ?? null
  })
  const linkOptional = !!clientTheme && ORIGINAL_OK.includes(clientTheme)
  // No link where it is allowed: the agency's own idea.
  const original = linkOptional && !video.link.trim()
  // A new Instagram link is looked up straight away: cover, account, likes.
  const autoTried = useRef(false)
  useEffect(() => {
    if (autoTried.current || busy || !autoLookup) return
    // Only a video still being worked on: never history, never an approved one.
    if (video.status !== 'draft') return
    if (!isInstagramPost(video.link) || video.lookup || video.screenshotPath) return
    autoTried.current = true
    lookupReel(video.id)
  }, [video.link, video.lookup, video.screenshotPath, video.status, video.id, busy, autoLookup, lookupReel])
  const saveLink = async (link: string) => {
    await save({ link })
    if (isInstagramPost(link)) await lookupReel(video.id)
  }

  const ready =
    (original || (!!video.link.trim() && !!video.screenshotPath)) &&
    !!video.purpose && !!video.subject && !!video.description.trim() && !!video.analysis.trim()
  const refusals = video.verdict?.refusals ?? []
  const warnings = video.verdict?.warnings ?? []
  const showFinal = video.status === 'approved' || !!video.title
  const creative = video.kind === 'creative'

  return (
    <section
      className={`bg-surface rounded-xl border p-4 ${
        video.status === 'approved' ? 'border-success/40' : video.status === 'refused' ? 'border-danger/40' : 'border-border'
      }`}
    >
      <div className={`flex items-center gap-2 ${creative ? 'mb-1' : 'mb-3'}`}>
        <span className="w-6 h-6 rounded-full bg-primary text-white text-[11px] font-semibold flex items-center justify-center">
          {creative ? <ImageIcon size={12} /> : video.position}
        </span>
        <h3 className="text-sm font-semibold text-text-main flex-1 min-w-0 truncate">
          {creative
            ? video.title
              ? `${t('cp_creative')}: ${video.title}`
              : t('cp_creative')
            : video.title || t('cp_video').replace('{n}', String(video.position))}
        </h3>
        <StatusChip video={video} busy={busy} />
      </div>
      {creative && <p className="mb-3 ml-8 text-[11px] text-text-muted">{t('cp_creativeHint')}</p>}

      <div className="flex gap-4">
        <Frame video={video} />

        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_150px_150px] gap-2">
            <label>
              <span className={labelCls}>{t(linkOptional ? 'cp_linkOptional' : 'cp_link')}</span>
              <div className="flex items-center gap-1">
                <SavedField
                  value={video.link}
                  onSave={saveLink}
                  saveOnPaste
                  placeholder={creative ? 'https://www.instagram.com/p/…' : 'https://www.instagram.com/reel/…'}
                />
                {video.link && (
                  <a href={video.link} target="_blank" rel="noreferrer" className="p-1.5 rounded-md text-text-subtle hover:text-primary hover:bg-surface-2 flex-shrink-0" title={video.link}>
                    <ExternalLink size={13} />
                  </a>
                )}
              </div>
            </label>
            <label>
              <span className={labelCls}>{t('cp_purpose')}</span>
              <select value={video.purpose ?? ''} onChange={(e) => save({ purpose: e.target.value || null })} className={inputCls}>
                <option value="">{t('cp_choose')}</option>
                {withCurrent(lists.purposes, video.purpose).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className={labelCls}>{t('cp_subject')}</span>
              <select value={video.subject ?? ''} onChange={(e) => save({ subject: e.target.value || null })} className={inputCls}>
                <option value="">{t('cp_choose')}</option>
                {withCurrent(lists.subjects, video.subject).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <LookupLine video={video} busy={busy} onRetry={() => lookupReel(video.id)} />
          {/* Any Instagram link whose picture is not the reel's own cover yet can fetch it. */}
          {isInstagramPost(video.link) && video.coverSource !== 'cover' && !video.lookup && !busy && (
            <button onClick={() => lookupReel(video.id)} className={btnSecondary}>
              <ImagePlus size={13} />
              {t(creative ? 'cp_fetchPicture' : 'cp_fetchCover')}
            </button>
          )}

          {original && <p className="text-[11px] text-text-muted">{t('cp_originalHint')}</p>}
          <label className="block">
            <span className={labelCls}>{t('cp_description')}</span>
            <SavedField multiline rows={4} value={video.description} onSave={(v) => save({ description: v })} />
          </label>
          <label className="block">
            <span className={labelCls}>{t('cp_analysis')}</span>
            <SavedField multiline rows={3} value={video.analysis} onSave={(v) => save({ analysis: v })} />
          </label>

          {/* The AI's verdict. */}
          {video.status === 'refused' && refusals.length > 0 && (
            <div className="px-3 py-2 rounded-lg bg-danger-bg text-danger text-xs">
              <p className="font-semibold mb-1">{t('cp_refusals')}</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {refusals.map((r, i) => (
                  <li key={i}>{r.reason}</li>
                ))}
              </ul>
            </div>
          )}
          {warnings.length > 0 && (
            <div className="px-3 py-2 rounded-lg bg-warning-bg text-warning text-xs">
              <p className="font-semibold mb-1">{t('cp_warnings')}</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {warnings.map((w, i) => (
                  <li key={i}>{w.message}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {video.status !== 'approved' && (
              <button
                onClick={() => runAi('review', video.id, lang)}
                disabled={!ready || !!busy}
                className={btnPrimary}
                title={ready ? undefined : t(linkOptional ? 'cp_reviewNeedsOriginal' : 'cp_reviewNeeds')}
              >
                <Sparkles size={13} />
                {t('cp_review')}
              </button>
            )}
            {video.status === 'refused' && (
              <button onClick={() => runAi('approve', video.id)} disabled={!!busy} className={btnSecondary}>
                <Check size={13} />
                {t('cp_approveAnyway')}
              </button>
            )}
            {!ready && video.status === 'draft' && (
              <span className="text-[11px] text-text-subtle">{t(linkOptional ? 'cp_reviewNeedsOriginal' : 'cp_reviewNeeds')}</span>
            )}
          </div>

          {/* What goes in the PDF: the AI's rewrite, still editable. */}
          {showFinal && (
            <div className="mt-2 pt-3 border-t border-border space-y-2">
              <div className="flex items-center gap-2">
                <p className="text-xs font-semibold text-text-main flex-1">{t('cp_final')}</p>
                {video.status === 'approved' && (
                  <button onClick={() => runAi('rewrite', video.id)} disabled={!!busy} className={btnSecondary}>
                    <RefreshCw size={12} />
                    {t('cp_rewrite')}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr] gap-2">
                <label>
                  <span className={labelCls}>{t('cp_fTitle')}</span>
                  <SavedField value={video.title} onSave={(v) => save({ title: v })} />
                </label>
                <label>
                  <span className={labelCls}>{t('cp_fAccount')}</span>
                  <SavedField value={video.account} onSave={(v) => save({ account: v })} />
                </label>
                <label>
                  <span className={labelCls}>
                    {t('cp_fMetric')}
                    {video.lookup?.likesHidden && <span className="ml-1 text-warning">· {t('cp_likesHidden')}</span>}
                  </span>
                  <SavedField value={video.metric} onSave={(v) => save({ metric: v })} placeholder="2.512 gostos" />
                </label>
              </div>
              <label className="block">
                <span className={labelCls}>A ideia.</span>
                <SavedField multiline rows={3} value={video.idea} onSave={(v) => save({ idea: v })} />
              </label>
              <label className="block">
                <span className={labelCls}>Porque funciona.</span>
                <SavedField multiline rows={3} value={video.why} onSave={(v) => save({ why: v })} />
              </label>
              <label className="block">
                <span className={labelCls}>Precisamos de</span>
                <SavedField multiline rows={2} value={video.needs} onSave={(v) => save({ needs: v })} />
              </label>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/** What the reel lookup found, what it cost, or why it did not work. */
function LookupLine({ video, busy, onRetry }: { video: StreamlinePlanVideo; busy?: string; onRetry: () => void }) {
  const { t, dateLocale } = useT()
  const lookup = video.lookup
  if (!lookup || busy === 'lookup' || busy === 'frame') return null
  const creative = video.kind === 'creative'

  const retry = isInstagramPost(video.link) ? (
    <button onClick={onRetry} disabled={!!busy} className="ml-1.5 underline underline-offset-2 hover:no-underline disabled:opacity-40">
      {t('cp_lookupAgain')}
    </button>
  ) : null
  const cost =
    typeof lookup.costUsd === 'number' ? ` · ${t('cp_lookupCost').replace('{cost}', `$${lookup.costUsd.toFixed(4)}`)}` : ''

  if (lookup.status === 'ok') {
    return (
      <p className="text-[11px] text-text-muted">
        <Check size={11} className="inline -mt-0.5 mr-1 text-success" />
        {t(creative ? 'cp_lookedUpPost' : 'cp_lookedUp')}: <span className="font-medium text-text-main">@{lookup.username}</span>
        {creative && lookup.mediaType === 'carousel' && (lookup.slides ?? 0) > 1
          ? ` · ${t('cp_carousel').replace('{n}', String(lookup.slides))}`
          : ''}
        {' · '}
        {lookup.likesHidden ? t('cp_likesHidden') : video.metric}
        {lookup.at ? ` · ${format(parseISO(lookup.at), 'd MMM, HH:mm', dateLocale)}` : ''}
        {cost}
        {retry}
      </p>
    )
  }
  const key: TranslationKey =
    lookup.status === 'no_token'
      ? 'cp_lookupNoToken'
      : lookup.status === 'not_found'
        ? creative
          ? 'cp_lookupNotFoundPost'
          : 'cp_lookupNotFound'
        : lookup.status === 'no_cover'
          ? creative
            ? 'cp_lookupNoPicture'
            : 'cp_lookupNoCover'
          : lookup.status === 'bad_link'
            ? 'cp_lookupBadLink'
            : 'cp_lookupFailed'
  return (
    <div className="px-3 py-2 rounded-lg bg-warning-bg text-warning text-[11px]">
      <AlertTriangle size={12} className="inline -mt-0.5 mr-1" />
      {t(key)}
      {lookup.status === 'failed' && lookup.message ? ` (${lookup.message})` : ''}
      {cost}
      {retry}
    </div>
  )
}

// ─── Page 1: note, summary, needs ───────────────────────────────────────────

const NEED_GROUPS: { key: keyof PlanNeeds; label: TranslationKey }[] = [
  { key: 'pessoas', label: 'cp_needPessoas' },
  { key: 'produtos', label: 'cp_needProdutos' },
  { key: 'espaco', label: 'cp_needEspaco' },
]

const parseVideos = (s: string) =>
  s
    .split(/[^0-9]+/)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .sort((a, b) => a - b)

/** The plan's four LinkedIn posts: a title, and what the image shows and what the post is about. */
function LinkedInCard({ plan }: { plan: StreamlinePlan }) {
  const { t } = useT()
  const updatePlan = useStreamlineStore((s) => s.updatePlan)
  const posts: LinkedInPost[] = Array.from({ length: 4 }, (_, i) => plan.linkedin[i] ?? { title: '', description: '' })
  const save = (i: number, patch: Partial<LinkedInPost>) =>
    updatePlan(plan.id, { linkedin: posts.map((p, j) => (j === i ? { ...p, ...patch } : p)) })

  return (
    <section className="bg-surface rounded-xl border border-border p-4">
      <h2 className="text-sm font-semibold text-text-main">LinkedIn</h2>
      <p className="mt-0.5 mb-3 text-[11px] text-text-muted">{t('cp_linkedinHint')}</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {posts.map((p, i) => (
          <div key={i} className="rounded-lg border border-border p-3 space-y-2">
            <p className="text-xs font-semibold text-text-main">{t('cp_linkedinPost').replace('{n}', String(i + 1))}</p>
            <SavedField value={p.title} onSave={(v) => save(i, { title: v })} placeholder={t('cp_linkedinTitle')} />
            <SavedField multiline rows={3} value={p.description} onSave={(v) => save(i, { description: v })} placeholder={t('cp_linkedinDesc')} />
          </div>
        ))}
      </div>
    </section>
  )
}

function PageOneCard({ plan, videos, partial }: { plan: StreamlinePlan; videos: StreamlinePlanVideo[]; partial: boolean }) {
  const { t } = useT()
  const updatePlan = useStreamlineStore((s) => s.updatePlan)
  const runAi = useStreamlineStore((s) => s.runAi)
  const busy = useStreamlineStore((s) => s.busy[plan.id])
  // Every video approved, or, where a plan can be part-finished, at least one: the AI writes from the approved ones.
  const allApproved = partial
    ? videos.some((v) => v.status === 'approved' && v.title)
    : videos.length > 0 && videos.every((v) => v.status === 'approved' && v.title)
  const needs: PlanNeeds = plan.needs ?? { pessoas: [], produtos: [], espaco: [] }

  const saveNeeds = (key: keyof PlanNeeds, items: NeedItem[]) => updatePlan(plan.id, { needs: { ...needs, [key]: items } })

  return (
    <section className="bg-surface rounded-xl border border-border p-4 space-y-3">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-semibold text-text-main flex-1">{t('cp_page1')}</h2>
        <button
          onClick={() => runAi('summary', plan.id)}
          disabled={!allApproved || !!busy}
          className={btnPrimary}
          title={allApproved ? undefined : t(partial ? 'cp_summaryNeedsOne' : 'cp_summaryNeeds')}
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
          {busy ? t('cp_writing') : t('cp_writeSummary')}
        </button>
      </div>
      <label className="block">
        <span className={labelCls}>{t('cp_summary')}</span>
        <SavedField multiline rows={4} value={plan.summary} onSave={(v) => updatePlan(plan.id, { summary: v })} />
      </label>
      <label className="block">
        <span className={labelCls}>{t('cp_note')}</span>
        <SavedField value={plan.note} onSave={(v) => updatePlan(plan.id, { note: v })} placeholder={t('cp_notePlaceholder')} />
      </label>

      <div>
        <p className={labelCls}>{t('cp_needs')}</p>
        <div className="rounded-lg border border-border divide-y divide-border">
          {NEED_GROUPS.map(({ key, label }) => {
            const items = needs[key] ?? []
            return (
              <div key={key} className="flex gap-3 p-2.5">
                <span className="w-20 flex-shrink-0 text-xs font-semibold text-text-main pt-1.5">{t(label)}</span>
                <div className="flex-1 min-w-0 space-y-1.5">
                  {items.map((item, i) => (
                    <div key={`${i}-${item.text}`} className="flex items-center gap-1.5">
                      <SavedField
                        value={item.text}
                        onSave={(v) => saveNeeds(key, items.map((x, j) => (j === i ? { ...x, text: v } : x)).filter((x) => x.text))}
                      />
                      <SavedField
                        className="!w-32 flex-shrink-0"
                        value={item.videos.join(', ')}
                        placeholder={t('cp_needVideos')}
                        onSave={(v) => saveNeeds(key, items.map((x, j) => (j === i ? { ...x, videos: parseVideos(v) } : x)))}
                      />
                      <button
                        onClick={() => saveNeeds(key, items.filter((_, j) => j !== i))}
                        className="p-1.5 rounded-md text-text-subtle hover:text-danger hover:bg-surface-2 flex-shrink-0"
                        title={t('ui_delete')}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  <button
                    onClick={() => saveNeeds(key, [...items, { text: '…', videos: [] }])}
                    className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                  >
                    <Plus size={11} />
                    {t('cp_addNeed')}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

// ─── The PDF ────────────────────────────────────────────────────────────────

function PdfCard({
  client, plan, videos, creative, month, half, recordingDate,
}: {
  client: StreamlineClient
  plan: StreamlinePlan
  videos: StreamlinePlanVideo[]
  /** The creative's page, after the videos. Imported plans have none. */
  creative: StreamlinePlanVideo | undefined
  month: string
  half: 1 | 2
  recordingDate: string | null
}) {
  const { t, dateLocale } = useT()
  const frameUrl = useStreamlineStore((s) => s.frameUrl)
  const savePdf = useStreamlineStore((s) => s.savePdf)
  const pdfUrl = useStreamlineStore((s) => s.pdfUrl)
  const [building, setBuilding] = useState(false)
  const [buildError, setBuildError] = useState<string | null>(null)

  const partial = !!client.theme && PARTIAL_OK.includes(client.theme)
  const all = creative ? [...videos, creative] : videos
  // Part-finished: only what is finished goes in; a missing video's page and an unfinished creative's are left out.
  const items = partial ? all.filter(finished) : all
  const skipped = partial ? all.filter((v) => !finished(v)) : []
  const canBuild =
    !!client.theme &&
    !!plan.summary.trim() &&
    (partial
      ? items.some((v) => v.kind !== 'creative')
      : videos.length >= (plan.imported ? 1 : PLAN_SIZE) && (plan.imported || !!creative) && items.every(finished))

  const updatePlan = useStreamlineStore((s) => s.updatePlan)
  // The design this plan is exported in: the client's own, or its second one.
  const alt = client.theme ? ALT_DESIGN[client.theme] : undefined
  const design = (alt && plan.design === alt.id ? alt.id : client.theme) ?? null
  const altOn = !!alt && design === alt.id
  // The name on the PDF and its file: the second design's own brand.
  const pdfName = altOn ? alt!.label : client.name

  const fileName = async () => (await import('../../components/streamline/planPdf')).planFileName(pdfName, month, half)

  const build = async () => {
    if (!client.theme || !design) return
    setBuilding(true)
    setBuildError(null)
    try {
      const { buildPlanPdf, loadPicture, planFileName } = await import('../../components/streamline/planPdf')
      const withFrames = await Promise.all(
        items.map(async (v) => {
          const url = v.screenshotPath ? await frameUrl(v.screenshotPath) : null
          const picture = url ? await loadPicture(url) : null
          // What the post is, only while the picture is the post's own.
          const post = v.coverSource === 'cover' ? v.lookup : null
          return {
            kind: v.kind,
            frameWidth: picture?.width,
            frameHeight: picture?.height,
            mediaType: post?.mediaType,
            slides: post?.slides,
            position: v.position,
            title: v.title,
            purpose: v.purpose ?? '',
            subject: v.subject ?? '',
            idea: v.idea,
            why: v.why,
            needs: v.needs,
            account: v.account,
            metric: v.metric,
            link: v.link,
            frame: picture?.src ?? null,
          }
        }),
      )
      const blob = await buildPlanPdf({
        theme: design,
        clientName: altOn ? pdfName : client.theme === 'bessangana' ? 'Bessangana' : client.name,
        month,
        recordingDate,
        time: plan.recordingTime ?? '',
        location: plan.location ?? '',
        videographer: plan.videographer ?? '',
        summary: plan.summary,
        note: plan.note,
        needs: plan.needs,
        videos: withFrames,
        linkedin: plan.linkedin.filter((p) => p.title.trim() || p.description.trim()),
      })
      await savePdf(plan.id, blob, planFileName(pdfName, month, half))
    } catch (e) {
      console.warn('[content plan] PDF failed:', e)
      setBuildError((e as Error).message || String(e))
    } finally {
      setBuilding(false)
    }
  }

  const open = async (download: boolean) => {
    if (!plan.pdfPath) return
    const url = await pdfUrl(plan.pdfPath, download ? await fileName() : undefined)
    if (url) window.open(url, '_blank', 'noopener')
  }

  return (
    <section className="bg-surface rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold text-text-main flex-1">PDF</h2>
        {alt && (
          // Left: the client's own design (the usual one). Right: the second one.
          <div className="flex items-center gap-2 mr-1 text-xs">
            <span className={altOn ? 'text-text-muted' : 'font-semibold text-text-main'}>{THEMES.find((x) => x.id === client.theme)?.label}</span>
            <button
              type="button"
              role="switch"
              aria-checked={altOn}
              aria-label={t('cp_designToggle').replace('{name}', alt.label)}
              title={t('cp_designToggle').replace('{name}', alt.label)}
              disabled={building}
              onClick={() => updatePlan(plan.id, { design: altOn ? null : alt.id })}
              className={`relative w-9 h-5 rounded-full flex-shrink-0 transition-colors disabled:opacity-60 ${altOn ? 'bg-primary' : 'bg-border'}`}
            >
              <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${altOn ? 'translate-x-4' : ''}`} />
            </button>
            <span className={altOn ? 'font-semibold text-text-main' : 'text-text-muted'}>{alt.label}</span>
          </div>
        )}
        {plan.pdfPath && (
          <>
            <button onClick={() => open(false)} className={btnSecondary}>
              <ExternalLink size={13} />
              {t('cp_open')}
            </button>
            <button onClick={() => open(true)} className={btnSecondary}>
              <Download size={13} />
              {t('cp_download')}
            </button>
          </>
        )}
        <button onClick={build} disabled={!canBuild || building} className={btnPrimary} title={canBuild ? undefined : t(partial ? 'cp_buildNeedsOne' : 'cp_buildNeeds')}>
          {building ? <Loader2 size={13} className="animate-spin" /> : <FileText size={13} />}
          {building ? t('cp_building') : plan.pdfPath ? t('cp_rebuildPdf') : t('cp_buildPdf')}
        </button>
      </div>
      {!canBuild && <p className="mt-2 text-[11px] text-text-subtle">{t(partial ? 'cp_buildNeedsOne' : 'cp_buildNeeds')}</p>}
      {canBuild && skipped.length > 0 && (
        <p className="mt-2 text-[11px] text-text-muted">
          {t('cp_leftOut').replace(
            '{list}',
            skipped.map((v) => (v.kind === 'creative' ? t('cp_creative') : String(v.position))).join(', '),
          )}
        </p>
      )}
      {plan.pdfBuiltAt && (
        <p className="mt-2 text-[11px] text-text-muted">
          {t('cp_builtOn').replace('{date}', format(parseISO(plan.pdfBuiltAt), 'd MMM, HH:mm', dateLocale))}
        </p>
      )}
      {buildError && <p className="mt-2 text-[11px] text-danger">{buildError}</p>}
    </section>
  )
}

// ─── The client's rules, facts and design ───────────────────────────────────

function RulesDialog({ client, onClose }: { client: StreamlineClient; onClose: () => void }) {
  const { t } = useT()
  const updateClient = useStreamlineStore((s) => s.updateClient)
  const [rules, setRules] = useState(client.rules)
  const [facts, setFacts] = useState(client.facts)
  const [theme, setTheme] = useState<PlanTheme | ''>(client.theme ?? '')
  const [time, setTime] = useState(client.defaultTime ?? '')
  const [location, setLocation] = useState(client.defaultLocation ?? '')
  const [videographer, setVideographer] = useState(client.defaultVideographer ?? '')

  const save = async () => {
    await updateClient(client.id, {
      rules: rules.trim(),
      facts: facts.trim(),
      theme: theme || null,
      defaultTime: time.trim() || null,
      defaultLocation: location.trim() || null,
      defaultVideographer: videographer.trim() || null,
    })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface rounded-xl border border-border w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-text-main flex-1">
            {client.name}: {t('cp_rules').toLowerCase()}
          </h2>
          <button onClick={onClose} className="p-1 rounded text-text-subtle hover:bg-surface-2" title={t('ui_close')}>
            <X size={16} />
          </button>
        </div>
        <label className="block">
          <span className={labelCls}>{t('cp_rulesLabel')}</span>
          <textarea value={rules} onChange={(e) => setRules(e.target.value)} rows={4} className={`${inputCls} resize-y`} />
        </label>
        <label className="block">
          <span className={labelCls}>{t('cp_factsLabel')}</span>
          <textarea value={facts} onChange={(e) => setFacts(e.target.value)} rows={6} className={`${inputCls} resize-y`} />
        </label>
        <label className="block">
          <span className={labelCls}>{t('cp_design')}</span>
          <select value={theme} onChange={(e) => setTheme(e.target.value as PlanTheme | '')} className={inputCls}>
            <option value="">{t('cp_noDesign')}</option>
            {THEMES.map((th) => (
              <option key={th.id} value={th.id}>
                {th.label}
              </option>
            ))}
          </select>
        </label>
        <div>
          <span className={labelCls}>{t('cp_defaults')}</span>
          <div className="grid grid-cols-3 gap-2">
            <input value={time} onChange={(e) => setTime(e.target.value)} placeholder={t('cp_time')} className={inputCls} />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder={t('cp_location')} className={inputCls} />
            <input value={videographer} onChange={(e) => setVideographer(e.target.value)} placeholder={t('cp_videographer')} className={inputCls} />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className={btnSecondary}>
            {t('ui_cancel')}
          </button>
          <button onClick={save} className={btnPrimary}>
            {t('ui_save')}
          </button>
        </div>
      </div>
    </div>
  )
}
