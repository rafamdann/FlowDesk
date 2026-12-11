import { useEffect, useRef } from 'react'

/** What Innoweb Social's embedded pages tell FlowDesk (its docs/api/flowdesk-integration.md). */
export type InnowebMessage =
  | { source: 'innoweb-social'; type: 'scheduled'; postId: string; externalId: string | null; scheduledAt: string | null }
  | { source: 'innoweb-social'; type: 'closed'; postId: string | null; externalId: string | null }
  | { source: 'innoweb-social'; type: 'ready'; postId: string | null }
  /** Drafts-only mode: saved to the calendar as a draft at its date; nothing will be posted. */
  | { source: 'innoweb-social'; type: 'saved'; postId: string; externalId: string | null }

/**
 * Messages from the Innoweb Social page in `frame`, and only from it: the sender must be that frame's window,
 * from the origin of the link it was opened with, saying it is Innoweb Social. Anything else is ignored.
 */
export function useInnowebMessages(
  frame: React.RefObject<HTMLIFrameElement | null>,
  url: string | null,
  onMessage: (message: InnowebMessage) => void,
) {
  const handler = useRef(onMessage)
  useEffect(() => {
    handler.current = onMessage
  })
  useEffect(() => {
    if (!url) return
    let origin: string
    try {
      origin = new URL(url).origin
    } catch {
      return
    }
    const listen = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return
      const data = e.data as InnowebMessage | null
      if (!data || typeof data !== 'object' || data.source !== 'innoweb-social') return
      handler.current(data)
    }
    window.addEventListener('message', listen)
    return () => window.removeEventListener('message', listen)
  }, [url, frame])
}
