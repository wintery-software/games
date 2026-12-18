// Gan deng yan's table with all that is drawn over it as it is played: the room's picture (gandengyan/room.ts), each
// minion's health, the news and the links floating where things happen, a skill card flown out and shown to all, the
// trap's banner, a card gone to ash, the stone over a trap laid; and its sounds. It plays what it is given: the game's
// page (Gandengyan.tsx) gives it the server's log, the card manager a card at work. What is the player's to see and to
// press beside it is the page's (`children`, over the table and under a card shown).

import { Fragment, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode, type Ref } from 'react'
import { createPortal } from 'react-dom'

import { FavouriteIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import GandengyanCanvas from '@/components/GandengyanCanvas'
import { Pill } from '@/components/Pill'
import { CARD_H, CARD_W } from '@/cards/art'
import { ALARM_MS, ALARM_PLAIN_MS, LAID_MS, LEAVE_MS, SHOW_MS, type Act, type Show } from '@/cards/gandengyan/acts'
import { actSound, stepSound } from '@/cards/gandengyan/actSounds'
import { paintSkill, photosLoaded, SKILL_INK } from '@/cards/gandengyan/art'
import trapAlarm from '@/cards/gandengyan/trap.webp?url'
import type { Snap, TableEvent } from '@/cards/gandengyan/game'
import { linkOf, newsOf, type News, type NewsTone, type SkillLink } from '@/cards/gandengyan/news'
import type { GandengyanRoom, GandengyanRoomOptions, ShowPhase, Spot } from '@/cards/gandengyan/room'
import { RARITY_NAME, SKILL_KIND_NAME, SKILLS, type SkillKey } from '@/cards/gandengyan/skills'
import { Ash } from '@/shared/ash'
import { Gem } from '@/shared/gem'
import { atBox, boxOf, falling, framesOf, near, settling, showing, stateOf, type Box, type State, type Way } from '@/shared/motion'
import { setTame } from '@/cards/sound'

/** A skill card shown large over the table: its width at most, and what its caption takes over it (CSS px). */
export const FACE_W = 200
const FACE_CAPTION = 48
/** How bright a card is in the room's light, against its picture: what the page draws of it begins and ends so (see ShownCard). */
const ROOM_SHADE = 0.82
/** A minion's health over its card: the heart's size, for the card's width in the picture, and between these (px). */
const HEART = 0.5
const HEART_MIN = 17
const HEART_MAX = 24
/** How long a word of news floats over the table (ms; as the float-up animation, global.css), and how far over the one before a second at the same place is (px). */
const NEWS_MS = 1600
const NEWS_STEP_PX = 48
/** Its middle is kept this far from the screen's sides (px): half the longest word's pill, and a margin. */
const NEWS_IN = 64
/** And this far from its top, as it rises (px): where those over it would not fit, they go under it. */
const NEWS_TOP = 50
/** Told under another's hand, it starts this far under (px): half the pill's height, and how far it rises. */
const NEWS_UNDER_PX = 26
const newsTop = (y: number, row: number) => (y - row * NEWS_STEP_PX >= NEWS_TOP ? y - row * NEWS_STEP_PX : Math.max(NEWS_TOP, y) + row * NEWS_STEP_PX)

/** A word of news (news.ts) floating where it happened. */
type Floating = News & { key: number; at: Spot; row: number; isUnder: boolean }

/** How long a skill card's link (news.ts) shows: its line drawn from the card to whom it reached, a ring at each end, and gone (ms; as the beam animation, global.css). */
const LINK_MS = 1200

/** A link drawn on the table: where it starts and ends on the screen, and its colour (the card's kind's; a trick's strike, white). */
type Drawn = SkillLink & { key: number; at: Spot; ends: Spot[]; ink: string }

/** The line's path from a to b: bowed, as a thing thrown (its middle a fifth of its length over the straight line). */
function arc(a: Spot, b: Spot) {
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const bow = Math.hypot(b.x - a.x, b.y - a.y) / 5
  return `M ${a.x} ${a.y} Q ${mx} ${my - bow} ${b.x} ${b.y}`
}

const NEWS_TONE: Record<NewsTone, string> = { gain: 'text-emerald-300', loss: 'text-rose-300', hit: 'text-rose-300' }

/** A skill card's face, as it is printed on the table's cards (gandengyan/art.ts), `width` CSS px wide. */
export function SkillFace({ skill, width }: { skill: SkillKey; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const height = Math.round((width * CARD_H) / CARD_W)
  useLayoutEffect(() => {
    const c = ref.current
    if (!c) return
    const ratio = devicePixelRatio || 1
    c.width = Math.round(width * ratio)
    c.height = Math.round(height * ratio)
    const paint = () => {
      const g = c.getContext('2d')
      if (g) paintSkill(g, skill, c.width, c.height)
    }
    paint()
    // (Again once its picture has come.)
    let live = true
    void photosLoaded().then(() => live && paint())
    return () => {
      live = false
    }
  }, [skill, width, height])
  const info = SKILLS[skill]
  return <canvas ref={ref} style={{ width, height }} role="img" aria-label={`${RARITY_NAME[info.rarity]}${SKILL_KIND_NAME[info.kind]} ${info.name}，费用 ${info.cost}：${info.text}`} />
}

/** Shrunk to nothing where it is. */
const vanished = ({ at: [x, y] }: State) => [x, y, 0]

/** A skill card the page has, flown out to be shown to all: its way, since `t0`, about `rest`; then how it goes, from where it is at the time;
 * one that hangs in the air first (see Leave), how it goes `back` from there. */
type Flown = { show: Show; rest: Box; way: Way; t0: number; leaves?: { from: State; to: Box | null; t0: number }; back?: { from: State; to: Box; t0: number } }

/** A spell that hangs while a trap has its say: so far from the middle towards its player, so large, and for at most so long (ms); then back to them in this long. */
const HANG = { on: 0.5, size: 0.4, most: 9000 }
const BACK_MS = 460
/** How a spell shown leaves: in a moment to its place on the page, gone on the way there; with none, shrunk to nothing. */
const SPELL_MS = 720
const spellGoing = ({ from, to }: { from: State; to: Box | null }) => (to ? settling(from, atBox(to), SPELL_MS) : falling(from, vanished(from), LEAVE_MS.vanish, 2.6))
const hanging = ({ from, to }: { from: State; to: Box | null }) => settling(from, to ? atBox(to) : vanished(from), 900)

/**
 * It drawn: flown out and shown, drifting on all the while; and, once it leaves, as it goes (see Leave): dropped on the
 * table, in the room's light more and more as the room's own card under it takes over; shrunk away; or fallen to `ash`.
 */
function ShownCard({ show, rest, way, t0, leaves, back, ash, room }: Flown & { ash: Ash | null; room: GandengyanRoom }) {
  const ref = useRef<HTMLDivElement>(null)
  const play = (frames: Keyframe[], from: number, ms: number) => {
    const a = ref.current?.animate(frames, { duration: ms, fill: 'both' })
    if (!a) return
    a.playbackRate = room.timeScale
    a.startTime = room.realOf(from)
  }
  useLayoutEffect(() => {
    const ms = show.gone - show.from + 500
    play(framesOf(way, rest, ms, (t) => ({ filter: `brightness(${ROOM_SHADE + (1 - ROOM_SHADE) * Math.min(1, t / 400)})` })), t0, ms)
  }, [])
  useLayoutEffect(() => {
    const box = ref.current
    if (!leaves || !box) return
    const { from, to } = leaves
    const ms = LEAVE_MS[show.leave]
    const face = box.querySelector('canvas')
    if (show.leave === 'ash' && ash && face) {
      ash.scatter(face, (t) => boxOf(way(leaves.t0 - t0 + t), rest), ms, room.timeScale)
      box.style.visibility = 'hidden'
    } else if (show.leave === 'hang') play(framesOf(hanging(leaves), rest, HANG.most), leaves.t0, HANG.most)
    else if (show.leave === 'vanish') play(framesOf(spellGoing(leaves), rest, ms, (t) => (to ? { opacity: 1 - near((t / ms) * 0.8) } : {})), leaves.t0, ms)
    else if (to) {
      const shade = (t: number) => Math.min(1, t / (ms * 0.3))
      play(framesOf(falling(from, atBox(to), ms), rest, ms, (t) => ({ filter: `brightness(${1 - (1 - ROOM_SHADE) * shade(t)})`, opacity: 1 - Math.min(1, Math.max(0, (t / ms - 0.08) / 0.22)) })), leaves.t0, ms)
    } else play(framesOf(falling(from, vanished(from), ms, 2.6), rest, ms), leaves.t0, ms)
  }, [leaves])
  useLayoutEffect(() => {
    if (back) play(framesOf(falling(back.from, atBox(back.to), BACK_MS), rest, BACK_MS, (t) => ({ opacity: 1 - Math.max(0, t / BACK_MS - 0.75) * 4 })), back.t0, BACK_MS)
  }, [back])
  return (
    <div ref={ref} className="pointer-events-none absolute will-change-transform" style={{ left: rest.x - rest.w / 2, top: rest.y - rest.h / 2 }} aria-hidden>
      <SkillFace skill={show.skill} width={rest.w} />
    </div>
  )
}

/** A sprung trap's banner, rendered (vfx/gandengyan/trap.py): a steel trap in grass, and 陷阱！ shouted over it; ready as the room starts. */
let trapPicture: HTMLImageElement | null = null

const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A trap sprung, announced: its picture, cut out, nothing behind it, comes up out of the very middle of the screen, stays,
 * and goes back into it (ALARM_MS); with no motion wanted, there and gone.
 */
function TrapAlarm({ rate }: { rate: number }) {
  const art = useRef<HTMLImageElement>(null)
  useLayoutEffect(() => {
    const c = art.current
    if (!c) return
    if (isStill()) return
    // Up, and on a little all the while it stays; and back, faster and faster, from there.
    const { grow, hold, shrink } = ALARM_MS
    const up: Way = (t) => [0, 0, 0.95 * near(t / grow) + 0.05 * near(t / (grow + hold) / 1.6)]
    const back = falling(stateOf(up, grow + hold), [0, 0, 0], shrink, 2.6)
    const all = grow + hold + shrink
    const a = c.animate(framesOf((t) => (t < grow + hold ? up(t) : back(t - grow - hold)), { x: 0, y: 0, w: 1, h: 1 }, all), { duration: all, fill: 'both' })
    a.playbackRate = rate
  }, [])
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center" role="alert">
      <img ref={art} src={trapAlarm} className="aspect-video w-full max-w-[900px] landscape:h-[72%] landscape:w-auto" alt="陷阱！" />
    </div>
  )
}

/** The room a card's large face has in the picture (CSS px): its middle across, and from where to where down. */
export type FaceArea = { x: number; top: number; foot: number }

/** Where a card's large face goes: as large as fits there with its caption under it. */
export function faceBox({ x, top, foot }: FaceArea): Box {
  const w = Math.round(Math.max(96, Math.min(FACE_W, ((foot - top - FACE_CAPTION) * CARD_W) / CARD_H)))
  return { x, y: (top + foot - FACE_CAPTION) / 2, w, h: Math.round((w * CARD_H) / CARD_W) }
}

export type StageHandle = {
  /** The table at once, nothing moving (as soon as the room is ready). */
  show: (snap: Snap) => void
  /** Steps played out, after any that still are. */
  play: (events: TableEvent[]) => void
  room: GandengyanRoom | null
}

type Insets = Pick<GandengyanRoomOptions, 'top' | 'bottom' | 'left' | 'right' | 'handLeft' | 'handRight' | 'tilt' | 'trapAt' | 'clockAt' | 'ruleAt' | 'covers'>

type Props = Insets & {
  ref?: Ref<StageHandle>
  /** The seat the table is seen from (-1: someone watching). */
  seat: number
  sound?: boolean
  /** No motion, whatever the device asks for. */
  still?: boolean
  /** How fast it all plays, sounds' moments too: 1 as it is, 0.5 half as fast. To be changed between plays. */
  timeScale?: number
  nameOf?: (seat: number) => string
  /** Where a card's large face may go (by default, between the table's top and the hand). */
  facesIn?: () => FaceArea
  onReady?: (room: GandengyanRoom) => void
  onStep?: (e: TableEvent) => void
  onIdle?: () => void
  /** A card is shown to all, or a trap announced, from now; or no more. */
  onShowing?: (is: boolean) => void
  /** Where a spell goes as it leaves (by default, shrunk away where it is): its box as it is there. */
  spellTo?: () => Box | null
  /** A card shown: out, there, or leaving, from where it then is and as fast as it goes. */
  onShown?: (phase: ShowPhase, show: Show, from: State | null) => void
  /** A trap is being laid by this seat, not to be counted yet (-1: none is). */
  onLaying?: (seat: number) => void
  onLayout?: (handHeight: number) => void
  onFrame?: () => void
  /** What a finger on the table does. */
  touch?: Pick<HTMLAttributes<HTMLDivElement>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'>
  children?: ReactNode
}

export default function GandengyanStage({ ref, seat, sound = true, still, timeScale = 1, nameOf = () => '机器人', facesIn, trapAt, clockAt, ruleAt, covers, onReady, onStep, onIdle, onShowing, spellTo, onShown, onLaying, onLayout, onFrame, touch, children, ...insets }: Props) {
  const room = useRef<GandengyanRoom | null>(null)
  const [snap, setSnap] = useState<Snap | null>(null)
  /** The table as it was before the step shown last (to tell what it did). */
  const before = useRef<Snap | null>(null)
  /** Steps given before the room was ready. */
  const early = useRef<TableEvent[]>([])
  const isPlain = () => still || isStill()
  const rate = useRef(timeScale)
  rate.current = timeScale
  /** Run once so much of the table's time has gone (ms). */
  const later = (fn: () => void, ms: number) => window.setTimeout(fn, ms / rate.current)
  /** The news floating over the table, and the lines thrown. */
  const [floating, setFloating] = useState<Floating[]>([])
  const [links, setLinks] = useState<Drawn[]>([])
  /** The act the room plays: a trap's alarm on (its key), a card shown, and its way. */
  const [alarm, setAlarm] = useState(0)
  const [large, setLarge] = useState<{ show: Show; phase: ShowPhase } | null>(null)
  const [flown, setFlown] = useState<Flown | null>(null)
  const flying = useRef<Flown | null>(null)
  /** A spell hanging in the air while the trap that turns it back has its say. */
  const [hung, setHung] = useState<Flown | null>(null)
  const hangs = useRef<Flown | null>(null)
  const hang = (f: Flown | null) => {
    hangs.current = f
    setHung(f)
  }
  const [laid, setLaid] = useState({ seat: -1, key: 0 })
  const gem = useRef<Gem | null>(null)
  const stone = useRef<HTMLCanvasElement>(null)
  const [isHere, setIsHere] = useState(false)
  const ash = useRef<Ash | null>(null)
  const layer = useRef<HTMLCanvasElement>(null)
  /** The shock wave reaching each minion (by id: ms from now), for its health to be thrown up with its card. */
  const [shaken, setShaken] = useState<{ key: number; at: Map<number, number>; hard: number } | null>(null)
  const playing = useRef<Act | null>(null)
  const newsKey = useRef(0)
  const [, setFramed] = useState(0)

  useImperativeHandle(ref, () => ({
    show: (s) => {
      before.current = s
      setSnap(s)
      room.current?.show(s)
    },
    play: (events) => {
      if (room.current) room.current.play(events)
      else early.current.push(...events)
    },
    get room() {
      return room.current
    },
  }))
  useEffect(() => room.current?.setTimeScale(timeScale), [timeScale])
  // Gan deng yan's table has no sharp sound (the user's ear): every high softened while it is there.
  useEffect(() => {
    setTame(true)
    return () => setTame(false)
  }, [])

  const area = () => {
    if (facesIn) return facesIn()
    const r = room.current
    const { top = 0 } = insets
    return r ? { x: r.middle().x, top: (typeof top === 'number' ? top : top()) + 8, foot: r.view.h - r.handHeight - 18 } : { x: 0, top: 0, foot: 0 }
  }

  const onAct = (a: Act) => {
    playing.current = a
    onShowing?.(!!a.show)
    const still = isPlain()
    if (a.isTrap) {
      const key = ++newsKey.current
      setAlarm(key)
      later(() => setAlarm((k) => (k === key ? 0 : k)), still ? ALARM_PLAIN_MS : ALARM_MS.grow + ALARM_MS.hold + ALARM_MS.shrink)
    }
    if (a.isLaid) {
      const s = a.steps[0].e.note!.seat
      onLaying?.(s)
      later(() => {
        onLaying?.(-1)
        setLaid((was) => ({ seat: s, key: was.key + 1 }))
      }, LAID_MS.pop)
    }
    // The spell that hangs: struck back to its player as the trap does what it does.
    if (hangs.current && !hangs.current.back) {
      if (!a.isTrap || !a.look) hang(null)
      else
        later(() => {
          const [f, r] = [hangs.current, room.current]
          if (!f?.leaves || !r) return
          const { x, y } = r.seatSpot(f.show.seat)
          const now = r.now()
          hang({ ...f, back: { from: stateOf(hanging(f.leaves), now - f.leaves.t0), to: { ...f.rest, x, y, w: f.rest.w * 0.12, h: f.rest.h * 0.12 }, t0: now } })
          later(() => hang(null), BACK_MS)
        }, a.look.first)
    }
    if (sound) actSound(a, still, rate.current)
    const seatOf = a.steps[0].e.note?.seat
    if (a.isBomb && !still && seatOf !== undefined && room.current) setShaken({ key: ++newsKey.current, at: room.current.shakenAt(seatOf), hard: a.power ?? 1 })
  }
  // A skill card shown to all: out of its player's place to the middle, there, and then gone (see ShownCard); with no motion wanted, only there.
  const onShow = (phase: ShowPhase, show: Show, at: Box | null, now: number) => {
    onShown?.(phase, show, phase === 'away' ? shownAt(now) : null)
    if (phase === 'out') {
      const rest = faceBox(area())
      flying.current = at && !isPlain() ? { show, rest, way: showing(at, rest, SHOW_MS.out), t0: now } : null
    } else if (phase === 'away' && flying.current && show.leave === 'hang') {
      const { rest } = flying.current
      const spot = room.current?.seatSpot(show.seat) ?? rest
      const to = { x: rest.x + (spot.x - rest.x) * HANG.on, y: rest.y + (spot.y - rest.y) * HANG.on, w: rest.w * HANG.size, h: rest.h * HANG.size }
      hang({ ...flying.current, leaves: { from: shownAt(now)!, to, t0: now } })
      flying.current = null
    } else if (phase === 'away' && flying.current) flying.current = { ...flying.current, leaves: { from: shownAt(now)!, to: at ?? (show.leave === 'vanish' ? (spellTo?.() ?? null) : null), t0: now } }
    else if (phase === 'gone') flying.current = null
    setFlown(flying.current)
    onShowing?.(phase !== 'gone')
    setLarge(phase === 'gone' ? null : { show, phase })
  }
  /** Where it is now, how wide, and how fast all that goes (CSS px, a ms). */
  const shownAt = (now: number) => {
    const f = flying.current
    if (!f) return null
    const s = stateOf(f.way, now - f.t0)
    if (!f.leaves) return s
    const t = now - f.leaves.t0
    // (Gone to ash, there is less and less of it.)
    return f.show.leave === 'ash' ? { ...s, at: [s.at[0], s.at[1], s.at[2] * (1 - near(t / 700))] } : stateOf(f.show.leave === 'vanish' ? spellGoing(f.leaves) : falling(f.leaves.from, vanished(f.leaves.from), LEAVE_MS.vanish, 2.6), t)
  }
  useEffect(() => {
    if (layer.current && !isPlain()) ash.current = new Ash(layer.current)
    if (!trapPicture) {
      trapPicture = new Image()
      trapPicture.src = trapAlarm
      void trapPicture.decode().catch(() => {})
    }
    setIsHere(true)
    return () => ash.current?.dispose()
  }, [])
  /** Where a seat is, on the page, when nothing says where its traps are counted. */
  const onPage = (s: number): Spot | null => {
    const at = room.current?.seatSpot(s)
    const b = layer.current?.getBoundingClientRect()
    return at && b ? { x: b.x + at.x, y: b.y + at.y } : null
  }
  useEffect(() => {
    if (!stone.current || isPlain()) return
    const g = (gem.current = new Gem(stone.current, [0.66, 0.36, 1]))
    return () => g.dispose()
  }, [isHere])
  // The stone over the count of the one whose trap was just laid, as it goes up.
  useEffect(() => {
    const at = laid.key ? (trapAt?.(laid.seat) ?? onPage(laid.seat)) : null
    const c = stone.current
    if (!at || !c) return
    c.style.left = `${at.x}px`
    c.style.top = `${at.y}px`
    gem.current?.flash(LAID_MS.all, rate.current)
  }, [laid])
  const step = (e: TableEvent) => {
    setSnap(e.snap)
    // What the step did to whom, floated where it happened (the room still has the table as it was: its minions where they were).
    const news = newsOf(before.current, e)
    const link = linkOf(before.current, e)
    before.current = e.snap
    const r = room.current
    // Where a skill card's doing came from, and whom it reached: a line from the one to the other, unless its own effect
    // goes there; the card's name with it, unless it has just been shown. (A trap sprung has been announced.)
    const a = playing.current
    const isDrawn = !a?.isBomb && (!a?.look || isPlain())
    if (r && link && !(e.kind === 'reveal' && a?.isTrap) && (isDrawn || !a?.show)) {
      const spot = (end: { seat: number; minion?: number }) => (end.minion !== undefined ? r.minionSpot(end.minion) : null) ?? r.seatSpot(end.seat)
      const key = ++newsKey.current
      const at = spot(link.from)
      const ends = link.to.map(spot).filter((b) => Math.hypot(b.x - at.x, b.y - at.y) > 24)
      const ink = link.skill ? SKILL_INK[SKILLS[link.skill].kind] : '#ffffff'
      later(() => setLinks((l) => l.filter((x) => x.key !== key)), LINK_MS)
      setLinks((l) => [...l, { ...link, key, at, ends: isDrawn ? ends : [], ink }])
    }
    if (r && news.length) {
      const adds = news.map((n) => {
        const under = n.minion === undefined ? r.underHand(n.seat) : null
        const at = under ?? (n.minion !== undefined ? r.minionSpot(n.minion) : null) ?? r.seatSpot(n.seat)
        const key = ++newsKey.current
        later(() => setFloating((f) => f.filter((x) => x.key !== key)), NEWS_MS)
        return { ...n, key, at, isUnder: !!under }
      })
      // Each over the ones still floating at the same place.
      setFloating((was) => adds.reduce<Floating[]>((out, a) => [...out, { ...a, row: out.filter((f) => f.seat === a.seat && f.minion === a.minion).length }], was))
    }
    if (sound) stepSound(e, isPlain(), rate.current)
    onStep?.(e)
  }

  // (The style sheet's own motion as fast as the rest.)
  const over = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    for (const a of over.current?.getAnimations({ subtree: true }) ?? []) a.playbackRate = rate.current
  }, [floating, links, shaken])

  const r = room.current
  const heart = r ? Math.round(Math.min(HEART_MAX, Math.max(HEART_MIN, r.minionWidth * HEART))) : HEART_MAX
  return (
    <>
      <div className="absolute inset-0" {...touch}>
        <GandengyanCanvas
          still={still}
          sound={sound}
          onReady={(r) => {
            room.current = r
            r.setTimeScale(rate.current)
            if (before.current) r.show(before.current)
            onReady?.(r)
            if (early.current.length) r.play(early.current.splice(0))
          }}
          onStep={step}
          onIdle={onIdle}
          onAct={onAct}
          onShow={onShow}
          shownAt={shownAt}
          trapAt={trapAt}
          clockAt={clockAt}
          ruleAt={ruleAt}
          covers={covers}
          onLayout={onLayout}
          onFrame={() => {
            setFramed((n) => n + 1)
            onFrame?.()
          }}
          seat={seat}
          label="干瞪眼牌桌"
          {...insets}
        />
      </div>

      <div ref={over} className="pointer-events-none absolute inset-0">
        {/* Each minion's health now, on the corner of its card where its own is printed. */}
        {snap &&
          r?.minions().map(({ seat: s, id, at: spot }) => {
            const m = snap.boards[s]?.find((x) => x.id === id)
            if (!m) return null
            return (
              // Its health now, on the heart printed on its card.
              <span key={id} className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 font-num leading-none font-bold text-white transition-opacity duration-150 ${large?.phase === 'there' ? 'opacity-0' : ''}`} style={{ left: spot.x, top: spot.y, width: heart, height: heart, fontSize: Math.round(heart * 0.54) }} aria-label={`${SKILLS[m.skill].name} 生命 ${m.hp}`}>
                <span key={shaken?.key} className={`relative flex size-full items-center justify-center ${shaken?.at.has(id) ? 'thrown' : ''}`} style={{ animationDelay: `${shaken?.at.get(id) ?? 0}ms`, '--hard': shaken?.hard ?? 1 } as CSSProperties}>
                  <HugeiconsIcon icon={FavouriteIcon} size={heart} strokeWidth={2} className="absolute inset-0 fill-rose-500 text-slate-950" />
                  <span className="relative">{m.hp}</span>
                </span>
              </span>
            )
          })}

        {/* Each skill card's doing: a line thrown from the card to whom it reached, a ring where it started (the card's
            name under it) and one where it landed. */}
        {links.length > 0 && (
          <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden>
            {links.flatMap((l) =>
              l.ends.map((b, i) => {
                const d = arc(l.at, b)
                return (
                  <g key={`${l.key}-${i}`}>
                    <path d={d} pathLength={1} className="beam" fill="none" stroke={l.ink} strokeWidth={3} strokeLinecap="round" />
                    <circle r={6} fill={l.ink} className="beam-head">
                      <animateMotion dur={`${0.36 / timeScale}s`} fill="freeze" path={d} keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.4 0 0.6 1" />
                    </circle>
                  </g>
                )
              }),
            )}
          </svg>
        )}
        {links.map((l) => (
          <Fragment key={l.key}>
            <span className="ring-ping pointer-events-none absolute size-14 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px]" style={{ left: l.at.x, top: l.at.y, borderColor: l.ink }} aria-hidden />
            {(l.skill || l.why) && (
              <span className="float-name pointer-events-none absolute -translate-x-1/2 rounded-full bg-slate-950/80 px-2.5 py-0.5 text-[13px] font-semibold whitespace-nowrap" style={{ left: `clamp(${NEWS_IN}px, ${l.at.x}px, calc(100% - ${NEWS_IN}px))`, top: l.at.y + 30, color: l.ink }} aria-hidden>
                {l.skill ? SKILLS[l.skill].name : l.why}
              </span>
            )}
            {l.ends.map((b, i) => (
              <span key={i} className="ring-ping ring-late pointer-events-none absolute size-14 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px]" style={{ left: b.x, top: b.y, borderColor: l.ink }} aria-hidden />
            ))}
          </Fragment>
        ))}

        {/* The news: a word over whom it happened to, rising and gone. */}
        {floating.map((f) => (
          <div key={f.key} className="float-up pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `clamp(${NEWS_IN}px, ${f.at.x}px, calc(100% - ${NEWS_IN}px))`, top: f.isUnder ? f.at.y + NEWS_UNDER_PX + f.row * NEWS_STEP_PX : newsTop(f.at.y, f.row) }} aria-hidden>
            <Pill className="tabular-nums">
              <span className={`inline-flex items-center gap-0.5 ${NEWS_TONE[f.tone]}`}>{f.text}</span>
            </Pill>
          </div>
        ))}
      </div>

      {children}

      {/* A skill card shown to all, whose it is under it; with no motion wanted, only there. */}
      {large && isPlain() && (
        <div className="face-in pointer-events-none absolute" style={spanOf(faceBox(area()))}>
          <SkillFace skill={large.show.skill} width={faceBox(area()).w} />
        </div>
      )}

      {r && [hung, flown].map((f) => f && <ShownCard key={f.show.id} {...f} ash={ash.current} room={r} />)}
      <canvas ref={layer} className="pointer-events-none absolute inset-0 size-full" aria-hidden />
      {large?.phase === 'there' &&
        r &&
        (() => {
          const { x, y, h } = faceBox(area())
          return (
            <div className="pointer-events-none absolute -translate-x-1/2" style={{ left: x, top: y + h / 2 + 8 }} role="status">
              <Pill>
                <span className="sr-only">{SKILLS[large.show.skill].name}</span>来自 {large.show.seat === seat ? '你' : nameOf(large.show.seat)}
              </Pill>
            </div>
          )
        })()}

      {/* (Over the controls too: the player's own count is among them.) */}
      {isHere && createPortal(<canvas ref={stone} className="pointer-events-none fixed z-50 size-44 -translate-x-1/2 -translate-y-1/2" style={{ visibility: 'hidden' }} aria-hidden />, document.body)}
      {alarm > 0 && <TrapAlarm key={alarm} rate={timeScale} />}
    </>
  )
}

const spanOf = (b: Box) => ({ left: b.x - b.w / 2, top: b.y - b.h / 2 })
