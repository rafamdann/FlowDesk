import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Loader2, Pencil, RotateCw, Share2, X } from 'lucide-react'
import { useT } from '../../i18n/useT'
import { useStreamlineStore, type SocialBrand, type StreamlineClient } from '../../store/streamlineStore'
import { SocialEditorModal } from '../../components/streamline/SocialEditor'
import { useInnowebMessages } from '../../components/streamline/innowebMessages'

const PLATFORM: Record<string, string> = {
  INSTAGRAM: 'Instagram', TIKTOK: 'TikTok', FACEBOOK: 'Facebook', YOUTUBE: 'YouTube', LINKEDIN: 'LinkedIn',
}

const selectCls =
  'h-9 px-3 rounded-lg border border-border bg-bg text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-primary/30'

/**
 * Each Streamline client's posts in Innoweb Social: its own calendar, framed here. Posts not yet published can
 * have their cover, description and time changed; published ones are there to see, with their link. Admins only.
 */
export function SocialCalendar() {
  const { t } = useT()
  const { clients, loaded, error, load, clearError } = useStreamlineStore()

  useEffect(() => {
    if (!loaded) load()
  }, [loaded, load])
  useEffect(() => useStreamlineStore.getState().watchVideos(), [])

  // The same client as on the Streamline page, kept between visits.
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

  // Innoweb Social's brands, read once, to link the clients to.
  const [brands, setBrands] = useState<SocialBrand[] | null>(null)
  useEffect(() => {
    let live = true
    useStreamlineStore.getState().socialBrands().then((b) => live && setBrands(b ?? []))
    return () => {
      live = false
    }
  }, [])

  // Changing the brand's link, or not linked yet: the panel to choose it shows under the top row.
  const [editingFor, setEditingFor] = useState<string | null>(null)
  const editing = !!client && (editingFor === client.id || !client.socialBrandId)
  // Each reload is a fresh frame with a fresh link.
  const [round, setRound] = useState(0)

  return (
    <div className="animate-fade-in">
      {/* One slim row: the client chosen here, its brand, reload. The calendar gets the rest of the screen. */}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-3">
        <div className="w-9 h-9 rounded-xl bg-primary-light text-primary flex items-center justify-center flex-shrink-0" title={t('soc_subtitle')}>
          <Share2 size={18} />
        </div>
        <h1 className="text-text-main font-semibold text-lg">{t('nav_social')}</h1>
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
        {loaded && client && !editing && (
          <BrandSummary key={client.id} client={client} brands={brands} onChange={() => setEditingFor(client.id)} />
        )}
        {client?.socialBrandId && !editing && (
          <button
            onClick={() => setRound((r) => r + 1)}
            className="ml-auto h-9 flex items-center gap-1.5 px-3 rounded-lg text-xs text-text-muted hover:text-text-main hover:bg-surface-2"
          >
            <RotateCw size={13} />
            {t('soc_reload')}
          </button>
        )}
      </header>

      {error && (
        <div className="mb-3 flex items-start gap-2 px-3 py-2 rounded-lg bg-danger/10 text-danger text-xs">
          <span className="flex-1">{error}</span>
          <button onClick={clearError} className="p-0.5" title={t('ui_close')}>
            <X size={12} />
          </button>
        </div>
      )}

      {loaded && client && (
        <div key={client.id}>
          {editing && <BrandLink client={client} brands={brands} onDone={() => setEditingFor(null)} />}
          {client.socialBrandId ? (
            <Calendar key={`${client.socialBrandId}-${round}`} clientId={client.id} onRetry={() => setRound((r) => r + 1)} />
          ) : (
            <p className="text-text-muted text-sm py-10 text-center">{t('soc_linkFirst')}</p>
          )}
        </div>
      )}
      <SocialEditorModal />
    </div>
  )
}

const accountName = (a: SocialBrand['accounts'][number]) =>
  `${PLATFORM[a.platform] ?? a.platform} · ${a.handle ? (a.handle.startsWith('@') ? a.handle : `@${a.handle}`) : a.name}`

/** The client's brand and where its videos go, in a line, with Change. */
function BrandSummary({ client, brands, onChange }: { client: StreamlineClient; brands: SocialBrand[] | null; onChange: () => void }) {
  const { t } = useT()
  const brand = brands?.find((b) => b.id === client.socialBrandId)
  const videoAccounts = brand?.accounts.filter((a) => a.video) ?? []
  const chosen = client.socialAccountIds?.length
    ? videoAccounts.filter((a) => client.socialAccountIds!.includes(a.id)).map(accountName).join(', ')
    : t('soc_everyAccount')
  return (
    <div className="min-w-0 flex items-center gap-1.5 text-xs text-text-muted">
      <span className="truncate" title={`${t('soc_postTo')}: ${chosen}`}>
        <span className="font-medium text-text-main">{brand?.name ?? (brands ? '—' : '…')}</span>
        <span className="text-text-subtle"> · {chosen}</span>
      </span>
      <button onClick={onChange} className="flex-shrink-0 p-1 rounded text-text-subtle hover:text-text-main" title={t('soc_change')}>
        <Pencil size={11} />
      </button>
    </div>
  )
}

/** Which Innoweb Social brand the client is, and which of its accounts its videos go to. */
function BrandLink({ client, brands, onDone }: { client: StreamlineClient; brands: SocialBrand[] | null; onDone: () => void }) {
  const { t } = useT()
  const linkSocialBrand = useStreamlineStore((s) => s.linkSocialBrand)
  const [brandId, setBrandId] = useState(client.socialBrandId ?? '')
  const [accountIds, setAccountIds] = useState<string[]>(client.socialAccountIds ?? [])
  const [saving, setSaving] = useState(false)

  const brand = brands?.find((b) => b.id === brandId)
  const videoAccounts = brand?.accounts.filter((a) => a.video) ?? []

  return (
    <div className="mb-3 p-4 rounded-xl border border-border bg-surface space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="block text-[11px] font-medium text-text-muted mb-1">{t('soc_brand')}</span>
          <select
            value={brandId}
            onChange={(e) => {
              setBrandId(e.target.value)
              setAccountIds([])
            }}
            disabled={!brands}
            className={`${selectCls} min-w-[220px]`}
          >
            <option value="">{brands ? t('soc_noBrand') : '…'}</option>
            {brands?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2 ml-auto">
          {client.socialBrandId && (
            <button onClick={onDone} className="h-9 px-3 rounded-lg border border-border text-xs text-text-muted hover:text-text-main">
              {t('ui_cancel')}
            </button>
          )}
          <button
            disabled={saving || !brands}
            onClick={async () => {
              setSaving(true)
              const ok = await linkSocialBrand(client.id, brandId || null, brandId && accountIds.length ? accountIds : null)
              setSaving(false)
              if (ok && brandId) onDone()
            }}
            className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary-dark disabled:opacity-50 flex items-center gap-1.5"
          >
            {saving && <Loader2 size={13} className="animate-spin" />}
            {t('ui_save')}
          </button>
        </div>
      </div>
      {brandId && brand && (
        <div>
          <span className="block text-[11px] font-medium text-text-muted mb-1.5">{t('soc_postTo')}</span>
          {videoAccounts.length === 0 ? (
            <p className="text-xs text-text-subtle">{t('soc_noAccounts')}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {videoAccounts.map((a) => {
                const on = accountIds.includes(a.id)
                return (
                  <button
                    key={a.id}
                    onClick={() => setAccountIds(on ? accountIds.filter((x) => x !== a.id) : [...accountIds, a.id])}
                    className={`h-9 px-3 rounded-lg border text-xs transition-colors ${
                      on ? 'border-primary bg-primary-light text-primary font-medium' : 'border-border text-text-muted hover:text-text-main'
                    }`}
                  >
                    {accountName(a)}
                  </button>
                )
              })}
            </div>
          )}
          {videoAccounts.length > 0 && accountIds.length === 0 && <p className="mt-1.5 text-[11px] text-text-subtle">{t('soc_everyAccount')}</p>}
        </div>
      )}
    </div>
  )
}

/** Innoweb Social's calendar for the client's brand, opened with a one-time link. */
function Calendar({ clientId, onRetry }: { clientId: string; onRetry: () => void }) {
  const { t } = useT()
  const { socialCalendarUrl, markScheduled } = useStreamlineStore()
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    let live = true
    socialCalendarUrl(clientId).then((u) => {
      if (!live) return
      setUrl(u)
      setFailed(!u)
    })
    return () => {
      live = false
    }
  }, [clientId, socialCalendarUrl])

  // A post scheduled from the calendar reads Scheduled on its video at once.
  useInnowebMessages(frame, url, (m) => {
    if (m.type === 'scheduled' && m.externalId) markScheduled(m.externalId, m.scheduledAt)
    if (m.type === 'saved' && m.externalId) useStreamlineStore.getState().refreshVideoByPost(m.externalId)
  })

  // The rest of the screen, under the one top row.
  const box = 'h-[calc(100vh-96px)] min-h-[520px] rounded-xl border border-border overflow-hidden'
  if (url)
    return <iframe ref={frame} src={url} title={t('soc_title')} allow="clipboard-write" className={`block w-full bg-white ${box}`} />
  return (
    <div className={`${box} bg-surface flex items-center justify-center gap-2 text-sm text-text-muted`}>
      {failed ? (
        <button onClick={onRetry} className="h-9 px-4 rounded-lg border border-border text-xs hover:text-text-main">
          {t('soc_tryAgain')}
        </button>
      ) : (
        <>
          <Loader2 size={16} className="animate-spin text-primary" />
          {t('soc_calendarOpening')}
        </>
      )}
    </div>
  )
}
