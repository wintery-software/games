import { useRef, useState, type ReactNode } from 'react'

import { useSettle } from '@/components/useSettle'

const IN_MS = 420
const OUT_MS = 300

/**
 * Something that comes out of a point, grown to its size, while it is `on`, and shrinks away into it once it is not
 * (what it held last still in it): quick, from wherever it is by then. Its place is the parent's to say; `isWide`, in a
 * row: as wide as it is by then, the others making way.
 */
export function Pop({ on, isWide = false, children, onGone }: { on: boolean; isWide?: boolean; children: ReactNode; onGone?: () => void }) {
  const [isThere, setIsThere] = useState(on)
  if (on && !isThere) setIsThere(true)
  const last = useRef(children)
  if (on) last.current = children
  return isThere || on ? (
    <Popped
      on={on}
      isWide={isWide}
      onGone={() => {
        setIsThere(false)
        onGone?.()
      }}
    >
      {last.current}
    </Popped>
  ) : null
}

function Popped({ on, isWide, children, onGone }: { on: boolean; isWide: boolean; children: ReactNode; onGone: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const ref = useRef<HTMLDivElement>(null)
  const to = on ? 1 : 0
  const ms = on ? IN_MS : OUT_MS
  useSettle(ref, to, ms, (v) => ({ transform: v === 1 ? 'none' : `scale(${Math.max(0.001, v)})`, opacity: String(Math.min(1, Math.max(0, v * 2))) }), { from: 0, onRest: () => !on && onGone() })
  useSettle(box, to, ms, (v) => (isWide ? { maxWidth: v === 1 ? 'none' : `${Math.max(0, v) * (ref.current?.offsetWidth ?? 0)}px` } : {}), { from: 0 })
  return (
    <div ref={box} className="flex">
      <div ref={ref} className="flex shrink-0">
        {children}
      </div>
    </div>
  )
}
