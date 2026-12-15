import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { BotIcon, FavouriteIcon, FlashIcon, UserMultipleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassButton, GlassCard } from '@/components/liquid-glass/index'
import { GlassMenu, GlassMenuContent, GlassMenuGroup, GlassMenuLabel, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { Action } from '@/components/BlackjackParts'
import Chips, { Reel } from '@/components/Chips'
import { CardArt } from '@/components/CardArt'
import { useCardHold } from '@/components/useCardHold'
import { CardFan, TrapMark } from '@/components/HeldCount'
import GandengyanCanvas from '@/components/GandengyanCanvas'
import GameBase from '@/components/GameBase'
import { useReconnecting } from '@/components/status'
import { LeaveTableDialog, TableRefusalDialog, useFindTable, useTableCode, type TableRefusal } from '@/components/CardTableOnline'
import { go, holdScreen, SCREENS } from '@/components/nav'
import { useSettings } from '@/components/useSettings'
import { cssPx, isLandscapePhone, useLandscapePhone, useNarrow } from '@/components/layout'
import { CARD_H, CARD_W } from '@/cards/art'
import { ALARM_MS, ALARM_PLAIN_MS, BOMB_LAND_MS, LAID_MS, LEAVE_MS, SHOW_MS, type Act, type Show } from '@/cards/gandengyan/acts'
import { paintSkill, paintTrapAlarm, SKILL_INK, TRAP_ALARM_SRC } from '@/cards/gandengyan/art'
import { largestPlay, playsOf } from '@/cards/gandengyan/bot'
import { placeOf, type GandengyanRoom, type Place, type ShowPhase, type Spot } from '@/cards/gandengyan/room'
import { linkOf, newsOf, type SkillLink, type News, type NewsTone } from '@/cards/gandengyan/news'
import { gandengyanTuning } from '@/cards/gandengyan/tuning'
import { TURN_MS, type FromTable, type Info, type ToTable } from '@/cards/gandengyan/net'
import { BASE, BOARD, CAP, SEATS, SECRETS, isSkill, isWild, readAs, ruleOf, type Combo, type Piece, type Played, type Snap, type TableEvent } from '@/cards/gandengyan/game'
import { ENERGY_MAX, RARITY_NAME, SKILL_KIND_NAME, SKILLS, type SkillKey } from '@/cards/gandengyan/skills'
import { gandengyanOnline } from '@/cards/gandengyan/online'
import type { VfxKind } from '@/cards/gandengyan/vfx'
import { CLAIMS, START } from '@/cards/chips'
import type { Card } from '@/cards/deck'
import { refreshAccount, useAccount } from '@/components/account'
import { along, swept } from '@/cards/sweep'
import { bidSound, bombSound, cardFlySound, minionLandSound, selectSound, setSound, skillSound, trapBannerSound, trapSetSound, trapSound, vfxSound, winSound } from '@/cards/sound'
import { Link, userId } from '@/shared/online'
import { Ash } from '@/shared/ash'
import { Gem } from '@/shared/gem'
import { atBox, boxOf, falling, framesOf, near, showing, stateOf, type Box, type State, type Way } from '@/shared/motion'
import { tilt } from '@/shared/tilt'
import { ACCENT } from '@/components/accent'
import { useSecondsLeft } from '@/components/countdown'
import { Seconds } from '@/components/Seconds'
import { TurnClock } from '@/components/TurnClock'
import { money as dollars } from '@/cards/money'
import { CLEAR_OPTICS, CLEAR_TINT, Kept, Pill, tone } from '@/components/Pill'

// Gan deng yan with skill cards, at a table on the server (worker/gandengyan.ts): two to four play, robots in the
// seats nobody sits in, the others each on their own device, invited by the table's code. The chips are the
// account's.
//
// The player's own cards are held up across the bottom of the picture (gandengyan/room.ts): a tap chooses a card
// or puts it back, a finger drawn across them chooses (or puts back) each it passes. A skill card is chosen alone,
// and 使用 casts it; it then flies out of their place to be shown large over the table (gandengyan/acts.ts), as each
// player's does. A finger held on any card, in the hand or on the
// table (a play, a minion), shows its face large till it lifts (useCardHold). Traps are not laid on the table: each
// player's are a picture and a number, the player's own faces shown while a finger is on theirs.

/** What the controls over the hand take of the picture's bottom (CSS px). */
const CONTROLS = 120
/** Between the top bar and the table's things, and one of them and the next (px). */
const GAP = 8
/** The others' tag in one line, about (px). */
const TAG_W = 260
/** With nobody across, this much of the table's frame is in the picture over the baize (px). */
const FRAME_SEEN = 20
/** Held sideways, the controls' column at the right: two actions abreast (px), and where it begins, from the right. */
const SIDE = 204
const SIDE_END = `max(12px, env(safe-area-inset-right)) + ${SIDE}px`
/** A minion's health over its card: the heart's size, for the card's width in the picture, and between these (px). */
const HEART = 0.5
const HEART_MIN = 17
const HEART_MAX = 24

/** A skill card shown large over the table: its width at most, and what its caption takes over it (CSS px). */
const FACE_W = 200
const FACE_CAPTION = 48
/** How bright a card is in the room's light, against its picture: what the page draws of it begins and ends so (see ShownCard). */
const ROOM_SHADE = 0.82
/** Half of how wide it is at the most held sideways, its caption too (px). */
const FACE_HALF = 76

const DEV_CONFIG = { tunables: [gandengyanTuning] }


/** A seat's energy, with its sign: in energy's own colour on clear glass, in the glass's own dark text on the lit. */
function Energy({ n, lit }: { n: number; lit?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-0.5 tabular-nums ${lit ? '' : 'text-yellow-300'}`} aria-label={`能量 ${n}`}>
      <HugeiconsIcon icon={FlashIcon} size={14} strokeWidth={2.4} aria-hidden />
      <Reel value={n} format={String} />
    </span>
  )
}

/** How long a word of news floats over the table (ms; as the float-up animation, global.css), and how far over the one before a second at the same place is (px). */
const NEWS_MS = 1600
const NEWS_STEP_PX = 48
/** Its middle is kept this far from the screen's sides (px): half the longest word's pill, and a margin. */
const NEWS_IN = 64
/** And this far from its top, as it rises (px): where those over it would not fit, they go under it. */
const NEWS_TOP = 50
const newsTop = (y: number, row: number) => (y - row * NEWS_STEP_PX >= NEWS_TOP ? y - row * NEWS_STEP_PX : Math.max(NEWS_TOP, y) + row * NEWS_STEP_PX)

/** A word of news (news.ts) floating where it happened. */
type Floating = News & { key: number; at: Spot; row: number }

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

/** How long the page waits for the server to take the player's move before it lets them move again (ms). */
const ANSWER_MS = 4000

// (As blackjack writes them, from a million up in millions or billions: 99.89M; with no dollar sign.)
const money = (n: number) => dollars(n).replace('$', '')

/** A seat's play a bomb. */
const isBomb = (p: Played | null | undefined) => !!p && p !== 'pass' && p.combo.kind === 'bomb'

/** What a seat last did, in a word: a turn to miss, or a pass. */
function said(snap: Snap, s: number) {
  if (snap.phase !== 'play') return null
  return snap.skips[s] > 0 ? '跳过' : snap.played[s] === 'pass' ? '不出' : null
}

const WORDS = ['不出', '跳过', '离线', '托管']

/**
 * One of the others: name, what they did (不出) beside it, at the very top of their place, how many cards they hold
 * (skill cards too) and how many traps lie in front of them, each a picture and a number, their energy,
 * whether they are next (下家: whom most skill cards are aimed at). Whose turn it is: lit, all of it in the accent's
 * own dark text. `lines`: one, a pill; two, over the hand across on a phone; three, at a phone's sides.
 */
function Other({ snap, info, seat, turn, next, lines, isLaying, trapsAt }: { snap: Snap; info: Info; seat: number; turn: boolean; next: boolean; lines: 1 | 2 | 3; isLaying: boolean; trapsAt: (el: HTMLElement | null) => void }) {
  const p = info.players[seat]
  const name = p?.name || '机器人'
  // Every card they hold, skill cards too: as many as the backs in front of them on the table.
  const n = snap.hands[seat]?.length ?? 0
  // (One on its way to be laid is not counted till it is there.)
  const traps = (snap.secrets[seat]?.length ?? 0) - (isLaying ? 1 : 0)
  const word = said(snap, seat) ?? (p && !p.online ? '离线' : p?.auto ? '托管' : null)
  const stacked = lines > 1
  const flow = stacked ? 'flex-col items-start gap-0.5 rounded-2xl px-2.5 py-1.5 text-[13px]' : 'h-12 items-center gap-2 rounded-full px-4 text-[15px]'
  // Their cards left, a fan of backs and the number; their traps, a warning and the number (its place
  // kept, empty, with none).
  const holds = (
    <>
      <span className="flex items-center gap-1" aria-label={`剩余 ${n} 张`}>
        <CardFan w={stacked ? 12 : 14} />
        <Kept widest={['88']}>
          <span className="font-num font-bold">{n}</span>
        </Kept>
      </span>
      <span ref={trapsAt} className={`flex items-center gap-0.5 ${traps ? '' : 'invisible'}`} aria-label={`陷阱 ${traps}`} aria-hidden={!traps}>
        <TrapMark w={stacked ? 9 : 10} />
        <span className="font-num font-bold">{traps}</span>
      </span>
    </>
  )
  // 下家: in two lines, beside the name, where there is room: the second line is the widest, and held sideways the tag
  // shares its row with a button.
  const after = <Kept widest={['下家']}>{next && <span className={tone(turn, 'text-sky-300')}>下家</span>}</Kept>
  const rest = (
    <>
      <Kept widest={['10 ']}>
        <Energy n={snap.energy?.[seat] ?? 0} lit={turn} />
      </Kept>
      {lines !== 2 && after}
      {!stacked && <Kept widest={WORDS}>{word && <span className={tone(turn, 'opacity-80')}>{word}</span>}</Kept>}
    </>
  )
  return (
    <GlassCard material={turn ? 'tinted' : 'clear'} tint={turn ? undefined : CLEAR_TINT} optics={turn ? undefined : CLEAR_OPTICS} className={`flex whitespace-nowrap ${flow} ${turn ? ACCENT : ''}`}>
      {/* Each thing in a place kept as wide as the widest it can hold, and kept when empty: no edge of the tag moves. */}
      <span className="flex items-center gap-1">
        <span className={`truncate font-semibold ${stacked ? 'max-w-[4em]' : 'max-w-[7em]'}`}>{name}</span>
        {stacked && <Kept widest={WORDS}>{word && <span className={tone(turn, 'opacity-80')}>{word}</span>}</Kept>}
        {lines === 2 && after}
      </span>
      {lines === 3 ? (
        <>
          <span className="flex items-center gap-2 tabular-nums">{holds}</span>
          <span className="flex items-center gap-2 tabular-nums">{rest}</span>
        </>
      ) : (
        <span className={`flex items-center tabular-nums ${stacked ? 'gap-1' : 'gap-2'}`}>
          {holds}
          {rest}
        </span>
      )}
    </GlassCard>
  )
}

/** A skill card's face, as it is printed on the table's cards (gandengyan/art.ts), `width` CSS px wide. */
function SkillFace({ skill, width }: { skill: SkillKey; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const height = Math.round((width * CARD_H) / CARD_W)
  useLayoutEffect(() => {
    const c = ref.current
    if (!c) return
    const ratio = devicePixelRatio || 1
    c.width = Math.round(width * ratio)
    c.height = Math.round(height * ratio)
    const g = c.getContext('2d')
    if (g) paintSkill(g, skill, c.width, c.height)
  }, [skill, width, height])
  const info = SKILLS[skill]
  return <canvas ref={ref} style={{ width, height }} role="img" aria-label={`${RARITY_NAME[info.rarity]}${SKILL_KIND_NAME[info.kind]} ${info.name}，费用 ${info.cost}：${info.text}`} />
}

/** Shrunk to nothing where it is. */
const vanished = ({ at: [x, y] }: State) => [x, y, 0]

/** A skill card the page has, flown out to be shown to all: its way, since `t0`, about `rest`; then how it goes, from where it is at the time. */
type Flown = { show: Show; rest: Box; way: Way; t0: number; leaves?: { from: State; to: Box | null; t0: number } }

/**
 * It drawn: flown out and shown, drifting on all the while; and, once it leaves, as it goes (see Leave): dropped on the
 * table, in the room's light more and more as the room's own card under it takes over; shrunk away; or fallen to `ash`.
 */
function ShownCard({ show, rest, way, t0, leaves, ash }: Flown & { ash: Ash | null }) {
  const ref = useRef<HTMLDivElement>(null)
  const play = (frames: Keyframe[], from: number, ms: number) => {
    const a = ref.current?.animate(frames, { duration: ms, fill: 'both' })
    if (a) a.startTime = from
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
      ash.scatter(face, (t) => boxOf(way(leaves.t0 - t0 + t), rest), ms)
      box.style.visibility = 'hidden'
    } else if (to) {
      const shade = (t: number) => Math.min(1, t / (ms * 0.3))
      play(framesOf(falling(from, atBox(to), ms), rest, ms, (t) => ({ filter: `brightness(${1 - (1 - ROOM_SHADE) * shade(t)})`, opacity: 1 - Math.min(1, Math.max(0, (t / ms - 0.25) / 0.3)) })), leaves.t0, ms)
    } else play(framesOf(falling(from, vanished(from), ms, 2.6), rest, ms), leaves.t0, ms)
  }, [leaves])
  return (
    <div ref={ref} className="pointer-events-none absolute will-change-transform" style={{ left: rest.x - rest.w / 2, top: rest.y - rest.h / 2 }} aria-hidden>
      <SkillFace skill={show.skill} width={rest.w} />
    </div>
  )
}

/** How far into its recording each kind's blow is (ms): it comes with the effect's first step. A minion's too, as it lands. */
const VFX_BLOW_MS: Record<VfxKind, number> = { tornado: 550, frost: 400, fire: 280, lightning: 120, shadow: 400, light: 40, curse: 180, time: 300 }
const LAND_LEAD = 140

/** The photo of the trap its banner shows, loaded as the room starts; none there, the banner draws its own. */
let trapPhoto: HTMLImageElement | null = null

const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A trap sprung, announced: its picture, cut out, nothing behind it, comes up out of the very middle of the screen, stays,
 * and goes back into it (ALARM_MS); with no motion wanted, there and gone.
 */
function TrapAlarm() {
  const art = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const c = art.current
    if (!c) return
    const ratio = devicePixelRatio || 1
    c.width = Math.round(c.offsetWidth * ratio)
    c.height = Math.round(c.offsetHeight * ratio)
    const g = c.getContext('2d')
    if (g) paintTrapAlarm(g, c.width, c.height, trapPhoto?.naturalWidth ? trapPhoto : undefined)
    if (isStill()) return
    // Up, and on a little all the while it stays; and back, faster and faster, from there.
    const { grow, hold, shrink } = ALARM_MS
    const up: Way = (t) => [0, 0, 0.95 * near(t / grow) + 0.05 * near(t / (grow + hold) / 1.6)]
    const back = falling(stateOf(up, grow + hold), [0, 0, 0], shrink, 2.6)
    const all = grow + hold + shrink
    c.animate(framesOf((t) => (t < grow + hold ? up(t) : back(t - grow - hold)), { x: 0, y: 0, w: 1, h: 1 }, all), { duration: all, fill: 'both' })
  }, [])
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center" role="alert">
      <canvas ref={art} className="aspect-video w-full max-w-[900px] landscape:h-[72%] landscape:w-auto" role="img" aria-label="陷阱！" />
    </div>
  )
}

const sizeLabel = (n: number) => `${n} 人`

/** How many play, the host's to say between deals: a select. */
function SizeSelect({ size, sizes, onSize }: { size: number; sizes: number[]; onSize: (n: number) => void }) {
  return <GlassSelect label="人数" className="!w-32 gap-0 [&>:first-child]:sr-only" options={sizes.map((n) => ({ value: String(n), label: sizeLabel(n) }))} value={String(size)} onValueChange={(v) => v && onSize(Number(v))} />
}

/** The same as a round button, the sizes in a menu (held sideways, in the column; on a narrow screen, in the bar). */
function SizeMenu({ size, sizes, onSize, side }: { size: number; sizes: number[]; onSize: (n: number) => void; side: 'left' | 'bottom' }) {
  return (
    <GlassMenu>
      <GlassMenuTrigger aria-label={`人数 ${sizeLabel(size)}`} className="w-12 px-0">
        <HugeiconsIcon icon={UserMultipleIcon} />
      </GlassMenuTrigger>
      <GlassMenuContent side={side} align="center">
        <GlassMenuGroup>
          <GlassMenuLabel>人数</GlassMenuLabel>
          <GlassMenuRadioGroup value={String(size)} onValueChange={(v) => v && onSize(Number(v))}>
            {sizes.map((n) => (
              <GlassMenuRadioItem key={n} value={String(n)} closeOnSelect>
                {sizeLabel(n)}
              </GlassMenuRadioItem>
            ))}
          </GlassMenuRadioGroup>
        </GlassMenuGroup>
      </GlassMenuContent>
    </GlassMenu>
  )
}

export default function Gandengyan() {
  const [me] = useState(() => userId())
  const [code, setCode] = useTableCode()
  const [refusal, setRefusal] = useState<TableRefusal | null>(null)
  const elsewhere = useRef<string | null>(null)
  const [snap, setSnap] = useState<Snap | null>(null)
  const [info, setInfo] = useState<Info | null>(null)
  const [deadline, setDeadline] = useState<number | null>(null)
  const [up, setUp] = useState(true)
  useReconnecting(!up)
  const [idle, setIdle] = useState(true)
  // The sounds, as the player set them in the settings menu (GameBase).
  const [{ effects }] = useSettings()
  useEffect(() => setSound(effects), [effects])
  const [chosen, setChosen] = useState<number[]>([])
  /** A finger held on a card of the hand: its face shown large till it lifts (useCardHold). */
  const hold = useCardHold()
  const held = hold.held
  /** The player's own traps' faces shown, side by side, while a finger is on their count. */
  const [trapsShown, setTrapsShown] = useState(false)
  const [handHeight, setHandHeight] = useState(160)
  /** The news floating over the table, and the table as it was before the step shown last (to tell what it did). */
  const [floating, setFloating] = useState<Floating[]>([])
  const [links, setLinks] = useState<Drawn[]>([])
  /** The act the room plays: a trap's alarm on (its key), a card shown, and its way. */
  const [alarm, setAlarm] = useState(0)
  const [isShowing, setIsShowing] = useState(false)
  const [large, setLarge] = useState<{ show: Show; phase: ShowPhase } | null>(null)
  const [flown, setFlown] = useState<Flown | null>(null)
  const flying = useRef<Flown | null>(null)
  /** A trap being laid: whose, not counted till the stone flashes over the count. */
  const [laying, setLaying] = useState(-1)
  const [laid, setLaid] = useState({ seat: -1, key: 0 })
  const gem = useRef<Gem | null>(null)
  const stone = useRef<HTMLCanvasElement>(null)
  const [isHere, setIsHere] = useState(false)
  const ash = useRef<Ash | null>(null)
  const layer = useRef<HTMLCanvasElement>(null)
  /** The shock wave reaching each minion (by id: ms from now), for its health to be thrown up with its card. */
  const [shaken, setShaken] = useState<{ key: number; at: Map<number, number> } | null>(null)
  const playing = useRef<Act | null>(null)
  const trapPill = useRef<HTMLDivElement>(null)
  const energyPill = useRef<HTMLDivElement>(null)
  const trapTags = useRef(new Map<number, HTMLElement>())
  const before = useRef<Snap | null>(null)
  const newsKey = useRef(0)
  const hint = useRef(-1)
  const room = useRef<GandengyanRoom | null>(null)
  const link = useRef<Link<FromTable, ToTable> | null>(null)
  const pending = useRef<{ info: Info; at: number } | null>(null)
  const first = useRef<Snap | null>(null)
  /** The player's move is with the server: no other till it answers (or ANSWER_MS pass). */
  const [waiting, setWaiting] = useState(false)
  const answer = useRef(0)
  /** The coins for this deal's win have played. */
  const cheered = useRef(false)
  /** Upright, the tag of the one across (empty with nobody there): the table begins under it. */
  const far = useRef<HTMLDivElement>(null)
  const sideways = useLandscapePhone()
  const narrow = useNarrow()
  // The table framed again as the others' tags change size, and what is put by the table's places drawn again.
  const [, setFramed] = useState(0)
  useEffect(() => {
    const again = () => requestAnimationFrame(() => setFramed((n) => n + 1))
    const ro = new ResizeObserver(() => {
      room.current?.refit()
      again()
    })
    if (far.current) ro.observe(far.current)
    addEventListener('resize', again)
    return () => {
      ro.disconnect()
      removeEventListener('resize', again)
    }
  }, [sideways, snap?.size])
  /** A finger drawn across the hand: the cards it has passed, and whether it chooses them or puts them back. */
  const sweep = useRef<{ seen: Set<number>; choose: boolean; x: number; y: number; before: number[] } | null>(null)

  const seat = info?.seat ?? -1
  const live = info?.phase === 'play'
  const liveRef = useRef(live)
  liveRef.current = live && seat >= 0
  const [askLeave, setAskLeave] = useState(false)
  const goingAnyway = useRef(false)
  useEffect(() => holdScreen(() => (code && liveRef.current && !goingAnyway.current ? { stay: `/cards/gandengyan/?table=${code}`, ask: () => setAskLeave(true) } : null)), [code])
  useEffect(() => {
    if (!live) setAskLeave(false)
  }, [live])

  useFindTable(gandengyanOnline, code, setCode, setRefusal)

  const apply = (i: Info, at: number) => {
    setInfo(i)
    setDeadline(i.clock ? at + i.clock.left : null)
  }
  const answered = () => {
    clearTimeout(answer.current)
    setWaiting(false)
  }

  /** The table on this page now: the link to the one before knows from it whether the player went to another (see below). */
  const codeNow = useRef(code)
  codeNow.current = code
  useEffect(() => {
    if (!code) return
    gandengyanOnline.last.set(code)
    const l = new Link<FromTable, ToTable>(
      gandengyanOnline.api,
      code,
      (m) => {
        const at = Date.now()
        // Sat here after all (留在本桌): nothing in the way any more.
        if ('info' in m && m.info.seat >= 0) setRefusal((r) => (r === 'elsewhere' || r === 'later' ? null : r))
        if (m.t === 'hello') {
          pending.current = null
          setIdle(true)
          answered()
          first.current = m.snap
          before.current = m.snap
          room.current?.setSeat(m.info.seat)
          room.current?.show(m.snap)
          setSnap(m.snap)
          apply(m.info, at)
        } else if (m.t === 'play') {
          pending.current = { info: m.info, at }
          setIdle(false)
          answered()
          // A new seat is seen from its own place before its cards come.
          room.current?.setSeat(m.info.seat)
          room.current?.play(m.events)
        } else if (m.t === 'info') {
          if (room.current?.busy) pending.current = { info: m.info, at }
          else apply(m.info, at)
        } else if (m.t === 'error') {
          if (m.code === 'missing') gandengyanOnline.last.clear()
          setRefusal(m.code)
        } else if (m.t === 'elsewhere') {
          elsewhere.current = m.href
          // (Said again each time the table seats its watchers: a seat there given up once its deal is over stays so.)
          setRefusal((r) => (m.later ? 'later' : r === 'later' ? r : 'elsewhere'))
        }
      },
      setUp,
    )
    link.current = l
    return () => {
      // Off to another table on this page: up from the seat here. Off the screen, the seat is kept, as 暂时离开 keeps it
      // (退出游戏 gives it up: quit).
      if (codeNow.current !== code) l.send({ t: 'leave' })
      l.close()
      link.current = null
    }
  }, [code, me])

  // The seconds on the clock.
  const left = useSecondsLeft(deadline)

  const onReady = (r: GandengyanRoom) => {
    room.current = r
    if (first.current) r.show(first.current)
  }
  const onAct = (a: Act) => {
    playing.current = a
    setIsShowing(!!a.show)
    const still = isStill()
    if (a.isTrap) {
      const key = ++newsKey.current
      setAlarm(key)
      if (!still) trapBannerSound(0)
      trapSound(still ? 0 : ALARM_MS.grow * 0.7)
      window.setTimeout(() => setAlarm((k) => (k === key ? 0 : k)), still ? ALARM_PLAIN_MS : ALARM_MS.grow + ALARM_MS.hold + ALARM_MS.shrink)
    }
    if (a.show && !a.isTrap) {
      // A minion heard as it lands, a spell that has no effect of its own as it goes.
      if (!still) cardFlySound(a.show.from)
      if (a.show.leave === 'land') minionLandSound(a.show.gone - (still ? 0 : LAND_LEAD))
      else if (!a.look) skillSound('spell', a.show.leaves)
    }
    if (a.isLaid) {
      const s = a.steps[0].e.note!.seat
      setLaying(s)
      trapSetSound(LAID_MS.pop)
      window.setTimeout(() => {
        setLaying(-1)
        setLaid((was) => ({ seat: s, key: was.key + 1 }))
      }, LAID_MS.pop)
    }
    // Each effect heard as it rises, in its kind's recording.
    if (a.look) vfxSound(a.look.vfx.kind, Math.max(a.look.from - 250, a.look.first - VFX_BLOW_MS[a.look.vfx.kind]))
    const seatOf = a.steps[0].e.note?.seat
    if (a.isBomb && !still && seatOf !== undefined && room.current) setShaken({ key: ++newsKey.current, at: room.current.shakenAt(seatOf) })
  }
  // A skill card shown to all: out of its player's place to the middle, there, and then gone (see ShownCard); with no motion wanted, only there.
  const onShow = (phase: ShowPhase, show: Show, at: Box | null, now: number) => {
    if (phase === 'out') {
      const rest = faceBox()
      flying.current = at && !isStill() ? { show, rest, way: showing(at, rest, SHOW_MS.out), t0: now } : null
    } else if (phase === 'away' && flying.current) flying.current = { ...flying.current, leaves: { from: shownAt(now)!, to: at, t0: now } }
    else if (phase === 'gone') flying.current = null
    setFlown(flying.current)
    setIsShowing(phase !== 'gone')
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
    return f.show.leave === 'ash' ? { ...s, at: [s.at[0], s.at[1], s.at[2] * (1 - near(t / 700))] } : stateOf(falling(f.leaves.from, vanished(f.leaves.from), LEAVE_MS.vanish, 2.6), t)
  }
  useEffect(() => {
    if (layer.current && !isStill()) ash.current = new Ash(layer.current)
    if (!trapPhoto) {
      trapPhoto = new Image()
      trapPhoto.src = TRAP_ALARM_SRC
    }
    setIsHere(true)
    return () => ash.current?.dispose()
  }, [])
  /** Where a seat's traps are counted on the screen: beside their cards; the player's own over their hand (their first, by their energy). */
  const trapAt = (s: number): Spot | null => {
    const b = (s === seat ? (trapPill.current ?? energyPill.current) : trapTags.current.get(s))?.getBoundingClientRect()
    return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null
  }
  useEffect(() => {
    if (!stone.current || isStill()) return
    const g = (gem.current = new Gem(stone.current, [0.66, 0.36, 1]))
    return () => g.dispose()
  }, [isHere])
  // The stone over the count of the one whose trap was just laid, as it goes up.
  useEffect(() => {
    const at = laid.key ? trapAt(laid.seat) : null
    const c = stone.current
    if (!at || !c) return
    c.style.left = `${at.x}px`
    c.style.top = `${at.y}px`
    gem.current?.flash(LAID_MS.all)
  }, [laid])
  const onStep = (e: TableEvent) => {
    setSnap(e.snap)
    // What the step did to whom, floated where it happened (the room still has the table as it was: its minions where they were).
    const news = newsOf(before.current, e)
    const link = linkOf(before.current, e)
    before.current = e.snap
    const r = room.current
    // Where a skill card's doing came from, and whom it reached: a line from the one to the other, unless its own effect
    // goes there; the card's name with it, unless it has just been shown. (A trap sprung has been announced.)
    const a = playing.current
    const isDrawn = !a?.isBomb && (!a?.look || isStill())
    if (r && link && !(e.kind === 'reveal' && a?.isTrap) && (isDrawn || !a?.show)) {
      const spot = (end: { seat: number; minion?: number }) => (end.minion !== undefined ? r.minionSpot(end.minion) : null) ?? r.seatSpot(end.seat)
      const key = ++newsKey.current
      const at = spot(link.from)
      const ends = link.to.map(spot).filter((b) => Math.hypot(b.x - at.x, b.y - at.y) > 24)
      const ink = link.skill ? SKILL_INK[SKILLS[link.skill].kind] : '#ffffff'
      window.setTimeout(() => setLinks((l) => l.filter((x) => x.key !== key)), LINK_MS)
      setLinks((l) => [...l, { ...link, key, at, ends: isDrawn ? ends : [], ink }])
    }
    if (r && news.length) {
      const adds = news.map((n) => {
        const at = (n.minion !== undefined ? r.minionSpot(n.minion) : null) ?? r.seatSpot(n.seat)
        const key = ++newsKey.current
        window.setTimeout(() => setFloating((f) => f.filter((x) => x.key !== key)), NEWS_MS)
        return { ...n, key, at }
      })
      // Each over the ones still floating at the same place.
      setFloating((was) => adds.reduce<Floating[]>((out, a) => [...out, { ...a, row: out.filter((f) => f.seat === a.seat && f.minion === a.minion).length }], was))
    }
    if (e.kind === 'pass' || e.kind === 'skip') bidSound(0)
    else if (e.kind === 'hide' && isStill()) trapSetSound()
    else if (e.kind === 'reveal' && e.note?.by !== undefined) trapSound()
    else if (e.kind === 'play' && isBomb(e.note ? e.snap.played[e.note.seat] : null)) bombSound(isStill() ? 0 : BOMB_LAND_MS)
    else if (e.kind === 'hit') skillSound('hit')
    else if (e.kind === 'die') skillSound('die')
    if (e.kind === 'deal' || e.kind === 'clear') cheered.current = false
    else if (e.kind === 'settle' && !cheered.current && seat >= 0 && (e.snap.result?.deltas[seat] ?? 0) > 0) {
      cheered.current = true
      winSound()
    }
  }
  const onIdle = () => {
    setIdle(true)
    const p = pending.current
    pending.current = null
    if (p) apply(p.info, p.at)
  }

  const send = (m: ToTable) => link.current?.send(m)
  /** The player's own move (a skill card, a play, a pass): sent, and no other made till the server has answered. */
  const move = (m: ToTable) => {
    send(m)
    setWaiting(true)
    clearTimeout(answer.current)
    answer.current = window.setTimeout(() => setWaiting(false), ANSWER_MS)
  }
  useEffect(() => () => clearTimeout(answer.current), [])
  // 退出游戏: up from the seat (a deal on is played out at once if nobody else here plays in it), then back.
  const quit = () => {
    send({ t: 'leave' })
    goingAnyway.current = true
    go(SCREENS['/cards/gandengyan/'].parent ?? '/')
  }
  const hand: Piece[] = useMemo(() => (seat >= 0 && snap ? (snap.hands[seat] ?? []).map((t) => t.card) : []), [snap, seat])
  // Chosen cards still in the hand only.
  useEffect(() => {
    setChosen((c) => {
      const kept = c.filter((id) => hand.some((h) => h.id === id))
      return kept.length === c.length ? c : kept
    })
  }, [hand])
  useEffect(() => room.current?.setChosen(chosen), [chosen])

  const size = snap?.size ?? SEATS
  const myTurn = idle && !waiting && live && seat >= 0 && info?.turn === seat && snap?.turn === seat
  /** The play to beat (null: the player leads). */
  const against: Combo | null = useMemo(() => {
    if (!snap || snap.lead < 0 || snap.lead === seat) return null
    const p = snap.played[snap.lead]
    return p && p !== 'pass' ? p.combo : null
  }, [snap, seat])
  const isLoose = !!snap && !!ruleOf(snap).isLoose
  const isInverted = !!snap && !!ruleOf(snap).isInverted
  const rule = useMemo(() => ({ isLoose, isInverted }), [isLoose, isInverted])
  const hints = useMemo(() => (myTurn ? playsOf(hand, against, rule) : []), [myTurn, hand, against, rule])
  useEffect(() => {
    hint.current = -1
  }, [hints])
  const chosenPieces = hand.filter((c) => chosen.includes(c.id))
  /** The skill card chosen (alone: see toggle). */
  const chosenSkill = chosenPieces.length === 1 && isSkill(chosenPieces[0]) ? chosenPieces[0] : null
  const chosenCards = chosenPieces.filter((c): c is Card => !isSkill(c))
  const castable = (() => {
    if (!myTurn || !snap || !chosenSkill || SKILLS[chosenSkill.skill].cost > (snap.energy?.[seat] ?? 0)) return false
    const kind = SKILLS[chosenSkill.skill].kind
    if (kind === 'minion') return snap.boards[seat].length < BOARD
    if (kind === 'secret') return snap.secrets[seat].length < SECRETS && !snap.secrets[seat].some((c) => isSkill(c.card) && c.card.skill === chosenSkill.skill)
    return true
  })()
  const playable = myTurn && !chosenSkill && chosenCards.length > 0 && !!readAs(chosenCards, against, rule)
  /** Nothing to lead with (no card but jokers and skill cards): the lead is passed on, for a card drawn. */
  const drawing = !!snap && seat >= 0 && snap.lead < 0 && !hand.some((c) => !isSkill(c) && !isWild(c))
  const mayPass = myTurn && !!snap && (snap.lead >= 0 ? snap.lead !== seat : drawing)
  const chips = seat >= 0 ? (snap?.chips[seat] ?? null) : null
  const broke = seat >= 0 && !live && chips !== null && chips < BASE
  const host = info?.host ?? -1
  const hosting = seat >= 0 && host === seat
  const player = seat >= 0 ? info?.players[seat] : null
  const iReady = !!player?.ready
  // How many of the account's claims (领取) are taken: asked again as the chips run out, and once more chips came.
  const claims = useAccount().user?.claims ?? 0
  useEffect(() => void refreshAccount(), [broke])

  const act = () => {
    if (chosenSkill) {
      if (castable) move({ t: 'cast', id: chosenSkill.id })
    } else if (playable) move({ t: 'play', ids: chosenCards.map((c) => c.id) })
    else return
    setChosen([])
  }
  const pass = () => {
    if (!mayPass) return
    move({ t: 'pass' })
    setChosen([])
  }
  const nextHint = () => {
    if (!hints.length) return pass()
    hint.current = (hint.current + 1) % hints.length
    setChosen(hints[hint.current].map((c) => c.id))
  }

  // Choosing cards: a tap, or a finger drawn across them. A skill card is chosen alone.
  const skillIds = useMemo(() => new Set(hand.filter(isSkill).map((c) => c.id)), [hand])
  const toggle = (id: number, choose: boolean) =>
    setChosen((c) => {
      if (!choose) return c.filter((x) => x !== id)
      if (skillIds.has(id)) return [id]
      return [...c.filter((x) => x !== id && !skillIds.has(x)), id]
    })
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const id = room.current?.pick(e.clientX, e.clientY) ?? null
    if (id === null) {
      // A card on the table: held, its face shown large (the others' secrets stay hidden: see face).
      const onTable = room.current?.pickOnTable(e.clientX, e.clientY) ?? null
      if (onTable === null) return
      hold.down(onTable, e.clientX, e.clientY)
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if (skillIds.has(id)) {
      // (Chosen as the finger lifts: held there, its face is shown large instead.)
      hold.down(id, e.clientX, e.clientY)
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    const choose = !chosen.includes(id)
    const was = chosen
    toggle(id, choose)
    selectSound()
    sweep.current = { seen: new Set([id]), choose, x: e.clientX, y: e.clientY, before: chosen.filter((x) => !skillIds.has(x)) }
    // Held there, its face is shown large, and the hand is as it was.
    hold.down(id, e.clientX, e.clientY, () => {
      sweep.current = null
      room.current?.setPassed([])
      setChosen(was)
    })
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    hold.move(e.clientX, e.clientY)
    const s = sweep.current
    const r = room.current
    if (!s) {
      if (e.pointerType === 'mouse') e.currentTarget.style.cursor = r?.pick(e.clientX, e.clientY) != null || r?.pickOnTable(e.clientX, e.clientY) != null ? 'pointer' : ''
      return
    }
    if (!r) return
    // Every point of the way since the last event (a fast finger moves far between two), each playing card on it once.
    const way = e.nativeEvent.getCoalescedEvents?.() ?? []
    const had = s.seen.size
    const pick = (x: number, y: number) => {
      const id = r.pick(x, y)
      return id !== null && skillIds.has(id) ? null : id
    }
    for (const p of way.length ? way : [e.nativeEvent]) {
      swept(s.seen, along(s.x, s.y, p.clientX, p.clientY, 6), pick)
      s.x = p.clientX
      s.y = p.clientY
    }
    // Each card newly passed over heard once; the cards passed over, darker till the finger lifts.
    for (let n = had; n < s.seen.size; n++) selectSound()
    if (s.seen.size > 1) r.setPassed(s.seen)
  }
  // A finger drawn across several cards: to choose them, of those the largest play that may be made is chosen, the
  // rest go back down (none there, the hand stays as it was); from a chosen card, they all go down.
  const onUp = () => {
    // A skill card tapped is chosen as the finger lifts (one held was only looked at).
    const p = hold.up()
    if (p && !p.isHeld && skillIds.has(p.id)) {
      toggle(p.id, !chosen.includes(p.id))
      selectSound()
    }
    const s = sweep.current
    sweep.current = null
    room.current?.setPassed([])
    if (!s || s.seen.size < 2) return
    if (!s.choose) return setChosen(s.before.filter((id) => !s.seen.has(id)))
    const best = largestPlay(
      hand.filter((c): c is Card => !isSkill(c) && s.seen.has(c.id)),
      live ? against : null,
      rule,
    )
    setChosen(best ? [...s.before.filter((id) => !s.seen.has(id)), ...best.map((c) => c.id)] : s.before)
  }

  const mayReady = !live && seat >= 0 && !iReady && !broke && up
  // Keys: Enter plays (or casts the skill card chosen), Space passes, H hints; Enter is ready between deals.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (refusal || e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement)?.closest?.('input, textarea, button, a')) return
      const k = e.key.toLowerCase()
      if (myTurn) {
        if (k === 'enter') act()
        else if (k === ' ') {
          e.preventDefault()
          pass()
        } else if (k === 'h') nextHint()
      } else if (mayReady && k === 'enter') send({ t: 'ready' })
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  // Who is where, as seen from the player's seat (a watcher's: seat 0's).
  const from = Math.max(0, seat)
  const at = (place: Place) => {
    for (let s = 0; s < size; s++) if (placeOf(s, from, size) === place) return s
    return -1
  }
  const leftSeat = at('left')
  const acrossSeat = at('across')
  const rightSeat = at('right')
  /** Whom the player's skill cards are aimed at: the next to move after them. */
  const nextSeat = snap && seat >= 0 && live ? (((seat + snap.dir) % size) + size) % size : -1
  const turnSeat = idle ? (info?.turn ?? -1) : -1
  const result = snap?.phase === 'done' ? snap.result : null
  const mine = seat >= 0 && result ? result.deltas[seat] : null
  const won = seat >= 0 && result ? result.winner === seat : null
  const myWord = seat >= 0 && snap ? said(snap, seat) : null
  const clockText = left === null || info?.clock?.kind !== 'ready' ? null : (
    <span>
      <Seconds n={left} /> 秒后开始
    </span>
  )
  /** The turn's clock, in the middle of the table (whoever's turn it is). */
  // (Never more than the whole clock: it starts once the last moves have been shown, and the message took a while.)
  const turnLeft = left !== null && info?.clock?.kind === 'play' && info.turn >= 0 ? Math.min(left, TURN_MS / 1000) : null
  // Its number only while the turn is on: gone the moment it ends (a move made, the table showing one, the time up).
  const clockShown = turnLeft !== null && turnLeft > 0 && idle && !waiting && snap?.turn === info?.turn

  // How many play: the host's to say between deals, never fewer than the seats players sit in.
  const sizeShown = hosting && !live && !broke
  const least = Math.max(2, ...(info?.players ?? []).map((p, s) => (p ? s + 1 : 0)))
  const sizes = Array.from({ length: SEATS - least + 1 }, (_, i) => least + i)
  const onSize = (n: number) => send({ t: 'size', size: n })

  /** The card shown large over the table: a skill card cast or sprung as it is shown to all, else the one a finger is held on, in the hand or on the table. */
  const face: { card: Piece; isShown?: boolean } | null = (() => {
    if (!snap) return null
    if (large && isStill()) return { card: { skill: large.show.skill, id: large.show.id }, isShown: true }
    if (isShowing) return null
    const inHand = held !== null ? hand.find((c) => c.id === held) : null
    if (inHand) return { card: inHand }
    if (held !== null) {
      for (const board of snap.boards) for (const m of board) if (m.id === held) return { card: { skill: m.skill, id: m.id } }
      for (const p of snap.played) if (p && p !== 'pass') for (const c of p.cards) if (c.id === held) return { card: c }
      if (snap.shown?.card.id === held) return { card: snap.shown.card }
    }
    return null
  })()

  const autoButton = (
    <GlassButton
      size="lg"
      material={player?.auto ? 'tinted' : 'clear'}
      className={`w-12 !px-0 ${player?.auto ? ACCENT : ''}`}
      icon={<HugeiconsIcon icon={BotIcon} />}
      onClick={() => send({ t: 'auto', on: !player?.auto })}
      aria-label="托管"
      aria-pressed={!!player?.auto}
    />
  )

  /** The player's own traps, one on its way to be laid not counted till it is there. */
  const myTraps = (snap?.secrets[seat]?.length ?? 0) - (laying === seat && seat >= 0 ? 1 : 0)
  /** The cards whose rules are in force. */
  const inForce = snap && live ? snap.inForce?.map((k) => <Pill key={k}>{SKILLS[k].name}</Pill>) : null

  /** On a narrow screen, the pills over the hand a little narrower: one row of them, beside the 托管 button. */
  const snug = narrow && !sideways ? '!px-3' : ''

  const statusItems = (
    <>
      {/* Each a pill of glass, 8 px apart (closer, glass melts into one). */}
      <div className={sideways ? 'flex flex-wrap items-center justify-end gap-2' : 'flex min-h-10 flex-wrap items-center justify-center gap-2'}>
        {snap && live && seat >= 0 && (
          <div ref={energyPill} className="flex">
            <Pill className={`tabular-nums ${snug}`} aria-label={`能量 ${snap.energy?.[seat] ?? 0} / ${ENERGY_MAX}`}>
              <Energy n={snap.energy?.[seat] ?? 0} />
            </Pill>
          </div>
        )}
        {/* The player's own traps: how many, as the others' are told; a finger held on it shows their faces. */}
        {snap && live && seat >= 0 && myTraps > 0 && (
          <div ref={trapPill} className="flex" onPointerDown={() => setTrapsShown(true)} onPointerUp={() => setTrapsShown(false)} onPointerCancel={() => setTrapsShown(false)} onPointerLeave={() => setTrapsShown(false)}>
            <Pill className={`gap-1 tabular-nums ${snug}`} aria-label={`陷阱 ${myTraps}`}>
              <TrapMark w={14} />
              <span className="font-num font-bold">{myTraps}</span>
            </Pill>
          </div>
        )}
        {snap && live && snap.times > 1 && <Pill className={`tabular-nums ${snug}`}>×{Math.min(snap.times, CAP)}</Pill>}
        {/* (Upright, under the top bar: a second row here would lie over the player's own minions.) */}
        {sideways && inForce}
        {chips !== null && <Chips chips={chips} net={mine} money={money} size={18} gap="ml-1.5" className={`h-10 ${snug || 'px-4'}`} />}
        {mine !== null && (
          <Pill className="rise tabular-nums">
            {/* (The colour on a span of its own: the glass's own text colour is on the pill.) */}
            <span className={won ? 'text-emerald-300' : 'text-rose-300'}>
              {won ? '胜' : '负'} · ×{Math.min(result!.times, CAP)}
            </span>
          </Pill>
        )}
        {clockText && <Pill className="tabular-nums">{clockText}</Pill>}
      </div>
      {/* Through the deal, the player's buttons keep their place (off out of their turn, hidden under 托管): the row
          over them never moves. The last casts the skill card chosen, or plays the cards chosen. */}
      {live && seat >= 0 && (
        <div className={`${sideways ? 'flex flex-wrap justify-end gap-2' : 'flex flex-wrap justify-center gap-2.5'} ${player?.auto ? 'invisible' : ''}`} inert={!!player?.auto}>
          <Action onClick={pass} disabled={!mayPass} hint="Space">
            <Kept widest={['不出', '摸牌']}>
              <span>{drawing ? '摸牌' : '不出'}</span>
            </Kept>
          </Action>
          <Action onClick={nextHint} disabled={!myTurn} hint="H">
            提示
          </Action>
          <Action tinted onClick={act} disabled={chosenSkill ? !castable : !playable} hint="Enter">
            <Kept widest={['出牌', '使用']}>
              <span>{chosenSkill ? '使用' : '出牌'}</span>
            </Kept>
          </Action>
        </div>
      )}

      {seat >= 0 && !live && !broke && (
        // Between deals: ready for the next (the host's says 开始); held sideways, how many play beside it, in a menu
        // (upright, it is in the top bar: see sizeForms).
        <div className={`flex items-center gap-2.5 ${sideways ? 'flex-wrap justify-end' : 'justify-center'}`}>
          {sideways && sizeShown && <SizeMenu size={size} sizes={sizes} onSize={onSize} side="left" />}
          <Action tinted onClick={() => send({ t: 'ready' })} disabled={!mayReady} hint="Enter">
            <Kept widest={['已准备']}>
              <span>{iReady ? '已准备' : hosting ? '开始' : '准备'}</span>
            </Kept>
          </Action>
        </div>
      )}

      {broke && (
        <Action tinted onClick={() => send({ t: 'refill' })} disabled={claims >= CLAIMS}>
          {`领取 ${money(START)} 筹码 (${claims}/${CLAIMS})`}
        </Action>
      )}

      {seat < 0 && info && <Pill className="font-normal">观战中</Pill>}
    </>
  )
  // In GameBase's foot, lifted over the hand: 托管 at its left while a deal is on, what is happening and what the
  // player may do in its middle; held sideways, the column at the right, 托管 at its top.
  // (Its place there as high as the tag beside it, at the right: what is under them clear of both.)
  const autoForms = seat >= 0 && live ? { upright: autoButton, sideways: <div className="h-[60px]">{autoButton}</div> } : undefined
  // Upright, how many play in the top bar's middle between deals: a select, or on a narrow screen a round button,
  // the room's code then its share icon alone, to leave it room.
  const sizeForms = { upright: sizeShown ? narrow ? <SizeMenu size={size} sizes={sizes} onSize={onSize} side="bottom" /> : <SizeSelect size={size} sizes={sizes} onSize={onSize} /> : null, sideways: null }
  const statusForms = {
    upright: (
      <div className="flex flex-col items-center gap-3" aria-live="polite">
        {statusItems}
      </div>
    ),
    sideways: (
      <div className="flex flex-col items-end gap-2" style={{ width: SIDE }} aria-live="polite">
        {statusItems}
      </div>
    ),
  }
  const tag = (s: number, lines: 1 | 2 | 3) => snap && info && s >= 0 && <Other snap={snap} info={info} seat={s} turn={turnSeat === s} next={nextSeat === s} lines={lines} isLaying={laying === s} trapsAt={(el) => void (el ? trapTags.current.set(s, el) : trapTags.current.delete(s))} />
  const r = room.current
  /** Where the large faces' part of the picture begins (px): under the tag across, or the top bar. */
  const facesTop = sideways ? GAP : (far.current?.getBoundingClientRect().bottom ?? 120) + GAP
  /** And their middle: the table's; held sideways with one across, whose tag is at its left, clear of that. */
  const faceX = !r ? 0 : sideways && acrossSeat >= 0 ? Math.max(r.clock().x, r.handBox(acrossSeat).left + FACE_HALF) : r.clock().x
  /** Where a card's large face goes, between the others' tags and the player's controls, as large as fits there with its caption under it. */
  const faceBox = () => {
    const r = room.current
    if (!r) return { x: 0, y: 0, w: FACE_W, h: (FACE_W * CARD_H) / CARD_W }
    const foot = r.view.h - handHeight - 18 - (sideways ? 0 : CONTROLS)
    const w = Math.round(Math.max(96, Math.min(FACE_W, ((foot - facesTop - FACE_CAPTION) * CARD_W) / CARD_H)))
    return { x: faceX, y: (facesTop + foot - FACE_CAPTION) / 2, w, h: Math.round((w * CARD_H) / CARD_W) }
  }
  const heart = r ? Math.round(Math.min(HEART_MAX, Math.max(HEART_MIN, r.minionWidth * HEART))) : HEART_MAX

  /**
   * Upright, the tag of the one at a side, by their hand: on its outer side, where the screen has room there for a
   * tag in one line; else over it, its outer edge the hand's, in one line if that is clear of the middle's plays.
   */
  const sideTag = (s: number, side: 'left' | 'right') => {
    if (!r || s < 0) return null
    const box = r.handBox(s)
    const edge = side === 'left' ? box.left : r.view.w - box.right
    if (edge >= TAG_W + 2 * GAP) return <div className="absolute -translate-y-1/2" style={{ [side === 'left' ? 'right' : 'left']: `calc(100% - ${edge - GAP}px)`, top: (box.top + box.bottom) / 2 }}>{tag(s, 1)}</div>
    return <div className="absolute -translate-y-full" style={{ [side]: Math.max(GAP, edge), top: box.top - GAP }}>{tag(s, r.view.w / 2 - edge >= 1.5 * TAG_W ? 1 : 3)}</div>
  }

  return (
    <GameBase dev={DEV_CONFIG} statusBelow={sideways ? undefined : far} room={code && !refusal ? { code, link: `${location.origin}/cards/gandengyan/?table=${code}`, icon: sizeShown } : null} top={refusal ? undefined : sizeForms} bottomLeft={refusal ? undefined : autoForms} bottom={refusal ? undefined : statusForms} footLift={sideways ? 0 : handHeight + 10} footAlign="end" inGame={code && !refusal && seat >= 0 ? { quit, away: true } : null}>
      <div className="relative h-dvh overflow-hidden bg-black text-white">
        <div className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <GandengyanCanvas
            onReady={onReady}
            onStep={onStep}
            onIdle={onIdle}
            onAct={onAct}
            onShow={onShow}
            shownAt={shownAt}
            trapAt={trapAt}
            onLayout={setHandHeight}
            onFrame={() => setFramed((n) => n + 1)}
            seat={seat}
            // Held sideways: the screen's whole height, between the bar's column and the controls', the hand too.
            top={() => (isLandscapePhone() ? GAP : (far.current?.getBoundingClientRect().bottom ?? 120) + (far.current?.childElementCount ? GAP / 2 : FRAME_SEEN))}
            bottom={() => (isLandscapePhone() ? 0 : CONTROLS)}
            left={() => (isLandscapePhone() ? cssPx('var(--side)') + 8 : 0)}
            right={() => (isLandscapePhone() ? cssPx(`calc(${SIDE_END})`) + 8 : 0)}
            handLeft={() => (isLandscapePhone() ? cssPx('var(--side)') + 8 : 0)}
            handRight={() => (isLandscapePhone() ? cssPx(`calc(${SIDE_END})`) + 8 : 0)}
            tilt={tilt}
            label="干瞪眼牌桌"
          />
        </div>

        {/* Each minion's health now, on the corner of its card where its own is printed. */}
        {snap &&
          r?.minions().map(({ seat: s, id, at: spot }) => {
            const m = snap.boards[s]?.find((x) => x.id === id)
            if (!m) return null
            return (
              // Its health now, on the heart printed on its card.
              <span key={id} className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 font-num leading-none font-bold text-white transition-opacity duration-150 ${large?.phase === 'there' ? 'opacity-0' : ''}`} style={{ left: spot.x, top: spot.y, width: heart, height: heart, fontSize: Math.round(heart * 0.54) }} aria-label={`${SKILLS[m.skill].name} 生命 ${m.hp}`}>
                <span key={shaken?.key} className={`relative flex size-full items-center justify-center ${shaken?.at.has(id) ? 'thrown' : ''}`} style={{ animationDelay: `${shaken?.at.get(id) ?? 0}ms` }}>
                  <HugeiconsIcon icon={FavouriteIcon} size={heart} strokeWidth={2} className="absolute inset-0 fill-rose-500 text-slate-950" />
                  <span className="relative">{m.hp}</span>
                </span>
              </span>
            )
          })}

        {/* What the player did instead of a play, where it would lie: over all that is theirs. */}
        {r && myWord && !myTurn && (
          <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ left: r.playSpot().x, top: r.playSpot().y }}>
            <Pill>{myWord}</Pill>
          </div>
        )}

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
                      <animateMotion dur="0.36s" fill="freeze" path={d} keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.4 0 0.6 1" />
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
              <span className="float-name pointer-events-none absolute -translate-x-1/2 rounded-full bg-slate-950/80 px-2.5 py-0.5 text-[13px] font-semibold whitespace-nowrap" style={{ left: l.at.x, top: l.at.y + 30, color: l.ink }} aria-hidden>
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
          <div key={f.key} className="float-up pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `clamp(${NEWS_IN}px, ${f.at.x}px, calc(100% - ${NEWS_IN}px))`, top: newsTop(f.at.y, f.row) }} aria-hidden>
            <Pill className="tabular-nums"><span className={`inline-flex items-center gap-0.5 ${NEWS_TONE[f.tone]}`}>
                {f.text}
              </span></Pill>
          </div>
        ))}

        {/* The turn's clock, in the very middle of the table, the plays round it: its arrow at whoever's turn it is. */}
        {live && turnLeft !== null && r && info && !face && !isShowing && (
          <TurnClock at={r.clock()} deg={{ me: 180, right: 90, across: 0, left: -90 }[placeOf(info.turn, from, size)]} left={clockShown ? turnLeft : null} mine={myTurn} redraw={snap} />
        )}

        {/* The player's own traps, while a finger is on their count: their faces side by side, as large as fits. */}
        {trapsShown &&
          !face &&
          r &&
          seat >= 0 &&
          snap &&
          (() => {
            const traps = (snap.secrets[seat] ?? []).flatMap((t) => (isSkill(t.card) ? [t.card] : []))
            if (!traps.length) return null
            const top = facesTop
            const foot = r.view.h - handHeight - 18 - (sideways ? 0 : CONTROLS)
            const across = (r.view.w - 32 - 12 * (traps.length - 1)) / traps.length
            const width = Math.round(Math.max(96, Math.min(FACE_W, across, ((foot - top) * CARD_W) / CARD_H)))
            return (
              <div className="card-pop pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 gap-3" style={{ left: faceX, top: (top + foot) / 2 }}>
                {traps.map((t) => (
                  <SkillFace key={t.id} skill={t.skill} width={width} />
                ))}
              </div>
            )
          })()}

        {/* The others' tags, each beside its hand: at the sides next to it (see sideTag); across, over it, between the top
            bar and the table. Held sideways, which has no height for that: the left one at its hand's left, the
            one across at its hand's left, the right one over its hand, in the controls' column. */}
        {sideways ? (
          <>
            {r && <div className="absolute left-[max(12px,env(safe-area-inset-left))] -translate-y-1/2" style={{ top: `max(${r.clock().y}px, calc(max(8px, env(safe-area-inset-top)) + 95px))` }}>{tag(leftSeat, 3)}</div>}
            {r && acrossSeat >= 0 && <div className="absolute top-[max(8px,env(safe-area-inset-top))] -translate-x-full" style={{ left: r.handBox(acrossSeat).left - GAP }}>{tag(acrossSeat, 3)}</div>}
            <div className="absolute top-[max(8px,env(safe-area-inset-top))]" style={{ left: `calc(100% - (${SIDE_END}))` }}>{tag(rightSeat, 2)}</div>
          </>
        ) : (
          <>
            <div ref={far} className="absolute top-[calc(var(--bar)+8px)] left-1/2 -translate-x-1/2">{tag(acrossSeat, narrow ? 2 : 1)}</div>
            {sideTag(leftSeat, 'left')}
            {sideTag(rightSeat, 'right')}
            <div className="pointer-events-none absolute top-[calc(var(--bar)+8px)] left-[max(4vw,12px)] flex flex-col items-start gap-2">{inForce}</div>
          </>
        )}

        {/* A card's face, large, over the middle of the table and all that is there: one a finger is held on, popping up;
            or one shown to all, whose it is under it. */}
        {face &&
          r &&
          (() => {
            const { x, y, w, h } = faceBox()
            return (
              <div key={face.card.id} className={`pointer-events-none absolute ${face.isShown ? 'face-in' : 'card-pop'}`} style={{ left: x - w / 2, top: y - h / 2 }}>
                {isSkill(face.card) ? <SkillFace skill={face.card.skill} width={w} /> : <CardArt card={face.card} width={w} />}
              </div>
            )
          })()}
        {flown && r && <ShownCard key={flown.show.id} {...flown} ash={ash.current} />}
        <canvas ref={layer} className="pointer-events-none absolute inset-0 size-full" aria-hidden />
        {large?.phase === 'there' &&
          r &&
          (() => {
            const { x, y, h } = faceBox()
            return (
              <div className="pointer-events-none absolute -translate-x-1/2" style={{ left: x, top: y + h / 2 + 8 }} role="status">
                <Pill>
                  <span className="sr-only">{SKILLS[large.show.skill].name}</span>来自 {large.show.seat === seat ? '你' : info?.players[large.show.seat]?.name || '机器人'}
                </Pill>
              </div>
            )
          })()}

        {/* (Over the controls too: the player's own count is among them.) */}
        {isHere && createPortal(<canvas ref={stone} className="pointer-events-none fixed z-50 size-44 -translate-x-1/2 -translate-y-1/2" style={{ visibility: 'hidden' }} aria-hidden />, document.body)}
        {alarm > 0 && <TrapAlarm key={alarm} />}

        <LeaveTableDialog
          open={askLeave}
          onOpenChange={setAskLeave}
          what="离开后，本局由托管完成。"
          onLeave={() => {
            goingAnyway.current = true
            go(SCREENS['/cards/gandengyan/'].parent ?? '/')
          }}
        />

        <TableRefusalDialog
          refusal={refusal}
          stay={() => {
            setRefusal(null)
            send({ t: 'release' })
          }}
          goBack={() => {
            go(elsewhere.current!)
          }}
          again={() => {
            setRefusal(null)
            gandengyanOnline.last.clear()
            history.replaceState(history.state, '', location.pathname)
            setCode(null)
          }}
          leave={() => go(SCREENS['/cards/gandengyan/'].parent ?? '/')}
        />
      </div>
    </GameBase>
  )
}
