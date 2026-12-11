import { useEffect, useRef } from 'react'
import { AlertTriangle, Loader2, X } from 'lucide-react'
import { useT } from '../../i18n/useT'
import { useStreamlineStore } from '../../store/streamlineStore'
import { useInnowebMessages } from './innowebMessages'

/**
 * Innoweb Social's own post editor in a pop-up over FlowDesk, already filled in. The person checks it, chooses
 * what cannot be chosen for them (TikTok's), and presses Schedule there: the pop-up then closes by itself and
 * the video reads Scheduled.
 */
export function SocialEditorModal() {
  const { t } = useT()
  const editor = useStreamlineStore((s) => s.socialEditor)
  const preparing = useStreamlineStore((s) => !!s.socialEditor?.videoId && s.busy[s.socialEditor.videoId] === 'social')
  const { closeSocialEditor, markScheduled, prepareSocialPost } = useStreamlineStore()
  const frame = useRef<HTMLIFrameElement>(null)

  useInnowebMessages(frame, editor?.url ?? null, (m) => {
    if (m.type === 'scheduled') {
      const videoId = m.externalId ?? editor?.videoId
      if (videoId) markScheduled(videoId, m.scheduledAt)
      closeSocialEditor()
    } else if (m.type === 'saved') {
      // Drafts only for now: on the calendar at its date, not to be posted. Closing reads it back.
      closeSocialEditor()
    } else if (m.type === 'closed') {
      closeSocialEditor()
    }
  })

  useEffect(() => {
    if (!editor) return
    const onKey = (e: KeyboardEvent) => {
      // Escape inside the frame stays with the editor; here it closes the pop-up.
      if (e.key === 'Escape') closeSocialEditor()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editor, closeSocialEditor])

  if (!editor) return null

  // The editor itself: Innoweb Social's own dialog, its page see-through, laid right over FlowDesk. Its close
  // button (or Schedule) tells FlowDesk to take it away.
  if (editor.url && !editor.error)
    return (
      <iframe
        ref={frame}
        key={editor.url}
        src={editor.url}
        title={t('soc_title')}
        allow="clipboard-write"
        className="fixed inset-0 z-[60] w-full h-full border-0"
        style={{ background: 'transparent', colorScheme: 'normal' }}
      />
    )

  // Until then (writing the caption, opening the link), or when that failed: FlowDesk's own card.
  return (
    <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-6" onClick={closeSocialEditor}>
      <div
        className="relative bg-surface rounded-xl border border-border w-full max-w-md p-8 shadow-2xl text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={closeSocialEditor}
          className="absolute top-3 right-3 p-1.5 rounded-lg text-text-subtle hover:text-text-main hover:bg-surface-2"
          title={t('ui_close')}
        >
          <X size={16} />
        </button>
        {editor.error ? (
          <>
            <div className="w-10 h-10 mx-auto mb-3 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
              <AlertTriangle size={18} />
            </div>
            <p className="text-sm font-medium text-text-main mb-1">{t('soc_couldNotOpen')}</p>
            <p className="text-sm text-text-muted whitespace-pre-wrap">{editor.error}</p>
            {editor.videoId && (
              <button
                onClick={() => prepareSocialPost(editor.videoId!)}
                className="mt-4 h-9 px-4 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary-dark"
              >
                {t('soc_tryAgain')}
              </button>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 text-sm text-text-muted">
            <Loader2 size={22} className="animate-spin text-primary" />
            {preparing ? t('soc_preparing') : t('soc_opening')}
          </div>
        )}
      </div>
    </div>
  )
}
