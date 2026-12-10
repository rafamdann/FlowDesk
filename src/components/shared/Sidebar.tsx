import React, { useState, useEffect } from 'react'
import { NavLink, useNavigate, useMatch, Link, useLocation } from 'react-router-dom'
import {
  NotebookPen,
  ListTodo, Users, Info, FolderOpen, CalendarDays,
  CheckSquare, Wrench, BookOpen, Building2, MessageCircle, MessageSquare, StickyNote, Sparkles,
  LogOut, Menu, X, ChevronLeft, ChevronDown, PanelLeftClose, PanelLeftOpen, ExternalLink, Settings,
  LayoutGrid,
} from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { useProjectStore } from '../../store/projectStore'
import { useLanguageStore } from '../../store/languageStore'
import { useChatStore } from '../../store/chatStore'
import { useT } from '../../i18n/useT'
import { Avatar } from './Avatar'
import { NotificationBell } from './NotificationBell'
import { SettingsDialog } from './SettingsDialog'
import {
  canDockWhatsapp, setWhatsappTab, onWhatsappState, openWhatsapp,
  canDockClaude, setClaudeTab, onClaudeState, openClaude, setSidebarWidth,
} from '../../lib/nativeShare'

export function Sidebar() {
  const { currentUser, logout } = useAuthStore()
  const { toggle, lang } = useLanguageStore()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const { t } = useT()

  // Inside a project the sidebar mirrors its tabs; outside it just offers the
  // way back to the picker, since everything else now lives within a project.
  const projectMatch = useMatch('/admin/projects/:projectId/*')
  const activeProjectId = projectMatch?.params.projectId
  const activeProject = useProjectStore((s) =>
    activeProjectId ? s.projects.find((p) => p.id === activeProjectId) : undefined
  )

  // The project's own tabs live in its header; the sidebar carries the tabs
  // themselves so they're reachable from anywhere inside the project. The main
  // list is the work itself; the rest sits in Extras, and chat and the
  // guidelines live in the footer beside the bell and settings.
  type NavItem = { to: string; label: string; icon: React.ReactNode }
  const isAdmin = currentUser?.role === 'admin'
  const projectBase = `/admin/projects/${activeProjectId}`

  const mainNav: NavItem[] = isAdmin
    ? activeProjectId
      ? [
          { to: `${projectBase}/todos`, label: t('nav_todos'), icon: <ListTodo size={18} /> },
          { to: `${projectBase}/calendar`, label: t('nav_calendar'), icon: <CalendarDays size={18} /> },
          { to: `${projectBase}/employees`, label: t('nav_employees'), icon: <Users size={18} /> },
        ]
      : [{ to: '/admin/projects', label: t('nav_projects'), icon: <Building2 size={18} /> }]
    : [
        { to: '/employee/tasks', label: t('nav_myTasks'), icon: <CheckSquare size={18} /> },
        { to: '/employee/work-log', label: t('nav_workLog'), icon: <NotebookPen size={18} /> },
        { to: '/employee/todos', label: t('nav_todos'), icon: <ListTodo size={18} /> },
        { to: '/employee/calendar', label: t('nav_calendar'), icon: <CalendarDays size={18} /> },
      ]

  // WhatsApp and Claude join these at the end of the folder.
  const extrasNav: NavItem[] = isAdmin
    ? activeProjectId
      ? [
          { to: `${projectBase}/resources`, label: t('nav_resources'), icon: <FolderOpen size={18} /> },
          { to: `${projectBase}/notes`, label: t('nav_notes'), icon: <StickyNote size={18} /> },
        ]
      : []
    : [
        { to: '/employee/resources', label: t('nav_resources'), icon: <FolderOpen size={18} /> },
        { to: '/employee/notes', label: t('nav_notes'), icon: <StickyNote size={18} /> },
        { to: '/employee/toolbox', label: t('nav_toolbox'), icon: <Wrench size={18} /> },
      ]

  // Inside a project, chat stays inside it, so opening it does not leave it.
  const chatTo = isAdmin ? (activeProjectId ? `${projectBase}/chat` : '/admin/chat') : '/employee/chat'
  const guidelinesTo = isAdmin ? null : '/employee/guidelines'

  // Live, so a message arriving while you are on another tab shows up on the
  // chat button without a reload.
  const unreadChats = useChatStore((s) => s.totalUnread())

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  // ─── WhatsApp tab ─────────────────────────────────────────────────────────
  // WhatsApp is a native view the desktop shell lays over this page, not a
  // route: a web page cannot embed web.whatsapp.com. So the tab asks the shell
  // to show it, and follows the shell's state rather than owning it.
  const whatsappAvailable = canDockWhatsapp()
  const claudeAvailable = canDockClaude()
  const [whatsappDocked, setWhatsappDocked] = useState(false)
  const [claudeDocked, setClaudeDocked] = useState(false)
  const location = useLocation()

  // Either docked view covers the page, so both suppress the route's highlight.
  const nativeTabOpen = whatsappDocked || claudeDocked

  // ─── Extras folder ────────────────────────────────────────────────────────
  // Remembered between visits, like the collapsed rail. It opens by itself
  // when what you are looking at is inside it, so the lit tab is never hidden.
  const [extrasOpen, setExtrasOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('flowdesk:extrasOpen') === '1'
    } catch {
      return false
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('flowdesk:extrasOpen', extrasOpen ? '1' : '0')
    } catch {
      // Not being able to save it is not worth failing over.
    }
  }, [extrasOpen])
  const extrasActive =
    nativeTabOpen || extrasNav.some((item) => location.pathname.startsWith(item.to))
  useEffect(() => {
    if (extrasActive) setExtrasOpen(true)
  }, [extrasActive])

  useEffect(
    () => onWhatsappState(({ open, mode }) => setWhatsappDocked(open && mode === 'dock')),
    []
  )

  useEffect(() => onClaudeState(({ docked }) => setClaudeDocked(docked)), [])

  // Opening WhatsApp does not change the route, so picking the tab you were
  // already on — the common case, since WhatsApp covered it — would leave the
  // route identical and close nothing. Every nav link closes it on click
  // instead, which makes the tabs behave as one selection rather than a toggle
  // layered over the page.
  // Read through a ref, not the state values directly. The route-change effect
  // below runs with the deps it declares, so closing over the flags would use
  // whatever they were on the last route change — stale by the time a tab is
  // clicked, which left the Claude tab open when switching tabs.
  // Remembered between visits: leaving it open and finding it shut on every
  // reload is a setting the app keeps forgetting. Collapsed is still the
  // default for anyone who has never touched it, so a first run opens with
  // the room.
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('flowdesk:sidebarCollapsed')
      return saved === null ? true : saved === '1'
    } catch {
      // Private mode or blocked storage: the preference just is not kept.
      return true
    }
  })

  useEffect(() => {
    // The docked native views start where the sidebar ends, so the shell has
    // to be told when that width changes or they would overlap or leave a gap.
    setSidebarWidth(collapsed ? 64 : 240)
    try {
      localStorage.setItem('flowdesk:sidebarCollapsed', collapsed ? '1' : '0')
    } catch {
      // As above — not being able to save it is not worth failing over.
    }
  }, [collapsed])

  // Unconditional on purpose. Guarding these on a docked flag meant a flag
  // that had not arrived yet — or that the shell reported differently — left
  // the view mounted, and it showed as a panel down the edge of the window.
  // Closing something already closed costs nothing, so nothing is asked.
  const leaveNativeTabs = () => {
    setWhatsappTab(false)
    setClaudeTab(false)
  }

  // Still needed for the ways out that are not a sidebar click: the project
  // name, "All projects", or anything else that navigates.
  useEffect(() => {
    leaveNativeTabs()
    // Only on a route change — depending on the docked flags would close them
    // immediately after they opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  // One tab in the list. A plain function for the same reason as below.
  const renderNavItem = (item: NavItem, mini: boolean) => (
    <NavLink
      key={item.to}
      to={item.to}
      onClick={() => {
        setMobileOpen(false)
        leaveNativeTabs()
      }}
      // Collapsed, the label only exists as a tooltip.
      title={mini ? item.label : undefined}
      className={({ isActive }) =>
        // While a docked view is covering the page it is the selected tab, so
        // the route's own tab must not stay lit as well.
        `flex items-center rounded-lg text-sm font-medium transition-all duration-150 ${
          mini ? 'justify-center h-10' : 'gap-3 px-3 py-2.5'
        } ${
          isActive && !nativeTabOpen
            ? 'bg-primary text-white'
            : 'text-text-muted hover:bg-surface-2 hover:text-text-main'
        }`
      }
    >
      {item.icon}
      {!mini && item.label}
    </NavLink>
  )

  // A footer button that is a page: chat and the guidelines.
  const footerLinkClass = ({ isActive }: { isActive: boolean }) =>
    `relative w-9 h-9 flex items-center justify-center rounded-lg transition-colors ${
      isActive && !nativeTabOpen ? 'bg-primary text-white' : 'text-text-muted hover:bg-surface-2'
    }`

  // A plain function, not a component: it closes over local state, and
  // remounting it on every render would drop focus and animation state.
  // `mini` is the desktop collapsed rail; the mobile drawer always shows text,
  // since it slides over the page and is not competing for room.
  const sidebarContent = (mini = false) => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div
        // h-16 to match the top bar exactly: both carry a bottom border, and
        // padding alone left them at different heights, so the two lines did
        // not meet where the sidebar ends.
        className={`h-16 flex items-center border-b border-border flex-shrink-0 ${
          mini ? 'justify-center px-2' : 'gap-2.5 px-5'
        }`}
      >
        <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
          <span className="text-white font-bold text-sm">F</span>
        </div>
        {!mini && <span className="font-semibold text-text-main text-base">Flow Desk</span>}
      </div>

      {/* Which project you're inside, with the way back out. Collapsed, the
          project is just its colour dot, the name has nowhere to go. */}
      {activeProject && mini && (
        <div className="px-2 pt-3 pb-1 flex justify-center">
          <NavLink
            to={`/admin/projects/${activeProjectId}/about`}
            onClick={() => {
              setMobileOpen(false)
              leaveNativeTabs()
            }}
            title={`${activeProject.name}, project details`}
            className={({ isActive }) =>
              `w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                isActive && !nativeTabOpen ? 'bg-primary-light ring-1 ring-primary/30' : 'hover:bg-surface-2'
              }`
            }
          >
            <span
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: activeProject.color }}
            />
          </NavLink>
        </div>
      )}
      {activeProject && !mini && (
        <div className="px-3 pt-3 pb-1">
          <Link
            to="/admin/projects"
            onClick={() => {
              setMobileOpen(false)
              leaveNativeTabs()
            }}
            className="flex items-center gap-1 text-[11px] text-text-subtle hover:text-text-main mb-2 px-2 transition-colors"
          >
            <ChevronLeft size={12} />{t('ui_allProjects')}</Link>
          {/* The project name is the way into its details, so About needs no
              tab of its own. */}
          <NavLink
            to={`/admin/projects/${activeProjectId}/about`}
            onClick={() => {
              setMobileOpen(false)
              leaveNativeTabs()
            }}
            title={`${activeProject.name}, project details`}
            className={({ isActive }) =>
              `flex items-center gap-2 px-2 py-1.5 rounded-lg transition-colors ${
                isActive && !nativeTabOpen
                  ? 'bg-primary-light ring-1 ring-primary/30'
                  : 'bg-surface-2 hover:bg-border'
              }`
            }
          >
            <span
              className="w-2.5 h-2.5 rounded-full flex-shrink-0"
              style={{ backgroundColor: activeProject.color }}
            />
            <span className="text-sm font-medium text-text-main truncate flex-1">{activeProject.name}</span>
            <Info size={13} className="text-text-subtle flex-shrink-0" />
          </NavLink>
        </div>
      )}

      {/* Nav */}
      <nav className={`flex-1 py-4 space-y-0.5 overflow-y-auto ${mini ? 'px-2' : 'px-3'}`}>
        {mainNav.map((item) => renderNavItem(item, mini))}

        {/* Extras: everything that is not the day's work, in a folder that
            opens in place. Collapsed to the rail, its icons stack under the
            folder on a tinted strip so it is clear they belong to it. */}
        <button
          onClick={() => setExtrasOpen((v) => !v)}
          aria-expanded={extrasOpen}
          title={mini ? t('nav_extras') : undefined}
          className={`w-full flex items-center rounded-lg text-sm font-medium transition-all duration-150 ${
            mini ? 'justify-center h-10' : 'gap-3 px-3 py-2.5'
          } ${
            extrasActive && !extrasOpen
              ? 'bg-surface-2 text-text-main'
              : 'text-text-muted hover:bg-surface-2 hover:text-text-main'
          }`}
        >
          <LayoutGrid size={18} />
          {!mini && t('nav_extras')}
          {!mini && (
            <ChevronDown
              size={14}
              className={`ml-auto transition-transform duration-150 ${extrasOpen ? '' : '-rotate-90'}`}
            />
          )}
        </button>

        {extrasOpen && (
          <div
            className={
              mini
                ? 'rounded-lg bg-surface-2/70 py-0.5 space-y-0.5'
                : 'ml-4 pl-2 border-l border-border space-y-0.5'
            }
          >
            {extrasNav.map((item) => renderNavItem(item, mini))}

            <button
              onClick={() => {
                setMobileOpen(false)
                if (!whatsappAvailable) {
                  // No number: this opens WhatsApp itself, not a conversation.
                  openWhatsapp()
                  return
                }
                // One native view at a time: leaving the other open docked both
                // and the one behind became a side panel.
                setClaudeTab(false)
                // Always open, never toggle: a tab does not deselect itself when
                // you click it again. You leave by picking another tab.
                setWhatsappTab(true)
              }}
              title={mini ? 'WhatsApp' : undefined}
              className={`w-full flex items-center rounded-lg text-sm font-medium transition-all duration-150 ${
                mini ? 'justify-center h-10' : 'gap-3 px-3 py-2.5'
              } ${
                whatsappDocked
                  ? 'bg-[#25d366] text-white'
                  : 'text-text-muted hover:bg-surface-2 hover:text-text-main'
              }`}
            >
              <MessageCircle size={18} />
              {!mini && 'WhatsApp'}
              {/* Says it is leaving the app, so a new tab is not a surprise. */}
              {!mini && !whatsappAvailable && (
                <ExternalLink size={12} className="ml-auto opacity-50" />
              )}
            </button>

            <button
              onClick={() => {
                setMobileOpen(false)
                if (!claudeAvailable) {
                  openClaude()
                  return
                }
                setWhatsappTab(false)
                setClaudeTab(true)
              }}
              title={mini ? 'Claude' : undefined}
              className={`w-full flex items-center rounded-lg text-sm font-medium transition-all duration-150 ${
                mini ? 'justify-center h-10' : 'gap-3 px-3 py-2.5'
              } ${
                claudeDocked
                  ? 'bg-[#d97757] text-white'
                  : 'text-text-muted hover:bg-surface-2 hover:text-text-main'
              }`}
            >
              <Sparkles size={18} />
              {!mini && 'Claude'}
              {!mini && !claudeAvailable && (
                <ExternalLink size={12} className="ml-auto opacity-50" />
              )}
            </button>
          </div>
        )}
      </nav>

      {/* Notifications + language + user */}
      <div className={`border-t border-border py-3 space-y-2 ${mini ? 'px-2' : 'px-3'}`}>
        {/* Bell, chat, guidelines, language and settings as one row of icons, so the footer
            takes as little height from the tabs above it as it can. On the
            collapsed rail there is no room across, so they stack. The bell
            opens upwards and to the right, or it would fall off the bottom of
            the window from this far down the sidebar. */}
        <div className={`flex items-center gap-1 ${mini ? 'flex-col' : 'px-1'}`}>
          <NotificationBell panelClass="left-0 bottom-full mb-2" />
          <NavLink
            to={chatTo}
            onClick={() => {
              setMobileOpen(false)
              leaveNativeTabs()
            }}
            className={footerLinkClass}
            title={t('nav_chat')}
            aria-label={t('nav_chat')}
          >
            <MessageSquare size={19} />
            {unreadChats > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 bg-danger text-white text-[9px] font-bold rounded-full flex items-center justify-center px-0.5">
                {unreadChats > 9 ? '9+' : unreadChats}
              </span>
            )}
          </NavLink>
          {guidelinesTo && (
            <NavLink
              to={guidelinesTo}
              onClick={() => {
                setMobileOpen(false)
                leaveNativeTabs()
              }}
              className={footerLinkClass}
              title={t('nav_guidelines')}
              aria-label={t('nav_guidelines')}
            >
              <BookOpen size={19} />
            </NavLink>
          )}
          <button
            onClick={toggle}
            className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-surface-2 transition-colors text-xs font-semibold text-text-muted"
            title={lang === 'en' ? 'Mudar para Português' : 'Switch to English'}
            aria-label={lang === 'en' ? 'Mudar para Português' : 'Switch to English'}
          >
            {/* The language it switches to. Letters, not a flag: Windows
                draws flag emoji as two bare letters anyway. */}
            {lang === 'en' ? 'PT' : 'EN'}
          </button>
          {/* Each person's own settings: dictation. */}
          <button
            onClick={() => setSettingsOpen(true)}
            className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-surface-2 transition-colors"
            title={t('settings_title')}
            aria-label={t('settings_title')}
          >
            <Settings size={19} className="text-text-muted" />
          </button>
        </div>

        {/* User: collapsed, the avatar is the logout button's own tooltip. */}
        {mini ? (
          <button
            onClick={handleLogout}
            title={`${currentUser?.name}, log out`}
            className="w-full flex justify-center py-1 rounded-lg hover:bg-surface-2 transition-colors group"
          >
            <div className="relative w-8 h-8">
              <Avatar
                id={currentUser?.id}
                initials={currentUser?.avatarInitials}
                name={currentUser?.name}
                size={32}
                className="group-hover:opacity-0 transition-opacity"
              />
              {/* The avatar's colour is an inline style, which no class can
                  override, so the sign-out state is a layer over it. */}
              <div className="absolute inset-0 rounded-full bg-danger flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <LogOut size={14} className="text-white" />
              </div>
            </div>
          </button>
        ) : (
        <div className="flex items-center gap-3 px-3 py-2 rounded-lg">
          <Avatar
            id={currentUser?.id}
            initials={currentUser?.avatarInitials}
            name={currentUser?.name}
            size={32}
          />
          <div className="flex-1 min-w-0">
            <p className="text-text-main text-sm font-medium truncate">{currentUser?.name}</p>
            <p className="text-text-subtle text-xs capitalize">{currentUser?.role}</p>
          </div>
          <button
            onClick={handleLogout}
            className="text-text-subtle hover:text-danger transition-colors p-1 rounded"
            title={t('ui_logout')}
          >
            <LogOut size={15} />
          </button>
        </div>
        )}

        {/* Collapse to icons, for more room in the main area. Desktop only -
            the mobile drawer slides away entirely and needs no rail. */}
        <button
          onClick={() => setCollapsed((v) => !v)}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={`hidden md:flex w-full items-center rounded-lg text-text-subtle hover:bg-surface-2 hover:text-text-main transition-colors ${
            mini ? 'justify-center h-9' : 'gap-2 px-3 py-2'
          }`}
        >
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          {!mini && <span className="text-xs font-medium">{t('ui_collapse')}</span>}
        </button>
      </div>
    </div>
  )

  return (
    <>
      {/* Mobile toggle button */}
      <button
        className="md:hidden fixed top-4 left-4 z-50 w-9 h-9 bg-surface border border-border rounded-lg flex items-center justify-center shadow-sm"
        onClick={() => setMobileOpen(!mobileOpen)}
      >
        {mobileOpen ? <X size={18} /> : <Menu size={18} />}
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/30 z-40"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Desktop sidebar. Lifted above the page: sticky makes it a layer of
          its own, and without a z-index anything positioned in the page (the
          calendar's blocks) painted over the notification panel that opens
          out of it. Page dialogs sit at z-40 and above and come later in the
          document, so they still cover it. */}
      <aside
        className={`hidden md:flex flex-col bg-surface border-r border-border flex-shrink-0 h-screen sticky top-0 z-40 transition-[width] duration-200 ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        {sidebarContent(collapsed)}
      </aside>

      {/* Mobile sidebar */}
      <aside
        className={`md:hidden fixed top-0 left-0 h-full w-60 bg-surface border-r border-border z-50 flex flex-col transition-transform duration-300 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent()}
      </aside>

      {/* Out here, not in sidebarContent: that is drawn twice, and the
          mobile drawer's transform would pin a fixed dialog inside it. */}
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
    </>
  )
}
