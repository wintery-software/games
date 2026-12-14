import { useLayoutEffect, useState } from 'react'

/**
 * The whole seconds left till `deadline` (ms, on Date.now's clock), rounded up; null with none.
 *
 * The time is read again the moment the deadline changes, before the page is drawn: a turn handed on shows its own
 * seconds at once, never one counted from a time read a moment before (a second too many, for a beat). After that it
 * wakes as each second runs out, so the seconds change on the second, not up to a beat late.
 */
export function useSecondsLeft(deadline: number | null): number | null {
  const [now, setNow] = useState(() => Date.now())
  useLayoutEffect(() => {
    if (deadline === null) return
    let t = 0
    const wake = () => {
      const at = Date.now()
      setNow(at)
      if (at < deadline) t = window.setTimeout(wake, ((deadline - at) % 1000) + 1)
    }
    wake()
    return () => clearTimeout(t)
  }, [deadline])
  return deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000))
}
