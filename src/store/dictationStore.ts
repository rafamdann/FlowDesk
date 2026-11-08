import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { supabase } from '../lib/supabaseClient'
import { DEFAULT_SHORTCUT, isMac, type DictWord, type Shortcut } from '../lib/dictation'

/** One shortcut per kind of keyboard: Ctrl on a PC is Cmd on a Mac. */
const KEYBOARD = isMac ? 'mac' : 'pc'

interface DictationState {
  /**
   * The signed-in person's own, for this kind of keyboard. Saved to their
   * account (dictation_settings), so it follows them to any computer and
   * whoever signs in next on this one gets theirs, not this.
   */
  shortcut: Shortcut
  /** Whose shortcut is loaded, so a sign-in as someone else reloads it. */
  owner: string | null
  /** Theirs on the other kind of keyboard, kept when this one is saved. */
  saved: Record<string, Shortcut>
  /** This browser's copy per person, so the right one is there before the database answers. */
  cache: Record<string, Shortcut>
  /** From before shortcuts were per person; given to the first account to load here. */
  shortcutFromDevice?: Shortcut
  loadShortcut: () => Promise<void>
  setShortcut: (s: Shortcut) => void

  /** The team's shared dictionary. See the dictation_words migration. */
  words: DictWord[]
  loaded: boolean
  load: () => Promise<void>
  /** Resolves to the new entry, or null if it was already there. Throws if it could not be saved. */
  add: (word: string, heard?: string | null) => Promise<DictWord | null>
  remove: (id: string) => Promise<void>
}

export const useDictationStore = create<DictationState>()(
  persist(
    (set, get) => ({
      shortcut: DEFAULT_SHORTCUT,
      owner: null,
      saved: {},
      cache: {},
      loadShortcut: async () => {
        const { data: auth } = await supabase.auth.getSession()
        const owner = auth.session?.user.id ?? null
        if (!owner) {
          set({ owner: null, saved: {}, shortcut: DEFAULT_SHORTCUT })
          return
        }
        const key = `${owner}:${KEYBOARD}`
        // The one this computer had before shortcuts were per person goes to
        // whoever loads first here, so nobody loses the one they set.
        const legacy = get().shortcutFromDevice
        if (legacy && !get().cache[key]) set((s) => ({ cache: { ...s.cache, [key]: legacy } }))
        set({ owner, saved: {}, shortcutFromDevice: undefined, shortcut: get().cache[key] ?? DEFAULT_SHORTCUT })
        const { data, error } = await supabase
          .from('dictation_settings')
          .select('shortcuts')
          .eq('user_id', owner)
          .maybeSingle()
        // Before the migration has run: this browser's copy, as before.
        if (error) return console.warn('[dictation] shortcut not saved to the account yet:', error.message)
        if (get().owner !== owner) return
        const saved = (data?.shortcuts ?? {}) as Record<string, Shortcut>
        set({ saved })
        if (saved[KEYBOARD]) {
          set((s) => ({ shortcut: saved[KEYBOARD], cache: { ...s.cache, [key]: saved[KEYBOARD] } }))
        } else if (get().cache[key]) {
          // Nothing on the account yet: what they chose here goes up to it.
          get().setShortcut(get().cache[key])
        }
      },
      setShortcut: (shortcut) => {
        const { owner, saved } = get()
        if (!owner) return set({ shortcut })
        const next = { ...saved, [KEYBOARD]: shortcut }
        set((s) => ({ shortcut, saved: next, cache: { ...s.cache, [`${owner}:${KEYBOARD}`]: shortcut } }))
        supabase
          .from('dictation_settings')
          .upsert({ user_id: owner, shortcuts: next, updated_at: new Date().toISOString() })
          .then(({ error }) => error && console.warn('[dictation] could not save the shortcut:', error.message))
      },

      words: [],
      loaded: false,
      load: async () => {
        const { data, error } = await supabase
          .from('dictation_words')
          .select('id, word, heard')
          .order('word')
        // Before the migration has run the table does not exist: dictation
        // still works, just without a dictionary.
        if (error) console.warn('[dictation] dictionary unavailable:', error.message)
        set({ words: (data as DictWord[] | null) ?? [], loaded: true })
      },

      add: async (word, heard = null) => {
        word = word.trim()
        heard = heard?.trim().toLowerCase() || null
        if (!word) return null
        const exists = get().words.some(
          (w) => w.word.toLowerCase() === word.toLowerCase() && (w.heard ?? null) === heard,
        )
        if (exists) return null
        const { data, error } = await supabase
          .from('dictation_words')
          .insert({ word, heard })
          .select('id, word, heard')
          .single()
        // Said, not swallowed: a word that quietly fails to save looks
        // exactly like one that saved, until the list comes up empty.
        if (error || !data) {
          console.warn('[dictation] could not add to the dictionary:', error?.message)
          throw new Error(error?.message ?? 'not saved')
        }
        set((s) => ({ words: [...s.words, data as DictWord].sort((a, b) => a.word.localeCompare(b.word)) }))
        return data as DictWord
      },

      remove: async (id) => {
        const prev = get().words
        set({ words: prev.filter((w) => w.id !== id) })
        const { error } = await supabase.from('dictation_words').delete().eq('id', id)
        if (error) set({ words: prev })
      },
    }),
    {
      name: 'flowdesk-dictation',
      // Only the per-person copies; the words and the shortcuts themselves
      // live in the database.
      partialize: (s) => ({ cache: s.cache, shortcutFromDevice: s.shortcutFromDevice }),
      version: 1,
      // Version 0 kept one shortcut for the whole computer.
      migrate: (old, version) => {
        const prev = old as { shortcut?: Shortcut }
        return version === 0 ? { cache: {}, shortcutFromDevice: prev?.shortcut } : (old as DictationState)
      },
    },
  ),
)
