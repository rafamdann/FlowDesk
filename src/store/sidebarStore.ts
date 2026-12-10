import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { supabase } from '../lib/supabaseClient'

/** Every tab that can be in the main bar or in Extras, in their first order. */
export const ALL_KEYS = [
  'projects', 'streamline', 'tasks', 'workLog', 'todos', 'employees',
  'resources', 'notes', 'toolbox', 'whatsapp', 'claude',
] as const
export type SidebarKey = (typeof ALL_KEYS)[number]

/**
 * In the main bar until someone chooses otherwise; the rest start in Extras.
 * To-dos (Tarefas) starts in Extras too.
 */
export const DEFAULT_MAIN: SidebarKey[] = ['projects', 'streamline', 'tasks', 'workLog', 'employees']
const DEFAULT_EXTRAS: SidebarKey[] = ALL_KEYS.filter((k) => !DEFAULT_MAIN.includes(k))

export interface SidebarLayout {
  /** The main bar, top to bottom. */
  main: SidebarKey[]
  /** The Extras folder, top to bottom. A tab in neither list goes here, at the end. */
  extras: SidebarKey[]
}

const DEFAULT_LAYOUT: SidebarLayout = { main: DEFAULT_MAIN, extras: DEFAULT_EXTRAS }

interface SidebarState extends SidebarLayout {
  /**
   * Whoever the app is being used as, so an owner previewing someone sees and
   * sets theirs. Saved to the account (sidebar_settings), so it follows them
   * to any computer.
   */
  owner: string | null
  /** This browser's copy per person, so the right sidebar shows before the database answers. */
  cache: Record<string, SidebarLayout>
  load: (userId: string | null) => Promise<void>
  /** Shown at once; resolves once saved, throws if the account could not take it. */
  save: (layout: SidebarLayout) => Promise<void>
}

export const useSidebarStore = create<SidebarState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_LAYOUT,
      owner: null,
      cache: {},
      load: async (owner) => {
        if (!owner) {
          set({ owner: null, ...DEFAULT_LAYOUT })
          return
        }
        set({ owner, ...(get().cache[owner] ?? DEFAULT_LAYOUT) })
        // '*', not named columns: a column asked for before its migration has
        // run fails the whole read.
        const { data, error } = await supabase
          .from('sidebar_settings')
          .select('*')
          .eq('user_id', owner)
          .maybeSingle()
        // Before the migration has run: this browser's copy, or the default.
        if (error) {
          console.warn('[sidebar] layout not on the account yet:', error.message)
          return
        }
        if (get().owner !== owner || !data) return
        const layout: SidebarLayout = {
          main: (data.main_items ?? []) as SidebarKey[],
          extras: (data.extra_items ?? []) as SidebarKey[],
        }
        set((s) => ({ ...layout, cache: { ...s.cache, [owner]: layout } }))
      },
      save: async (layout) => {
        const { owner } = get()
        set((s) => ({ ...layout, cache: owner ? { ...s.cache, [owner]: layout } : s.cache }))
        if (!owner) return
        const { error } = await supabase.from('sidebar_settings').upsert({
          user_id: owner,
          main_items: layout.main,
          extra_items: layout.extras,
          updated_at: new Date().toISOString(),
        })
        if (error) {
          console.warn('[sidebar] could not save the layout:', error.message)
          throw new Error(error.message)
        }
      },
    }),
    {
      name: 'flowdesk-sidebar',
      partialize: (s) => ({ cache: s.cache }),
      version: 1,
      // Version 0 kept only the main bar, as a plain list.
      migrate: (old, version) => {
        const prev = (old ?? {}) as { cache?: Record<string, unknown> }
        if (version >= 1) return prev as SidebarState
        const cache: Record<string, SidebarLayout> = {}
        for (const [id, v] of Object.entries(prev.cache ?? {})) {
          if (Array.isArray(v)) cache[id] = { main: v as SidebarKey[], extras: [] }
        }
        return { cache } as SidebarState
      },
    },
  ),
)
