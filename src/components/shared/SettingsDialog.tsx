import { useEffect } from 'react'
import { X, Languages } from 'lucide-react'
import { useT } from '../../i18n/useT'
import { useLanguageStore } from '../../store/languageStore'
import { DictationSettings } from './DictationSettings'

/** Each person's own settings: language and dictation. */
export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useT()
  const { lang, toggle } = useLanguageStore()

  // Esc closes. Recording a new dictation shortcut stops its own Esc from
  // getting this far, so that one cancels the recording instead.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-surface rounded-xl border border-border w-full max-w-md p-5 max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-text-main font-semibold text-base">{t('settings_title')}</h3>
          <button onClick={onClose} className="text-text-subtle hover:text-text-main p-1 rounded" title={t('ui_close')}>
            <X size={16} />
          </button>
        </div>
        <div className="flex flex-col min-h-0 overflow-y-auto -mx-1 px-1">
          {/* Language: the app's words, and what dictation listens for. */}
          <section className="mb-6">
            <h4 className="flex items-center gap-1.5 text-text-main text-sm font-medium mb-2.5">
              <Languages size={14} className="text-text-subtle" />
              {t('settings_language')}
            </h4>
            <div className="inline-flex rounded-lg border border-border p-0.5 bg-surface-2">
              {(['en', 'pt'] as const).map((code) => (
                <button
                  key={code}
                  onClick={() => lang !== code && toggle()}
                  aria-pressed={lang === code}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    lang === code ? 'bg-primary text-white' : 'text-text-muted hover:text-text-main'
                  }`}
                >
                  {code === 'en' ? 'English' : 'Português'}
                </button>
              ))}
            </div>
          </section>
          <DictationSettings />
        </div>
      </div>
    </div>
  )
}
