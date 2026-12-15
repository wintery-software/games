import { useEffect, useRef, useState } from 'react'

import { CenterFocusIcon, Coins01Icon, RepeatIcon, Tick02Icon, Undo02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassButton } from '@/components/liquid-glass/index'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassPopover, GlassPopoverContent, GlassPopoverTitle, GlassPopoverTrigger } from '@/components/liquid-glass/glass-popover'
import { Action, ActionRow, OUTCOME, TONE, Total, dealerWon, handWon, money } from '@/components/BlackjackParts'
import { refreshAccount, useAccount } from '@/components/account'
import { CardArt, ChipArt } from '@/components/CardArt'
import Chips from '@/components/Chips'
import BlackjackCanvas from '@/components/BlackjackCanvas'
import GameBase from '@/components/GameBase'
import { useReconnecting } from '@/components/status'
import { cardsTuning } from '@/cards/blackjack/tuning'
import { isLandscapePhone, useLandscapePhone } from '@/components/layout'
import { go, holdScreen, SCREENS } from '@/components/nav'
import { DEAL_ORDER, SOLO, score, type Move, type SeatView, type Snap, type TableEvent } from '@/cards/blackjack/game'
import { CHIPS, type Chip } from '@/cards/chips'
import type { FromTable, Info, ToTable } from '@/cards/blackjack/net'
import { CLAIMS, START } from '@/cards/chips'
import { Seconds } from '@/components/Seconds'
import { blackjackOnline, seatName } from '@/cards/blackjack/online'
import type { Room } from '@/cards/blackjack/room'
import { setSound, winSound } from '@/cards/sound'
import { Link, userId } from '@/shared/online'
import { tilt } from '@/shared/tilt'
import { useSettings } from '@/components/useSettings'
import { useSecondsLeft } from '@/components/countdown'
import { Pill } from '@/components/Pill'

// Blackjack, at a table on the server (worker/blackjack.ts): alone, or with up to six others, each on
// their own device, invited by the table's code. The chips are the account's (worker/auth.ts).
//
// A phone in portrait gives nobody's cards away to fit everyone in: the camera is behind the
// player's own seat, their cards and chips as large as alone at the table, with the dealer's cards
// beyond; the other seats are a row of small buttons under the top bar (each one's total, bet and
// how it came out, the seat playing lit), and any of them opens into that seat's cards at full size.
// A wide screen has the whole table in the picture, every seat at its circle. A phone held sideways is
// seen as one held upright, from the player's own seat, the screen's height: the other seats in a column
// beside the top bar's (at the left), the controls in a column at the right, the table framed between them.

/**
 * What the controls take of the picture over their padding (CSS px): on a phone the totals, the chips and one row
 * of buttons, as they usually are, and a little room; the table is framed in the rest, as large as it fits there.
 */
const CONTROLS = 152
/** The controls' column on a phone held sideways (CSS px, besides the screen's edge). */
const SIDE = 236
/** What GameBase's foot keeps of the screen's width beside its middle, upright: its padding and the gaps of its columns (CSS px). */
const FOOT_PAD = 40

const REFUSAL = { missing: '牌桌不存在', replaced: '这张牌桌已在另一个页面打开', failed: '牌桌创建失败', elsewhere: '你已在另一张牌桌入座', later: '另一张牌桌的本局结束后即可入座' } as const
type Refusal = keyof typeof REFUSAL

/** The accent, for the seat whose turn it is (as the site's action buttons). */

/** The card room's look, on the dev server's panel. */
const DEV = { tunables: [cardsTuning] }

/** A finger's move (CSS px) before it drags the camera rather than taps. */
const DRAG_PX = 6
/** A drag across the whole picture turns the camera this far round the table (radians). */
const LOOK_ACROSS = 2.4

/** Wide pictures show the whole table, once others sit at it; narrow ones, a phone's, and alone, the player's own seat. */
const whole = (w: number, h: number) => w / h >= 1 && !isLandscapePhone()

/** A seat's hands, as a short line: each hand's total and how it came out. */
function handsLine(seat: SeatView) {
  const hands = seat.hands.filter((h) => h.cards.length)
  if (!hands.length) {
    const bet = seat.hands[0]?.stake ?? 0
    return bet ? <span className="tabular-nums">{money(bet)}</span> : null
  }
  return hands.map((h, j) => (
    <span key={j} className="flex items-center gap-1 tabular-nums">
      {score(h.cards.filter((t) => t.up).map((t) => t.card)).total}
      {h.outcome && <span className={TONE[h.outcome]}>{OUTCOME[h.outcome]}</span>}
    </span>
  ))
}

/** Another player's seat: a button in the row, opening into their cards. */
function SeatButton({ name, seat, playing, online, ready, left }: { name: string; seat: SeatView; playing: boolean; online: boolean; ready: boolean; left: number | null }) {
  const line = handsLine(seat)
  // The seat playing in the accent, with its seconds: its words, as a popover's button is clear glass, with no fill of its own.
  // The dark tier's sky 300 whatever the page's theme: the glass is always dark over the room.
  const quiet = playing ? 'font-normal' : 'font-normal text-white/60'
  return (
    <GlassPopover tempo="default">
      <GlassPopoverTrigger className={`shrink-0 gap-2 px-4 ${playing ? '[&_span]:text-sky-300' : ''}`}>
        <span className={quiet}>{name}</span>
        {line}
        {!online && <span className={quiet}>离线</span>}
        {online && ready && !line && <span className={quiet}>已准备</span>}
        {playing && left !== null && (
          <span className="font-normal">
            <Seconds n={left} /> 秒
          </span>
        )}
      </GlassPopoverTrigger>
      <GlassPopoverContent className="w-auto max-w-[min(92vw,420px)]">
        <GlassPopoverTitle className="flex items-center gap-3">
          {name}
          <span className="flex items-center gap-1.5 text-[15px] font-normal tabular-nums text-white/70">
            <ChipArt chip={100} size={16} />
            {money(seat.bankroll)}
          </span>
        </GlassPopoverTitle>
        <div className="flex flex-col gap-3">
          {seat.hands.filter((h) => h.cards.length).length === 0 && <span className="text-white/60">{seat.hands[0]?.stake ? `下注 ${money(seat.hands[0].stake)}` : '未下注'}</span>}
          {seat.hands
            .filter((h) => h.cards.length)
            .map((h, j) => (
              <div key={j} className="flex flex-col gap-2">
                <div className="flex gap-1.5">
                  {h.cards.map((t) => (
                    <CardArt key={t.card.id} card={t.up ? t.card : null} width={52} />
                  ))}
                </div>
                <div className="flex items-center gap-3 text-[15px] tabular-nums">
                  <span className="font-semibold">{score(h.cards.filter((t) => t.up).map((t) => t.card)).total}</span>
                  {h.stake + h.win > 0 && <span className="text-white/70">{money(h.stake + h.win)}</span>}
                  {h.doubled && <span className="text-white/70">加倍</span>}
                  {h.outcome && <span className={`font-semibold ${TONE[h.outcome]}`}>{OUTCOME[h.outcome]}</span>}
                </div>
              </div>
            ))}
        </div>
      </GlassPopoverContent>
    </GlassPopover>
  )
}

export default function Blackjack() {
  const [me] = useState(() => userId())
  const [code, setCode] = useState<string | null>(() => new URLSearchParams(location.search).get('table')?.toUpperCase() ?? null)
  const [refusal, setRefusal] = useState<Refusal | null>(null)
  // The table this player's account still sits at, when they tried to sit here (in `seat`).
  const elsewhere = useRef<{ code: string; href?: string; seat?: number } | null>(null)
  const [snap, setSnap] = useState<Snap | null>(null)
  const [info, setInfo] = useState<Info | null>(null)
  const [deadline, setDeadline] = useState<number | null>(null)
  const [up, setUp] = useState(true)
  useReconnecting(!up)
  const [idle, setIdle] = useState(true)
  /** The phase the steps being shown lead to (the round over, its end still playing out: the next may be started). */
  const [coming, setComing] = useState<Info['phase'] | null>(null)
  // The sounds, as the player set them in the settings menu (GameBase).
  const [{ effects }] = useSettings()
  useEffect(() => setSound(effects), [effects])
  const [net, setNet] = useState<number | null>(null)
  const room = useRef<Room | null>(null)
  /** Fingers (or the mouse) down on the table: where each went down and was last. */
  const pointers = useRef(new Map<number, { x: number; y: number; x0: number; y0: number }>())
  /** The fingers on the table now are dragging the camera, not tapping. */
  const dragged = useRef(false)
  /** The camera is where the player moved it, not their own view. */
  const [looked, setLooked] = useState(false)
  const link = useRef<Link<FromTable, ToTable> | null>(null)
  /** The table's state that came with steps still being shown: it is the table's once they have been. */
  const pending = useRef<{ info: Info; at: number } | null>(null)
  /** The table shown when the room is ready (it may come first). */
  const first = useRef<Snap | null>(null)
  /** This player made the table: they sit down at it straight away. */
  const made = useRef(false)
  const strip = useRef<HTMLDivElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const seatRefs = useRef(new Map<number, HTMLElement>())
  /** The chips this player had before the round, to show what it came to. */
  const before = useRef(0)
  /** The coins for this round's win have played (once a round, however many hands won). */
  const cheered = useRef(false)
  /**
   * This player has cards in the round on, as the table has it (ahead of the steps still being shown): from the
   * moment the deal starts, the controls are the moves, not the bets.
   */
  const [dealt, setDealt] = useState(false)
  const dealtIn = (s: Snap | undefined, i: Info) => {
    const at = i.players.findIndex((p) => p?.id === me)
    return (i.phase === 'insurance' || i.phase === 'play') && at >= 0 && !!s?.seats[at]?.hands[0]?.cards.length
  }

  const seat = info ? info.players.findIndex((p) => p?.id === me) : -1
  // Others at the table: the whole of it in a wide picture (whole, above).
  const crowd = (info?.players.filter(Boolean).length ?? 0) >= 2
  const crowdRef = useRef(crowd)
  crowdRef.current = crowd
  // A phone held sideways: the other seats and the controls in columns either side (see the top of this file).
  const sideways = useLandscapePhone()
  useEffect(() => room.current?.refit(), [crowd, sideways])
  // The controls' height over the table, upright, the most it has been at this size of the screen (see insets): the
  // picture moved up, gliding, when they grow past it.
  const footRef = useRef(0)
  useEffect(() => {
    const c = controls.current
    if (!c || sideways) return
    let size = ''
    const ro = new ResizeObserver(() => {
      const now = `${innerWidth}x${innerHeight}`
      if (now !== size) (size = now), (footRef.current = 0)
      const foot = Math.ceil(innerHeight - c.getBoundingClientRect().top)
      if (foot <= footRef.current) return
      footRef.current = foot
      room.current?.refit(true)
    })
    ro.observe(c)
    return () => ro.disconnect()
  }, [sideways])
  // A new seat is seen from its own place (the room puts the camera back itself).
  useEffect(() => setLooked(false), [seat])
  const mine = seat >= 0 ? (snap?.seats[seat] ?? null) : null
  // This player's chips are riding on the round being played: leaving is asked about first.
  const playing = (info?.phase === 'insurance' || info?.phase === 'play') && !!mine?.hands[0]?.cards.length
  const playingRef = useRef(playing)
  playingRef.current = playing
  const [askLeave, setAskLeave] = useState(false)
  /** Leaving anyway: the screen no longer holds its place. */
  const goingAnyway = useRef(false)
  useEffect(
    () => holdScreen(() => (code && playingRef.current && !goingAnyway.current ? { stay: `/cards/blackjack/?table=${code}`, ask: () => setAskLeave(true) } : null)),
    [code],
  )
  useEffect(() => {
    if (!playing) setAskLeave(false)
  }, [playing])

  // No table named (?table=<code>, an invitation): back to the one this player still sits at, or a new one.
  useEffect(() => {
    if (code) return
    let live = true
    blackjackOnline.toGoBackTo()
      .then(async (c) => {
        if (c) return c
        made.current = true
        return blackjackOnline.create()
      })
      .then((c) => {
        if (!live) return
        history.replaceState(history.state, '', `?table=${c}`)
        setCode(c)
      })
      .catch(() => live && setRefusal('failed'))
    return () => {
      live = false
    }
  }, [code])

  const apply = (i: Info, at: number) => {
    setInfo(i)
    setDeadline(i.clock ? at + i.clock.left : null)
  }

  /** The table on this page now: the link to the one before knows from it whether the player went to another (see below). */
  const codeNow = useRef(code)
  codeNow.current = code
  useEffect(() => {
    if (!code) return
    blackjackOnline.last.set(code)
    const l = new Link<FromTable, ToTable>(
      blackjackOnline.api,
      code,
      (m) => {
        const at = Date.now()
        if (m.t === 'hello') {
          // The table as it is now (any steps still being shown are dropped: see show).
          pending.current = null
          setIdle(true)
          first.current = m.snap
          room.current?.show(m.snap)
          setSnap(m.snap)
          setDealt(dealtIn(m.snap, m.info))
          apply(m.info, at)
          const sitting = m.info.players.some((p) => p?.id === me)
          // The one who made the table sits in the middle.
          if (made.current && !sitting) {
            made.current = false
            const free = [SOLO, 2, 4, 1, 5, 0, 6].find((s) => !m.info.players[s])
            if (free !== undefined) l.send({ t: 'sit', seat: free })
          }
        } else if (m.t === 'play') {
          pending.current = { info: m.info, at }
          setIdle(false)
          setComing(m.info.phase)
          setDealt(dealtIn(m.events.at(-1)?.snap, m.info))
          room.current?.play(m.events)
        } else if (m.t === 'info') {
          if (m.info.phase !== 'insurance' && m.info.phase !== 'play') setDealt(false)
          if (room.current?.busy) {
            pending.current = { info: m.info, at }
            setComing(m.info.phase)
          } else apply(m.info, at)
        } else if (m.t === 'error') {
          if (m.code === 'missing') blackjackOnline.last.clear()
          setRefusal(m.code)
        } else if (m.t === 'elsewhere') {
          elsewhere.current = { code: m.code, href: m.href, seat: m.seat }
          setRefusal(m.later ? 'later' : 'elsewhere')
        }
      },
      setUp,
    )
    link.current = l
    // Off to another table on this page: up from the seat here, so the account can sit there. Off the screen, the seat
    // is kept, as 暂时离开 keeps it (退出游戏 gives it up: quit).
    return () => {
      if (codeNow.current !== code) l.send({ t: 'leave' })
      l.close()
      link.current = null
    }
  }, [code, me])

  // The seconds on the clock.
  const left = useSecondsLeft(deadline)

  // The seat playing is in sight in the row.
  const turn = idle ? (info?.turn ?? -1) : -1
  useEffect(() => {
    if (turn >= 0) seatRefs.current.get(turn)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [turn])

  const onReady = (r: Room) => {
    room.current = r
    if (first.current) r.show(first.current)
    r.offer(offered.current)
  }
  const onStep = (e: TableEvent) => {
    setSnap(e.snap)
    // This player moved: the table and the page take the new seat as the chips start over to it (the camera
    // glides there with them), not once they are there.
    let at = seat
    const p = pending.current
    if (e.kind === 'seat' && p) {
      const next = p.info.players.findIndex((x) => x?.id === me)
      if (next !== seat && next >= 0 && e.snap.seats[next]) {
        apply(p.info, p.at)
        at = next
      }
    }
    const s = at >= 0 ? e.snap.seats[at] : null
    if (!s) return
    if (e.kind === 'collect') setNet(s.bankroll - before.current)
    if (e.kind === 'settle' && !cheered.current && s.hands.some((h) => h.outcome === 'win' || h.outcome === 'blackjack')) {
      cheered.current = true
      winSound()
    }
    if (e.kind === 'clear' || e.kind === 'bet' || e.kind === 'unbet' || e.kind === 'seat' || e.kind === 'refill') {
      cheered.current = false
      setNet(null)
      before.current = s.bankroll + (s.hands[0]?.stake ?? 0)
    }
  }
  const onIdle = () => {
    setIdle(true)
    const p = pending.current
    pending.current = null
    if (p) apply(p.info, p.at)
  }

  const send = (m: ToTable) => link.current?.send(m)
  /** A bet or the next round asked for while the last one's end still plays: that shown at once, and then asked. */
  const act = (m: ToTable) => {
    room.current?.skip()
    send(m)
  }
  // 退出游戏: up from the seat (a round on is played out at once if nobody else here is in it), then back.
  const quit = () => {
    send({ t: 'leave' })
    goingAnyway.current = true
    go(SCREENS['/cards/blackjack/'].parent ?? '/')
  }
  const phase = info?.phase ?? 'bet'
  const betting = phase === 'bet' || phase === 'done'
  // The round's end still playing out: the next one's bets and 准备 offered already.
  const ending = !idle && (coming === 'bet' || coming === 'done')
  // The stack on this player's circle, as the table shows it (no cards on it yet): all in, the chips are there, not lost.
  const myBet = mine?.hands[0] && !mine.hands[0].cards.length ? mine.hands[0].stake : 0
  const player = seat >= 0 ? info?.players[seat] : null
  const lastBet = player?.lastBet ?? 0
  const myTurn = idle && phase === 'play' && info?.turn === seat && seat >= 0
  const asked = idle && !!player?.asked
  // Less than the smallest chip in hand and on the circle, as the table shows it now.
  const out = !!mine && mine.bankroll + myBet < CHIPS[0]
  // Out of chips, the round settled: 领取 only once every step of it has been shown, the chips paid or taken included
  // (a round that comes in at once, a blackjack dealt, is still playing out on the table while the table is betting).
  const broke = out && idle && betting && !dealt
  // How many of the account's claims (领取) are taken: asked again as the chips run out, and once more chips came.
  const claims = useAccount().user?.claims ?? 0
  useEffect(() => void refreshAccount(), [broke])

  const canBet = (chip: number) => !!mine && betting && mine.bankroll >= chip
  /** The player's own chips on the felt, and the stack on their circle, are what they bet with. */
  const pointAt = (e: React.PointerEvent | React.MouseEvent) => {
    if (!mine || !betting) return null
    const hit = room.current?.pick(e.clientX, e.clientY) ?? null
    if (!hit) return null
    if (hit.from === 'bank' ? !canBet(hit.chip) : !(phase === 'bet' && myBet >= hit.chip)) return null
    return hit
  }
  const onTableClick = (e: React.MouseEvent) => {
    // (The end of a drag of the camera, not a tap.)
    if (dragged.current) return
    const hit = pointAt(e)
    if (hit) return send({ t: 'chip', chip: hit.chip, off: hit.from === 'bet' })
    const s = up ? (room.current?.pickSeat(e.clientX, e.clientY) ?? null) : null
    if (s !== null) send({ t: 'sit', seat: s })
  }

  // The camera, turned by hand round the table: a finger (or the mouse) dragged across. A tap is still a tap:
  // a drag starts once the finger has gone DRAG_PX.
  const lookBy = (turn: number) => {
    const r = room.current
    if (!r) return
    r.look(turn)
    setLooked(r.looking)
  }
  const lookBack = () => {
    room.current?.lookBack()
    setLooked(false)
  }
  const onTableDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (!pointers.current.size) dragged.current = false
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY })
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onTableMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    const pts = pointers.current
    const p = pts.get(e.pointerId)
    if (p) {
      if (!dragged.current && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < DRAG_PX) return
      dragged.current = true
      if (pts.size === 1) lookBy((-(e.clientX - p.x) / el.clientWidth) * LOOK_ACROSS)
      p.x = e.clientX
      p.y = e.clientY
      el.style.cursor = e.pointerType === 'mouse' ? 'grabbing' : ''
      return
    }
    el.style.cursor = e.pointerType === 'mouse' ? (pointAt(e) || room.current?.pickSeat(e.clientX, e.clientY) != null ? 'pointer' : 'grab') : ''
  }
  const onTableUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId)
    if (e.pointerType === 'mouse') e.currentTarget.style.cursor = 'grab'
  }
  const move = (m: Move) => myTurn && send({ t: 'move', move: m })

  // Keys: H hit, S stand, D double, P split, Y/N insurance, Space or Enter ready; 1–6 the chips.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (refusal || e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement)?.closest?.('input, textarea')) return
      const k = e.key.toLowerCase()
      if (myTurn) {
        if (k === 'h') move('hit')
        else if (k === 's') move('stand')
        else if (k === 'd' && info?.moves?.double) move('double')
        else if (k === 'p' && info?.moves?.split) move('split')
      } else if (asked) {
        if (k === 'y') send({ t: 'insure', take: true })
        else if (k === 'n') send({ t: 'insure', take: false })
      } else if (mine && (betting || ending) && !dealt) {
        if ((k === ' ' || k === 'enter') && !(e.target as HTMLElement)?.closest?.('button, a')) {
          e.preventDefault()
          if (!player?.ready) act({ t: 'ready' })
        } else if (/^[1-6]$/.test(k) && canBet(CHIPS[Number(k) - 1])) send({ t: 'chip', chip: CHIPS[Number(k) - 1] as Chip })
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  // The row of other seats: those sat at, in the order cards go round; empty ones too while this player has no seat.
  const others = DEAL_ORDER.filter((s) => s !== seat && info?.players[s])
  // The free seats, offered on the table: to sit at, or, sat already, to move to between rounds (out as soon as one starts, before its cards are dealt).
  const between = info?.phase !== 'insurance' && info?.phase !== 'play'
  // (Sat already, only while nothing is on their circle and they are not ready: a bet down, or 准备, is this seat's
  // round, and the others no longer call.)
  const offer = info && !refusal && (seat < 0 || (between && !myBet && !player?.ready)) ? DEAL_ORDER.filter((s) => !info.players[s]) : []
  const offerKey = offer.join()
  const offered = useRef(offer)
  offered.current = offer
  useEffect(() => room.current?.offer(offered.current), [offerKey])
  const clockText =
    left === null || !info?.clock ? null
    : info.clock.kind === 'bet' ? <><Seconds n={left} /> 秒后发牌</>
    : info.clock.kind === 'insurance' ? <><Seconds n={left} /> 秒内决定是否买保险</>
    // (The player's own turn, as theirs, also while their move is shown: never their own name.)
    : seat >= 0 && info.turn === seat ? <>轮到你 · 还剩 <Seconds n={left} /> 秒</>
    : info.turn >= 0 ? <>轮到 {info.players[info.turn]?.name || seatName(info.turn)} · 还剩 <Seconds n={left} /> 秒</>
    : null

  const seatButtons = others.map((s) => {
    const p = info?.players[s]
    const view = snap?.seats[s]
    return (
      <div key={s} className="shrink-0" ref={(el) => {
          if (el) seatRefs.current.set(s, el)
          else seatRefs.current.delete(s)
        }}>
        {p && view && <SeatButton name={p.name || seatName(s)} seat={view} playing={turn === s} online={p.online} ready={p.ready} left={turn === s ? left : null} />}
      </div>
    )
  })

  // The controls, in both their forms, in the middle of GameBase's foot (held sideways, of the column at the right, SIDE wide).
  const controlItems = (
    <>
      {/* The totals, the money, and the clock. */}
      {/* Each a pill of glass, 8 px apart (closer, glass melts into one). */}
      <div className="flex min-h-10 flex-wrap items-center justify-center gap-2" aria-live="polite">
        {snap && <Total label="庄家" cards={snap.dealer} dealer won={!!mine && dealerWon(mine.hands.filter((h) => h.cards.length).map((h) => h.outcome))} />}
        {mine?.hands.map((h, j) => (
          <Total key={j} label={mine.hands.length > 1 ? `第${j + 1}手` : '你'} cards={h.cards} outcome={h.outcome} active={mine.hands.length > 1 && mine.active === j && info?.turn === seat} won={handWon(h.outcome)} />
        ))}
        {clockText && <Pill className="tabular-nums">{clockText}</Pill>}
      </div>

      {/* The money, and what the last round came to beside it. */}
      {mine && (
        <Chips chips={mine.bankroll} net={net} money={money} size={20} className="h-10 px-4" />
      )}

      {/* The moves, from the deal on (each one usable on the player's turn), till the next round's bets: gone the
          moment the round is over, while its end still plays out (the next round's bets are offered then). */}
      {(dealt || playing) && !ending && !asked && (
        <div className="flex flex-wrap justify-center gap-2.5">
          {/* 要牌 last: at the right, under the thumb (held sideways, two to a row, at the bottom right). */}
          <Action onClick={() => move('split')} disabled={!myTurn || !info?.moves?.split} hint="P">分牌</Action>
          <Action onClick={() => move('double')} disabled={!myTurn || !info?.moves?.double} hint="D">加倍</Action>
          <Action stop onClick={() => move('stand')} disabled={!myTurn} hint="S">停牌</Action>
          <Action tinted onClick={() => move('hit')} disabled={!myTurn} hint="H">要牌</Action>
        </div>
      )}

      {asked && (
        <div className="flex flex-col items-center gap-2.5">
          <span className="text-[14px] text-white/80">庄家亮出 A，是否买保险？保险金 {money(Math.floor((mine?.hands[0]?.stake ?? 0) / 2))}，赔率 2 比 1</span>
          <div className="flex gap-2.5">
            <Action tinted onClick={() => send({ t: 'insure', take: true })} hint="Y">买保险</Action>
            <Action onClick={() => send({ t: 'insure', take: false })} hint="N">不买</Action>
          </div>
        </div>
      )}

      {mine && (betting || ending) && !out && !dealt && (
        // Its labels without their amounts where they do not fit in one row with them; held sideways, or on a narrow
        // phone, where they do not fit even so: each action its icon alone (doubling, ×2).
        <ActionRow
          room={() => (isLandscapePhone() ? SIDE : document.documentElement.clientWidth - FOOT_PAD)}
          actions={(labels) => {
            const iconOnly = labels === 'icons'
            // (Short: without the amounts, on a row too narrow for them, before the icons alone.)
            const full = labels === 'full'
            const ready = player?.ready ? '已准备' : myBet || !lastBet ? '准备' : `重复下注 ${money(lastBet)}`
            const double = lastBet ? `双倍下注 ${money(lastBet * 2)}` : '双倍下注'
            const said = (text: string) => (full ? text : text.replace(/ \$.*$/, ''))
            return (
              <>
                {myBet ? (
                  <Action onClick={() => act({ t: 'clear' })} disabled={!!player?.ready} icon={Undo02Icon} label="撤回" iconOnly={iconOnly}>
                    撤回
                  </Action>
                ) : (
                  <Action onClick={() => act({ t: 'rebet', times: 2 })} disabled={!lastBet || mine.bankroll < lastBet * 2} glyph="×2" label={double} iconOnly={iconOnly}>
                    {said(double)}
                  </Action>
                )}
                <Action onClick={() => act({ t: 'allIn' })} disabled={!!player?.ready || mine.bankroll < CHIPS[0]} icon={Coins01Icon} label="全押" iconOnly={iconOnly}>
                  全押
                </Action>
                <Action
                  tinted
                  onClick={() => act({ t: 'ready' })}
                  disabled={!!player?.ready || (!myBet && (!lastBet || mine.bankroll < lastBet))}
                  hint="Enter"
                  icon={myBet || !lastBet ? Tick02Icon : RepeatIcon}
                  label={ready}
                  iconOnly={iconOnly}
                >
                  {said(ready)}
                </Action>
              </>
            )
          }}
        />
      )}

      {/* Out of chips: what to do about it, and no word on how it came to be. */}
      {broke && (
        <Action tinted onClick={() => send({ t: 'refill' })} disabled={claims >= CLAIMS}>
          {`领取 ${money(START)} 筹码 (${claims}/${CLAIMS})`}
        </Action>
      )}
    </>
  )
  const controlForms = {
    upright: (
      <div ref={sideways ? undefined : controls} className="flex flex-col items-center gap-3">
        {controlItems}
      </div>
    ),
    sideways: (
      <div ref={sideways ? controls : undefined} className="flex flex-col items-center gap-3" style={{ width: SIDE }}>
        {controlItems}
      </div>
    ),
  }

  return (
    <GameBase dev={DEV} statusBelow={sideways ? undefined : strip} room={code && !refusal ? { code, link: `${location.origin}/cards/blackjack/?table=${code}` } : null} bottom={refusal ? undefined : controlForms} inGame={code && !refusal && seat >= 0 ? { quit, away: true } : null}>
      <div className="relative h-dvh overflow-hidden bg-black text-white">
        <div
          className="absolute inset-0"
          onClick={onTableClick}
          onPointerDown={onTableDown}
          onPointerMove={onTableMove}
          onPointerUp={onTableUp}
          onPointerCancel={onTableUp}
        >
          <BlackjackCanvas
            onReady={onReady}
            onStep={onStep}
            onIdle={onIdle}
            sound
            seat={seat >= 0 ? seat : null}
            whole={(w, h) => crowdRef.current && whole(w, h)}
            compact
            insets={(w) => {
              // Under the other seats' row, or with nobody else at the table, right under the top bar.
              const r = strip.current?.getBoundingClientRect()
              const c = controls.current
              const pad = c ? parseFloat(getComputedStyle(c).paddingBottom) || 14 : 14
              // Held sideways: the screen's height, between the other seats' column (or the bar's, with nobody else) and
              // the controls'.
              if (isLandscapePhone())
                return { top: (r ? r.top : 8) + 8, bottom: pad, left: (r ? (crowdRef.current ? r.right : r.left) : 60) + 8, right: c ? w - c.getBoundingClientRect().left : SIDE }
              // (As high as the controls are, or have been at this size: a row of them may wrap, the clock's pill
              // beside the totals; never under them, and not in and out again as they come and go.)
              return { top: (r ? (crowdRef.current ? r.bottom : r.top) : 120) + 8, bottom: Math.max(CONTROLS + pad, footRef.current) }
            }}
            reach={470}
            tilt={tilt}
            label="21点牌桌"
          />
        </div>

        {/* The other seats: a row under the top bar, or held sideways, a column right of the bar's (var(--side)), over the
            camera's way back when it is there. */}
        <div
          ref={strip}
          className={`absolute inset-x-0 top-[calc(var(--bar)+8px)] flex h-12 gap-2 overflow-x-auto px-[max(4vw,20px)] [scrollbar-width:none] landscape-phone:top-[max(8px,env(safe-area-inset-top))] landscape-phone:right-auto ${looked ? 'landscape-phone:bottom-[calc(max(8px,env(safe-area-inset-bottom))+56px)]' : 'landscape-phone:bottom-[max(8px,env(safe-area-inset-bottom))]'} landscape-phone:left-[calc(var(--side)+8px)] landscape-phone:h-auto landscape-phone:flex-col landscape-phone:items-start landscape-phone:overflow-x-visible landscape-phone:overflow-y-auto landscape-phone:px-0`}
        >
          {seatButtons}
        </div>

        {/* The free seats, lit on the table (see offer, above), for a screen reader as buttons. */}
        <div className="sr-only">
          {offer.map((s) => (
            <GlassButton key={s} onClick={() => send({ t: 'sit', seat: s })} disabled={!up}>
              {`${seat < 0 ? '入座' : '换到'} ${seatName(s)}`}
            </GlassButton>
          ))}
        </div>

        {/* Back to one's own view once the camera has been moved: in the bottom left corner, level with the foot's
            last row; on a narrow phone, whose last row is the width of the screen, level with the chips, the row over
            it; held sideways, beside the bar's column, level with its last button. */}
        {looked && (
          <GlassButton
            size="md"
            material="clear"
            className="fixed bottom-[calc(max(12px,env(safe-area-inset-bottom))+12px)] left-[max(12px,env(safe-area-inset-left))] z-20 w-10 !px-0 portrait:max-sm:bottom-[calc(max(12px,env(safe-area-inset-bottom))+68px)] landscape-phone:bottom-[calc(max(8px,env(safe-area-inset-bottom))+4px)] landscape-phone:left-[calc(var(--side)+8px)]"
            icon={<HugeiconsIcon icon={CenterFocusIcon} />}
            onClick={lookBack}
            aria-label="重置视角"
          />
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%] bg-gradient-to-t from-black/75 via-black/30 to-transparent landscape-phone:top-0 landscape-phone:left-auto landscape-phone:h-auto landscape-phone:w-[44%] landscape-phone:bg-gradient-to-l" />

        <GlassDialog alert open={askLeave} onOpenChange={setAskLeave}>
          <GlassDialogContent>
            <GlassDialogTitle>本局尚未结束，确定离开吗？</GlassDialogTitle>
            <GlassDialogDescription>你将不再要牌，按当前点数与庄家比牌。</GlassDialogDescription>
            <GlassDialogFooter>
              <GlassDialogClose>取消</GlassDialogClose>
              <GlassDialogClose
                variant="destructive"
                onClick={() => {
                  goingAnyway.current = true
                  go(SCREENS['/cards/blackjack/'].parent ?? '/')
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
                  {/* The seat there given up, to sit here: at once, or once its round is over if others play on in it (the table says so). */}
                  <GlassDialogClose
                    onClick={() => {
                      const seatTried = elsewhere.current?.seat
                      setRefusal(null)
                      if (seatTried !== undefined) send({ t: 'sit', seat: seatTried, release: true })
                    }}
                  >
                    留在本桌
                  </GlassDialogClose>
                  <GlassDialogClose
                    variant="solid"
                    onClick={() => {
                      const { code: c, href } = elsewhere.current!
                      // At another game's table: to its page.
                      if (href && !href.startsWith('/cards/blackjack/')) return go(href)
                      setRefusal(null)
                      history.replaceState(history.state, '', `?table=${c}`)
                      setCode(c)
                    }}
                  >
                    回到原桌
                  </GlassDialogClose>
                </>
              )}
              {refusal === 'replaced' && <GlassDialogClose onClick={() => go(SCREENS['/cards/blackjack/'].parent ?? '/')}>返回</GlassDialogClose>}
              {(refusal === 'missing' || refusal === 'failed') && (
                <GlassDialogClose
                  variant="solid"
                  onClick={() => {
                    setRefusal(null)
                    made.current = true
                    blackjackOnline.last.clear()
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
