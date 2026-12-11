import { useEffect, useRef, useState } from 'react'
import { Loader2, Pencil, RotateCw, Share2, X } from 'lucide-react'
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

  return (
    <div className="animate-fade-in max-w-[1500px]">
      <header className="flex items-center gap-3 mb-5">
        <div className="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center flex-shrink-0">
          <Share2 size={20} />
        </div>
        <div className="min-w-0">
          <h1 className="text-text-main font-semibold text-xl">{t('nav_social')}</h1>
          <p className="text-text-muted text-sm">{t('soc_subtitle')}</p>
        </div>
      </header>

      {error && (
        <div className="mb-4 flex items-start gap-2 px-3 py-2 rounded-lg bg-danger/10 text-danger text-xs">
          <span className="flex-1">{error}</span>
          <button onClick={clearError} className="p-0.5" title={t('ui_close')}>
            <X size={12} />
          </button>
        </div>
      )}

      <div className="border-b border-border flex flex-wrap items-end mb-5">
        {clients.map((c) => (
          <button
            key={c.id}
            onClick={() => setClientId(c.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors ${
              client?.id === c.id ? 'border-primary text-primary' : 'border-transparent text-text-muted hover:text-text-main'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      {loaded && client && (
        <div key={client.id}>
          <BrandLink client={client} brands={brands} />
          {client.socialBrandId ? (
            <Calendar client={client} />
          ) : (
            <p className="text-text-muted text-sm py-10 text-center">{t('soc_linkFirst')}</p>
          )}
        </div>
      )}
      <SocialEditorModal />
    </div>
  )
}

/** Which Innoweb Social brand the client is, and which of its accounts its videos go to. */
function BrandLink({ client, brands }: { client: StreamlineClient; brands: SocialBrand[] | null }) {
  const { t } = useT()
  const linkSocialBrand = useStreamlineStore((s) => s.linkSocialBrand)
  const [editing, setEditing] = useState(!client.socialBrandId)
  const [brandId, setBrandId] = useState(client.socialBrandId ?? '')
  const [accountIds, setAccountIds] = useState<string[]>(client.socialAccountIds ?? [])
  const [saving, setSaving] = useState(false)

  const brand = brands?.find((b) => b.id === (editing ? brandId : client.socialBrandId))
  const videoAccounts = brand?.accounts.filter((a) => a.video) ?? []
  const accountName = (a: SocialBrand['accounts'][number]) =>
    `${PLATFORM[a.platform] ?? a.platform} · ${a.handle ? (a.handle.startsWith('@') ? a.handle : `@${a.handle}`) : a.name}`

  if (!editing) {
    const chosen = client.socialAccountIds?.length
      ? videoAccounts.filter((a) => client.socialAccountIds!.includes(a.id)).map(accountName).join(', ')
      : t('soc_everyAccount')
    return (
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
        <span>
          {t('soc_brand')}: <span className="font-medium text-text-main">{brand?.name ?? (brands ? '—' : '…')}</span>
        </span>
        <span className="min-w-0">
          {t('soc_postTo')}: <span className="text-text-main">{chosen}</span>
        </span>
        <button onClick={() => setEditing(true)} className="flex items-center gap-1 text-text-subtle hover:text-text-main">
          <Pencil size={11} />
          {t('soc_change')}
        </button>
      </div>
    )
  }

  return (
    <div className="mb-5 p-4 rounded-xl border border-border bg-surface space-y-3">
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
            <button onClick={() => setEditing(false)} className="h-9 px-3 rounded-lg border border-border text-xs text-text-muted hover:text-text-main">
              {t('ui_cancel')}
            </button>
          )}
          <button
            disabled={saving || !brands}
            onClick={async () => {
              setSaving(true)
              const ok = await linkSocialBrand(client.id, brandId || null, brandId && accountIds.length ? accountIds : null)
              setSaving(false)
              if (ok && brandId) setEditing(false)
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
function Calendar({ client }: { client: StreamlineClient }) {
  const { t } = useT()
  // Each reload is a fresh frame with a fresh link.
  const [round, setRound] = useState(0)
  const reload = () => setRound((r) => r + 1)
  return (
    <div className="rounded-xl border border-border bg-surface overflow-hidden">
      <div className="flex items-center h-10 px-3 border-b border-border">
        <span className="text-xs font-medium text-text-muted">{t('soc_title')}</span>
        <button
          onClick={reload}
          className="ml-auto flex items-center gap-1 px-2 py-1 rounded-md text-xs text-text-subtle hover:text-text-main hover:bg-surface-2"
        >
          <RotateCw size={12} />
          {t('soc_reload')}
        </button>
      </div>
      <CalendarFrame key={`${client.socialBrandId}-${round}`} clientId={client.id} onRetry={reload} />
    </div>
  )
}

function CalendarFrame({ clientId, onRetry }: { clientId: string; onRetry: () => void }) {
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

  const box = 'h-[calc(100vh-280px)] min-h-[560px]'
  if (url)
    return <iframe ref={frame} src={url} title={t('soc_title')} allow="clipboard-write" className={`block w-full border-0 bg-white ${box}`} />
  return (
    <div className={`${box} flex items-center justify-center gap-2 text-sm text-text-muted`}>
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
