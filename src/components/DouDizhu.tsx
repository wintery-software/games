import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'

import { ArrowUp01Icon, BotIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassButton, GlassCard } from '@/components/liquid-glass'
import { LEVEL_TONE, LevelFace, LevelMenu, LevelSelect } from '@/components/Levels'
import { LEVEL_NAME, type Level } from '@/game/ai'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { Action } from '@/components/BlackjackParts'
import { CardArt } from '@/components/CardArt'
import Chips from '@/components/Chips'
import DdzCanvas from '@/components/DdzCanvas'
import GameBase from '@/components/GameBase'
import { useReconnecting } from '@/components/status'
import { go, holdScreen, SCREENS } from '@/components/nav'
import { useSettings } from '@/components/useSettings'
import { cssPx, isLandscapePhone, useLandscapePhone, useNarrow } from '@/components/layout'
import { largestPlay, options } from '@/cards/ddzBot'
import type { DdzRoom } from '@/cards/ddzRoom'
import { ddzTuning } from '@/cards/ddzTuning'
import { BID_MS, TURN_MS, type DdzInfo, type FromDdz, type ToDdz } from '@/cards/ddzNet'
import { predict, sameStep } from '@/cards/ddzPredict'
import { CHIPS } from '@/cards/blackjack'
import { SEATS, readAs, canPlay, type Combo, type Snap, type TableEvent } from '@/cards/doudizhu'
import type { Card } from '@/cards/deck'
import { CLAIMS, START } from '@/cards/net'
import { refreshAccount, useAccount } from '@/components/account'
import { along, swept } from '@/cards/sweep'
import { createDdz, ddzToGoBackTo, lastDdz } from '@/cards/online'
import { bidSound, selectSound, setSound, winSound } from '@/cards/sound'
import { RoomLink, userId } from '@/game/room'
import { tilt } from '@/game/tilt'
import { ACCENT } from '@/components/accent'
import { useSecondsLeft } from '@/components/countdown'
import { Seconds } from '@/components/Seconds'
import { money as dollars } from '@/cards/money'
import { CLEAR_OPTICS, CLEAR_TINT, Pill, PillPlace, tone } from '@/components/Pill'

// Dou dizhu, at a table on the server (worker/doudizhu.ts): alone with two robots, or with one or two
// others, each on their own device, invited by the table's code. The chips are the account's.
//
// The player's own cards are held up across the bottom of the picture (ddzRoom.ts): a tap chooses a
// card or puts it back, a finger drawn across them chooses (or puts back) each it passes. The two
// others are at the top, each on their own side, with how many cards they hold and what they did.

/** What the controls over the hand take of the picture's bottom (CSS px). */
const CONTROLS = 120
/** The same while the bidding is on, upright on a phone: its buttons two by two, a row more (48 px and its gap). */
const BIDDING = CONTROLS + 58
/** Held sideways, the controls' column at the right: two actions abreast (px), and what it keeps from the table with its margin. */
const SIDE = 204
const SIDE_KEPT = SIDE + 20
/** Held sideways, how much of the others' tags may lie over the table's rim, past their hands (px). */
const RIM = 12

const REFUSAL = { missing: '牌桌不存在', replaced: '这张牌桌已在另一个页面打开', failed: '牌桌创建失败', elsewhere: '你已在另一张牌桌入座', later: '另一张牌桌的本局结束后即可入座' } as const
type Refusal = keyof typeof REFUSAL

/** The accent, for the seat whose turn it is. */
/** The others' cards left: three backs fanned as in a hand (degrees, round a point below them). */
const FAN = [-24, -6, 12]

/**
 * The clock's number, read from ClockFace. Each digit in a slot of its own, one figure wide, centred: the tens stay
 * put while the units change.
 */
const ClockFace = createContext<{ left: number | null }>({ left: 0 })
function ClockDigits() {
  const { left } = useContext(ClockFace)
  if (left === null) return null
  return (
    <span className="flex">
      {Array.from(String(left), (d, i) => (
        <span key={i} className="w-[1ch] text-center">
          {d}
        </span>
      ))}
    </span>
  )
}

const DEV = { tunables: [ddzTuning] }

/** How long the player's own move, shown ahead, waits for the server to take it (ms; see move). */
const ANSWER_MS = 4000

// (As blackjack writes them, from a million up in millions or billions: 99.89M; with no dollar sign.)
const money = (n: number) => dollars(n).replace('$', '')

/** What a seat last did, in a word or two: its bid, or a pass. */
function said(snap: Snap, s: number) {
  if (snap.phase === 'bid') {
    const b = snap.bids[s]
    return b === null ? null : b ? `${b} 分` : '不叫'
  }
  return snap.played[s] === 'pass' ? '不出' : null
}

/**
 * One of the others, at the top: name, side, what they did (whose turn it is: lit; its clock is in the middle of the
 * table). A robot's name has its level's face before it, in its colour, as the computer's has at the pool table.
 * Lit, all of it is in the accent's own dark text, as on any tinted control: no other colour, nor a fainter one, on
 * the sky (the face and the words still tell the level and the landlord).
 */
function Other({ snap, info, seat, turn, align, stacked = false }: { snap: Snap; info: DdzInfo; seat: number; turn: boolean; align: 'left' | 'right'; stacked?: boolean }) {
  const p = info.players[seat]
  const name = p?.name || '机器人'
  const level = p ? null : (info.level ?? 'normal')
  const role = snap.landlord < 0 ? null : snap.landlord === seat ? '地主' : '农民'
  const word = said(snap, seat)
  const end = align === 'right'
  // Two lines (the name over the rest) on a narrow screen and in the column held sideways; else one pill.
  const flow = stacked
    ? `flex-col ${end ? 'items-end' : 'items-start'} gap-0.5 rounded-2xl px-3 py-1.5 text-[13px]`
    : `max-sm:flex-col max-sm:gap-0.5 max-sm:rounded-2xl max-sm:px-3 max-sm:py-1.5 max-sm:text-[13px] ${end ? 'max-sm:items-end sm:flex-row-reverse' : 'max-sm:items-start'} sm:h-12 sm:items-center sm:gap-2 sm:rounded-full sm:px-4 sm:text-[15px]`
  return (
    <GlassCard material={turn ? 'tinted' : 'clear'} tint={turn ? undefined : CLEAR_TINT} optics={turn ? undefined : CLEAR_OPTICS} className={`flex whitespace-nowrap ${flow} ${turn ? ACCENT : ''}`}>
      <span className={`flex max-w-[8.5em] items-center gap-1.5 font-semibold ${level ? tone(turn, LEVEL_TONE[level] ?? '') : ''}`} aria-label={level ? `${name} ${LEVEL_NAME[level]}` : undefined}>
        {level && <LevelFace level={level} />}
        <span className="truncate">{name}</span>
      </span>
      {/* Each thing in a place kept as wide as the widest it can hold, and kept when empty: the tag keeps one size
          through the deal and between deals, and no edge of it moves. */}
      <span className={`flex gap-1.5 sm:gap-2 ${end && !stacked ? 'sm:flex-row-reverse' : ''}`}>
        <Kept widest={['地主']}>{role && <span className={tone(turn, role === '地主' ? 'text-amber-300' : 'opacity-70')}>{role}</span>}</Kept>
        {p && <Kept widest={['离线', '托管']}>{(!p.online || p.auto) && <span className={tone(turn, 'opacity-60')}>{p.online ? '托管' : '离线'}</span>}</Kept>}
        <Kept widest={['不叫', '3 分']}>{word && <span className={tone(turn, 'opacity-80')}>{word}</span>}</Kept>
      </span>
    </GlassCard>
  )
}

// Between deals, each pair of buttons as wide as each other whatever they say: the host's (撤回, 开始, 已准备), and the
// others' (拒绝, 确认 and 底分, at its widest as money writes it).
const HOST_WIDEST = ['已准备']
const TAKE_WIDEST = ['确认 999,999', '确认 999.99M']

/** A place as wide as the widest of `widest` (laid out unseen under it), whatever it holds, or nothing. */
function Kept({ widest, children }: { widest: string[]; children: React.ReactNode }) {
  return (
    <span className="grid justify-items-center [&>*]:col-start-1 [&>*]:row-start-1">
      {widest.map((w) => (
        <span key={w} className="invisible" aria-hidden>
          {w}
        </span>
      ))}
      {children}
    </span>
  )
}

export default function DouDizhu() {
  const [me] = useState(() => userId())
  const [code, setCode] = useState<string | null>(() => new URLSearchParams(location.search).get('table')?.toUpperCase() ?? null)
  const [refusal, setRefusal] = useState<Refusal | null>(null)
  const elsewhere = useRef<string | null>(null)
  const [snap, setSnap] = useState<Snap | null>(null)
  const [info, setInfo] = useState<DdzInfo | null>(null)
  const [deadline, setDeadline] = useState<number | null>(null)
  const [up, setUp] = useState(true)
  useReconnecting(!up)
  const [idle, setIdle] = useState(true)
  // The sounds, as the player set them in the settings menu (GameBase).
  const [{ effects }] = useSettings()
  useEffect(() => setSound(effects), [effects])
  const [chosen, setChosen] = useState<number[]>([])
  const [handHeight, setHandHeight] = useState(160)
  const hint = useRef(-1)
  const room = useRef<DdzRoom | null>(null)
  const link = useRef<RoomLink<FromDdz, ToDdz> | null>(null)
  const pending = useRef<{ info: DdzInfo; at: number } | null>(null)
  const first = useRef<Snap | null>(null)
  /** The table as the server last told it: what the player's own move is worked out from (see move). */
  const told = useRef<Snap | null>(null)
  /** The player's own move, shown ahead of the server's answer: its steps, and the wait for that answer. */
  const ahead = useRef<{ steps: TableEvent[]; timer: number } | null>(null)
  const [waiting, setWaiting] = useState(false)
  /** The coins for this deal's win have played. */
  const cheered = useRef(false)
  const strip = useRef<HTMLDivElement>(null)
  /** Held sideways, the others' tags, each beside their hand: the table is kept clear of as much as they take. */
  const leftTag = useRef<HTMLDivElement>(null)
  const rightTag = useRef<HTMLDivElement>(null)
  const sideways = useLandscapePhone()
  const narrow = useNarrow()
  // The table framed again as the others' column (held sideways) or row changes size.
  // (And what is put by the table's places drawn again: see heldSide.)
  const [, setFramed] = useState(0)
  useEffect(() => {
    const again = () => requestAnimationFrame(() => setFramed((n) => n + 1))
    const ro = new ResizeObserver(() => {
      room.current?.refit()
      again()
    })
    for (const el of [sideways ? null : strip.current, leftTag.current, rightTag.current]) if (el) ro.observe(el)
    addEventListener('resize', again)
    return () => {
      ro.disconnect()
      removeEventListener('resize', again)
    }
  }, [sideways])
  /** A finger drawn across the hand: the cards it has passed, and whether it chooses them or puts them back. */
  /** The turn clock's arrow, in degrees from straight up, counted on round (it turns the short way). */
  const arrow = useRef(0)
  /** The clock's glass: told to draw again, and so to picture the table under it again, while a move lands under it. */
  const clockGlass = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let n = 0
    const id = window.setInterval(() => {
      clockGlass.current?.querySelector('[data-glass-host]')?.dispatchEvent(new Event('glass-measure'))
      if (++n >= 12) clearInterval(id)
    }, 120)
    return () => clearInterval(id)
  }, [snap])
  const sweep = useRef<{ seen: Set<number>; choose: boolean; x: number; y: number; before: number[] } | null>(null)

  const seat = info?.seat ?? -1
  const seatRef = useRef(seat)
  seatRef.current = seat
  const live = info?.phase === 'bid' || info?.phase === 'play'
  const liveRef = useRef(live)
  liveRef.current = live && seat >= 0
  const [askLeave, setAskLeave] = useState(false)
  const goingAnyway = useRef(false)
  useEffect(() => holdScreen(() => (code && liveRef.current && !goingAnyway.current ? { stay: `/cards/doudizhu/?table=${code}`, ask: () => setAskLeave(true) } : null)), [code])
  useEffect(() => {
    if (!live) setAskLeave(false)
  }, [live])

  // No table named (?table=<code>, an invitation): back to the one this player still sits at, or a new one.
  useEffect(() => {
    if (code) return
    let on = true
    ddzToGoBackTo()
      .then((c) => c ?? createDdz())
      .then((c) => {
        if (!on) return
        history.replaceState(history.state, '', `?table=${c}`)
        setCode(c)
      })
      .catch(() => on && setRefusal('failed'))
    return () => {
      on = false
    }
  }, [code])

  /** The table's host as last told (for a room made after: see onReady). */
  const hostNow = useRef(-1)
  const apply = (i: DdzInfo, at: number) => {
    setInfo(i)
    setDeadline(i.clock ? at + i.clock.left : null)
  }

  /** The table on this page now: the link to the one before knows from it whether the player went to another (see below). */
  const codeNow = useRef(code)
  codeNow.current = code
  useEffect(() => {
    if (!code) return
    lastDdz.set(code)
    const l = new RoomLink<FromDdz, ToDdz>(
      code,
      me,
      (m) => {
        const at = Date.now()
        // Sat here after all (留在本桌): nothing in the way any more.
        if ('info' in m && m.info.seat >= 0) setRefusal((r) => (r === 'elsewhere' || r === 'later' ? null : r))
        if (m.t === 'hello') {
          pending.current = null
          setIdle(true)
          first.current = m.snap
          told.current = m.snap
          bidsSeen.current = m.snap.bids
          landed([])
          hostNow.current = m.info.host
          room.current?.setSeat(m.info.seat)
          room.current?.setHost(m.info.host)
          room.current?.show(m.snap)
          setSnap(m.snap)
          apply(m.info, at)
        } else if (m.t === 'play') {
          pending.current = { info: m.info, at }
          setIdle(false)
          // A new seat is seen from its own place before its cards come.
          hostNow.current = m.info.host
          room.current?.setSeat(m.info.seat)
          room.current?.setHost(m.info.host)
          told.current = m.events[m.events.length - 1]?.snap ?? told.current
          room.current?.play(landed(m.events))
        } else if (m.t === 'info') {
          hostNow.current = m.info.host
          room.current?.setHost(m.info.host)
          if (room.current?.busy) pending.current = { info: m.info, at }
          else apply(m.info, at)
        } else if (m.t === 'error') {
          if (m.code === 'missing') lastDdz.clear()
          setRefusal(m.code)
        } else if (m.t === 'elsewhere') {
          elsewhere.current = m.href
          // (Said again each time the table seats its watchers: a seat there given up once its deal is over stays so.)
          setRefusal((r) => (m.later ? 'later' : r === 'later' ? r : 'elsewhere'))
        }
      },
      setUp,
      '/api/doudizhu',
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

  const onReady = (r: DdzRoom) => {
    room.current = r
    r.setHost(hostNow.current)
    if (first.current) r.show(first.current)
  }
  /** The bids as the table last showed them: whose a bid step is (see onStep). */
  const bidsSeen = useRef<(number | null)[]>([null, null, null])
  const onStep = (e: TableEvent) => {
    setSnap(e.snap)
    // A bid or a pass as it shows (the player's own on the tap, shown ahead: see move): its chime, a pass's
    // the same as no bid's.
    if (e.kind === 'bid') {
      const s = e.snap.bids.findIndex((b, i) => b !== null && b !== bidsSeen.current[i])
      if (s >= 0) bidSound(e.snap.bids[s]!)
    } else if (e.kind === 'pass') bidSound(0)
    bidsSeen.current = e.snap.bids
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

  const send = (m: ToDdz) => link.current?.send(m)
  /**
   * The player's own move (a bid, a play, a pass): sent, and shown at once as the server will make it
   * (ddzPredict.ts), not a round trip later, its sound with it. The server's answer then moves nothing
   * again (see landed); none (it did not take the move), and the table goes back as it was.
   */
  const move = (m: ToDdz) => {
    send(m)
    const s = told.current
    const steps = s && !ahead.current ? predict(s, seat, m) : null
    if (!steps) return
    setWaiting(true)
    const timer = window.setTimeout(() => {
      ahead.current = null
      setWaiting(false)
      if (told.current) room.current?.play([{ kind: 'play', snap: told.current }])
    }, ANSWER_MS)
    ahead.current = { steps, timer }
    room.current?.play(steps)
  }
  /** The server's steps, less those of the player's own move shown ahead of them (see move), if they are the same. */
  function landed(events: TableEvent[]) {
    const a = ahead.current
    if (!a) return events
    clearTimeout(a.timer)
    ahead.current = null
    setWaiting(false)
    let i = 0
    while (i < a.steps.length && i < events.length && sameStep(a.steps[i], events[i], seatRef.current)) i++
    return i === a.steps.length ? events.slice(i) : events
  }
  // 退出游戏: up from the seat (a deal on is played out at once if nobody else here plays in it), then back.
  const quit = () => {
    send({ t: 'leave' })
    goingAnyway.current = true
    go(SCREENS['/cards/doudizhu/'].parent ?? '/')
  }
  const hand: Card[] = useMemo(() => (seat >= 0 && snap ? snap.hands[seat].map((t) => t.card) : []), [snap, seat])
  // Chosen cards still in the hand only.
  useEffect(() => {
    setChosen((c) => {
      const kept = c.filter((id) => hand.some((h) => h.id === id))
      return kept.length === c.length ? c : kept
    })
  }, [hand])
  useEffect(() => room.current?.setChosen(chosen), [chosen])

  const phase = info?.phase ?? 'wait'
  const myTurn = idle && !waiting && seat >= 0 && info?.turn === seat && snap?.turn === seat
  const against: Combo | null = useMemo(() => {
    if (!snap || snap.lead < 0 || snap.lead === seat) return null
    const p = snap.played[snap.lead]
    return p && p !== 'pass' ? p.combo : null
  }, [snap, seat])
  const hints = useMemo(() => (myTurn && phase === 'play' ? options(hand, against) : []), [myTurn, phase, hand, against])
  useEffect(() => {
    hint.current = -1
  }, [hints])
  const chosenCards = hand.filter((c) => chosen.includes(c.id))
  const playable = myTurn && phase === 'play' && chosenCards.length > 0 && canPlay(chosenCards, against)
  const chosenKind = chosenCards.length ? readAs(chosenCards, against) : null
  const mayPass = myTurn && phase === 'play' && !!against
  const chips = seat >= 0 ? (snap?.chips[seat] ?? null) : null
  const broke = seat >= 0 && !live && chips !== null && chips < CHIPS[0]
  // 底分: the host throws it (a chip at a time, from their stacks on the table), and the others take it (确认) or send it
  // back (拒绝); never more than the fewest chips at the table (worker/doudizhu.ts).
  const host = info?.host ?? -1
  const hosting = seat >= 0 && host === seat
  const hostReady = host >= 0 && !!info?.players[host]?.ready
  const base = snap?.base ?? 0
  const most = Math.min(...[0, 1, 2].map((s) => (info?.players[s] ? (snap?.chips[s] ?? Infinity) : Infinity)))
  const iReady = !!info?.players[seat]?.ready
  // The host's chips less 底分, as their stacks on the table stand (ddzRoom.setChips): each chip thrown comes off the
  // count, each taken back goes on it again.
  const chipsShown = chips !== null && hosting ? Math.max(0, chips - base) : chips
  // How many of the account's claims (领取) are taken: asked again as the chips run out, and once more chips came.
  const claims = useAccount().user?.claims ?? 0
  useEffect(() => void refreshAccount(), [broke])
  const player = seat >= 0 ? info?.players[seat] : null

  const playChosen = () => {
    if (!playable) return
    move({ t: 'play', ids: chosen })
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

  // Choosing cards: a tap, or a finger drawn across them.
  const toggle = (id: number, choose?: boolean) => setChosen((c) => ((choose ?? !c.includes(id)) ? (c.includes(id) ? c : [...c, id]) : c.filter((x) => x !== id)))
  /** The host's chip under a point between deals: one of their stacks (a chip of it thrown, as far as the fewest chips here go), or 底分 (its top chip back). */
  const chipAt = (x: number, y: number) => (hosting && !live && !broke ? (room.current?.pickChip(x, y) ?? null) : null)
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const hit = chipAt(e.clientX, e.clientY)
    if (hit === 'pot') return send({ t: 'unchip' })
    if (hit) return base + hit.chip <= most ? send({ t: 'chip', chip: hit.chip }) : undefined
    const id = room.current?.pick(e.clientX, e.clientY) ?? null
    if (id === null) return
    const choose = !chosen.includes(id)
    sweep.current = { seen: new Set([id]), choose, x: e.clientX, y: e.clientY, before: chosen }
    toggle(id, choose)
    selectSound()
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = sweep.current
    const r = room.current
    if (!s) {
      if (e.pointerType === 'mouse') {
        const hit = chipAt(e.clientX, e.clientY)
        e.currentTarget.style.cursor = r?.pick(e.clientX, e.clientY) != null || hit === 'pot' || (hit && base + hit.chip <= most) ? 'pointer' : ''
      }
      return
    }
    if (!r) return
    // Every point of the way since the last event (a fast finger moves far between two), each card on it once.
    const way = e.nativeEvent.getCoalescedEvents?.() ?? []
    const had = s.seen.size
    for (const p of way.length ? way : [e.nativeEvent]) {
      swept(s.seen, along(s.x, s.y, p.clientX, p.clientY, 6), (x, y) => r.pick(x, y))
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
    const s = sweep.current
    sweep.current = null
    room.current?.setPassed([])
    if (!s || s.seen.size < 2) return
    if (!s.choose) return setChosen(s.before.filter((id) => !s.seen.has(id)))
    const best = largestPlay(
      hand.filter((c) => s.seen.has(c.id)),
      phase === 'play' ? against : null,
    )
    setChosen(best ? [...s.before.filter((id) => !s.seen.has(id)), ...best.map((c) => c.id)] : s.before)
  }

  // Keys: Enter plays, Space passes, H hints; 0–3 bid; Enter is ready between deals.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (refusal || e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement)?.closest?.('input, textarea, button, a')) return
      const k = e.key.toLowerCase()
      if (myTurn && phase === 'bid' && /^[0-3]$/.test(k)) move({ t: 'bid', n: Number(k) })
      else if (myTurn && phase === 'play') {
        if (k === 'enter') playChosen()
        else if (k === ' ') {
          e.preventDefault()
          pass()
        } else if (k === 'h') nextHint()
      } else if (!live && seat >= 0 && k === 'enter' && !player?.ready && !broke && (hosting ? base > 0 : hostReady)) send({ t: 'ready' })
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })


  const right = seat >= 0 ? (seat + 1) % SEATS : 1
  const leftSeat = seat >= 0 ? (seat + 2) % SEATS : 2
  const turnSeat = idle ? (info?.turn ?? -1) : -1
  const result = snap?.phase === 'done' ? snap.result : null
  const mine = seat >= 0 && result ? result.deltas[seat] : null
  const won = seat >= 0 && result ? (snap!.landlord === seat) === result.landlordWins : null
  const myWord = seat >= 0 && snap ? said(snap, seat) : null
  const clockText =
    left === null || !info?.clock ? null
    : info.clock.kind === 'ready' ? <span><Seconds n={left} /> 秒后开始</span>
    : null
  /** The turn's clock, in the middle of the table (whoever's turn it is). */
  // (Never more than the whole clock: it starts once the last moves have been shown, and the message took a while.)
  const turnLeft = left !== null && info?.clock && info.clock.kind !== 'ready' && info.turn >= 0 ? Math.min(left, (info.clock.kind === 'bid' ? BID_MS : TURN_MS) / 1000) : null
  // Its number only while the turn is on: gone the moment it ends (a move made, the table showing one, the time up), the
  // next one's once its turn starts, the moves before it shown.
  const clockShown = turnLeft !== null && turnLeft > 0 && idle && !waiting && snap?.turn === info?.turn

  // The robots' level, chosen between deals while a robot sits at the table.
  const levelShown = seat >= 0 && !live && !broke && !!info?.players.some((p) => !p)
  const level = info?.level ?? 'normal'
  const onLevel = (l: Level) => send({ t: 'level', level: l })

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
  const shownPill = snap && snap.shown.length > 0 && (
    <GlassCard tint={CLEAR_TINT} optics={CLEAR_OPTICS} className="flex items-center gap-1.5 rounded-2xl px-2.5 py-1.5">
      {snap.shown.map((c) => (
        <CardArt key={c.id} card={c} width={30} className="rounded-[3px]" />
      ))}
      <span className="pl-1 text-[15px] font-semibold tabular-nums">×{snap.times}</span>
    </GlassCard>
  )

  const statusItems = (
    <>
      {/* Each a pill of glass, 8 px apart (closer, glass melts into one). */}
      <div className={sideways ? 'flex flex-col items-end gap-2' : 'flex min-h-10 flex-wrap items-center justify-center gap-2'}>
        {snap && seat >= 0 && snap.landlord >= 0 && <Pill>{snap.landlord === seat ? <span className="text-amber-300">地主</span> : '农民'}</Pill>}
        {/* (While the bidding is on, the side's place kept too, as wide as the word's at the right: the chips in the middle.) */}
        {snap && seat >= 0 && snap.landlord < 0 && live && !sideways && <PillPlace>农民</PillPlace>}
        {chipsShown !== null && (
          <Chips chips={chipsShown} net={mine} money={money} size={18} gap="ml-1.5" className="h-10 px-4" />
        )}
        {mine !== null && (
          <Pill className="rise tabular-nums">
            {/* (The colour on a span of its own: the glass's own text colour is on the pill.) */}
            <span className={won ? 'text-emerald-300' : 'text-rose-300'}>
              {won ? '胜' : '负'} · ×{result!.times}
              {result!.spring && ` · ${result!.spring === 'spring' ? '春天' : '反春'}`}
            </span>
          </Pill>
        )}
        {/* (Its place kept, with no glass, while a deal is on: the others in the row never move.) */}
        {(myWord || live) && (myWord && !myTurn ? <Pill>{myWord}</Pill> : <PillPlace>{myWord ?? '不出'}</PillPlace>)}
        {clockText && <Pill className="tabular-nums">{clockText}</Pill>}
      </div>
      {/* Through the bidding and the play, the player's buttons keep their place (off out of their turn, hidden under
          托管): the row over them never moves. */}
      {live && seat >= 0 && phase === 'bid' && (
        // Upright on a phone, two by two: the foot's middle leaves room for 托管 at its left.
        <div className={`${sideways ? 'flex flex-wrap justify-end gap-2' : 'grid grid-cols-2 gap-2.5 sm:flex sm:justify-center'} ${player?.auto ? 'invisible' : ''}`} inert={!!player?.auto}>
          <Action onClick={() => move({ t: 'bid', n: 0 })} disabled={!myTurn} hint="0">不叫</Action>
          {[1, 2, 3].map((n) => (
            <Action key={n} tinted={n === 3} onClick={() => move({ t: 'bid', n })} disabled={!myTurn || n <= Math.max(0, ...(snap?.bids.map((b) => b ?? 0) ?? [0]))} hint={String(n)}>
              {`${n} 分`}
            </Action>
          ))}
        </div>
      )}

      {live && seat >= 0 && phase === 'play' && (
        <div className={`${sideways ? 'flex flex-wrap justify-end gap-2' : 'flex flex-wrap justify-center gap-2.5'} ${player?.auto ? 'invisible' : ''}`} inert={!!player?.auto}>
          <Action onClick={pass} disabled={!myTurn || !mayPass} hint="Space">不出</Action>
          <Action onClick={nextHint} disabled={!myTurn} hint="H">提示</Action>
          <Action tinted onClick={playChosen} disabled={!myTurn || !playable} hint="Enter">出牌</Action>
        </div>
      )}

      {seat >= 0 && !live && !broke && (
        // Between deals: the host's 撤回 and 开始 (底分 thrown); the others' 拒绝 and 确认, once the host's is thrown.
        // Held sideways, the robots' level beside them, its face alone, in a menu (upright, the level is in the top
        // bar: see levelForms).
        <div className={`flex items-center gap-2.5 ${sideways ? 'flex-wrap justify-end' : 'justify-center'}`}>
          {sideways && levelShown && <LevelMenu level={level} onLevel={onLevel} side="left" />}
          {/* (Each pair in a grid of its own: the two the width of the wider, the clear glass's edge and all.) */}
          {hosting ? (
            <div className={`grid gap-2.5 ${sideways ? '' : 'grid-cols-2'}`}>
              <Action onClick={() => send({ t: 'clear' })} disabled={!base || !up}>
                <Kept widest={HOST_WIDEST}>
                  <span>撤回</span>
                </Kept>
              </Action>
              <Action tinted onClick={() => send({ t: 'ready' })} disabled={iReady || !base || !up} hint="Enter">
                <Kept widest={HOST_WIDEST}>
                  <span>{iReady ? '已准备' : '开始'}</span>
                </Kept>
              </Action>
            </div>
          ) : (
            <div className={`grid gap-2.5 ${sideways ? '' : 'grid-cols-2'}`}>
              <Action onClick={() => send({ t: 'refuse' })} disabled={!hostReady || iReady || !up}>
                <span className="tabular-nums">
                  <Kept widest={TAKE_WIDEST}>
                    <span>拒绝</span>
                  </Kept>
                </span>
              </Action>
              <Action tinted onClick={() => send({ t: 'ready' })} disabled={!hostReady || iReady || !up || (chips ?? 0) < base} hint="Enter">
                <span className="tabular-nums">
                  <Kept widest={TAKE_WIDEST}>
                    <span>{iReady ? '已确认' : hostReady ? `确认 ${money(base)}` : '确认'}</span>
                  </Kept>
                </span>
              </Action>
            </div>
          )}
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
  // In GameBase's foot, lifted over the hand: 托管 at its left, what is happening and what the player may do in its
  // middle; held sideways, the column at the right, 托管 at its top. 托管 only while a deal is on (the bidding and
  // the play): not before the first, nor between deals. (Upright, on the line of the player's buttons, as high as
  // they are; the foot's middle stays in the middle whether it is there or not.)
  const autoForms = seat >= 0 && live ? { upright: autoButton, sideways: autoButton } : undefined
  // Upright, the robots' level between deals in the top bar's middle, as the pool table's is: a select, or on a
  // narrow screen its face alone in a round button, the room's code then its share icon alone, to leave it room.
  const levelForms = { upright: levelShown ? narrow ? <LevelMenu level={level} onLevel={onLevel} side="bottom" /> : <LevelSelect level={level} onLevel={onLevel} /> : null, sideways: null }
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

  return (
    <GameBase dev={DEV} statusBelow={sideways ? undefined : strip} room={code && !refusal ? { code, link: `${location.origin}/cards/doudizhu/?table=${code}`, icon: levelShown } : null} top={refusal ? undefined : levelForms} bottomLeft={refusal ? undefined : autoForms} bottom={refusal ? undefined : statusForms} footLift={handHeight + 10} footAlign="end" inGame={code && !refusal && seat >= 0 ? { quit, away: true } : null}>
      <div className="relative h-dvh overflow-hidden bg-black text-white">
        <div className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <DdzCanvas
            onReady={onReady}
            onStep={onStep}
            onIdle={onIdle}
            onLayout={setHandHeight}
            seat={seat}
            // Held sideways: the screen's height, between the others' column (right of the bar's) and the controls'.
            top={() => (isLandscapePhone() ? 8 : (strip.current?.getBoundingClientRect().bottom ?? 120) + 74)}
            bottom={() => (isLandscapePhone() ? 0 : CONTROLS)}
            // The host's chips stay out through the deal: clear of the bidding's buttons too (two by two below sm).
            chipsBottom={() => (isLandscapePhone() ? 0 : innerWidth < 640 ? BIDDING : CONTROLS)}
            // Held sideways, clear of the bar's column and the controls', and of the room each of the others' tags
            // takes beside their hand, less the table's rim it may lie over; the same through the deal (the three
            // cards' pill, at the top left, is over the far corner of the rim).
            left={() => (isLandscapePhone() ? cssPx('var(--side)') + (leftTag.current?.offsetWidth ?? 90) - RIM + 8 : 0)}
            right={() => (isLandscapePhone() ? SIDE_KEPT + (rightTag.current?.offsetWidth ?? 90) - RIM : 0)}
            // Held sideways, the hand along the whole foot of the screen, past the bar's column (the controls' is lifted over it).
            handLeft={() => (isLandscapePhone() ? cssPx('var(--side)') + 8 : 0)}
            handRight={() => (isLandscapePhone() ? cssPx('env(safe-area-inset-right, 0px)') + 8 : 0)}
            tilt={tilt}
            label="斗地主牌桌"
          />
        </div>
        {/* How many cards each of the others holds, by their hand on the table: three backs fanned as in a hand,
            the number under them; smaller on a phone, and held sideways, the number beside them (a short screen). */}
        {snap?.phase !== 'done' &&
          [leftSeat, right].map((s) => {
            const n = snap?.hands[s]?.length ?? 0
            const r = room.current
            const box = n && r ? r.heldBox(s) : null
            if (!r || !box) return null
            // Clear of their hand as long as it gets (one place however many it holds: it never moves in a deal), and 8 px
            // from any glass: past its near end, with room there before the controls and the player's hand; else past
            // its far end. Upright on a phone, always past the far end: the controls at the foot change through a deal
            // (the bids two by two, then 地主 and the chips), and the count would have to move with them.
            const small = sideways || r.view.w < 640
            const [tall, half] = sideways ? [35, 40] : small ? [59, 24] : [78, 32]
            const glass = [...document.querySelectorAll('[data-glass-host]')].map((b) => b.getBoundingClientRect()).filter((c) => c.width)
            const across = (x: number, c: DOMRect) => c.right + 8 > x - half && c.left - 8 < x + half
            let floor = r.view.h - handHeight - 8
            for (const c of glass) if (c.bottom > box.b && across(box.near.x, c)) floor = Math.min(floor, c.top - 8)
            let ceiling = 8
            for (const c of glass) if (c.top < box.t && across(box.far.x, c)) ceiling = Math.max(ceiling, c.bottom + 8)
            const below = box.b + 8
            const above = box.t - 8 - tall
            const upright = !sideways && r.view.w < 640
            const at =
              !upright && below + tall <= floor ? { x: box.near.x, y: below }
              : above >= ceiling ? { x: box.far.x, y: above }
              : { x: box.near.x, y: Math.min(below, floor - tall) }
            return (
              <div key={s} className={`pointer-events-none absolute flex origin-top -translate-x-1/2 scale-75 items-center ${sideways ? 'gap-1' : 'w-16 flex-col sm:scale-100'}`} style={{ left: at.x, top: at.y }} aria-label={`${n} 张`}>
                <div className="relative h-[46px] w-[62px]">
                  {FAN.map((deg) => (
                    <div key={deg} className="absolute top-[1px] left-[23px] flex" style={{ transform: `rotate(${deg}deg)`, transformOrigin: '13px 60px' }}>
                      <CardArt card={null} width={26} className="rounded-[4px]" />
                    </div>
                  ))}
                </div>
                <span className="font-num text-[32px] leading-none font-bold text-white">{n}</span>
              </div>
            )
          })}

        {/* The turn's clock, in the middle of the table, between the others' plays: round glass, its arrow at whoever's
            turn it is; lit on the player's own turn. */}
        {snap?.phase !== 'done' &&
          turnLeft !== null &&
          (() => {
            const r = room.current
            const at = r?.middle()
            if (!r || !at || !info) return null
            // The arrow points due west to the player on the left, due east to the one on the right, due south to the
            // player; it turns the short way round to the next.
            const deg = info.turn === leftSeat ? -90 : info.turn === right ? 90 : 180
            arrow.current += ((((deg - arrow.current) % 360) + 540) % 360) - 180
            return (
              <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ left: at.x, top: at.y }} aria-live="off">
                {/* A round of the kit's glass card, 48 px as a large control is, clear over the table (redrawn as plays land
                    under it: clockGlass): nothing to press. On the player's turn, tinted glass in the accent, its arrow in
                    the same colour. (Not the kit's badge: its text flows, and a number that flows and ticks cannot be read.) */}
                <ClockFace value={{ left: clockShown ? turnLeft : null }}>
                  <div ref={clockGlass} role="timer" aria-label={clockShown ? `剩余 ${turnLeft} 秒` : '倒计时'}>
                    {/* (One material all along, its tint the accent's on the player's turn: a change of material draws the
                        glass anew, a frame of it flat as it starts, a jolt as the turn comes and goes.) */}
                    <GlassCard tint={myTurn ? 0.9 : CLEAR_TINT} optics={CLEAR_OPTICS} className={`flex size-12 items-center justify-center rounded-full font-num text-[19px] font-bold ${myTurn ? '[--glass-tint:#b8e6fe] dark:[--glass-tint:#74d4ff]' : ''}`}>
                      <span className={myTurn ? 'text-sky-950' : ''}>
                        <ClockDigits />
                      </span>
                    </GlassCard>
                  </div>
                </ClockFace>
                <div className="absolute inset-0 transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `rotate(${arrow.current}deg)` }}>
                  <HugeiconsIcon icon={ArrowUp01Icon} size={18} strokeWidth={3} className={`absolute -top-[17px] left-1/2 -translate-x-1/2 ${myTurn ? 'text-sky-200 dark:text-sky-300' : 'text-white'}`} />
                </div>
              </div>
            )
          })()}

        {/* The two others, each on their own side, and between them the three cards and the multiple. Held sideways:
            each beside their hand, half way along it, on its outer side (the one at the left left of it, the one at
            the right right of it), the three cards at the top left, right of the bar's column (var(--side)). */}
        {sideways ? (
          <>
            <div ref={strip} className="absolute top-[max(8px,env(safe-area-inset-top))] left-[calc(var(--side)+8px)] flex flex-col items-start gap-2">
              {shownPill}
            </div>
            {[
              { s: leftSeat, ref: leftTag, align: 'left' as const },
              { s: right, ref: rightTag, align: 'right' as const },
            ].map(({ s, ref, align }) => {
              // Beside their hand and the count of their cards by it, which sticks out a little past it.
              const r = room.current
              const side = r?.heldSide(s)
              const end = r?.heldEnd(s)
              const at = side ? { x: align === 'left' ? Math.min(side.x, (end?.x ?? Infinity) - 24) - 8 : Math.max(side.x, (end?.x ?? -Infinity) + 24) + 8, y: side.y } : null
              return (
                <div
                  key={align}
                  ref={ref}
                  className={`absolute -translate-y-1/2 ${align === 'left' ? '-translate-x-full' : ''} ${at ? '' : 'invisible'}`}
                  style={at ? { left: at.x, top: at.y } : { left: 0, top: 0 }}
                >
                  {snap && info && <Other snap={snap} info={info} seat={s} turn={turnSeat === s} align={align} stacked />}
                </div>
              )
            })}
          </>
        ) : (
          <div ref={strip} className="absolute inset-x-0 top-[calc(var(--bar)+8px)] flex items-start justify-between gap-2 px-[max(4vw,12px)]">
            {snap && info ? <Other snap={snap} info={info} seat={leftSeat} turn={turnSeat === leftSeat} align="left" /> : <span />}
            {snap && snap.shown.length > 0 && (
              <GlassCard tint={CLEAR_TINT} optics={CLEAR_OPTICS} className="flex h-12 items-center gap-1.5 rounded-full px-3 max-sm:hidden">
                {snap.shown.map((c) => (
                  <CardArt key={c.id} card={c} width={22} className="rounded-[2px]" />
                ))}
                <span className="pl-1 text-[15px] font-semibold tabular-nums">×{snap.times}</span>
              </GlassCard>
            )}
            {snap && info ? <Other snap={snap} info={info} seat={right} turn={turnSeat === right} align="right" /> : <span />}
          </div>
        )}
        {!sideways && <div className="pointer-events-none absolute inset-x-0 top-[calc(var(--bar)+64px)] flex justify-center sm:hidden">{shownPill}</div>}

        <GlassDialog alert open={askLeave} onOpenChange={setAskLeave}>
          <GlassDialogContent>
            <GlassDialogTitle>本局尚未结束，确定离开吗？</GlassDialogTitle>
            <GlassDialogDescription>离开后本局由托管打完。</GlassDialogDescription>
            <GlassDialogFooter>
              <GlassDialogClose>取消</GlassDialogClose>
              <GlassDialogClose
                variant="destructive"
                onClick={() => {
                  goingAnyway.current = true
                  go(SCREENS['/cards/doudizhu/'].parent ?? '/')
                }}
              >
                离开
              </GlassDialogClose>
            </GlassDialogFooter>
          </GlassDialogContent>
        </GlassDialog>

        {/* A table it cannot show: an alert over it, as the pool table's. */}
        <GlassDialog alert open={refusal !== null}>
          <GlassDialogContent>
            <GlassDialogTitle>{refusal ? REFUSAL[refusal] : ''}</GlassDialogTitle>
            <GlassDialogFooter>
              {(refusal === 'elsewhere' || refusal === 'later') && (
                <>
                  {/* The seat there given up, to sit here: at once, or once its deal is over if others play on in it (the table says so). */}
                  <GlassDialogClose
                    onClick={() => {
                      setRefusal(null)
                      send({ t: 'release' })
                    }}
                  >
                    留在本桌
                  </GlassDialogClose>
                  <GlassDialogClose variant="solid" onClick={() => go(elsewhere.current!)}>
                    回到原桌
                  </GlassDialogClose>
                </>
              )}
              {refusal === 'replaced' && <GlassDialogClose onClick={() => go(SCREENS['/cards/doudizhu/'].parent ?? '/')}>返回</GlassDialogClose>}
              {(refusal === 'missing' || refusal === 'failed') && (
                <GlassDialogClose
                  variant="solid"
                  onClick={() => {
                    setRefusal(null)
                    lastDdz.clear()
                    history.replaceState(history.state, '', location.pathname)
                    setCode(null)
                  }}
                >
                  新开一桌
                </GlassDialogClose>
              )}
            </GlassDialogFooter>
          </GlassDialogContent>
        </GlassDialog>
      </div>
    </GameBase>
  )
}
