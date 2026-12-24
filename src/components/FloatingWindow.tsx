import { createContext, type PointerEvent as Press, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { cn } from 'cn'

import { useLandscapePhone, useNarrow } from '@/components/layout'
import { wholePixel } from '@/shared/pixelText'
import { atShare, type Box, clearOf, keptOnPage, type Point, shareOf } from '@/components/windowPlace'
import { holdPointer } from '@/weat/pointers'

// Dialogs that float over a game that goes on: a game that wraps its screen in <FloatingWindows> has every GlassDialog in
// it (plain.tsx) as such a window, with nothing changed in what the dialog holds. The page behind is not dimmed, blurred or
// held; its keys, its mouse and its touches are the game's as ever, but for what is pressed in a window. Several may be
// open at once: the one pressed last lies on top, and Escape shuts that one. A dialog that must be answered first is
// `alert`, and stays a dialog that holds the page.
//
// A window is dragged by its head (`data-window-head`, on DialogHead), by its bare rim, or by a grip in it
// (`data-window-grip`), and keeps its place in the browser under the name its GlassDialog gives it (`data-window`). On a
// phone it is docked, clear of the stick, and there is one at a time.

type Name = string
const PLACES_KEY = 'games:windows'
const readPlaces = (): Record<Name, Point> => {
  try {
    return JSON.parse(localStorage.getItem(PLACES_KEY) ?? '{}')
  } catch {
    return {}
  }
}
const keepPlace = (name: Name, share: Point) => {
  try {
    localStorage.setItem(PLACES_KEY, JSON.stringify({ ...readPlaces(), [name]: share }))
  } catch {
    // (No storage: not kept.)
  }
}
const MIDDLE: Point = { x: 0.5, y: 0.5 }

/** The windows lie over all of the game's own (z 30 at the most), under the loading screen and the dev panel (40). */
const LOWEST_Z = 31
const HIGHEST_Z = 39
/** What is pressed there is written, or is a control: no window is dragged by it. */
const CONTROLS = 'button, a, input, textarea, select, label, canvas, [role=slider], [role=switch], [data-place]'
const FIELDS = 'input:not([type=range]), textarea, [contenteditable]'

export type FloatingWindow = {
  name?: Name
  /** The one it was opened from, which it lies in. */
  from: FloatingWindow | null
  close: () => void
  /** The keys that are its own while it is the one in use. */
  keys: ReadonlySet<string>
  /** Its box, and where its corner is. */
  el: HTMLElement | null
  at: Point | null
  /** What of the page it covers (px), since it was last put down; null: docked, or over all of it. */
  box: Box | null
}

export class Windows {
  /** Those open, the one on top last. */
  private open: readonly FloatingWindow[] = []
  /** The one opened or pressed last, until the game itself is pressed. */
  private used: FloatingWindow | null = null
  private alerts = 0
  private escaped: Event | null = null
  private listeners = new Set<() => void>()
  /** Something of the game's that Escape shuts before any window; whether there was. */
  onEscape: () => boolean = () => false
  /** One begins to be dragged, or is put down: the game's own to use. */
  onDrag: (is: boolean) => void = () => {}
  isOneAtATime = false

  hear = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  private tell() {
    for (const l of this.listeners) l()
  }
  get all() {
    return this.open
  }
  get isBlocked() {
    return this.alerts > 0
  }
  isInUse = (w: FloatingWindow) => this.used === w
  zOf = (w: FloatingWindow) => Math.min(HIGHEST_Z, LOWEST_Z + Math.max(0, this.open.indexOf(w)))
  /** Whether a key is that of the window in use, not the game's. */
  takes = (code: string) => !!this.used?.keys.has(code)

  add(w: FloatingWindow) {
    this.open = [...this.open.filter((o) => o !== w), w]
    this.used = w
    if (this.isOneAtATime) this.leaveOnly(w)
    this.tell()
  }
  /** All others are shut, but for those it was opened from. */
  leaveOnly(w: FloatingWindow | undefined) {
    const kept = new Set<FloatingWindow>()
    for (let o: FloatingWindow | null | undefined = w; o; o = o.from) kept.add(o)
    for (const o of this.open) if (!kept.has(o)) o.close()
  }
  remove(w: FloatingWindow) {
    if (!this.open.includes(w)) return
    this.open = this.open.filter((o) => o !== w)
    if (this.used === w) this.used = this.open.at(-1) ?? null
    this.tell()
  }
  /** Pressed: on top, with those opened from it over it. */
  raise(w: FloatingWindow) {
    const isFrom = (o: FloatingWindow | null): boolean => !!o && (o === w || isFrom(o.from))
    const over = this.open.filter(isFrom)
    const next = [...this.open.filter((o) => !over.includes(o)), ...over]
    if (this.used === w && next.every((o, i) => o === this.open[i])) return
    this.open = next
    this.used = w
    this.tell()
  }
  /** The game is pressed: no window is in use. */
  leave() {
    if (!this.used) return
    this.used = null
    this.tell()
  }
  /** Its box is there, or gone. */
  shows(w: FloatingWindow, el: HTMLElement | null) {
    if (w.el === el) return
    w.el = el
    if (!el) w.at = w.box = null
    this.tell()
  }
  /** Put down somewhere, or of another size. */
  covers(w: FloatingWindow, box: Box) {
    if (w.box && w.box.x === box.x && w.box.y === box.y && w.box.w === box.w && w.box.h === box.h) return
    w.box = box
    this.tell()
  }
  alert(is: boolean) {
    this.alerts += is ? 1 : -1
    this.tell()
  }
  /** That press of Escape has been put to use. */
  took(e: Event) {
    this.escaped = e
  }
  /** Whether a press of Escape is to shut this one. Every open window asks: one press shuts one thing. */
  isEscaped(w: FloatingWindow, e: Event) {
    // (Held down, it is one press.)
    if (this.escaped === e || (e as KeyboardEvent).repeat) return false
    const field = (e.target as Element | null)?.closest?.(FIELDS)
    if (this.isBlocked || (field && !w.el?.contains(field)) || w !== this.open.at(-1)) return false
    this.escaped = e
    return !this.onEscape()
  }
}

/** Whether a press of Escape is the game's own: no window is there for it to shut. (Asked before they hear of it; one that the game then opens is not shut by the same press.) */
export function isEscapeLeft(windows: Windows, e: KeyboardEvent) {
  if (windows.all.length || windows.isBlocked) return false
  windows.took(e)
  return true
}

type Floats = { windows: Windows; places: Readonly<Record<Name, Point>> }
const FloatsContext = createContext<Floats | null>(null)
const WindowContext = createContext<FloatingWindow | null>(null)
/** What stands beside the window opened in it, and goes with it (WeatBust.tsx); on a phone it is placed about the window by itself. */
export const WindowAside = createContext<ReactNode>(null)

/** Every dialog in it floats. `places`: where the windows of these names are at first (shares: windowPlace.ts), else in the middle. */
export function FloatingWindows({ places = {}, children }: { places?: Floats['places']; children: ReactNode }) {
  const [windows] = useState(() => new Windows())
  const isOneAtATime = !!useDock()
  useEffect(() => {
    windows.isOneAtATime = isOneAtATime
    if (isOneAtATime) windows.leaveOnly(windows.all.at(-1))
  }, [windows, isOneAtATime])
  useEffect(() => {
    const onDown = (e: PointerEvent) => void ((e.target as Element | null)?.closest?.('[data-world]') && windows.leave())
    // (The mouse leaves no focus on a button: Space and Enter stay the game's. Come to with Tab, they are the button's.)
    const onMouse = (e: MouseEvent) => {
      const el = e.target as Element | null
      if (e.button || !el?.closest?.('button, [data-window]') || el.closest(`${FIELDS}, label, select, [role=slider], [role=combobox], [data-slot=slider]`)) return
      e.preventDefault()
      const { activeElement } = document
      if (activeElement instanceof HTMLElement && (activeElement.matches('button') || (el.closest('[data-window]') && activeElement.matches(FIELDS)))) activeElement.blur()
    }
    addEventListener('pointerdown', onDown, true)
    addEventListener('mousedown', onMouse, true)
    return () => {
      removeEventListener('pointerdown', onDown, true)
      removeEventListener('mousedown', onMouse, true)
    }
  }, [windows])
  const floats = useMemo(() => ({ windows, places }), [windows, places])
  return <FloatsContext value={floats}>{children}</FloatsContext>
}

/** The windows of the game it is in; null: its dialogs do not float. */
export const useWindows = () => useContext(FloatsContext)?.windows ?? null
/** The window it is in; null: none. */
export const useFloatingWindow = () => useContext(WindowContext)

/** What `of` says of the windows, followed as they change: something that is the same each time while they are (not an object made anew). */
export function useOfWindows<T,>(of: (windows: Windows) => T): T | null {
  const windows = useWindows()
  return useSyncExternalStore(
    useCallback((l: () => void) => windows?.hear(l) ?? (() => {}), [windows]),
    () => (windows ? of(windows) : null),
    () => null,
  )
}
/** Whether the window it is in is the one in use; in a dialog that does not float, always. */
export function useIsInUse() {
  const w = useFloatingWindow()
  const isInUse = useOfWindows((all) => !!w && all.isInUse(w))
  return !w || !!isInUse
}
/** These keys are those of the window it is in, while that is in use. */
export function useWindowKeys(codes: readonly string[]) {
  const w = useFloatingWindow()
  if (w) w.keys = new Set(codes)
}

/** How a phone has its windows: docked at the top, or at the right; null: a larger screen, where they float. */
export function useDock() {
  const isSideways = useLandscapePhone()
  const isNarrow = useNarrow()
  return isSideways ? 'right' : isNarrow ? 'top' : null
}

/** A dialog that holds the page, among windows that do not. */
export function AlertRoot({ open, children, ...rest }: Dialog.Root.Props) {
  const windows = useWindows()
  useEffect(() => {
    if (!open || !windows) return
    windows.alert(true)
    return () => windows.alert(false)
  }, [open, windows])
  return (
    <WindowContext value={null}>
      <Dialog.Root data-slot="dialog" open={open} {...(rest as object)}>
        {children}
      </Dialog.Root>
    </WindowContext>
  )
}

export function WindowRoot({ name, open = false, onOpenChange, children, ...rest }: Dialog.Root.Props & { name?: Name }) {
  const windows = useWindows()!
  const from = useFloatingWindow()
  const [w] = useState<FloatingWindow>(() => ({ name, from, close: () => {}, keys: new Set(), el: null, at: null, box: null }))
  const change = (is: boolean, details: Dialog.Root.ChangeEventDetails) => {
    if (!is && details.reason === 'escape-key' && !windows.isEscaped(w, details.event)) return details.cancel()
    onOpenChange?.(is, details)
  }
  w.close = () => onOpenChange?.(false, undefined as never)
  useLayoutEffect(() => {
    if (!open) return
    windows.add(w)
    return () => windows.remove(w)
  }, [windows, w, open])
  return (
    <WindowContext value={w}>
      <Dialog.Root {...rest} open={open} onOpenChange={change} modal={false} disablePointerDismissal>
        {children}
      </Dialog.Root>
    </WindowContext>
  )
}

/**
 * No motion as it comes and goes: a window is there at once, and gone at once. And no `duration-*` here without a
 * `transition-*` of its own: alone it makes every property take that long, the place too, which then begins anew at every
 * move of a drag and trails far behind the pointer.
 */
const LOOK =
  'group/window isolate grid w-full max-w-[calc(100%-2rem)] gap-6 rounded-[min(var(--radius-4xl),24px)] bg-popover p-6 text-sm text-popover-foreground shadow-xl ring-1 ring-foreground/5 transition-none outline-none sm:max-w-md dark:ring-foreground/10'
/** Upright, over the stick and the player, who is seen under it (a window that needs more of a small phone says so: `--window-least`); sideways, at the right, beside the stick. */
const DOCKED = {
  top: { at: '!top-[max(8px,env(safe-area-inset-top))] !left-2', size: '!w-[calc(100vw-1rem)] !max-w-none !max-h-[max(56dvh,var(--window-least,0px))]' },
  right: { at: '!top-2 !left-auto !right-[max(8px,calc(env(safe-area-inset-right)-24px))]', size: '!max-h-[calc(100dvh-1rem)] !max-w-[calc(100vw-var(--side)-140px-max(8px,env(safe-area-inset-right)-24px))]' },
}

/** `data-full-screen`: it takes all of the screen, and stays there. */
export function WindowContent({ children, className, initialFocus, ...rest }: Omit<Dialog.Popup.Props, 'className' | 'ref' | 'style'> & { className?: string; 'data-full-screen'?: string }) {
  const { windows, places } = useContext(FloatsContext)!
  const w = useFloatingWindow()!
  const phone = useDock()
  const isFull = rest['data-full-screen'] !== undefined
  const dock = isFull ? null : phone
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const aside = useContext(WindowAside)
  /** The panel itself, where something stands beside it. */
  const panel = useRef<HTMLDivElement>(null)
  const z = useOfWindows((all) => all.zOf(w))
  /** Where it was put, though there may be no room for it there now (px). */
  const wanted = useRef<Point | null>(null)
  /** The pointer that drags it, where that is in it, and where it was laid out as the drag began. */
  const drag = useRef<{ id: number; x: number; y: number; from: Point } | null>(null)

  const sizeOf = (e: HTMLElement) => ({ w: e.offsetWidth, h: e.offsetHeight })
  const page = () => ({ w: innerWidth, h: innerHeight })
  const put = (e: HTMLElement) => {
    const at = isFull ? { x: 0, y: 0 } : keptOnPage(wanted.current!, sizeOf(e), page())
    if (!isFull) w.at = at
    if (drag.current) drag.current.from = at
    e.style.translate = ''
    e.style.left = `${wholePixel(at.x)}px`
    e.style.top = `${wholePixel(at.y)}px`
    if (!isFull && !drag.current) windows.covers(w, { ...at, ...sizeOf(e) })
  }
  /** Dragged no longer: put down, or shut meanwhile. */
  const letGo = () => {
    if (!drag.current) return
    drag.current = null
    holdPointer(null)
    windows.onDrag(false)
  }
  useLayoutEffect(() => {
    windows.shows(w, el)
    if (!el) return letGo()
    if (dock || isFull) w.box = null
    if (dock) {
      el.style.left = el.style.top = el.style.translate = ''
      return
    }
    let width = 0
    /** Put anew where it is to be: as it opens, and as the page, or how wide it is, changes. */
    const place = () => {
      const size = sizeOf(el)
      width = size.w
      const share = (w.name && readPlaces()[w.name]) || (w.name && places[w.name]) || MIDDLE
      const others = windows.all.flatMap((o) => (o !== w && o.at ? [o.at] : []))
      const at = atShare(share, size, page())
      wanted.current = clearOf(at, others, size, page())
      put(el)
    }
    if (isFull) put(el)
    else if (!wanted.current || w.name === undefined) place()
    else put(el)
    width = el.offsetWidth
    const ro = new ResizeObserver(() => (isFull ? put(el) : !wanted.current || el.offsetWidth !== width ? place() : put(el)))
    ro.observe(el)
    const onPage = () => (isFull ? put(el) : place())
    addEventListener('resize', onPage)
    return () => {
      ro.disconnect()
      removeEventListener('resize', onPage)
    }
  }, [el, dock, isFull])
  useEffect(
    () => () => {
      windows.shows(w, null)
      letGo()
    },
    [windows, w],
  )

  const onPointerDown = (e: Press<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (dock || isFull || e.button || !el || !el.contains(target)) return
    const isGrip = !!target.closest('[data-window-grip]')
    const isHead = !!target.closest('[data-window-head]') && !target.closest(CONTROLS)
    // (Its rim; but not the scrollbar in it.)
    const isRim = target === (panel.current ?? el) && e.nativeEvent.offsetX < target.clientWidth
    if (!isGrip && !isHead && !isRim) return
    const from = w.at!
    drag.current = { id: e.pointerId, x: e.clientX - from.x, y: e.clientY - from.y, from }
    // (Dragged, it is a layer of its own that is only moved: laid out anew at each move, all over the game would be painted anew, and the game would lose a frame in four.)
    el.style.willChange = 'translate'
    windows.onDrag(true)
    e.currentTarget.setPointerCapture(e.pointerId)
    if (e.pointerType === 'mouse') holdPointer('shut')
  }
  const onPointerMove = (e: Press<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || !el) return
    const at = keptOnPage({ x: e.clientX - d.x, y: e.clientY - d.y }, sizeOf(el), page())
    wanted.current = w.at = at
    el.style.translate = `${wholePixel(at.x) - wholePixel(d.from.x)}px ${wholePixel(at.y) - wholePixel(d.from.y)}px`
  }
  const onPointerEnd = (e: Press<HTMLDivElement>) => {
    if (drag.current?.id !== e.pointerId) return
    letGo()
    if (el) {
      el.style.willChange = ''
      if (!dock) put(el)
    }
    if (el && w.name && w.at) keepPlace(w.name, shareOf(w.at, sizeOf(el), page()))
  }
  // (As it opens the focus stays where it is, for the game's keys; but in a field, if it has one.)
  const firstFocus = () => (el?.querySelector(FIELDS) ? true : false)
  const place = cn('fixed top-0 left-0', dock && DOCKED[dock].at)
  const look = cn(LOOK, className, dock && DOCKED[dock].size, 'data-nested-dialog-open:after:!opacity-0')
  return (
    <Dialog.Portal>
      <Dialog.Popup
        initialFocus={initialFocus ?? firstFocus}
        finalFocus={false}
        {...rest}
        ref={setEl}
        data-slot="dialog-content"
        data-window={w.name ?? ''}
        data-docked={phone ?? undefined}
        // (Its keys but those of a field, or of a control come to with Tab, are the game's: `isPlayed` in weat/play.ts.)
        data-beside=""
        style={{ zIndex: z ?? LOWEST_Z }}
        className={aside ? cn(place, 'isolate flex max-w-[calc(100vw-1rem)] gap-2 outline-none') : cn(look, place)}
        onPointerDownCapture={() => windows.raise(w)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        {aside ? (
          <>
            <div ref={panel} className={cn(look, 'relative min-w-0 shrink')}>
              <WindowAside value={null}>{children}</WindowAside>
            </div>
            {aside}
          </>
        ) : (
          children
        )}
      </Dialog.Popup>
    </Dialog.Portal>
  )
}
