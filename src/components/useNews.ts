import { useEffect, useRef } from 'react'

/** Calls `hear` whenever a thing in a room shows something anew (PanelProps' `shows`): never for what it showed the last time one was at it. */
export function useNews(shows: unknown, hear: () => void) {
  const known = useRef(shows)
  useEffect(() => {
    if (shows === known.current) return
    known.current = shows
    hear()
  }, [shows])
}
