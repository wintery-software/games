import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassDialogClose, GlassDialogContent, GlassDialogTitle } from '@/components/kit'
import { effectOf, EFFECT_KINDS, type EffectKind, type Effects } from '@/weat/effectKinds'
import { WEAR_NAMES, WEAR_PLACES, type Clothing, type WearPlace, type Worn } from '@/weat/clothes'
import { type Gear, gearOf, type GearKind, HAND_SLOTS, isSpoiled, kgOf, type Stack } from '@/weat/gear'
import type { Own } from '@/weat/net'
import type { Play } from '@/weat/play'

// What a survivor carries, on the screen: the nine things at hand (PackBar), all of the pack (PackDialog), and what
// they are under (EffectChips). What each thing is and does is weat/gear.ts's.

/** The one chosen among several, under the mouse too. */
export const CHOSEN = `${ACCENT} hover:bg-sky-200 dark:hover:bg-sky-300`
/** A count lies over its thing's picture: edged, to be read on any. */
const COUNT = '[paint-order:stroke_fill] [-webkit-text-stroke:3px_var(--secondary)]'
const COUNT_CHOSEN = '[-webkit-text-stroke-color:var(--color-sky-200)] dark:[-webkit-text-stroke-color:var(--color-sky-300)]'
/** Under so much of what it lasts a weapon's wear is red. */
const WORN = 0.25
const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000
const SECOND_MS = 1000
/** Pressed and moved so far, a thing is dragged. */
const DRAG_PX = 6

/** Each thing's picture, taken once by the stage. */
export function useGearPictures(play: Play | null) {
  const pictures = useMemo(() => new Map<GearKind, string>(), [play])
  return (kind: GearKind) => {
    if (!pictures.has(kind) && play) pictures.set(kind, play.stage.gearPicture(kind))
    return pictures.get(kind)
  }
}
export type PictureOf = (kind: GearKind) => string | undefined

export const Picture = ({ src, className }: { src?: string; className?: string }) => src && <img src={src} alt="" draggable={false} className={cn('pointer-events-none max-w-full object-contain [image-rendering:pixelated]', className)} />

/** One place of the pack: its thing, how many, and how worn. `isUnder`: a thing dragged is over it. */
export function Slot({ stack, i, isOn, isUnder = false, isNumbered, pictureOf, onPick }: { stack: Stack | null; i: number; isOn: boolean; isUnder?: boolean; isNumbered: boolean; pictureOf: PictureOf; onPick: () => void }) {
  const gear = stack && gearOf(stack.kind)
  const wear = gear?.is === 'weapon' || gear?.is === 'gun' ? (stack!.left ?? gear.hits) / gear.hits : 1
  return (
    <GlassButtonGroupItem data-place={i} aria-label={gear ? gear.name : '空'} aria-pressed={isOn} aria-keyshortcuts={isNumbered ? `${i + 1}` : undefined} className={cn('relative w-full min-w-0 rounded-xl !px-0', isOn && CHOSEN, isUnder && 'ring-2 ring-sky-300 ring-inset dark:ring-sky-300')} onClick={onPick}>
      {stack && <Picture src={pictureOf(stack.kind)} className={cn('size-9', isSpoiled(stack, Date.now()) && 'grayscale')} />}
      {isNumbered && <span className="absolute top-1 left-1.5 text-[11px] leading-none font-medium tabular-nums opacity-70">{i + 1}</span>}
      {stack && (stack.n > 1 || stack.loaded !== undefined) && <span className={cn('absolute right-1 bottom-1 text-[11px] leading-none font-semibold tabular-nums', stack.loaded !== undefined && 'bottom-2', COUNT, isOn && COUNT_CHOSEN)}>{stack.loaded ?? stack.n}</span>}
      {wear < 1 && (
        <span className="absolute inset-x-1.5 bottom-1 h-[3px] overflow-hidden rounded-full bg-slate-950/40">
          <span className={cn('block h-full rounded-full', wear < WORN ? 'bg-red-500' : 'bg-emerald-500')} style={{ width: `${wear * 100}%` }} />
        </span>
      )}
    </GlassButtonGroupItem>
  )
}

/** The nine things at hand, the one in hand lit; `end`, one more cell after them. */
export function PackBar({ own, isNumbered, pictureOf, onTake, className, end }: { own: Own; isNumbered: boolean; pictureOf: PictureOf; onTake: (slot: number) => void; className?: string; end?: ReactNode }) {
  return (
    <GlassButtonGroup size="lg" aria-label="道具栏" className={cn('grid grid-cols-9 gap-0 overflow-hidden', className)}>
      {own.pack.slice(0, HAND_SLOTS).map((stack, i) => (
        <Slot key={i} {...{ stack, i, isNumbered, pictureOf }} isOn={i === own.hand} onPick={() => onTake(i)} />
      ))}
      {end}
    </GlassButtonGroup>
  )
}

/** The place of the open pack at this point of the screen, or under this element. */
const placeOf = (at: Element | null) => {
  const place = at?.closest<HTMLElement>('[role=dialog] [data-place]')?.dataset.place
  return place === undefined ? null : +place
}

/** The things of the open pack, dragged from place to place by the mouse or a finger: `under`, the place a dragged one is over; `dragged`, its picture, to be drawn. */
function usePackDrag(pack: Own['pack'], pictureOf: PictureOf, onDrop: (from: number, to: number) => void) {
  const [from, setFrom] = useState<number | null>(null)
  const [under, setUnder] = useState<number | null>(null)
  const picture = useRef<HTMLDivElement>(null)
  const now = useRef({ pack, onDrop })
  now.current = { pack, onDrop }
  useEffect(() => {
    let press: { id: number; place: number; x: number; y: number; isDrag: boolean } | null = null
    let hasDragged = false
    const placeAt = (e: PointerEvent) => placeOf(document.elementFromPoint(e.clientX, e.clientY))
    const follow = (e: PointerEvent) => {
      if (picture.current) picture.current.style.translate = `${e.clientX}px ${e.clientY}px`
    }
    const end = () => {
      press = null
      setFrom(null)
      setUnder(null)
    }
    const onDown = (e: PointerEvent) => {
      if (press) return
      hasDragged = false
      const place = placeOf(e.target as Element)
      if (place !== null && !e.button && now.current.pack[place]) press = { id: e.pointerId, place, x: e.clientX, y: e.clientY, isDrag: false }
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== press?.id) return
      if (!press.isDrag) {
        if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_PX) return
        press.isDrag = hasDragged = true
        setFrom(press.place)
      }
      const place = placeAt(e)
      setUnder(place === press.place ? null : place)
      follow(e)
    }
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== press?.id) return
      const to = press.isDrag ? placeAt(e) : null
      if (to !== null && to !== press.place) now.current.onDrop(press.place, to)
      end()
    }
    const onCancel = (e: PointerEvent) => void (e.pointerId === press?.id && end())
    // (The click that ends a drag picks nothing.)
    const onClick = (e: MouseEvent) => {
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
    return () => {
      removeEventListener('pointerdown', onDown, true)
      removeEventListener('pointermove', onMove, true)
      removeEventListener('pointerup', onUp, true)
      removeEventListener('pointercancel', onCancel, true)
      removeEventListener('click', onClick, true)
    }
  }, [])
  const stack = from === null ? null : pack[from]
  const dragged = createPortal(
    <div ref={picture} aria-hidden className="pointer-events-none fixed top-0 left-0 z-[100]">
      {stack && <Picture src={pictureOf(stack.kind)} className="size-12 -translate-x-1/2 -translate-y-1/2" />}
    </div>,
    document.body,
  )
  return { under, dragged }
}

/** What is worn, place by place: an empty one says which it is. */
export function WornSlots({ worn, on, pictureOf, onPick }: { worn: Worn; on: WearPlace | null; pictureOf: PictureOf; onPick: (place: WearPlace) => void }) {
  return (
    <GlassButtonGroup size="lg" aria-label="穿戴" className="grid h-auto w-full shrink-0 grid-cols-6 gap-0 self-start overflow-hidden sm:grid-cols-2 landscape-phone:grid-cols-2">
      {WEAR_PLACES.map((place) => {
        const kind = worn[place]
        return (
          <GlassButtonGroupItem key={place} aria-label={kind ? `${WEAR_NAMES[place]}：${gearOf(kind).name}` : WEAR_NAMES[place]} aria-pressed={on === place} disabled={!kind} className={cn('w-full min-w-0 rounded-xl !px-0', on === place && CHOSEN)} onClick={() => onPick(place)}>
            {kind ? <Picture src={pictureOf(kind)} className="size-9" /> : <span className="text-[12px] font-normal">{WEAR_NAMES[place]}</span>}
          </GlassButtonGroupItem>
        )
      })}
    </GlassButtonGroup>
  )
}

/** All that is carried, and what is worn: one picked shows what it is, and is used, moved or thrown away. */
export function PackDialog({ own, play, isNumbered, pictureOf }: { own: Own; play: Play; isNumbered: boolean; pictureOf: PictureOf }) {
  const [at, setAt] = useState(own.hand)
  const [isMoving, setIsMoving] = useState(false)
  /** What is worn there is picked, and nothing of the pack. */
  const [wornAt, setWornAt] = useState<WearPlace | null>(null)
  const on = wornAt && own.worn[wornAt] ? wornAt : null
  const stack: Stack | null = on ? { kind: own.worn[on]!, n: 1 } : own.pack[at]
  const gear = stack && gearOf(stack.kind)
  const pickAt = (i: number) => (setWornAt(null), setAt(i))
  const move = (from: number, to: number) => {
    play.moveGear(from, to)
    pickAt(to)
    setIsMoving(false)
  }
  const pick = (i: number) => (isMoving ? move(at, i) : pickAt(i))
  const { under, dragged } = usePackDrag(own.pack, pictureOf, move)
  /** The place the mouse was last moved over, until a number picks another. */
  const pointed = useRef<number | null>(null)
  useEffect(() => {
    const onMove = (e: PointerEvent) => void (pointed.current = e.pointerType === 'mouse' ? placeOf(e.target as Element) : null)
    addEventListener('pointermove', onMove)
    return () => removeEventListener('pointermove', onMove)
  }, [])
  // With Ctrl a number puts the thing the mouse is over, or the one picked, in its place.
  const put = useRef((_to: number) => {})
  put.current = (to) => {
    const from = pointed.current !== null && own.pack[pointed.current] ? pointed.current : on ? null : at
    pointed.current = null
    if (from !== null && own.pack[from]) move(from, to)
  }
  // A number by itself takes its place in hand, as it does out of the pack, and picks it here; it never moves a thing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const slot = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)
      if (!slot || e.metaKey || e.altKey) return
      // (Kept from the browser, held down too: Ctrl and a number is its way to another tab.)
      if (e.ctrlKey) e.preventDefault()
      if (e.repeat) return
      const to = +slot[1] - 1
      if (e.ctrlKey) return put.current(to)
      pointed.current = null
      play.takeInHand(to)
      setWornAt(null)
      setAt(to)
      setIsMoving(false)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [play])
  const slots = (from: number, to: number) => (
    <GlassButtonGroup size="lg" aria-label={from ? '背包' : '道具栏'} className="grid h-auto w-full shrink-0 grid-cols-9 gap-0 overflow-hidden">
      {own.pack.slice(from, to).map((s, k) => (
        <Slot key={from + k} stack={s} i={from + k} isOn={!on && from + k === at} isUnder={from + k === under} isNumbered={isNumbered && !from} pictureOf={pictureOf} onPick={() => pick(from + k)} />
      ))}
    </GlassButtonGroup>
  )
  return (
    <GlassDialogContent className="max-h-[78dvh] w-[min(94vw,680px)] max-sm:px-3 sm:max-w-none landscape-phone:max-h-[calc(100dvh-1rem)] landscape-phone:gap-2 landscape-phone:py-3">
      <div className="flex items-center gap-3">
        <GlassDialogTitle>背包</GlassDialogTitle>
        <span className="text-muted-foreground mr-auto text-[13px] tabular-nums">负重 {kgOf(own.pack).toFixed(1)} kg</span>
        <GlassDialogClose>关闭</GlassDialogClose>
        {dragged}
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_6.5rem] landscape-phone:grid-cols-[1fr_6.5rem] landscape-phone:gap-2">
        <div className="flex min-w-0 flex-col gap-3 landscape-phone:gap-2">
          {slots(0, HAND_SLOTS)}
          <div className="flex flex-col gap-1">{[1, 2].map((row) => slots(row * HAND_SLOTS, (row + 1) * HAND_SLOTS))}</div>
        </div>
        <WornSlots worn={own.worn} on={on} pictureOf={pictureOf} onPick={(place) => (setIsMoving(false), setWornAt(place))} />
      </div>
      <div className="flex min-h-30 flex-col gap-3 landscape-phone:min-h-20 landscape-phone:gap-2">
        {stack && gear && (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-[17px] leading-6 font-semibold">{gear.name}</span>
              <div className="ml-auto flex gap-2">
                {on ? (
                  <GlassButton size="md" onClick={() => play.undress(on)}>
                    脱下
                  </GlassButton>
                ) : (
                  !['weapon', 'gun', 'ammo'].includes(gear.is) && (
                    <GlassButton size="md" material="tinted" className={ACCENT} onClick={() => (gear.is === 'clothing' ? play.wear(at) : play.consume(at))}>
                      {gear.is === 'clothing' ? '穿上' : '使用'}
                    </GlassButton>
                  )
                )}
                {!on && (
                  <>
                    <GlassButton size="md" aria-pressed={isMoving} className={cn(isMoving && CHOSEN)} onClick={() => setIsMoving(!isMoving)}>
                      移动
                    </GlassButton>
                    <GlassButton size="md" className="text-destructive" onClick={() => (setIsMoving(false), play.discard(at))}>
                      丢弃
                    </GlassButton>
                  </>
                )}
              </div>
            </div>
            <Facts stack={stack} />
          </>
        )}
      </div>
    </GlassDialogContent>
  )
}

/** What a thing is good for, in numbers. */
export function Facts({ stack, className = 'sm:grid-cols-4 landscape-phone:grid-cols-7' }: { stack: Stack; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-3 gap-x-4 gap-y-2 text-[15px]', className)}>
      {factsOf(stack, gearOf(stack.kind)).map(([name, value]) => (
        <div key={name} className="min-w-0">
          <dt className="text-muted-foreground text-[12px] leading-4">{name}</dt>
          <dd className="leading-5 tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

const percentText = (share: number) => `${Math.round(share * 100)}%`
const clothingFacts = (c: Clothing): [string, string][] => [
  ['部位', WEAR_NAMES[c.place]],
  ...(c.guard ? [['伤害减免', percentText(c.guard)] as [string, string]] : []),
  ...(c.cover ? [['外伤防护', percentText(c.cover)] as [string, string]] : []),
  ...(c.pace ? [['移动速度', `${c.pace > 0 ? '+' : '−'}${percentText(Math.abs(c.pace))}`] as [string, string]] : []),
  ...(c.carryKg ? [['负重上限', `+${c.carryKg} kg`] as [string, string]] : []),
]
function factsOf(stack: Stack, gear: Gear): [string, string][] {
  const weight: [string, string] = ['重量', `${+(gear.kg * stack.n).toFixed(2)} kg`]
  if (gear.is === 'weapon')
    return [
      ['伤害', `${gear.damage}`],
      ['攻击距离', `${gear.reach} m`],
      ['攻击间隔', `${gear.everyS} 秒`],
      ['耐久度', `${stack.left ?? gear.hits} / ${gear.hits}`],
      weight,
      ['击退', `${gear.push} m`],
      ['同时命中', `${gear.most} 个`],
    ]
  if (gear.is === 'clothing') return [...clothingFacts(gear), weight]
  if (gear.is === 'ammo') return [weight]
  if (gear.is === 'gun')
    return [
      ['伤害', gear.pellets > 1 ? `${gear.damage} × ${gear.pellets}` : `${gear.damage}`],
      ['射程', `${gear.range} m`],
      ['射击间隔', `${gear.everyS} 秒`],
      ['弹药', gearOf(gear.ammo).name],
      ['装弹量', `${stack.loaded ?? 0} / ${gear.holds}`],
      ['装填', `${gear.reloadS} 秒`],
      ['声响范围', `${gear.heard} m`],
      ['耐久度', `${stack.left ?? gear.hits} / ${gear.hits}`],
      weight,
    ]
  const gives = Object.entries(gear.gives ?? {}) as [EffectKind, number][]
  return [
    ...(gear.health ? [['血量', `+${gear.health}`] as [string, string]] : []),
    ...(gear.stamina ? [['体力', `+${gear.stamina}`] as [string, string]] : []),
    ...(gear.cures?.length ? [['解除', gear.cures.map((k) => effectOf(k).name).join('、')] as [string, string]] : []),
    ...gives.map(([k, s]) => [effectOf(k).name, clockText(s)] as [string, string]),
    ...(stack.until === undefined ? [] : [['保质期', lifeText(stack.until - Date.now())] as [string, string]]),
    weight,
  ]
}
/** How long food has left, in the largest whole unit. */
const lifeText = (ms: number) => (ms <= 0 ? '已变质' : ms > 2 * DAY_MS ? `${Math.floor(ms / DAY_MS)} 天` : ms > HOUR_MS ? `${Math.floor(ms / HOUR_MS)} 小时` : '不足 1 小时')
const clockText = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** What the player is under, each with how long it has left, counted down here from what the server last said. */
export function EffectChips({ effects, className }: { effects: Effects; className?: string }) {
  const kinds = EFFECT_KINDS.filter((k) => k in effects)
  const [gone, setGone] = useState(0)
  useEffect(() => {
    setGone(0)
    if (!kinds.length) return
    const from = Date.now()
    const timer = setInterval(() => setGone((Date.now() - from) / SECOND_MS), SECOND_MS)
    return () => clearInterval(timer)
  }, [effects])
  if (!kinds.length) return null
  return (
    <ul aria-label="状态" className={cn('flex flex-wrap gap-1', className)}>
      {kinds.map((k) => (
        <li key={k} className={cn('rounded-full bg-slate-950/60 px-2 py-0.5 text-[12px] leading-4 font-medium whitespace-nowrap tabular-nums', effectOf(k).isGood ? 'text-emerald-300' : 'text-red-300')}>
          {effectOf(k).name}
          {effects[k] !== null && ` ${clockText(Math.max(0, effects[k]! - gone))}`}
        </li>
      ))}
    </ul>
  )
}
