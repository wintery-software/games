import { type MouseEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassDialogContent, Switch, Tip } from '@/components/kit'
import { useSettings } from '@/components/useSettings'
import { AffixRule, causeFact, clockText, Details, FreePoints, type FactRow } from '@/components/WeatDetails'
import { type FloatingWindow, useFloatingWindow, useIsInUse, useWindowKeys } from '@/components/FloatingWindow'
import { keepNoFocus, placeLook, PLACES } from '@/components/weatPlace'
import { TimeRing } from '@/components/WeatRing'
import { RIGHT_BUTTON } from '@/components/WeatStop'
import { listOf, richOf, t } from '@/i18n'
import { affixCategory, affixQuality, isOfAffix, type AffixId } from '@/weat/affixes'
import { type EffectKind, effectOf } from '@/weat/effectKinds'
import { CLOTHES, isClothing, WEAR_PLACES, type Clothing, type ClothingKind, type WearPlace, type Worn, type WornLeft } from '@/weat/clothes'
import { GearName, QualityMark } from '@/components/WeatGearName'
import { QUALITY_TEXT } from '@/components/weatQuality'
import { partsGive } from '@/weat/forge'
import { type Gear, gearIn, type GearKind, HAND_SLOTS, isRemedy, isSpoiled, isSupply, lastsOf, movesTogether, placeFor, type Stack, stackKg, swingCost, takesOf, type Weapon } from '@/weat/gear'
import { gainOf, toldOf, type Told } from '@/weat/gains'
import type { StatId } from '@/weat/weaponAffixes'
import { type Gun, mostOf } from '@/weat/guns'
import { freshness } from '@/weat/home'
import type { Own, Sheet } from '@/weat/net'
import type { Play, Using } from '@/weat/play'
import { holdPointer } from '@/weat/pointers'
import { isGoing } from '@/weat/ring'
import { affixName, categoryName, effectName, gearName, wearName, weightText } from '@/weat/say'
import { loadMost, loadOf, overload } from '@/weat/stats'
import { BARE_BAR, BETTER, KEY, LABEL, NAME, NOTE, PANEL, SMALL, WORDS, WORSE } from '@/weat/style'

// What a survivor carries, on the screen: the nine things at hand (PackBar) and all of the pack (PackDialog).
// What each thing is and does is weat/gear.ts's.

/** What is dragged now: the place it is from, and the one it would go to. */
type Drag = { from: Place | null; under: Place | null; /** What goes with it. */ others?: readonly Place[] }
const dragOver = (place: Place, drag?: Drag) => (!drag || drag.from === null ? null : drag.under === place ? 'here' : 'elsewhere')
/** A count lies over its thing's picture: edged, to be read on any. */
const COUNT = 'pixel-outline [--outline:var(--secondary)]'
const COUNT_CHOSEN = 'pixel-outline [--outline:var(--chosen)]'
/** What is dark is seen on a dark place by the light edge round its picture. */
const EDGE = 'drop-shadow-[0_0_1px_color-mix(in_oklab,var(--foreground)_70%,transparent),0_0_1px_color-mix(in_oklab,var(--foreground)_50%,transparent)]'
/** Under so much of what it lasts a weapon's bar, or a food's, is red; a food's under so much, amber. */
const WORN = 0.25
const STALE = 0.5
/** A food with more than this of its time left has no bar yet. */
const FRESH = 0.99
/** The time a food has left, while the fridge makes it longer. */
const COLD_TEXT = 'text-highlight'
const COLD_BAR = 'bg-cold'
/** The time food has left is read again so often. */
const LOOK_AGAIN_MS = 30_000
const MINUTE_MS = 60_000
const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000
/** Pressed and moved so far, a thing is dragged. */
const DRAG_PX = 6

export type PictureOf = (kind: GearKind) => string | undefined

export const Picture = ({ src, className }: { src?: string; className?: string }) => src && <img src={src} alt="" draggable={false} className={cn('pointer-events-none max-w-full object-contain [image-rendering:pixelated]', EDGE, className)} />

/** The time now, while food is shown, whose time runs out. */
function useFoodClock(stack: Stack | null) {
  const [, setNow] = useState(0)
  const isFood = stack?.until !== undefined
  useEffect(() => {
    if (!isFood) return
    const timer = setInterval(() => setNow(Date.now()), LOOK_AGAIN_MS)
    return () => clearInterval(timer)
  }, [isFood])
  return Date.now()
}

/** The bar under a thing's picture: how much a weapon or armour has left of what it lasts, or a food of its time (blue in the fridge, which makes it longer); null for none. */
function barOf(stack: Stack, now: number, isInFridge: boolean): { share: number; colour: string } | null {
  const gear = gearIn(stack)
  const lasts = lastsOf(gear)
  if (lasts) {
    const share = stack.left === undefined ? 1 : stack.left / lasts
    return share < 1 ? { share, colour: share < WORN ? 'bg-danger' : 'bg-unworn' } : null
  }
  const fresh = freshness(stack, now, isInFridge)
  if (!fresh) return null
  const { share, isCold } = fresh
  if (isCold) return { share, colour: COLD_BAR }
  return share < FRESH ? { share, colour: share < WORN ? 'bg-danger' : share < STALE ? 'bg-warning' : 'bg-unworn' } : null
}

const LeftBar = ({ share, colour, isOn }: { share: number; colour: string; isOn: boolean }) => (
  <span className={cn(BARE_BAR, 'absolute inset-x-1.5 bottom-1 h-1', isOn && 'bg-shade/40')}>
    <span className={cn('block h-full', colour, isOn && colour === COLD_BAR && 'bg-cold-chosen')} style={{ width: `${share * 100}%` }} />
  </span>
)

/** What a thing weighs, all there are in its place, at the top right of it. */
const Weight = ({ stack, isOn }: { stack: Stack; isOn: boolean }) => <span className={cn(SMALL, 'absolute top-1 right-1', isOn ? COUNT_CHOSEN : COUNT)}>{weightText(stackKg(stack))}</span>
/** Whether each thing in the pack and the stores has its weight on it. */
export function WeightSwitch({ className }: { className?: string }) {
  const [{ isWeightShown }, change] = useSettings()
  const show = (isOn: boolean) => change({ isWeightShown: isOn })
  return (
    <label className={cn(NOTE, 'flex shrink-0 items-center gap-2 whitespace-nowrap', className)} onMouseDown={keepNoFocus}>
      {/* (Pressed as the switch is; a label's own press would leave the switch the focus, and Space with it.) */}
      <span data-pressable="" onClick={(e) => (e.preventDefault(), show(!isWeightShown))}>{t('weat.pack.showWeight')}</span>
      <Switch label={t('weat.pack.showWeight')} checked={isWeightShown} onChange={show} />
    </label>
  )
}

/** One place of the pack: its thing, how many, how worn or how fresh, and how far through using it one is. `drag`: what is dragged from it, or over it. All else of it is in its tip. */
export function Slot({ stack, i, place = i, isOn, drag, isInFridge = false, isNumbered, isWeighed, using, pictureOf, onPick, tipSide }: { stack: Stack | null; i: number; /** Its name to what drags it, where it is not one of the pack. */ place?: Place; isOn: boolean; drag?: Drag; isInFridge?: boolean; isNumbered: boolean; /** Its weight is on it. */ isWeighed?: boolean; using?: Using | null; pictureOf: PictureOf; onPick: (e: MouseEvent<HTMLElement>) => void; tipSide?: 'top' | 'left' }) {
  const gear = stack && gearIn(stack)
  const now = useFoodClock(stack)
  const bar = stack && barOf(stack, now, isInFridge)
  const isUsed = isGoing(using) && using.slot === i
  /** How high the numbers at its foot are: over its bar, if it has one. */
  const foot = bar || stack?.loaded !== undefined ? 'bottom-2' : 'bottom-1'
  return (
    <Tip side={tipSide} isTapped={false} content={gear && <Details name={<GearName stack={stack!} />} facts={factsOf(stack!, now, isInFridge)} affixes={affixFacts(stack!)} />}>
      <GlassButtonGroupItem data-place={place} data-has={stack ? '' : undefined} aria-label={stack ? gearName(stack.kind) : t('weat.pack.empty')} aria-pressed={isOn} aria-keyshortcuts={isNumbered ? `${i + 1}` : undefined} className={cn('relative w-full min-w-0 !px-0', stack && 'touch-none', placeLook(isOn, dragOver(place, drag)))} onMouseDown={keepNoFocus} onClick={onPick}>
        <QualityMark q={stack?.q} isOn={isOn} />
        {stack && <Picture src={pictureOf(stack.kind)} className={cn('relative size-9', isUsed && 'invisible', isSpoiled(stack, now) && 'grayscale', (drag?.from === place || (drag && drag.from !== null && drag.others?.includes(place))) && 'opacity-30')} />}
        {using?.slot === i && <TimeRing time={using} picture={stack ? pictureOf(stack.kind) : undefined} className="pointer-events-none absolute inset-0 grid place-items-center" />}
        {isNumbered && <span className={cn(SMALL, 'absolute left-1.5', stack && isWeighed ? foot : 'top-1', isOn ? COUNT_CHOSEN : COUNT)}>{i + 1}</span>}
        {stack && isWeighed && <Weight stack={stack} isOn={isOn} />}
        {stack && (stack.n > 1 || stack.loaded !== undefined) && <span className={cn(SMALL, 'absolute right-1', foot, isOn ? COUNT_CHOSEN : COUNT)}>{stack.loaded ?? stack.n}</span>}
        {bar && <LeftBar {...bar} isOn={isOn} />}
      </GlassButtonGroupItem>
    </Tip>
  )
}

/** The mouse's right button on a thing uses it at once, as the button under the pack does, whatever is in hand staying there; a weapon goes in hand. (While something is used, it breaks that off: useStopByMouse.) */
function pressByMouse(e: MouseEvent, { play, own, using, onPick }: { play: Play; own: Own; using: Using | null; onPick?: (slot: number) => void }) {
  const place = placeOf(e.target as Element)
  if (e.button !== RIGHT_BUTTON || isGoing(using) || place === null || !kindAt(own, place)) return
  if (typeof place !== 'number') return play.undress(place as WearPlace)
  // (Picked first: the button of the one picked before lets go as it leaves, HoldToUse.)
  flushSync(() => onPick?.(place))
  const gear = gearIn(own.pack[place]!)
  if (gear.is === 'clothing') play.wear(place)
  else if (gear.is === 'weapon' || gear.is === 'gun') {
    const free = own.pack.slice(0, HAND_SLOTS).indexOf(null)
    const to = place < HAND_SLOTS ? place : free < 0 ? Math.max(0, own.hand) : free
    if (to !== place) play.moveGear(place, to), onPick?.(to)
    play.takeInHand(to)
  } else if (isRemedy(gear)) {
    if (!play.isHeldToUse) return play.consume(place)
    play.setUse(place)
    addEventListener('mouseup', () => play.setUse(null), { once: true })
  }
}

type BarProps = { own: Own; using: Using | null; isNumbered: boolean; pictureOf: PictureOf; onTake: (slot: number) => void }
/** The nine things at hand, the one in hand lit. That pressed again is put away (Play.pressHand). */
export function PackBar({ play, own, using, isNumbered, pictureOf, onTake, tipSide, className }: BarProps & { /** None: only to be looked at (a lesson's). */ play?: Play | null; tipSide?: 'top' | 'left'; className?: string }) {
  return (
    <GlassButtonGroup size="lg" aria-label={t('weat.pack.hotbar')} className={cn(PLACES, className)} onMouseDown={(e: MouseEvent) => play && pressByMouse(e, { play, own, using })}>
      {own.pack.slice(0, HAND_SLOTS).map((stack, i) => (
        <Slot key={i} {...{ stack, i, isNumbered, using, pictureOf, tipSide }} isOn={i === own.hand} onPick={() => onTake(i)} />
      ))}
    </GlassButtonGroup>
  )
}

/** A place things are dragged from and to: one of the pack, one of a store beside it, one on the body, or anywhere on the figure (`worn`). */
export type Place = number | `store${number}` | WearPlace | 'worn'
/** Where a thing let go of goes. */
export type Goal = Exclude<Place, 'worn'>
export const storeIndexOf = (place: Place) => (typeof place === 'string' && place.startsWith('store') ? +place.slice(5) : null)
/** The place at this element: in any open window, or of the nine on the screen. */
const placeOf = (at: Element | null): Place | null => {
  const place = at?.closest<HTMLElement>('[data-place]')?.dataset.place
  return place === undefined ? null : /^\d+$/.test(place) ? +place : (place as Place)
}
export const kindAt = ({ pack, worn }: Own, place: Place): GearKind | undefined => (typeof place === 'number' ? pack[place]?.kind : worn[place as WearPlace])
const under = (e: PointerEvent) => document.elementFromPoint(e.clientX, e.clientY)
/** Whether the world itself is at this point of the page: no window, nor anything else that lies over it. */
const isOutside = (e: PointerEvent) => !!under(e)?.closest('[data-world]')
/** Where what is taken from one place goes when let go of over another; null: nowhere. Clothes let go of on the figure go where they are worn. */
export function goalOf(own: Own, from: Place, over: Place | null): Goal | null {
  if (over === null || over === from) return null
  if (typeof over === 'number') return over
  const kind = typeof from === 'number' ? own.pack[from]?.kind : undefined
  return kind && isClothing(kind) ? CLOTHES[kind].place : null
}

type DragRules = {
  kindAt: (place: Place) => GearKind | undefined
  goalOf: (from: Place, over: Place | null) => Goal | null
  /** `others`: those that go with it into another window. */
  onDrop: (from: Place, to: Goal, others?: readonly Place[]) => void
  /** All that go with the one dragged from there, itself too; null: it alone. */
  withIt?: (from: Place) => readonly Place[] | null
  /** Let go of over the world, where that throws it away. */
  onOut?: (from: Place) => void
}
/** Each open window things are dragged in. A place of the pack, or on the body, is the same in all of them; one of a store is known to the store's own alone. */
const dragWindows = new Set<{ window: FloatingWindow; rules: { readonly current: DragRules }; show: (drag: Drag | null) => void }>()

/** The things of the open pack and what is worn, dragged from place to place by the mouse or a finger: `from`, the place of the one dragged; `under`, where it would go; `dragged`, its picture, to be drawn. `has`: what is in a place, and where it goes. */
export function usePackDrag(pictureOf: PictureOf, has: DragRules) {
  const [from, setFrom] = useState<Place | null>(null)
  const [to, setTo] = useState<Place | null>(null)
  /** What is dragged from another window, and would go somewhere in this. */
  const [guest, setGuest] = useState<Drag | null>(null)
  const holder = useFloatingWindow()
  const [isOut, setIsOut] = useState(false)
  const picture = useRef<HTMLDivElement>(null)
  const now = useRef(has)
  now.current = has
  useEffect(() => {
    if (!holder) return
    const own = { window: holder, rules: now, show: setGuest }
    dragWindows.add(own)
    return () => void dragWindows.delete(own)
  }, [holder])
  useEffect(() => {
    let press: { id: number; place: Place; x: number; y: number; isDrag: boolean } | null = null
    let hasDragged = false
    /** The other window at this point, if the thing would go in the store it shows: by its rules then. */
    const hostAt = (e: PointerEvent, from: Place) => {
      const at = under(e)
      const over = placeOf(at)
      if (over === null || storeIndexOf(over) === null || storeIndexOf(from) !== null) return null
      return [...dragWindows].find((d) => d.window !== holder && d.window.el?.contains(at)) ?? null
    }
    const goalAt = (e: PointerEvent, from: Place) => (hostAt(e, from)?.rules ?? now).current.goalOf(from, placeOf(under(e)))
    const follow = (e: PointerEvent) => {
      if (picture.current) picture.current.style.translate = `${e.clientX}px ${e.clientY}px`
    }
    const end = () => {
      press = null
      for (const d of dragWindows) d.show(null)
      setFrom(null)
      setTo(null)
      setIsOut(false)
      holdPointer(null)
    }
    const onDown = (e: PointerEvent) => {
      if (press) return
      hasDragged = false
      const at = e.target as Element
      // (Of several windows, each hears of its own things alone.)
      if (holder ? !holder.el?.contains(at) : !at.closest?.('[role=dialog]')) return
      const place = placeOf(at)
      if (place !== null && !e.button && now.current.kindAt(place)) press = { id: e.pointerId, place, x: e.clientX, y: e.clientY, isDrag: false }
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== press?.id) return
      if (!press.isDrag) {
        if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_PX) return
        press.isDrag = hasDragged = true
        setFrom(press.place)
      }
      const to = goalAt(e, press.place)
      const over = placeOf(under(e))
      const host = hostAt(e, press.place)
      setTo(to)
      for (const d of dragWindows) if (d.window !== holder) d.show(d === host ? { from: press.place, under: to } : null)
      setIsOut(!!now.current.onOut && isOutside(e))
      holdPointer(to === null && over !== null && over !== press.place ? 'no' : 'shut')
      follow(e)
    }
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== press?.id) return
      const to = press.isDrag ? goalAt(e, press.place) : null
      const { place } = press
      const host = hostAt(e, place)
      if (to !== null && host) host.rules.current.onDrop(place, to, now.current.withIt?.(place)?.filter((p) => p !== place))
      else if (to !== null) now.current.onDrop(place, to)
      else if (press.isDrag && isOutside(e)) now.current.onOut?.(place)
      end()
    }
    const onCancel = (e: PointerEvent) => void (e.pointerId === press?.id && end())
    // Escape leaves all as it was, and the pack open.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !press?.isDrag) return
      e.stopPropagation()
      e.preventDefault()
      end()
    }
    // (The click that ends a drag picks nothing, nor shuts the pack where it is outside of it.)
    const onClick = (e: globalThis.MouseEvent) => {
      if (!hasDragged) return
      hasDragged = false
      e.stopPropagation()
      e.preventDefault()
    }
    addEventListener('pointerdown', onDown, true)
    addEventListener('pointermove', onMove, true)
    addEventListener('pointerup', onUp, true)
    addEventListener('pointercancel', onCancel, true)
    addEventListener('click', onClick, true)
    addEventListener('keydown', onKey, true)
    return () => {
      removeEventListener('pointerdown', onDown, true)
      removeEventListener('pointermove', onMove, true)
      removeEventListener('pointerup', onUp, true)
      removeEventListener('pointercancel', onCancel, true)
      removeEventListener('click', onClick, true)
      removeEventListener('keydown', onKey, true)
      holdPointer(null)
    }
  }, [holder])
  const kind = from === null ? undefined : has.kindAt(from)
  const n = from === null ? 1 : (has.withIt?.(from)?.length ?? 1)
  const dragged = createPortal(
    <div ref={picture} aria-hidden className="pointer-events-none fixed top-0 left-0 z-[100]">
      {kind && <Picture src={pictureOf(kind)} className="size-12 -translate-x-1/2 -translate-y-1/2" />}
      {n > 1 && <span className={cn(ACCENT, SMALL, 'absolute top-2 left-2 px-1 py-0.5')}>{n}</span>}
      {/* (Over it, for a finger hides what is under.) */}
      {isOut && <span className={cn(LABEL, 'absolute -top-7 left-0 -translate-x-1/2 -translate-y-full text-destructive')}>{t('weat.pack.discard')}</span>}
    </div>,
    document.body,
  )
  return { from: from ?? guest?.from ?? null, under: from === null ? (guest?.under ?? null) : to, dragged }
}

/** The parts of the body at each side of the figure, from the head down. */
const BESIDE: readonly (readonly WearPlace[])[] = [
  ['head', 'body', 'legs'],
  ['back', 'vest', 'feet'],
]
/** A thing worn, as it would be in the pack. */
export const wornStack = (kind: ClothingKind, left?: number): Stack => ({ kind, n: 1, ...(left !== undefined && { left }) })
/** What is worn: the player's own figure in it, each place beside its part of the body; an empty one says which it is. `drag`: what is dragged from one, or over it. Without `onPick` they only tell of themselves. */
export function WornSlots({ play, of, worn, left: lefts = {}, on, isWeighed, pictureOf, onPick, drag }: { play: Play; /** Whose; none: the player's own. */ of?: string; worn: Worn; /** What its armour has left. */ left?: WornLeft; on: WearPlace | null; isWeighed?: boolean; pictureOf: PictureOf; onPick?: (place: WearPlace) => void; drag?: Drag }) {
  const figure = useMemo(() => play.figureIn(worn, of), [play, of, play.genderOf(of), WEAR_PLACES.map((place) => worn[place]).join()])
  const [left, right] = BESIDE.map((places, side) => (
    <div key={side} className="flex w-12 flex-col justify-between gap-2">
      {places.map((place) => {
        const kind = worn[place]
        const stack = kind && wornStack(kind, lefts[place])
        const bar = stack && barOf(stack, 0, false)
        return (
          <GlassButtonGroup key={place} size="lg" aria-label={wearName(place)} className={cn('w-full overflow-hidden', !kind && placeLook(false, dragOver(place, drag)))}>
            <Tip isTapped={!onPick} side={side ? 'right' : 'left'} content={kind && <Details name={gearName(kind)} facts={factsOf(stack!)} />}>
              <GlassButtonGroupItem data-place={of ? undefined : place} data-has={kind && onPick ? '' : undefined} aria-label={kind ? t('weat.pack.wornThere', { place: wearName(place), thing: gearName(kind) }) : wearName(place)} aria-pressed={on === place} disabled={!kind} className={cn('relative w-full min-w-0 !px-0', kind && 'touch-none', kind && placeLook(on === place, dragOver(place, drag)))} onMouseDown={keepNoFocus} onClick={() => onPick?.(place)}>
                {kind ? <Picture src={pictureOf(kind)} className={cn('size-9', drag?.from === place && 'opacity-30')} /> : <span className="text-[13px] font-normal">{wearName(place)}</span>}
                {stack && isWeighed && <Weight stack={stack} isOn={on === place} />}
                {bar && <LeftBar {...bar} isOn={on === place} />}
              </GlassButtonGroupItem>
            </Tip>
          </GlassButtonGroup>
        )
      })}
    </div>
  ))
  return (
    <div role="group" aria-label={t('weat.pack.worn')} data-place={of ? undefined : 'worn'} className="mx-auto flex h-40 w-48 shrink-0 items-stretch justify-between self-start">
      {left}
      <Picture src={figure} className="h-40 w-20" />
      {right}
    </div>
  )
}

type PackProps = { own: Own; using: Using | null; play: Play; isNumbered: boolean; pictureOf: PictureOf; onPlayer: () => void }
/** The pack's dialog. What is in it (Pack) is there only while it is open: shut, it hears no key and no drag. */
export const PackDialog = (props: PackProps) => (
  <GlassDialogContent className={PANEL}>
    <Pack {...props} />
  </GlassDialogContent>
)
/** All that is carried, and what is worn: one picked shows what it is, and is used or thrown away; any is dragged from place to place. */
function Pack({ own, using, play, isNumbered, pictureOf, onPlayer }: PackProps) {
  /** The places picked, the last first pressed or added at the end: from it a range goes. */
  const [picked, setPicked] = useState<readonly number[]>([Math.max(0, own.hand)])
  const [{ useBy, isWeightShown }] = useSettings()
  /** What is worn there is picked, and nothing of the pack. */
  const [wornAt, setWornAt] = useState<WearPlace | null>(null)
  const on = wornAt && own.worn[wornAt] ? wornAt : null
  const many = on ? [] : picked.filter((i) => own.pack[i])
  /** The only one picked. */
  const at = many[0]
  const stack: Stack | null = on ? wornStack(own.worn[on]!, own.wornLeft?.[on]) : many.length === 1 ? own.pack[at] : null
  const gear = stack && gearIn(stack)
  const pickAt = (i: number) => (setWornAt(null), setPicked([i]))
  /** Pressed: that one alone; with Ctrl, that one more or less; with Shift, all from the last to it. */
  const press = (i: number, e: MouseEvent<HTMLElement>) => {
    const last = picked.at(-1)
    if (on || last === undefined || !(e.shiftKey || e.ctrlKey || e.metaKey)) return pickAt(i)
    if (e.shiftKey) {
      const range = own.pack.flatMap((s, k) => (s && k !== last && k >= Math.min(last, i) && k <= Math.max(last, i) ? [k] : []))
      return setPicked([...range, last])
    }
    if (own.pack[i]) setPicked(many.includes(i) ? many.filter((k) => k !== i) : [...many, i])
  }
  const goesWith = (from: Place) => (typeof from === 'number' && many.length > 1 && many.includes(from) ? many : null)
  const move = (from: Place, to: Goal) => {
    if (typeof from === 'number') {
      if (typeof to !== 'number') return play.wear(from), setWornAt(to as WearPlace)
      const others = goesWith(from)
      if (others) {
        const moves = movesTogether(own.pack, others, from, to)
        for (const m of moves) play.moveGear(m.from, m.to)
        const went = new Map(moves.map((m) => [m.from, m.to]))
        return setPicked(others.map((i) => went.get(i) ?? i))
      }
      play.moveGear(from, to)
      return pickAt(to)
    }
    if (typeof to !== 'number') return
    play.undress(from as WearPlace, to)
    // (Among other things it goes to an empty place: World.undress.)
    const there = own.pack[to]
    const isTaken = there && !(isClothing(there.kind) && CLOTHES[there.kind].place === from)
    pickAt(isTaken ? Math.max(0, placeFor(own.pack, own.worn[from as WearPlace]!)) : to)
  }
  /** Dragged out of the pack. What is worn is taken off for it, if there is an empty place. */
  const throwOut = (from: Place) => {
    if (typeof from === 'number') {
      const thrown = goesWith(from) ?? [from]
      for (const i of thrown) play.discard(i)
      return setPicked(picked.filter((i) => !thrown.includes(i)))
    }
    const free = own.pack.indexOf(null)
    play.undress(from as WearPlace, free < 0 ? undefined : free)
    if (free >= 0) play.discard(free)
  }
  const drag = usePackDrag(pictureOf, { kindAt: (place) => kindAt(own, place), goalOf: (from, over) => (typeof over === 'number' && goesWith(from)?.includes(over) ? null : goalOf(own, from, over)), onDrop: move, withIt: goesWith, onOut: throwOut })
  const dragged: Drag = { from: drag.from, under: drag.under, others: (drag.from !== null && goesWith(drag.from)) || undefined }
  /** The place the mouse was last moved over, until a number picks another. */
  const pointed = useRef<Place | null>(null)
  useEffect(() => {
    const onMove = (e: PointerEvent) => void (pointed.current = e.pointerType === 'mouse' ? placeOf(e.target as Element) : null)
    addEventListener('pointermove', onMove)
    return () => removeEventListener('pointermove', onMove)
  }, [])
  // With Ctrl a number puts the thing the mouse is over, or the one picked, in its place.
  const put = useRef((_to: number) => {})
  put.current = (to) => {
    const from = pointed.current !== null && kindAt(own, pointed.current) ? pointed.current : (on ?? many.at(-1))
    pointed.current = null
    if (from !== undefined && from !== to && kindAt(own, from)) move(from, to)
  }
  const isUsable = !!gear && !['weapon', 'gun', 'ammo', 'material'].includes(gear.is)
  const isHeldToUse = useBy === 'hold' && !!gear && isRemedy(gear)
  /** What there is to do first with the one picked. */
  const useIt = () => {
    if (on) play.undress(on)
    else if (!isUsable) return
    else if (gear.is === 'clothing') play.wear(at)
    else if (isUsing) play.stopConsuming()
    else play.consume(at)
  }
  const discard = () => {
    for (const i of many) play.discard(i)
    setPicked([])
  }
  const isUsing = isGoing(using) && using.slot === at
  // The keys of the buttons under the pack, while it is the window in use: F, held where things are used by holding (with nothing to use, it is the world's), and G.
  const isInUse = useIsInUse()
  useWindowKeys(on || isUsable ? ['KeyF', 'KeyG'] : ['KeyG'])
  const act = useRef((_key: string) => {})
  act.current = (key) => {
    if (drag.from !== null || !isInUse) return
    if (key === 'KeyG') discard()
    else if (isHeldToUse) play.setUse(at)
    else useIt()
  }
  // A number by itself takes its place in hand, as it does out of the pack, and picks it here; it never moves a thing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea')) return
      if ((e.code === 'KeyG' || e.code === 'KeyF') && !e.ctrlKey && !e.metaKey && !e.altKey) return e.repeat ? undefined : act.current(e.code)
      const slot = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)
      // (Beside a thing's open menu a number picks of that: Weat.tsx, which may have heard it first.)
      if (!slot || e.metaKey || e.altKey || e.defaultPrevented || (!e.ctrlKey && play.isMenuOpen)) return
      // (Kept from the browser, held down too: Ctrl and a number is its way to another tab.)
      if (e.ctrlKey) e.preventDefault()
      if (e.repeat) return
      const to = +slot[1] - 1
      if (e.ctrlKey) return put.current(to)
      pointed.current = null
      play.takeInHand(to)
      setWornAt(null)
      setPicked([to])
    }
    const onUp = (e: KeyboardEvent) => void (e.code === 'KeyF' && play.setUse(null))
    addEventListener('keydown', onKey)
    addEventListener('keyup', onUp)
    return () => {
      removeEventListener('keydown', onKey)
      removeEventListener('keyup', onUp)
    }
  }, [play])
  const keyOf = (key: string) => isNumbered && isInUse && <kbd className={KEY}>{key}</kbd>
  const slots = (from: number, to: number) => (
    <GlassButtonGroup size="lg" aria-label={t(from ? 'weat.pack.title' : 'weat.pack.hotbar')} className={cn(PLACES, 'h-auto w-full shrink-0')}>
      {own.pack.slice(from, to).map((s, k) => (
        <Slot key={from + k} stack={s} i={from + k} isOn={many.includes(from + k)} drag={dragged} isNumbered={isNumbered && !from} isWeighed={isWeightShown} using={using} pictureOf={pictureOf} onPick={(e) => press(from + k, e)} />
      ))}
    </GlassButtonGroup>
  )
  return (
    <>
      <DialogHead title={t('weat.pack.title')}>
        {/* (On a phone held upright there is no room for the English word.) */}
        <span className={cn(NOTE, 'whitespace-nowrap')}>
          {t.rich('weat.pack.load', { load: <Load own={own} />, w: (inside: ReactNode) => <span className="max-sm:[&:not(:lang(zh))]:sr-only">{inside}</span> })}
        </span>
        <WeightSwitch className="max-sm:hidden" />
        <GlassButton size="md" className="max-sm:pixel-narrow relative max-sm:px-3" onClick={onPlayer}>
          {t('weat.player.title')}
          <FreePoints own={own} />
        </GlassButton>
        {drag.dragged}
      </DialogHead>
      {/* (On a phone held upright there is no room for it in the head.) */}
      <WeightSwitch className="justify-self-end sm:hidden" />
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem] landscape-phone:grid-cols-[1fr_12rem] landscape-phone:gap-2" onMouseDown={(e) => drag.from === null && pressByMouse(e, { play, own, using, onPick: pickAt })}>
        <div className="flex min-w-0 flex-col gap-3 landscape-phone:gap-2">
          {slots(0, HAND_SLOTS)}
          <div className="flex flex-col gap-1">{[1, 2].map((row) => slots(row * HAND_SLOTS, (row + 1) * HAND_SLOTS))}</div>
        </div>
        <WornSlots play={play} worn={own.worn} left={own.wornLeft} on={on} isWeighed={isWeightShown} pictureOf={pictureOf} onPick={setWornAt} drag={drag} />
      </div>
      <div className="flex min-h-30 flex-col gap-3 landscape-phone:min-h-20 landscape-phone:gap-2">
        {(gear || many.length > 1) && (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className={cn(NAME, !stack && WORDS)}>{stack ? <GearName stack={stack} /> : t.rich('weat.pack.picked', { n: many.length })}</span>
              <div className="ml-auto flex gap-2">
                {on ? (
                  <GlassButton size="md" aria-keyshortcuts="F" onClick={useIt}>
                    {t('weat.pack.takeOff')}
                    {keyOf('F')}
                  </GlassButton>
                ) : (
                  isUsable &&
                  (isHeldToUse ? (
                    <HoldToUse key={at} play={play} slot={at}>
                      {t('weat.pack.use')}
                      {keyOf('F')}
                    </HoldToUse>
                  ) : (
                    <GlassButton size="md" material="tinted" aria-keyshortcuts="F" className={ACCENT} onClick={useIt}>
                      {t(gear.is === 'clothing' ? 'weat.pack.putOn' : isUsing ? 'weat.pack.stop' : 'weat.pack.use')}
                      {keyOf('F')}
                    </GlassButton>
                  ))
                )}
                {!on && (
                  <GlassButton size="md" aria-keyshortcuts="G" className="text-destructive" onClick={discard}>
                    {t('weat.pack.discard')}
                    {keyOf('G')}
                  </GlassButton>
                )}
              </div>
            </div>
            {stack ? <Facts stack={stack} /> : <FactGrid facts={[[t('weat.fact.weight'), `${+many.reduce((kg, i) => kg + stackKg(own.pack[i]!), 0).toFixed(3)} kg`]]} />}
          </>
        )}
      </div>
    </>
  )
}

/** Uses what is in a place of the pack for as long as it is held, by the mouse, a finger or a key. */
function HoldToUse({ play, slot, children }: { play: Play; slot: number; children: ReactNode }) {
  const letGo = () => play.setUse(null)
  // (The last of it used, the button is gone from under the finger.)
  useEffect(() => letGo, [play])
  const isKey = (e: React.KeyboardEvent) => e.key === 'Enter' || e.key === ' '
  return (
    <GlassButton
      size="md"
      material="tinted"
      aria-keyshortcuts="F"
      className={cn(ACCENT, 'touch-none')}
      onPointerDown={(e: React.PointerEvent) => {
        if (e.button) return
        // (Held on though the finger strays from it.)
        e.currentTarget.setPointerCapture(e.pointerId)
        play.setUse(slot)
      }}
      onLostPointerCapture={letGo}
      onKeyDown={(e: React.KeyboardEvent) => isKey(e) && !e.repeat && play.setUse(slot)}
      onKeyUp={(e: React.KeyboardEvent) => isKey(e) && letGo()}
      onBlur={letGo}
    >
      {children}
    </GlassButton>
  )
}

/** Each fact under its name. */
export const FactGrid = ({ facts, className }: { facts: readonly FactRow[]; className?: string }) => (
  <dl className={cn('grid grid-cols-[repeat(3,auto)] gap-x-4 gap-y-2 text-[15px]', className)}>
    {facts.map(([name, value, colour]) => (
      <div key={name} className="min-w-0">
        <dt className={NOTE}>{name}</dt>
        <dd className={cn('leading-5 tabular-nums', colour)}>{value}</dd>
      </div>
    ))}
  </dl>
)

/** What a thing is good for, in numbers. */
export function Facts({ stack, isInFridge, className = 'sm:grid-cols-4 landscape-phone:grid-cols-6' }: { stack: Stack; isInFridge?: boolean; className?: string }) {
  const now = useFoodClock(stack)
  return (
    <div className="flex flex-col gap-3 landscape-phone:gap-2">
      <FactGrid facts={factsOf(stack, now, isInFridge)} className={className} />
      <AffixList affixes={stack.affixes} stack={stack} />
    </div>
  )
}

/** How much affixes add, or take off, after what they do it to. */
const Gain = ({ gain, isWorse }: Pick<Told, 'gain' | 'isWorse'>) => gain && <> <span className={cn('whitespace-nowrap', isWorse ? WORSE : BETTER)}>({gain})</span></>
const BETTER_VALUE = (inside: ReactNode) => <span className={cn('whitespace-nowrap', BETTER)}>{inside}</span>
const WORSE_VALUE = (inside: ReactNode) => <span className={cn('whitespace-nowrap', WORSE)}>{inside}</span>

type OfAffix = { id: AffixId; by?: number; stack?: Stack }
/** An affix's name, in the colour of how good it is (`by`: none told, in none). */
export const AffixName = ({ id, by }: Omit<OfAffix, 'stack'>) => <span className={cn('font-medium whitespace-nowrap', by !== undefined && QUALITY_TEXT[affixQuality({ id, by })])}>{affixName(id)}</span>
/** All one does, one thing after another, the numbers alone in a colour, green, or red where it is for the worse (the user's choice, 2026-12-23); and, of a thing that has it (`stack`), how much each comes to. */
export const AffixDoes = ({ id, by, stack, className = 'flex-wrap gap-x-3' }: OfAffix & { className?: string }) => (
  <span className={cn('flex tabular-nums', className)}>
    {toldOf(id, by, stack).map(({ does, gain, isWorse }, i) => (
      <span key={i} className="break-keep">
        <span className="text-muted-foreground">{richOf(does, isWorse ? WORSE_VALUE : BETTER_VALUE)}</span>
        <Gain gain={gain} isWorse={isWorse} />
      </span>
    ))}
  </span>
)
/** Its name, and what of a weapon it makes better. */
export function AffixTitle({ id, by }: Omit<OfAffix, 'stack'>) {
  const category = affixCategory(id)
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      <AffixName id={id} by={by} />
      {category && <span className={cn(NOTE, 'whitespace-nowrap')}>{categoryName(category)}</span>}
    </span>
  )
}
/** One of a thing's affixes in words: what it is, and what it does. */
const AffixLine = (of: OfAffix) => (
  <span className={cn('flex', affixCategory(of.id) ? 'flex-col' : 'flex-wrap gap-x-1.5')}>
    <AffixTitle {...of} />
    <AffixDoes {...of} />
  </span>
)
/** All of them, a line between them and the thing's own numbers over them (`by`: none told, between which bounds it may be). */
export const AffixList = ({ affixes, stack, className }: { affixes?: readonly { id: AffixId; by?: number }[]; stack?: Stack; className?: string }) =>
  !!affixes?.length && (
    <>
      <AffixRule />
      <ul aria-label={t('weat.pack.affixes')} className={cn('grid gap-x-6 gap-y-2 text-[15px] leading-5 sm:grid-cols-2 landscape-phone:grid-cols-2', className)}>
        {affixes.map((a) => (
          <li key={a.id}>
            <AffixLine {...a} stack={stack} />
          </li>
        ))}
      </ul>
    </>
  )
const affixFacts = (stack: Stack): FactRow[] => (stack.affixes ?? []).map((a) => [affixName(a.id), <AffixDoes {...a} stack={stack} className="flex-col" />, undefined, <AffixName {...a} />])

/** What is carried, of what goes with ease: the first alone in a colour, the more of a warning the more it is too much. */
export function Load({ own }: { own: Sheet }) {
  const over = overload(own)
  return (
    <>
      <span className={!over ? '' : over < 0.5 ? 'text-warning' : over < 1 ? 'text-destructive' : 'font-bold text-destructive'}>{loadOf(own).toFixed(1)}</span> / {loadMost(own).value} kg
    </>
  )
}
/** So many in a second, from how long one takes (s). */
export const rateText = (everyS: number) => t('weat.unit.perSecond', { n: +(1 / everyS).toFixed(2) })
export const percentText = (share: number) => `${Math.round(share * 100)}%`
const clothingFacts = (c: Clothing): FactRow[] => [
  [t('weat.fact.place'), wearName(c.place)],
  ...(c.guard ? [[t('weat.fact.guard'), percentText(c.guard)] as const] : []),
  ...(c.cover ? [[t('weat.fact.cover'), percentText(c.cover)] as const] : []),
  ...(c.pace ? [causeFact(t('weat.fact.pace'), c.pace, `${c.pace > 0 ? '+' : '-'}${percentText(Math.abs(c.pace))}`)] : []),
  ...(c.carryKg ? [[t('weat.fact.loadMost'), `+${c.carryKg} kg`] as const] : []),
]
/** So many are left of the most there can be; not told how many: a thing of its kind, no one's. What never wears out says so. */
const leftText = (left: number | undefined, most: number) => (most === Infinity ? t('weat.unit.neverBreaks') : left === undefined ? `${most}` : `${Math.min(left, most)} / ${most}`)
/** A weapon's numbers are told as they are without its affixes, and how much those add after each: 79 (+12). What it has left, of what it lasts or holds, is told of all there is. */
export function factsOf(stack: Stack, now = Date.now(), isInFridge = false): FactRow[] {
  const gear: Gear = gearIn(stack)
  const plain = { kind: stack.kind, q: stack.q }
  const and = (value: string, stat: StatId) => {
    const more = gainOf(stack, stat)
    return more.gain ? (
      <>
        <span className="whitespace-nowrap">{value}</span>
        <Gain {...more} />
      </>
    ) : (
      value
    )
  }
  const weight: [string, string] = [t('weat.fact.weight'), `${+(gear.kg * stack.n).toFixed(3)} kg`]
  if (gear.is === 'weapon') {
    const bare = gearIn(plain) as Weapon
    return [
      [t('weat.fact.damage'), and(`${bare.damage}`, 'damage')],
      [t('weat.fact.reach'), and(`${bare.reach} m`, 'reach')],
      [t('weat.fact.attackSpeed'), and(rateText(bare.everyS), 'rate')],
      [t('weat.fact.durability'), leftText(stack.left, gear.hits)],
      [t('weat.fact.weight'), and(`${bare.kg} kg`, 'kg')],
      [t('weat.fact.push'), and(`${bare.push} m`, 'push')],
      [t('weat.fact.staminaCost'), and(`${+swingCost(bare).toFixed(2)}`, 'effort')],
      [t('weat.fact.most'), t('weat.unit.targets', { n: gear.most })],
    ]
  }
  if (gear.is === 'clothing') return [...clothingFacts(gear), ...(gear.lasts ? [[t('weat.fact.durability'), leftText(stack.left, gear.lasts)] as [string, string]] : []), weight]
  if (isSupply(gear)) return [weight]
  if (gear.is === 'material') return [[t('weat.fact.forgeChance'), `+${percentText(partsGive(stack.q ?? 0))}`], weight]
  if (gear.is === 'ammo') return [weight]
  if (gear.is === 'gun') {
    const bare = gearIn(plain) as Gun
    return [
      [t('weat.fact.damage'), and(bare.pellets > 1 ? `${bare.damage} × ${bare.pellets}` : `${bare.damage}`, 'damage')],
      [t('weat.fact.range'), and(`${bare.range} m`, 'range')],
      [t('weat.fact.rangeMost'), `${mostOf(gear)} m`],
      [t('weat.fact.fireRate'), and(rateText(bare.everyS), 'rate')],
      [t('weat.fact.ammo'), gearName(gear.ammo)],
      [t('weat.fact.holds'), leftText(stack.loaded, gear.holds)],
      [t('weat.fact.reloadTime'), and(t('weat.unit.seconds', { n: bare.reloadS }), 'reload')],
      [t('weat.fact.spread'), and(`${bare.spreadDeg}°`, 'spread')],
      [t('weat.fact.recoil'), and(`${bare.recoil} J`, 'recoil')],
      [t('weat.fact.heard'), and(`${bare.heard} m`, 'heard')],
      [t('weat.fact.durability'), leftText(stack.left, gear.hits)],
      [t('weat.fact.weight'), and(`${bare.kg} kg`, 'kg')],
      ...(stack.loaded ? [[t('weat.fact.weightLoaded'), `${+stackKg(stack).toFixed(2)} kg`] as const] : []),
      [t('weat.fact.push'), and(`${bare.push} m`, 'push')],
      [t('weat.fact.through'), and(t('weat.unit.targets', { n: bare.through }), 'through')],
    ]
  }
  const fresh = freshness(stack, now, isInFridge)
  // (What an affix gives is told with it.)
  const gives = (Object.entries(gear.gives ?? {}) as [EffectKind, number][]).filter(([k]) => !isOfAffix(k))
  return [
    [t('weat.fact.takes'), t('weat.unit.seconds', { n: takesOf(gear) })],
    ...(gear.health ? [[t('weat.fact.health'), `+${gear.health}`] as [string, string]] : []),
    ...(gear.stamina ? [[t('weat.fact.stamina'), `+${gear.stamina}`] as [string, string]] : []),
    ...(gear.cures?.length ? [[t('weat.fact.cures'), listOf(gear.cures.map(effectName))] as [string, string]] : []),
    ...gives.map(([k, s]) => [effectName(k), effectOf(k).isLasting ? '∞' : clockText(s)] as [string, string]),
    ...(fresh ? [[t('weat.fact.shelfLife'), lifeText(fresh.leftMs, fresh.isCold), fresh.isCold ? COLD_TEXT : undefined] as const] : gear.is === 'food' ? [[t('weat.fact.shelfLife'), longText(gear.roomDays * DAY_MS)] as const] : []),
    weight,
  ]
}
/** How long food has left. */
const lifeText = (ms: number, isCold: boolean) => (ms <= 0 ? t('weat.unit.spoiled') : <span className={WORDS}>{richOf(['weat.unit.left', { time: longText(ms) }], (inside) => <span className={isCold ? COLD_TEXT : 'text-foreground'}>{inside}</span>)}</span>)
/** So long, in the largest unit there is one of. */
function longText(ms: number) {
  if (ms >= DAY_MS) return t('weat.unit.days', { n: Math.round(ms / DAY_MS) })
  if (ms >= HOUR_MS) return t('weat.unit.hours', { n: Math.round(ms / HOUR_MS) })
  return t('weat.unit.minutes', { n: Math.ceil(ms / MINUTE_MS) })
}
