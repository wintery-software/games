import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { SCREENS } from '@/components/nav'
import { BackButton, Brand } from '@/components/ui'

// The top bar: one for the whole site, kept as the screen under it changes (App.tsx), as a phone's
// navigation bar is. On its left the way back up (at home, the site's name) and the screen's name,
// which changes in place; the screen puts its own things in the middle and at the end (BarMiddle,
// BarEnd), and may put its own control in place of the way back (BarBack).
//
// A screen leaves room for it at its top: var(--bar) (global.css).

type Slots = { back: HTMLElement | null; middle: HTMLElement | null; end: HTMLElement | null }

const Bar = createContext<{ slots: Slots; ownBack: (by: number) => void } | null>(null)

/** Whether the screen this is in is the one in front: only that one's things go in the bar. */
export const Front = createContext(true)

function Slot({ at, children }: { at: keyof Slots; children: ReactNode }) {
  const bar = useContext(Bar)
  const front = useContext(Front)
  const el = bar?.slots[at]
  return front && el ? createPortal(children, el) : null
}

/** The screen's things in the middle of the bar. */
export function BarMiddle({ children }: { children: ReactNode }) {
  return <Slot at="middle">{children}</Slot>
}

/** The screen's things at the end of the bar. */
export function BarEnd({ children }: { children: ReactNode }) {
  return <Slot at="end">{children}</Slot>
}

/** The screen's own way back, in place of the bar's back button. */
export function BarBack({ children }: { children: ReactNode }) {
  const bar = useContext(Bar)
  const front = useContext(Front)
  useEffect(() => {
    if (!front || !bar) return
    bar.ownBack(1)
    return () => bar.ownBack(-1)
  }, [front, bar])
  return <Slot at="back">{children}</Slot>
}

/** A slot's box: it takes no touches itself, its things do. */
const SLOT = 'pointer-events-none flex items-center [&>*]:pointer-events-auto'

/** The bar over the screens (`children`), for the screen in front at `path`. */
export function TopBar({ path, children }: { path: string; children: ReactNode }) {
  const [back, setBack] = useState<HTMLElement | null>(null)
  const [middle, setMiddle] = useState<HTMLElement | null>(null)
  const [end, setEnd] = useState<HTMLElement | null>(null)
  const [own, setOwn] = useState(0)
  const value = useMemo(() => ({ slots: { back, middle, end }, ownBack: (by: number) => setOwn((n) => n + by) }), [back, middle, end])
  const { name, parent } = SCREENS[path]
  return (
    <Bar.Provider value={value}>
      {children}
      {/* Over the screens as a menu changes (global.css), as it is over them the rest of the time. */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex h-(--bar) items-end gap-3 pr-[max(4vw,20px,env(safe-area-inset-right))] pl-[max(4vw,20px,env(safe-area-inset-left))]" style={{ viewTransitionName: 'bar' }}>
        <div className={`${SLOT} h-12 shrink-0 gap-4`}>
          <div ref={setBack} className={`${SLOT} empty:hidden`} />
          {own === 0 && (parent ? <BackButton href={parent} label="返回" size="lg" /> : <Brand />)}
          {name && (
            <span key={path} className="bar-in text-[18px] font-semibold tracking-[-0.01em]" style={{ viewTransitionName: 'bar-title' }}>
              {name}
            </span>
          )}
        </div>
        <div ref={setMiddle} className={`${SLOT} h-12 min-w-0 flex-1 justify-center`} />
        <div ref={setEnd} className={`${SLOT} h-12 shrink-0 gap-3`} />
      </header>
    </Bar.Provider>
  )
}
