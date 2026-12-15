import { useEffect, useRef, useState, type ReactNode } from 'react'
import { format } from 'date-fns'
import { Check, ChevronDown } from 'lucide-react'
import { useT } from '../../i18n/useT'
import { useStreamlineStore, type PlanTheme, type SocialBrand, type StreamlineClient } from '../../store/streamlineStore'
import { clientProgress } from './batchProgress'

/** Each client's brand colour: the accent of its content-plan design. */
const BRAND: Record<PlanTheme, string> = {
  okulya: '#EE9B22',
  bessangana: '#DC9E2C',
  'espaco-luanda': '#E8632F',
  'sra-tasca': '#C9A35A',
  oluango: '#F07A2A',
  dermevet: '#0F8B8D',
  cfmoto: '#0A4D8C',
  primepet: '#8DC63F',
}

/**
 * Each client's logo, from its Innoweb Social brand or else its Instagram
 * picture (96 px copies in public/streamline/logos). A client without one
 * shows its initials.
 */
const LOGO: Partial<Record<PlanTheme, string>> = {
  okulya: '/streamline/logos/okulya.jpg',
  'espaco-luanda': '/streamline/logos/espaco-luanda.jpg',
  'sra-tasca': '/streamline/logos/sra-tasca.jpg',
  oluango: '/streamline/logos/oluango.jpg',
  dermevet: '/streamline/logos/dermevet.jpg',
  bessangana: '/streamline/logos/bessangana.jpg',
  cfmoto: '/streamline/logos/cfmoto.jpg',
}

/**
 * The title before the picker on the Workflow and Social pages. One fixed
 * width for both, so the picker sits in exactly the same place on each.
 */
export const PAGE_TITLE = 'w-[10.75rem] flex-shrink-0 whitespace-nowrap text-text-main font-semibold text-lg'

const brandOf = (c: StreamlineClient) => (c.theme ? BRAND[c.theme] : undefined) ?? '#64748B'

/** "Restaurante Bessangana" → "RB", "DermeVet" → "DV": the words, or a name's capitals. */
function initials(name: string) {
  const words = name.replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean)
  if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase()
  const caps = name.match(/\p{Lu}/gu) ?? []
  return (caps.length > 1 ? caps.slice(0, 2).join('') : name.slice(0, 2)).toUpperCase()
}

function Badge({ client, size = 22 }: { client: StreamlineClient; size?: number }) {
  return <Mark logo={client.theme ? LOGO[client.theme] : undefined} name={client.name} colour={brandOf(client)} size={size} />
}

/** A round logo, or the initials on a colour where there is none. */
function Mark({ logo, name, colour, size }: { logo?: string; name: string; colour: string; size: number }) {
  if (logo) {
    return (
      <img
        src={logo}
        alt=""
        className="rounded-full object-cover flex-shrink-0 ring-1 ring-border bg-white"
        style={{ width: size, height: size }}
      />
    )
  }
  return (
    <span
      className="rounded-full flex items-center justify-center flex-shrink-0 text-white font-semibold"
      style={{ width: size, height: size, fontSize: size * 0.42, backgroundColor: colour }}
      aria-hidden
    >
      {initials(name)}
    </span>
  )
}

/**
 * Under each client: its first unfinished batch and that batch's four steps,
 * coloured as the batch card's bars are (done, being worked on, still to
 * come). Once every batch is finished, it says so.
 */
function Progress({ client }: { client: StreamlineClient }) {
  const { t, dateLocale } = useT()
  const batches = useStreamlineStore((s) => s.batches)
  const plans = useStreamlineStore((s) => s.plans)
  const videos = useStreamlineStore((s) => s.videos)
  const p = clientProgress(client.id, batches, plans, videos)

  if (p.complete) {
    return (
      <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-600">
        <Check size={11} strokeWidth={2.5} />
        {t('sl_complete')}
      </span>
    )
  }
  const count = p.done.filter(Boolean).length
  const current = p.done.findIndex((d) => !d)
  return (
    <span className="flex items-center gap-2 text-[11px] text-text-muted">
      <span className="flex gap-0.5" aria-hidden>
        {p.done.map((d, i) => (
          <span
            key={i}
            className={`w-4 h-1 rounded-full ${d ? 'bg-emerald-500' : i === current ? 'bg-primary' : 'bg-border'}`}
          />
        ))}
      </span>
      <span className="whitespace-nowrap">
        <span className="font-medium text-text-main tabular-nums">{count}/4</span>
        {' · '}
        <span className="capitalize">{format(p.month, 'MMMM', dateLocale)}</span> {p.half}/2
      </span>
    </span>
  )
}

interface PickerItem {
  id: string
  label: string
  badge: (size: number) => ReactNode
  /** A second line under the label, in the menu only. */
  detail?: ReactNode
}

/**
 * A floating menu of logos and names: over the page rather than pushing it
 * down, in the app's own style rather than the operating system's.
 */
function Picker({
  items, value, onChange, placeholder, disabled, wide,
}: {
  items: PickerItem[]
  value: string | undefined
  onChange: (id: string) => void
  placeholder?: string
  disabled?: boolean
  /** As wide as its row allows (in a form), rather than as wide as its name. */
  wide?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const current = items.find((c) => c.id === value)

  // Clicking anywhere else closes it.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  const show = () => {
    if (disabled) return
    setActive(Math.max(0, items.findIndex((c) => c.id === value)))
    setOpen(true)
  }
  const pick = (id: string) => {
    onChange(id)
    setOpen(false)
    buttonRef.current?.focus()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        show()
      }
      return
    }
    if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => (i + 1) % items.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (i - 1 + items.length) % items.length)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (items[active]) pick(items[active].id)
    }
  }

  return (
    <div ref={rootRef} className={`relative ${wide ? 'block' : 'inline-block'}`} onKeyDown={onKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`h-9 flex items-center gap-2 pl-1.5 pr-2.5 rounded-lg border bg-surface text-sm font-medium text-text-main transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60 ${
          wide ? 'w-full' : ''
        } ${open ? 'border-primary ring-1 ring-primary/20' : 'border-border hover:border-border-md'}`}
      >
        {current?.badge(24)}
        <span className={`truncate text-left ${wide ? 'flex-1' : 'max-w-[220px]'} ${current ? '' : 'pl-1 font-normal text-text-muted'}`}>
          {current?.label ?? placeholder ?? ''}
        </span>
        <ChevronDown size={14} className={`flex-shrink-0 text-text-subtle transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-activedescendant={items[active] ? `pick-${items[active].id}` : undefined}
          className="absolute left-0 top-full mt-1.5 z-50 min-w-full w-max max-w-[420px] max-h-[60vh] overflow-y-auto p-1 rounded-xl border border-border bg-surface shadow-lg animate-fade-in"
        >
          {items.map((c, i) => {
            const selected = c.id === value
            return (
              <li
                key={c.id}
                id={`pick-${c.id}`}
                role="option"
                aria-selected={selected}
                onPointerEnter={() => setActive(i)}
                onClick={() => pick(c.id)}
                className={`flex items-center gap-2.5 pl-1.5 pr-2.5 py-1.5 rounded-lg cursor-pointer text-sm text-text-main transition-colors ${
                  i === active ? 'bg-surface-2' : ''
                }`}
              >
                {c.badge(30)}
                <span className="flex-1 min-w-0 pr-4 flex flex-col gap-1">
                  <span className={`truncate leading-tight ${selected ? 'font-semibold' : ''}`}>{c.label}</span>
                  {c.detail}
                </span>
                <Check size={14} className={`flex-shrink-0 text-primary ${selected ? '' : 'invisible'}`} />
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/**
 * The client chosen at the top of the Workflow and Social pages, each with
 * its logo and its progress.
 */
export function ClientPicker({
  clients,
  value,
  onChange,
}: {
  clients: StreamlineClient[]
  value: string | undefined
  onChange: (id: string) => void
}) {
  const items = clients.map((c) => ({
    id: c.id,
    label: c.name,
    badge: (size: number) => <Badge client={c} size={size} />,
    detail: <Progress client={c} />,
  }))
  return <Picker items={items} value={value} onChange={onChange} />
}

const PLATFORM: Record<string, string> = {
  INSTAGRAM: 'Instagram', TIKTOK: 'TikTok', FACEBOOK: 'Facebook', YOUTUBE: 'YouTube', LINKEDIN: 'LinkedIn', GBP: 'Google',
}

/**
 * The Innoweb Social brand a client posts through. Each brand shows its
 * networks and, when another client already uses it, that client's logo and
 * name, so the right one is plain to see. '' is "not linked".
 */
export function BrandPicker({
  brands,
  clients,
  client,
  value,
  onChange,
}: {
  brands: SocialBrand[] | null
  clients: StreamlineClient[]
  /** The client being linked: its own link doesn't count as "used by". */
  client: StreamlineClient
  value: string
  onChange: (id: string) => void
}) {
  const { t } = useT()
  const none: PickerItem = {
    id: '',
    label: t('soc_noBrand'),
    badge: (size) => <span className="rounded-full border border-dashed border-border-md flex-shrink-0" style={{ width: size, height: size }} />,
  }
  const items: PickerItem[] = [
    none,
    ...(brands ?? []).map((b) => {
      const user = clients.find((c) => c.socialBrandId === b.id && c.id !== client.id)
      const logoOf = clients.find((c) => c.socialBrandId === b.id && c.theme && LOGO[c.theme])
      const networks = [...new Set(b.accounts.map((a) => PLATFORM[a.platform] ?? a.platform))]
      return {
        id: b.id,
        label: b.name,
        badge: (size: number) => (
          <Mark logo={logoOf?.theme ? LOGO[logoOf.theme] : undefined} name={b.name} colour={logoOf ? brandOf(logoOf) : '#64748B'} size={size} />
        ),
        detail: (
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-text-muted">
            <span className="whitespace-nowrap">{networks.length ? networks.join(' · ') : t('soc_noNetworks')}</span>
            {user && (
              // Explicit hexes: the theme overrides Tailwind's amber.
              <span className="px-1.5 py-px rounded-full text-[10px] font-medium whitespace-nowrap" style={{ backgroundColor: '#FEF3C7', color: '#B45309' }}>
                {t('soc_usedBy').replace('{name}', user.name)}
              </span>
            )}
          </span>
        ),
      }
    }),
  ]
  return <Picker items={items} value={value} onChange={onChange} disabled={!brands} placeholder="…" wide />
}
