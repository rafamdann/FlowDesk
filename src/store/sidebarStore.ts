import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { supabase } from '../lib/supabaseClient'

/** Every tab that can be in the main bar or in Extras. */
export type SidebarKey =
  | 'projects' | 'tasks' | 'workLog' | 'todos' | 'calendar' | 'employees'
  | 'resources' | 'notes' | 'toolbox' | 'whatsapp' | 'claude'

/**
 * In the main bar until someone chooses otherwise; the rest start in Extras.
 * To-dos (Tarefas) starts in Extras too.
 */
export const DEFAULT_MAIN: SidebarKey[] = ['projects', 'tasks', 'workLog', 'calendar', 'employees']

interface SidebarState {
  /**
   * The tabs this person keeps in the main bar: whoever the app is being used
   * as, so an owner previewing someone sees and sets theirs. Saved to the
   * account (sidebar_settings), so it follows them to any computer.
   */
  main: SidebarKey[]
  /** Whose choice is loaded, so a sign-in as someone else reloads it. */
  owner: string | null
  /** This browser's copy per person, so the right sidebar shows before the database answers. */
  cache: Record<string, SidebarKey[]>
  load: (userId: string | null) => Promise<void>
  /** Resolves once saved; throws if the account could not take it. */
  save: (main: SidebarKey[]) => Promise<void>
}

export const useSidebarStore = create<SidebarState>()(
  persist(
    (set, get) => ({
      main: DEFAULT_MAIN,
      owner: null,
      cache: {},
      load: async (owner) => {
        if (!owner) {
          set({ owner: null, main: DEFAULT_MAIN })
          return
        }
        set({ owner, main: get().cache[owner] ?? DEFAULT_MAIN })
        const { data, error } = await supabase
          .from('sidebar_settings')
          .select('main_items')
          .eq('user_id', owner)
          .maybeSingle()
        // Before the migration has run: this browser's copy, or the default.
        if (error) {
          console.warn('[sidebar] layout not on the account yet:', error.message)
          return
        }
        if (get().owner !== owner || !data) return
        const main = data.main_items as SidebarKey[]
        set((s) => ({ main, cache: { ...s.cache, [owner]: main } }))
      },
      save: async (main) => {
        const { owner } = get()
        set((s) => ({ main, cache: owner ? { ...s.cache, [owner]: main } : s.cache }))
        if (!owner) return
        const { error } = await supabase
          .from('sidebar_settings')
          .upsert({ user_id: owner, main_items: main, updated_at: new Date().toISOString() })
        if (error) {
          console.warn('[sidebar] could not save the layout:', error.message)
          throw new Error(error.message)
        }
      },
    }),
    {
      name: 'flowdesk-sidebar',
      partialize: (s) => ({ cache: s.cache }),
    },
  ),
)
