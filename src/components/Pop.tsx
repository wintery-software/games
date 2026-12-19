import { useRef, useState, type ReactNode } from 'react'

import { useSettle } from '@/components/useSettle'

const IN_MS = 420
const OUT_MS = 300

/**
 * Something that comes out of a point, grown to its size, while it is `on`, and shrinks away into it once it is not
 * (what it held last still in it): quick, from wherever it is by then. Its place is the parent's to say; `isWide`, in a
 * row: as wide as it is by then, the others making way; `isTall`, in a column: as high.
 */
export function Pop({ on, isWide = false, isTall = false, children, onGone }: { on: boolean; isWide?: boolean; isTall?: boolean; children: ReactNode; onGone?: () => void }) {
  const [isThere, setIsThere] = useState(on)
  if (on && !isThere) setIsThere(true)
  const last = useRef(children)
  if (on) last.current = children
  return isThere || on ? (
    <Popped
      on={on}
      isWide={isWide}
      isTall={isTall}
      onGone={() => {
        setIsThere(false)
        onGone?.()
      }}
    >
      {last.current}
    </Popped>
  ) : null
}

function Popped({ on, isWide, isTall, children, onGone }: { on: boolean; isWide: boolean; isTall: boolean; children: ReactNode; onGone: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const ref = useRef<HTMLDivElement>(null)
  const to = on ? 1 : 0
  const ms = on ? IN_MS : OUT_MS
  useSettle(ref, to, ms, (v) => ({ transform: v === 1 ? 'none' : `scale(${Math.max(0.001, v)})`, opacity: String(Math.min(1, Math.max(0, v * 2))) }), { from: 0, onRest: () => !on && onGone() })
  const most = (v: number, full = 0) => (v === 1 ? 'none' : `${Math.max(0, v) * full}px`)
  useSettle(box, to, ms, (v) => (isWide ? { maxWidth: most(v, ref.current?.offsetWidth) } : isTall ? { maxHeight: most(v, ref.current?.offsetHeight) } : {}), { from: 0 })
  return (
    <div ref={box} className="flex">
      <div ref={ref} className="flex shrink-0">
        {children}
      </div>
    </div>
  )
}
