import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Search01Icon, Settings01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassButton } from '@/components/kit'
import { go, SCREENS } from '@/components/nav'
import { BackButton, Brand } from '@/components/ui'

// The top bar: one for the whole site, kept as the screen under it changes (App.tsx), as a phone's
// navigation bar is. On its left the way back up (at home, the site's name) and the screen's name,
// which changes in place; the screen puts its own things after them, in the middle and at the end
// (BarStart, BarMiddle, BarEnd), and may put its own control in place of the way back (BarBack).
//
// A screen leaves room for it at its top: var(--bar) (global.css).

type Slots = { back: HTMLElement | null; start: HTMLElement | null; middle: HTMLElement | null; end: HTMLElement | null }

const Bar = createContext<{ slots: Slots; ownBack: (by: number) => void } | null>(null)

/** Whether the screen this is in is the one in front: only that one's things go in the bar. */
export const Front = createContext(true)

function Slot({ at, children }: { at: keyof Slots; children: ReactNode }) {
  const bar = useContext(Bar)
  const front = useContext(Front)
  const el = bar?.slots[at]
  return front && el ? createPortal(children, el) : null
}

/** The screen's things at the start of the bar, after the way back and its name. */
export function BarStart({ children }: { children: ReactNode }) {
  return <Slot at="start">{children}</Slot>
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

/** The site's search (Search.tsx), fetched once it is first opened, or behind the first screen (App.tsx). */
export const loadSearch = () => import('@/components/Search')
const Search = lazy(loadSearch)

/** A slot's box: it takes no touches itself, its things do. */
const SLOT = 'pointer-events-none flex items-center [&>*]:pointer-events-auto'

/**
 * A game's bar on a phone held sideways: a column at the left, the height of the screen, so the game has all of it
 * from the top (var(--bar) is then only the edge, and var(--side) the column's right; global.css). The way back at
 * the top, the screen's things in the middle (stacked: a game lays them out upright), its end at the bottom; no name.
 */
const COLUMN = {
  header: 'landscape-phone:right-auto landscape-phone:bottom-0 landscape-phone:h-auto landscape-phone:flex-col landscape-phone:items-center landscape-phone:gap-2 landscape-phone:pt-[max(8px,env(safe-area-inset-top))] landscape-phone:pr-0 landscape-phone:pb-[max(8px,env(safe-area-inset-bottom))] landscape-phone:pl-[max(12px,env(safe-area-inset-left))]',
  slot: 'landscape-phone:h-auto landscape-phone:flex-col landscape-phone:gap-2',
  name: 'landscape-phone:hidden',
  middle: 'landscape-phone:min-h-0 landscape-phone:w-full',
}

/** The bar over the screens (`children`), for the screen in front at `path`. */
export function TopBar({ path, children }: { path: string; children: ReactNode }) {
  const [back, setBack] = useState<HTMLElement | null>(null)
  const [start, setStart] = useState<HTMLElement | null>(null)
  const [middle, setMiddle] = useState<HTMLElement | null>(null)
  const [end, setEnd] = useState<HTMLElement | null>(null)
  const [own, setOwn] = useState(0)
  const value = useMemo(() => ({ slots: { back, start, middle, end }, ownBack: (by: number) => setOwn((n) => n + by) }), [back, start, middle, end])
  const { name, parent, game = false, isBackInMenu = false, isBare = false } = SCREENS[path]
  const c = game ? COLUMN : { header: '', slot: '', name: '', middle: '' }
  // The home screen and the rooms' menus: their search and their settings, at the end.
  const isMenu = !game && path !== '/settings/' && path !== '/admin/' && (path.split('/').filter(Boolean).length <= 1 || !!SCREENS[path]?.isMenu)
  const [isSearching, setSearching] = useState(false)
  useEffect(() => {
    if (!isMenu) return setSearching(false)
    // ⌘K or Ctrl+K, or / outside a field, as on most sites.
    const onKey = (e: KeyboardEvent) => {
      const isField = e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable]')
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !isField && !e.altKey && !e.ctrlKey && !e.metaKey)) {
        e.preventDefault()
        setSearching(true)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [isMenu])
  return (
    <Bar.Provider value={value}>
      {children}
      {/* Over the screens as a menu changes (global.css), as it is over them the rest of the time. */}
      {!isBare && <header
        data-game={game || undefined}
        className={`pointer-events-none fixed inset-x-0 top-0 z-30 flex h-(--bar) items-end gap-3 pr-[max(4vw,20px,env(safe-area-inset-right))] pl-[max(4vw,20px,env(safe-area-inset-left))] ${c.header}`}
        style={{ viewTransitionName: 'bar' }}
      >
        <div className={`${SLOT} h-12 shrink-0 gap-4 ${c.slot}`}>
          <div ref={setBack} className={`${SLOT} empty:hidden`} />
          {/* (Its place is kept, so the middle stays the middle.) */}
          {isBackInMenu && <span aria-hidden className="!pointer-events-none size-12" />}
          {own === 0 && !isBackInMenu && (parent ? <BackButton href={parent} label="返回" size="lg" /> : <Brand />)}
          {name && (
            <span key={path} className={`bar-in text-[18px] font-semibold tracking-[-0.01em] ${c.name}`} style={{ viewTransitionName: 'bar-title' }}>
              {name}
            </span>
          )}
          <div ref={setStart} className={`${SLOT} gap-3 empty:hidden ${c.slot}`} />
        </div>
        <div ref={setMiddle} className={`${SLOT} h-12 min-w-0 flex-1 justify-center ${c.slot} ${c.middle}`} />
        <div ref={setEnd} className={`${SLOT} h-12 shrink-0 gap-3 ${c.slot}`} />
        {/* The menus' search (Search.tsx) and settings (the home screen, the rooms' and the menus in them), last (Settings.tsx); a game's are its own menu (GameBase.tsx). */}
        {isMenu && (
          <div className={`${SLOT} h-12 shrink-0 gap-3`}>
            <GlassButton size="lg" material="clear" aria-label="搜索" onClick={() => setSearching(true)} className="w-12 !px-0">
              <HugeiconsIcon icon={Search01Icon} />
            </GlassButton>
            <GlassButton size="lg" material="clear" aria-label="设置" onClick={() => go('/settings/')} className="w-12 !px-0">
              <HugeiconsIcon icon={Settings01Icon} />
            </GlassButton>
          </div>
        )}
      </header>}
      {isSearching && (
        <Suspense fallback={null}>
          <Search onClose={() => setSearching(false)} />
        </Suspense>
      )}
    </Bar.Provider>
  )
}
