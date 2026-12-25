import { useEffect, useMemo, useRef, useState } from 'react'

import { BotIcon, FlashIcon, UserMultipleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassButton, GlassCard, GlassMenu, GlassMenuContent, GlassMenuGroup, GlassMenuLabel, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuTrigger, GlassSelect } from '@/components/kit'
import { Action } from '@/components/BlackjackParts'
import Chips, { Reel } from '@/components/Chips'
import { CardArt } from '@/components/CardArt'
import { Until } from '@/components/Until'
import { useCardHold } from '@/components/useCardHold'
import { CardFan, TrapMark } from '@/components/HeldCount'
import GandengyanStage, { FACE_W, faceBox, SkillFace, type StageHandle } from '@/components/GandengyanStage'
import GameBase from '@/components/GameBase'
import { RecentSkills } from '@/components/RecentSkills'
import { litBy, Rules, rulesOf, ruleSpot, type Lit } from '@/components/GandengyanRules'
import { Pop } from '@/components/Pop'
import { useReconnecting } from '@/components/status'
import { BringDialog, LeaveTableDialog, TableRefusalDialog, useBring, useFindTable, useTableCode, type TableRefusal } from '@/components/CardTableOnline'
import { go, holdScreen, SCREENS } from '@/components/nav'
import { useSettings } from '@/components/useSettings'
import { cssPx, isLandscapePhone, useLandscapePhone, useNarrow } from '@/components/layout'
import { CARD_H, CARD_W } from '@/cards/art'
import { TILE_ON_CARD } from '@/cards/gandengyan/art'
import { largestPlay } from '@/cards/gandengyan/bot'
import { placeOf, type GandengyanRoom, type Place, type Spot } from '@/cards/gandengyan/room'
import { gandengyanTuning } from '@/cards/gandengyan/tuning'
import { TURN_MS, type FromTable, type Info, type ToTable } from '@/cards/gandengyan/net'
import { BASE, BOARD, CAP, SEATS, SECRETS, isFrozen as isHandFrozen, isSkill, isWild, readAs, ruleOf, type Combo, type Piece, type Skill, type Snap, type TableEvent } from '@/cards/gandengyan/game'
import { ENERGY_MAX, showSkills, SKILL_KEYS, SKILLS, type SkillKey } from '@/cards/gandengyan/skills'
import { gandengyanClassicOnline, gandengyanOnline } from '@/cards/gandengyan/online'
import { CLAIMS, START } from '@/cards/chips'
import type { Card } from '@/cards/deck'
import { refreshAccount, useAccount } from '@/components/account'
import { along, swept } from '@/cards/sweep'
import { chipSound, selectSound, setSound } from '@/cards/sound'
import { Link, userId } from '@/shared/online'
import type { State } from '@/shared/motion'
import { tilt } from '@/shared/tilt'
import { ACCENT } from '@/components/accent'
import { useSecondsLeft } from '@/components/countdown'
import { Seconds } from '@/components/Seconds'
import { TurnClock } from '@/components/TurnClock'
import { money as dollars } from '@/cards/money'
import { CLEAR_OPTICS, CLEAR_TINT, Kept, Pill, tone } from '@/components/Pill'

// Gan deng yan with skill cards (干瞪眼：无限), or the classic game without them (isClassic: no energy, traps, 下家 or
// skill cards played last on the screen), at a table on the server (worker/gandengyan.ts): two to four play, robots in the
// seats nobody sits in, the others each on their own device, invited by the table's code. The chips are the
// account's.
//
// The player's own cards are held up across the bottom of the picture (gandengyan/room.ts): a tap chooses a card
// or puts it back, a finger drawn across them chooses (or puts back) each it passes. A skill card is chosen alone,
// and 使用 casts it; it then flies out of their place to be shown large over the table (gandengyan/acts.ts), as each
// player's does: the table and all that is drawn over it as it plays are GandengyanStage's, this page what the player
// sees and presses beside it. A finger held on any card, in the hand or on the table (a play, a minion), shows its
// face large till it lifts (useCardHold). Traps are not laid on the table: each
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

/** Half of how wide a card's large face is at the most held sideways, its caption too (px). */
const FACE_HALF = 76

/** A finger held on one of the cards played last: its number under this (useCardHold's id; a rule's are −1 and on). */
const PAST = -1000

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

/** How long the page waits for the server to take the player's move before it lets them move again (ms). */
const ANSWER_MS = 4000

// (As blackjack writes them, from a million up in millions or billions: 99.89M; with no dollar sign.)
const money = (n: number) => dollars(n).replace('$', '')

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
function Other({ snap, info, seat, turn, next, lines, isLaying, trapsAt, isClassic }: { snap: Snap; info: Info; seat: number; turn: boolean; next: boolean; lines: 1 | 2 | 3; isLaying: boolean; trapsAt: (el: HTMLElement | null) => void; isClassic: boolean }) {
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
      {!isClassic && (
        <span ref={trapsAt} className={`flex items-center gap-0.5 ${traps ? '' : 'invisible'}`} aria-label={`陷阱 ${traps}`} aria-hidden={!traps}>
          <TrapMark w={stacked ? 9 : 10} />
          <span className="font-num font-bold">{traps}</span>
        </span>
      )}
    </>
  )
  // 下家: in two lines, beside the name, where there is room: the second line is the widest, and held sideways the tag
  // shares its row with a button.
  // (Neither in the classic game, which has no skill cards to aim or cast.)
  const after = isClassic ? null : <Kept widest={['下家']}>{next && <span className={tone(turn, 'text-sky-300')}>下家</span>}</Kept>
  const rest = (
    <>
      {!isClassic && (
        <Kept widest={['10 ']}>
          <Energy n={snap.energy?.[seat] ?? 0} lit={turn} />
        </Kept>
      )}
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

export default function Gandengyan({ isClassic = false }: { isClassic?: boolean }) {
  /** This game's page and its online tables. */
  const page = isClassic ? '/cards/gandengyan/classic/' : '/cards/gandengyan/'
  const online = isClassic ? gandengyanClassicOnline : gandengyanOnline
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
  /** A card is shown to all; and a trap is being laid: whose, not counted till the stone flashes over the count. */
  const [isShowing, setIsShowing] = useState(false)
  const [laying, setLaying] = useState(-1)
  /** The skill card shown now (its id), not among those played last till it goes there; and where the last one went there from. */
  const [arriving, setArriving] = useState<number | null>(null)
  const arrived = useRef<{ id: number; from: State | null } | null>(null)
  const recentAt = useRef<HTMLDivElement>(null)
  const stage = useRef<StageHandle | null>(null)
  const trapPill = useRef<HTMLDivElement>(null)
  const energyPill = useRef<HTMLDivElement>(null)
  const trapTags = useRef(new Map<number, HTMLElement>())
  const tags = useRef(new Map<number, HTMLElement>())
  const clockSpot = useRef<HTMLDivElement>(null)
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
  const [framed, setFramed] = useState(0)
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
  useEffect(() => holdScreen(() => (code && liveRef.current && !goingAnyway.current ? { stay: `${page}?table=${code}`, ask: () => setAskLeave(true) } : null)), [code])
  useEffect(() => {
    if (!live) setAskLeave(false)
  }, [live])

  useFindTable(online, code, setCode, setRefusal)
  const { bring, asking, choose } = useBring(online, code)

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
    if (!code || bring === null) return
    online.last.set(code)
    const l = new Link<FromTable, ToTable>(
      online.api,
      code,
      (m) => {
        const at = Date.now()
        // Sat here after all (留在本桌): nothing in the way any more.
        if ('info' in m && m.info.seat >= 0) setRefusal((r) => (r === 'elsewhere' || r === 'later' ? null : r))
        // The cards as the deal under way plays them (see SkillSet).
        if ((m.t === 'hello' || m.t === 'play') && m.skills) showSkills(m.skills)
        if (m.t === 'hello') {
          pending.current = null
          setIdle(true)
          answered()
          first.current = m.snap
          room.current?.setSeat(m.info.seat)
          stage.current?.show(m.snap)
          setSnap(m.snap)
          apply(m.info, at)
        } else if (m.t === 'play') {
          pending.current = { info: m.info, at }
          setIdle(false)
          answered()
          // A new seat is seen from its own place before its cards come.
          room.current?.setSeat(m.info.seat)
          stage.current?.play(m.events)
        } else if (m.t === 'info') {
          if (room.current?.busy) pending.current = { info: m.info, at }
          else apply(m.info, at)
        } else if (m.t === 'error') {
          if (m.code === 'missing') online.last.clear()
          setRefusal(m.code)
        } else if (m.t === 'elsewhere') {
          elsewhere.current = m.href
          // (Said again each time the table seats its watchers: a seat there given up once its deal is over stays so.)
          setRefusal((r) => (m.later ? 'later' : r === 'later' ? r : 'elsewhere'))
        }
      },
      setUp,
      `?bring=${bring}`,
    )
    link.current = l
    return () => {
      // Off to another table on this page: up from the seat here. Off the screen, the seat is kept, as 暂时离开 keeps it
      // (退出游戏 gives it up: quit).
      if (codeNow.current !== code) l.send({ t: 'leave' })
      l.close()
      link.current = null
    }
  }, [code, me, bring])

  // The seconds on the clock.
  const left = useSecondsLeft(deadline)

  const onReady = (r: GandengyanRoom) => {
    room.current = r
    r.setUnusable(unusableNow.current)
    if (first.current) stage.current?.show(first.current)
  }
  /** Where a seat's traps are counted on the screen: beside their cards; the player's own over their hand (their first, by their energy). */
  const trapAt = (s: number): Spot | null => {
    const b = (s === seat ? (trapPill.current ?? energyPill.current) : trapTags.current.get(s))?.getBoundingClientRect()
    return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null
  }
  /** Where the turn's clock is, while it shows. */
  const clockAt = () => {
    const b = clockShown ? clockSpot.current?.getBoundingClientRect() : null
    return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 } : null
  }
  /** Where a rule is told, or will be: a paradox's star flies there. */
  const ruleRow = useRef<HTMLDivElement>(null)
  const [lit, setLit] = useState<Lit | null>(null)
  const ruleAt = (skill: SkillKey) => ruleSpot(ruleRow.current, skill)
  /** The pictures of the cards played last (px). */
  const tile = narrow || sideways ? 36 : 52
  const nameOf = (s: number) => (s === seat ? '你' : info?.players[s]?.name || '机器人')
  /** Where a spell shown goes: its picture over the top place among those played last. */
  const spellTo = () => {
    const b = recentAt.current?.getBoundingClientRect()
    if (!b) return null
    const w = tile / TILE_ON_CARD.side
    return { x: b.x + tile / 2, y: b.y + tile / 2 - TILE_ON_CARD.down * w, w, h: (w * CARD_H) / CARD_W }
  }
  const onShown = (phase: 'out' | 'there' | 'away' | 'gone', { id }: { id: number }, from: State | null) => {
    if (phase === 'out') return setArriving(id)
    if (phase === 'there') return
    if (phase === 'away') {
      // (Its picture's middle and side, out of the card's.)
      const picture = ([x, y, w]: number[]) => [x, y + TILE_ON_CARD.down * w, w * TILE_ON_CARD.side]
      const was = from && { at: picture(from.at), v: picture(from.v) }
      arrived.current = { id, from: was }
    }
    setArriving(null)
  }
  /** What the others' tags cover of the table. */
  const covers = () => [...tags.current.values()].map((el) => el.getBoundingClientRect())
  const onStep = (e: TableEvent) => {
    setSnap(e.snap)
    setLit((was) => litBy(e, was))
    if (e.kind === 'deal' || e.kind === 'clear') cheered.current = false
    else if (e.kind === 'settle' && !cheered.current && seat >= 0 && (e.snap.result?.deltas[seat] ?? 0) > 0) {
      cheered.current = true
      // (Real chips swept up, not a made-up tone: the user's ear.)
      chipSound(3)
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
    go(SCREENS[page].parent ?? '/')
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
  /** With a turn to miss for a card of ice, the hand is frozen over (gandengyan/ice.ts): none of it can be chosen. */
  const isFrozen = live && seat >= 0 && !!snap && isHandFrozen(snap, seat)
  useEffect(() => {
    if (isFrozen) setChosen([])
  }, [isFrozen])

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
  const chosenPieces = hand.filter((c) => chosen.includes(c.id))
  /** The skill card chosen (alone: see toggle). */
  const chosenSkill = chosenPieces.length === 1 && isSkill(chosenPieces[0]) ? chosenPieces[0] : null
  const chosenCards = chosenPieces.filter((c): c is Card => !isSkill(c))
  /** Whether the player may cast this skill card of theirs now (as the table's canCast). */
  const canCast = (card: Skill) => {
    if (!myTurn || !snap || SKILLS[card.skill].cost > (snap.energy?.[seat] ?? 0)) return false
    const kind = SKILLS[card.skill].kind
    if (kind === 'minion') return snap.boards[seat].length < BOARD
    if (kind === 'secret') return snap.secrets[seat].length < SECRETS && !snap.secrets[seat].some((c) => isSkill(c.card) && c.card.skill === card.skill)
    return true
  }
  const castable = !!chosenSkill && canCast(chosenSkill)
  /** On the player's turn, the skill cards they cannot cast now: darker in the hand (none out of their turn). */
  const unusable = myTurn ? hand.filter((c): c is Skill => isSkill(c) && !canCast(c)).map((c) => c.id) : []
  const unusableNow = useRef(unusable)
  unusableNow.current = unusable
  const unusableKey = unusable.join(' ')
  useEffect(() => room.current?.setUnusable(unusable), [unusableKey])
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
    // (Chosen still, held up where they are till they go: the server's answer takes them out of the hand.)
  }
  const pass = () => {
    if (!mayPass) return
    move({ t: 'pass' })
    setChosen([])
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
    if (isFrozen || skillIds.has(id)) {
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
    if (p && !p.isHeld && !isFrozen && skillIds.has(p.id)) {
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
  // Keys: Enter plays (or casts the skill card chosen), Space passes; Enter is ready between deals.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (refusal || e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement)?.closest?.('input, textarea, button, a')) return
      const k = e.key.toLowerCase()
      if (myTurn) {
        if (k === 'enter') act()
        else if (k === ' ') {
          e.preventDefault()
          pass()
        }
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
  /** The turn's clock, by whoever's turn it is. */
  // (Never more than the whole clock: it starts once the last moves have been shown, and the message took a while.)
  const turnLeft = left !== null && info?.clock?.kind === 'play' && info.turn >= 0 ? Math.min(left, TURN_MS / 1000) : null
  // Only while they choose their move: gone the moment it is made, the table showing one, or the time up.
  const clockShown = live && !isShowing && turnLeft !== null && turnLeft > 0 && idle && !waiting && snap?.turn === info?.turn

  // How many play: the host's to say between deals, never fewer than the seats players sit in.
  const sizeShown = hosting && !live && !broke
  const least = Math.max(2, ...(info?.players ?? []).map((p, s) => (p ? s + 1 : 0)))
  const sizes = Array.from({ length: SEATS - least + 1 }, (_, i) => least + i)
  const onSize = (n: number) => send({ t: 'size', size: n })

  /** The card whose face is shown large over the table: the one a finger is held on, in the hand or on the table. */
  const face: { card: Piece; by?: number } | null = (() => {
    if (!snap) return null
    if (isShowing) return null
    const inHand = held !== null ? hand.find((c) => c.id === held) : null
    if (inHand) return { card: inHand }
    // (A rule's pill in the bar: its card.)
    const ruling = held !== null && held < 0 ? SKILL_KEYS[-1 - held] : null
    if (ruling) return { card: { skill: ruling, id: held! } }
    // (One of those played last.)
    const past = held !== null && held <= PAST ? snap.recent?.find((x) => x.n === PAST - held) : null
    if (past) return { card: { skill: past.skill, id: held! }, by: past.seat }
    if (held !== null) {
      for (const board of snap.boards) for (const m of board) if (m.id === held) return { card: { skill: m.skill, id: m.id } }
      for (const p of snap.played) if (p && p !== 'pass') for (const c of p.cards) if (c.id === held) return { card: c }
      for (const c of snap.thrown?.cards ?? []) if (c.id === held) return { card: c }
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
  /** The rules in force, in the room's bar: on a narrow screen, or held sideways, in their marks, more than have room behind how many they are. */
  const rules = live ? rulesOf(snap) : []
  /** What the stakes are times, for the whole table: before the rules, as wide whatever it says. */
  const times = live && snap && snap.times > 1 ? Math.min(snap.times, CAP) : null
  const rulePills = (
    <div className={`flex items-center gap-2 ${sideways ? 'flex-col' : ''}`}>
      <Pop on={times !== null} isWide={!sideways} isTall={sideways}>
        <Pill className="!h-12 w-11 justify-center !px-0 !text-[14px] tabular-nums" aria-label={`${times} 倍`}>
          <Reel value={times ?? 1} format={(n) => `×${n}`} />
        </Pill>
      </Pop>
      <Rules
        ref={ruleRow}
        rules={rules}
        lit={lit}
        telling={sideways ? 'lying' : narrow ? 'upright' : 'words'}
        room={sideways ? (times === null ? 2 : 0) : narrow ? (times === null ? 4 : 2) : Infinity}
        kept={sideways ? 0 : times === null ? 2 : 1}
        onHold={(skill, e) => hold.down(-1 - SKILL_KEYS.indexOf(skill), e.clientX, e.clientY)}
        onMove={(e) => hold.move(e.clientX, e.clientY)}
        onLet={() => hold.up()}
      />
    </div>
  )
  /** The clock by seat s, theirs to see while it is their turn; where it is, for the whirl round it. */
  const clockOf = (s: number, across: 40 | 48) => (
    <div ref={turnSeat === s ? clockSpot : undefined} style={{ width: across, height: across }}>
      <Pop on={clockShown && turnSeat === s}>
        <TurnClock until={deadline} left={turnLeft} mine={s === seat} redraw={snap} size={across} />
      </Pop>
    </div>
  )
  /** Over the player's hand, by their buttons: their clock on their turn; else what they did instead of a play. */
  const mineForm = live && snap && (
    <div className="pointer-events-none visible relative size-12">
      {clockOf(from, 48)}
      <div className={`absolute inset-y-0 flex items-center ${sideways ? 'right-0' : 'left-0'}`}>
        <Pop on={!!myWord && turnSeat !== from}>
          <Pill className="!px-3">{myWord}</Pill>
        </Pop>
      </div>
    </div>
  )

  /** On a narrow screen, the pills over the hand a little narrower: one row of them, beside the 托管 button. */
  const snug = narrow && !sideways ? '!px-3' : ''

  const statusItems = (
    <>
      {/* Each a pill of glass, 8 px apart (closer, glass melts into one). */}
      <div className={sideways ? 'flex flex-wrap items-center justify-end gap-2' : 'flex min-h-10 flex-wrap items-center justify-center gap-2'}>
        {snap && live && seat >= 0 && !isClassic && (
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
        {chips !== null && <Chips chips={chips} net={mine} money={money} size={18} gap="ml-1.5" className={`h-10 ${snug || 'px-4'}`} />}
        {mine !== null && (
          <Pill className="rise tabular-nums">
            {/* (The colour on a span of its own: the glass's own text colour is on the pill.) */}
            <span className={won ? 'text-emerald-300' : 'text-rose-300'}>
              {won ? '胜' : '负'} · ×{Math.min(result!.times, CAP)}
            </span>
          </Pill>
        )}
        {clockText && <Pill className="tabular-nums"><Until at={deadline}>{clockText}</Until></Pill>}
      </div>
      {/* Through the deal, the player's buttons keep their place (off out of their turn, hidden under 托管): the row
          over them never moves. The last casts the skill card chosen, or plays the cards chosen. */}
      {live && seat >= 0 && (
        <div className={`${sideways ? 'flex flex-wrap justify-end gap-2' : 'relative flex gap-2.5'} ${player?.auto ? 'invisible' : ''}`} inert={!!player?.auto}>
          <Action onClick={pass} disabled={!mayPass} hint="Space">
            <Kept widest={['不出', '摸牌']}>
              <span>{drawing ? '摸牌' : '不出'}</span>
            </Kept>
          </Action>
          <Action tinted onClick={act} disabled={chosenSkill ? !castable : !playable} hint="Enter">
            <Kept widest={['出牌', '使用']}>
              <span>{chosenSkill ? '使用' : '出牌'}</span>
            </Kept>
          </Action>
          {/* (Beside them, which keep to the middle; held sideways, under them, beside the hand.) */}
          <div className={sideways ? 'flex w-full justify-end' : 'absolute top-0 left-[calc(100%+10px)]'}>{mineForm}</div>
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
  // (The middle of the room's bar: while a deal is on, the rules in force. Held sideways, at the top of the column's.)
  const topForms = live ? { upright: rulePills, sideways: <div className="mb-auto flex w-12 justify-start">{rulePills}</div> } : undefined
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
  /** One of the others' tags, their clock by it at `clock` (classes). */
  const tag = (s: number, lines: 1 | 2 | 3, clock: string) => snap && info && s >= 0 && (
    <div ref={(el) => void (el ? tags.current.set(s, el) : tags.current.delete(s))} className="relative">
      <Other snap={snap} info={info} seat={s} turn={turnSeat === s} next={nextSeat === s} lines={lines} isLaying={laying === s} trapsAt={(el) => void (el ? trapTags.current.set(s, el) : trapTags.current.delete(s))} isClassic={isClassic} />
      <div className={`absolute ${clock}`}>{clockOf(s, 40)}</div>
    </div>
  )
  // The whirl round the clock goes with it; the plays laid again once a tag covers other than it did.
  const clockKey = clockShown ? `${turnSeat} ${sideways} ${framed}` : ''
  useEffect(() => room.current?.setClock(), [clockKey])
  const covered = useRef('')
  useEffect(() => {
    const now = covers().map((b) => [b.left, b.right, b.bottom].map(Math.round).join()).join(' ')
    if (now === covered.current) return
    covered.current = now
    room.current?.refit()
  })
  const r = room.current
  /** Where the large faces' part of the picture begins (px): under the tag across, or the top bar. */
  const facesTop = sideways ? GAP : (far.current?.getBoundingClientRect().bottom ?? 120) + GAP
  /** And their middle: the table's; held sideways with one across, whose tag is at its left, clear of that. */
  const faceX = !r ? 0 : sideways && acrossSeat >= 0 ? Math.max(r.middle().x, r.handBox(acrossSeat).left + FACE_HALF) : r.middle().x

  /** Where a card's large face goes: between the others' tags and the player's controls. */
  const facesIn = () => ({ x: faceX, top: facesTop, foot: (room.current?.view.h ?? 0) - handHeight - 18 - (sideways ? 0 : CONTROLS) })

  /**
   * Upright, the tag of the one at a side, by their hand: on its outer side, where the screen has room there for a
   * tag in one line; else over it, its outer edge the hand's, in one line if that is clear of the middle's plays.
   */
  const sideTag = (s: number, side: 'left' | 'right') => {
    if (!r || s < 0) return null
    const box = r.handBox(s)
    // (Over it, at its outer end: on the table's far corner, clear of the plays.)
    const over = `bottom-[calc(100%+12px)] ${side === 'left' ? 'left-0' : 'right-0'}`
    const edge = side === 'left' ? box.left : r.view.w - box.right
    if (edge >= TAG_W + 2 * GAP) return <div className="absolute -translate-y-1/2" style={{ [side === 'left' ? 'right' : 'left']: `calc(100% - ${edge - GAP}px)`, top: (box.top + box.bottom) / 2 }}>{tag(s, 1, over)}</div>
    // (At the left, beside the cards played last.)
    const clear = side === 'left' ? (recentAt.current?.getBoundingClientRect().right ?? 0) + GAP : GAP
    return <div className="absolute -translate-y-full" style={{ [side]: Math.max(clear, edge), top: box.top - GAP }}>{tag(s, r.view.w / 2 - edge >= 1.5 * TAG_W ? 1 : 3, over)}</div>
  }

  return (
    <GameBase dev={DEV_CONFIG} statusBelow={sideways ? undefined : far} room={code && !refusal ? { code, link: `${location.origin}${page}?table=${code}`, icon: sizeShown || rules.length > 0 || times !== null } : null} top={refusal ? undefined : (topForms ?? sizeForms)} bottomLeft={refusal ? undefined : autoForms} bottom={refusal ? undefined : statusForms} footLift={sideways ? 0 : handHeight + 10} footAlign="end" inGame={code && !refusal && seat >= 0 ? { quit, away: true } : null} report={{ kinds: ['connection'], about: () => ({ table: code, seat, isConnected: up, phase: info?.phase ?? null, players: info?.players.filter(Boolean).length ?? 0 }) }}>
      <div className="relative h-dvh overflow-hidden bg-black text-white">
        <GandengyanStage
          ref={stage}
          seat={seat}
          nameOf={(s) => info?.players[s]?.name || '机器人'}
          spellTo={spellTo}
          onShown={onShown}
          facesIn={facesIn}
          trapAt={trapAt}
          clockAt={clockAt}
          ruleAt={ruleAt}
          covers={covers}
          onReady={onReady}
          onStep={onStep}
          onIdle={onIdle}
          onShowing={setIsShowing}
          onLaying={setLaying}
          onLayout={setHandHeight}
          onFrame={() => setFramed((n) => n + 1)}
          touch={{ onPointerDown: onDown, onPointerMove: onMove, onPointerUp: onUp, onPointerCancel: onUp }}
          // Held sideways: the screen's whole height, between the bar's column and the controls', the hand too.
          top={() => (isLandscapePhone() ? GAP : (far.current?.getBoundingClientRect().bottom ?? 120) + (far.current?.childElementCount ? GAP / 2 : FRAME_SEEN))}
          bottom={() => (isLandscapePhone() ? 0 : CONTROLS)}
          left={() => (isLandscapePhone() ? cssPx('var(--side)') + 8 : 0)}
          right={() => (isLandscapePhone() ? cssPx(`calc(${SIDE_END})`) + 8 : 0)}
          handLeft={() => (isLandscapePhone() ? cssPx('var(--side)') + 8 : 0)}
          handRight={() => (isLandscapePhone() ? cssPx(`calc(${SIDE_END})`) + 8 : 0)}
          tilt={tilt}
        >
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
              {r && <div className="absolute left-[max(12px,env(safe-area-inset-left))] -translate-y-1/2" style={{ top: `max(${r.middle().y}px, calc(max(8px, env(safe-area-inset-top)) + 158px))` }}>{tag(leftSeat, 3, 'top-[calc(100%+12px)] left-0')}</div>}
              {r && acrossSeat >= 0 && <div className="absolute top-[max(8px,env(safe-area-inset-top))] -translate-x-full" style={{ left: r.handBox(acrossSeat).left - GAP }}>{tag(acrossSeat, 3, 'top-1/2 right-[calc(100%+12px)] -translate-y-1/2')}</div>}
              <div className="absolute top-[max(8px,env(safe-area-inset-top))]" style={{ left: `calc(100% - (${SIDE_END}))` }}>{tag(rightSeat, 2, 'top-[calc(100%+12px)] left-0')}</div>
            </>
          ) : (
            <>
              <div ref={far} className="absolute top-[calc(var(--bar)+8px)] left-1/2 -translate-x-1/2">{tag(acrossSeat, narrow ? 2 : 1, 'top-1/2 left-[calc(100%+12px)] -translate-y-1/2')}</div>
              {sideTag(leftSeat, 'left')}
              {sideTag(rightSeat, 'right')}
              </>
          )}

          {/* The skill cards played last: upright, down the left; held sideways, under the controls. */}
          {snap && !isClassic && (
            <RecentSkills
              ref={recentAt}
              className={`absolute ${sideways ? 'right-[max(12px,env(safe-area-inset-right))] bottom-[max(12px,env(safe-area-inset-bottom))]' : 'top-[calc(var(--bar)+8px)] left-[max(12px,env(safe-area-inset-left))]'}`}
              size={tile}
              isRow={sideways}
              recent={(snap.recent ?? []).filter((x, i) => i || x.id !== arriving)}
              from={(x) => (arrived.current?.id === x.id ? arrived.current.from : null)}
              nameOf={nameOf}
              onHold={(x, e) => hold.down(PAST - x.n, e.clientX, e.clientY)}
              onMove={(e) => hold.move(e.clientX, e.clientY)}
              onLet={() => hold.up()}
            />
          )}

          {/* A card's face, large, over the middle of the table and all that is there: the one a finger is held on, popping up. */}
          {face &&
            r &&
            (() => {
              const { x, y, w, h } = faceBox(facesIn())
              return (
                <div key={face.card.id} className="card-pop pointer-events-none absolute" style={{ left: x - w / 2, top: y - h / 2 }}>
                  {isSkill(face.card) ? <SkillFace skill={face.card.skill} width={w} /> : <CardArt card={face.card} width={w} />}
                  {face.by !== undefined && (
                    <div className="absolute top-[calc(100%+8px)] left-1/2 -translate-x-1/2">
                      <Pill className="whitespace-nowrap">来自 {nameOf(face.by)}</Pill>
                    </div>
                  )}
                </div>
              )
            })()}
        </GandengyanStage>

        <LeaveTableDialog
          open={askLeave}
          onOpenChange={setAskLeave}
          what="离开后，本局由托管完成。"
          onLeave={() => {
            goingAnyway.current = true
            go(SCREENS[page].parent ?? '/')
          }}
        />

        <BringDialog open={asking} onBring={choose} onCancel={() => go(SCREENS[page].parent ?? '/')} />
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
            online.last.clear()
            history.replaceState(history.state, '', location.pathname)
            setCode(null)
          }}
          leave={() => go(SCREENS[page].parent ?? '/')}
        />
      </div>
    </GameBase>
  )
}
