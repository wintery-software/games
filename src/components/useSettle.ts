import { useLayoutEffect, useRef, type RefObject } from 'react'

import { restOf, settling, stateOf, type Way } from '@/shared/motion'

// An element that goes to a new state whenever it is given one, from wherever it is by then and as fast as it goes
// (shared/motion.ts): never a jump, never a dead stop.

/** Whether the device asks for no motion. */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * `ref`'s element taken to `to`, there in `ms`: `look`, how it looks at a value on the way. It starts at `from` (by
 * default where it is to be); `onRest` once it is there.
 */
export function useSettle(ref: RefObject<HTMLElement | null>, to: number, ms: number, look: (v: number) => Keyframe, { from = to, onRest }: { from?: number; onRest?: () => void } = {}) {
  const on = useRef<{ way: Way; t0: number } | null>(null)
  const rest = useRef(onRest)
  rest.current = onRest
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const now = performance.now()
    const was = on.current ? stateOf(on.current.way, now - on.current.t0) : { at: [from], v: [0] }
    const way = settling(was, [to], ms)
    on.current = { way, t0: now }
    Object.assign(el.style, look(to))
    if (still() || (was.at[0] === to && !was.v[0])) {
      // (What it returns is not this effect's to return: React would call it.)
      rest.current?.()
      return
    }
    const all = restOf(ms)
    const n = Math.ceil(all / 16)
    const a = el.animate(
      Array.from({ length: n + 1 }, (_, i) => look(way((i / n) * all)[0])),
      { duration: all },
    )
    // (There, to the eye, long before the last of it.)
    const id = window.setTimeout(() => rest.current?.(), ms)
    return () => {
      clearTimeout(id)
      a.cancel()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to])
}
