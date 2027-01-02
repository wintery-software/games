import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { botMove } from '@/cards/chipmerchant/bot'
import { CARDS, type Five, GOLD } from '@/cards/chipmerchant/deck'
import { backFace, cardFace, chipPicture, drawn, nobleFace } from '@/cards/chipmerchant/face'
import { type Game, HELD_MAX, type Happening, type Move, PLAYERS, canKeep, canTake, heldBy, isLegal, newGame, play, pointsOf, priceFor } from '@/cards/chipmerchant/game'
import { type Insets, type Layout, type Rect, layoutFor, reach } from '@/cards/chipmerchant/layout'
import { chipmerchantTuning } from '@/cards/chipmerchant/tuning'
import { selectSound, setSound, turnBellSound, winSound } from '@/cards/sound'
import { ACCENT } from '@/components/accent'
import ChipmerchantCanvas from '@/components/ChipmerchantCanvas'
import GameBase from '@/components/GameBase'
import { GlassButton, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogFooter, GlassDialogTitle, GlassMenuGroup, GlassMenuItem, GlassMenuLabel } from '@/components/kit'
import { cssPx, isLandscapePhone } from '@/components/layout'
import { go } from '@/components/nav'
import TurnSign, { SIGN_STRIKE_MS } from '@/components/TurnSign'
import { useSettings } from '@/components/useSettings'
import type { DevConfig } from '@/shared/tunable'

// The chip merchant (筹码商人): one player and up to three robots, played in the browser alone and kept there. The
// page writes the words and takes the touches; the cards and chips are the 3D table's (cards/chipmerchant/table.ts),
// both placed by one layout (layout.ts). Everything is on the one screen: nothing scrolls.

const ME = 0
const KEY = 'games:chipmerchant'
/** Who plays: the player, then the robots, each with the colour of their picture. */
const WHO = [
  { name: '你', colour: 'bg-sky-700' },
  { name: '林夏', colour: 'bg-orange-700' },
  { name: '周屿', colour: 'bg-lime-800' },
  { name: '陈默', colour: 'bg-purple-800' },
]
const COLOUR_NAMES = ['红', '白', '绿', '黑', '紫', '金']
const COUNT_NAMES: Record<number, string> = { 2: '二人', 3: '三人', 4: '四人' }

/** A robot thinks this long before its move; what it did is said for this long, and 轮到你了 for this (ms). */
const THINK_MS = 650
const SAID_MS = 1500
const TURN_MS = 1500
/** From the last move of the game to who won (ms). */
const WON_MS = 1100

const DEV_CONFIG: DevConfig = { tunables: [chipmerchantTuning] }

type Said = { key: number; ms: number; what: Happening | { kind: 'turn' } | { kind: 'mustGiveBack'; n: number } }

/** The game left off, if there is one. */
function kept(): Game | null {
  try {
    const game = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Game | null
    return game && game.winner === null && PLAYERS.includes(game.players.length as 2) ? game : null
  } catch {
    return null
  }
}

const fresh = (players: number) => newGame(players, Math.floor(Math.random() * 2 ** 31))

/** The screen's size, and how much of each side is the bar's and the phone's. */
function useFrame() {
  const read = () => {
    const safe = (side: string) => cssPx(`env(safe-area-inset-${side}, 0px)`)
    const isSideways = isLandscapePhone()
    const isPhone = Math.min(innerWidth, innerHeight) <= 540
    const inset: Insets = isSideways
      ? { top: 8, right: Math.max(12, safe('right')), bottom: Math.max(8, safe('bottom')), left: cssPx('var(--side)') + 4 }
      : innerWidth < innerHeight
        ? { top: cssPx('var(--bar)') - 56, right: 0, bottom: Math.max(8, safe('bottom')), left: 0 }
        : { top: isPhone ? 8 : 96, right: 72, bottom: isPhone ? 8 : 72, left: 72 }
    return { w: innerWidth, h: innerHeight, inset }
  }
  const [frame, setFrame] = useState(read)
  useEffect(() => {
    const fit = () => setFrame(read())
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [])
  return frame
}

const box = (r: Rect): CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h })
const need = (five: Five) => five.flatMap((n, i) => (n ? [`${COLOUR_NAMES[i]} ${n}`] : [])).join('，')
const describe = (card: number) => `${COLOUR_NAMES[CARDS[card].colour]}色牌，${CARDS[card].points} 分，费用：${need(CARDS[card].cost)}`

export default function Chipmerchant() {
  const [game, setGame] = useState<Game>(() => kept() ?? fresh(4))
  /** Another game than the one before: shown at once. */
  const [deal, setDeal] = useState(0)
  /** Chips chosen from the bank (their colours, as picked), or, with too many held, of the player's own. */
  const [chosen, setChosen] = useState<number[]>([])
  const [held, setHeld] = useState<{ card: number } | { tier: number } | null>(null)
  const [said, setSaid] = useState<Said[]>([])
  const [isOver, setIsOver] = useState(false)
  const keys = useRef(0)
  const [{ effects }] = useSettings()
  useEffect(() => setSound(effects), [effects])

  const { w, h, inset } = useFrame()
  const players = game.players.length
  const layout = useMemo(() => layoutFor(w, h, inset, players), [w, h, inset, players])
  const isMine = game.turn === ME && game.winner === null
  const isGiving = isMine && game.mustGiveBack
  const me = game.players[ME]
  const count = useMemo(() => [0, 1, 2, 3, 4, 5].map((i) => chosen.filter((c) => c === i).length), [chosen])
  const view = useMemo(() => ({ game, me: ME, layout, chosen: count, held }), [game, layout, count, held])

  const say = (...what: Said['what'][]) =>
    setSaid(what.map((w) => ({ key: keys.current++, what: w, ms: w.kind === 'turn' ? TURN_MS : SAID_MS })))

  const begin = (n: number) => {
    const next = fresh(n)
    setGame(next)
    setDeal((d) => d + 1)
    setChosen([])
    setHeld(null)
    setIsOver(false)
    say(...(next.turn === ME ? [{ kind: 'turn' } as const] : []))
  }

  const make = (move: Move) => {
    const { game: next, happened } = play(game, move)
    setGame(next)
    setChosen([])
    setHeld(null)
    // (The player saw what they did themselves; a noble who comes is news to everyone.)
    const news: Said['what'][] = happened.filter((e) => e.kind !== 'won' && (e.seat !== ME || e.kind === 'earned'))
    if (next.turn === ME && next.winner === null) news.push(next.mustGiveBack ? { kind: 'mustGiveBack', n: heldBy(next.players[ME]) - HELD_MAX } : { kind: 'turn' })
    say(...news)
  }
  const makeNow = useRef(make)
  makeNow.current = make

  useEffect(() => {
    try {
      if (game.winner === null && game.turns) localStorage.setItem(KEY, JSON.stringify(game))
      else localStorage.removeItem(KEY)
    } catch {
      // (Not kept, then.)
    }
  }, [game])

  // What is said goes by, one after another.
  const saying = said[0]
  useEffect(() => {
    if (!saying) return
    if (saying.what.kind === 'turn') turnBellSound(SIGN_STRIKE_MS)
    const t = setTimeout(() => setSaid((s) => s.slice(1)), saying.ms)
    return () => clearTimeout(t)
  }, [saying])

  // The robots' moves, each once what was done before it has been said.
  useEffect(() => {
    if (game.winner !== null || saying) return
    const canOnlyPass = isLegal(game, { kind: 'pass' })
    if (game.turn === ME && !canOnlyPass) return
    const t = setTimeout(() => makeNow.current(canOnlyPass ? { kind: 'pass' } : botMove(game)), THINK_MS)
    return () => clearTimeout(t)
  }, [game, saying])

  useEffect(() => {
    if (game.winner === null) return
    const t = setTimeout(() => {
      setIsOver(true)
      if (game.winner === ME) winSound()
    }, WON_MS)
    return () => clearTimeout(t)
  }, [game])

  useEffect(() => {
    if (game.turn === ME) say({ kind: 'turn' })
    // (Only as the game is opened.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The player's hand on things.
  const pickChip = (colour: number) => {
    if (!isMine || isGiving || colour === GOLD) return
    setHeld(null)
    const more = [...chosen, colour]
    if (canTake(game, more)) setChosen(more)
    else if (chosen.includes(colour)) setChosen(chosen.filter((c) => c !== colour))
    else if (chosen.length && canTake(game, [colour]) && new Set(chosen).size < chosen.length) setChosen([colour])
    else return
    selectSound()
  }
  const giveChip = (colour: number) => {
    const isEnough = chosen.length >= heldBy(me) - HELD_MAX
    if (count[colour] && (isEnough || count[colour] === me.chips[colour])) setChosen(chosen.filter((c) => c !== colour))
    else if (!isEnough && count[colour] < me.chips[colour]) setChosen([...chosen, colour])
    else return
    selectSound()
  }
  const look = (what: NonNullable<typeof held>) => {
    if (isGiving) return
    setChosen([])
    setHeld(what)
  }

  const canBuy = (card: number) => isMine && !isGiving && !!priceFor(me, card)
  const u = layout.unit
  const text = (size: number) => ({ fontSize: size * u })
  const mine = layout.seats[0]

  const actions = isGiving ? (
    <GlassButton size="lg" material="tinted" className={`flex-1 ${ACCENT}`} disabled={chosen.length !== heldBy(me) - HELD_MAX} onClick={() => make({ kind: 'giveBack', chips: count })}>
      归还
    </GlassButton>
  ) : chosen.length ? (
    <>
      <GlassButton size="lg" className="flex-1" onClick={() => setChosen([])}>
        取消
      </GlassButton>
      <GlassButton size="lg" material="tinted" className={`flex-1 ${ACCENT}`} onClick={() => make({ kind: 'take', chips: chosen })}>
        拿取
      </GlassButton>
    </>
  ) : null

  return (
    <GameBase
      dev={DEV_CONFIG}
      inGame={game.turns && game.winner === null ? { away: true, quit: () => (localStorage.removeItem(KEY), go('/cards/')) } : null}
      menu={
        <GlassMenuGroup>
          <GlassMenuLabel>新的一局</GlassMenuLabel>
          {PLAYERS.map((n) => (
            <GlassMenuItem key={n} value={`new${n}`} onSelect={() => begin(n)}>
              {COUNT_NAMES[n]}
            </GlassMenuItem>
          ))}
        </GlassMenuGroup>
      }
    >
      <div className="fixed inset-0 overflow-hidden text-white tabular-nums">
        <div className="absolute inset-0">
          <ChipmerchantCanvas view={view} deal={deal} />
        </div>

        {/* The cards for sale, and the packs they come from. */}
        {layout.cards.map((row, tier) =>
          row.map((r, i) => {
            const card = game.rows[tier][i]
            return card === null ? null : <Spot key={`${tier}${i}`} at={r} label={describe(card)} isLit={!held && canBuy(card)} unit={u} onPick={() => look({ card })} />
          }),
        )}
        {layout.packs.map((r, tier) => (game.packs[tier].length ? <Spot key={tier} at={r} label={`${tier + 1} 级牌堆，剩余 ${game.packs[tier].length} 张`} unit={u} onPick={() => look({ tier })} /> : null))}

        {/* The bank. */}
        {layout.bank.map((r, i) => {
          const left = game.bank[i] - (isGiving ? 0 : count[i])
          return (
            <button key={i} type="button" className="absolute" style={box(r)} aria-label={`${COLOUR_NAMES[i]}色筹码，剩余 ${left} 枚`} aria-pressed={count[i] > 0} disabled={!isMine || isGiving || i === GOLD} onClick={() => pickChip(i)}>
              {!isGiving && count[i] > 0 && <span className="absolute inset-0 rounded-2xl ring-2 ring-sky-300" />}
              <span className="absolute grid place-items-center rounded-full bg-black/70 font-semibold" style={{ right: 2 * u, bottom: 0, minWidth: 18 * u, height: 18 * u, ...text(11.5) }}>
                {left}
              </span>
            </button>
          )
        })}

        {/* The players: a plate each, and how many of each chip, under it. */}
        {game.players.map((p, seat) => {
          const at = layout.seats[seat]
          const isMe = seat === ME
          const isOn = game.turn === seat && game.winner === null
          const size = isMe ? 1.25 : 1
          const plate = (
            <div className={`flex min-w-0 flex-1 items-center rounded-full transition-colors duration-300 ${isOn ? 'bg-sky-200 text-sky-950' : 'bg-black/70'}`} style={{ height: at.plate.h, padding: `0 ${6 * u}px 0 ${2 * u}px`, gap: 6 * u }}>
              <Face seat={seat} size={at.plate.h - 4 * u} />
              <span className="flex-1 truncate font-medium" style={text(12 * size)}>
                {isMe ? `${heldBy(p)} / ${HELD_MAX}` : WHO[seat].name}
              </span>
              <Cash sum={pointsOf(p)} size={16 * size * u} />
            </div>
          )
          return (
            <div key={seat}>
              {isMe && !layout.isWide ? (
                <div className="absolute flex items-center gap-2" style={{ left: at.plate.x, width: at.plate.w, top: layout.actions.y, height: layout.actions.h }}>
                  {plate}
                  {actions && <div className={`flex gap-2 ${isGiving ? 'w-24' : 'w-44'}`}>{actions}</div>}
                </div>
              ) : (
                <div className="absolute flex" style={box(at.plate)}>
                  {plate}
                </div>
              )}
              {at.chips.map((r, i) => {
                const n = p.chips[i] - (isMe && isGiving ? count[i] : 0)
                const label = (
                  <span className="absolute inset-x-0 text-center leading-none font-semibold" style={{ top: '100%', marginTop: 2 * u, ...text(isMe ? 12 : 10.5) }}>
                    {n}
                  </span>
                )
                if (!p.chips[i]) return null
                return (
                  <div key={i} className="absolute" style={box(r)}>
                    {label}
                    {isMe && isGiving && (
                      <button type="button" className="absolute" style={{ inset: `${mine.counts[0].y - mine.chips[0].y}px ${(r.w - (mine.chips[1].x - mine.chips[0].x)) / 2 + 1}px ${-16 * u}px` }} aria-label={`归还${COLOUR_NAMES[i]}色筹码`} onClick={() => giveChip(i)}>
                        <span className={`absolute inset-x-0 bottom-0 rounded-lg ring-2 ring-inset ${count[i] ? 'ring-sky-300' : 'ring-white/35'}`} style={{ top: mine.chips[0].y - mine.counts[0].y - 2 * u }} />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )
        })}
        {layout.isWide && actions && (
          <div className="absolute flex gap-2" style={{ left: mine.plate.x, width: mine.plate.w, top: layout.actions.y, height: layout.actions.h }}>
            {actions}
          </div>
        )}

        {/* The cards the player keeps, and the places for more. */}
        {mine.kept.map((r, i) =>
          me.kept[i] === undefined ? (
            <span key={i} className="absolute rounded-sm ring-1 ring-white/20 ring-inset" style={box(r)} />
          ) : (
            <Spot key={i} at={r} label={describe(me.kept[i])} isLit={!held && canBuy(me.kept[i])} unit={u} onPick={() => look({ card: me.kept[i] })} />
          ),
        )}

        {/* A card held up: put back by a touch anywhere else. */}
        {held && (
          <>
            <button type="button" className="absolute inset-0" aria-label="放回" onClick={() => setHeld(null)} />
            <div className="absolute flex -translate-x-1/2 gap-2" style={{ left: layout.heldActions.x, top: layout.heldActions.y }}>
              {isMine && canKeep(game) && !('card' in held && me.kept.includes(held.card)) && (
                <GlassButton size="lg" className="min-w-24" onClick={() => make('card' in held ? { kind: 'keep', card: held.card } : { kind: 'keepTop', tier: held.tier })}>
                  保留
                </GlassButton>
              )}
              {'card' in held && canBuy(held.card) && (
                <GlassButton size="lg" material="tinted" className={`min-w-24 ${ACCENT}`} onClick={() => make({ kind: 'buy', card: held.card })}>
                  购买
                </GlassButton>
              )}
            </div>
          </>
        )}

        {saying && !held && <News key={saying.key} said={saying} layout={layout} />}
      </div>

      <GlassDialog open={isOver} onOpenChange={(on) => !on && setIsOver(false)}>
        <GlassDialogContent className="w-[min(92vw,360px)]">
          <GlassDialogTitle>{game.winner === ME ? '你获胜了' : `${WHO[game.winner ?? 0].name}获胜`}</GlassDialogTitle>
          <ol className="flex flex-col gap-2 py-2">
            {[...game.players.keys()]
              .sort((a, b) => (a === game.winner ? -1 : b === game.winner ? 1 : pointsOf(game.players[b]) - pointsOf(game.players[a])))
              .map((seat) => (
                <li key={seat} className="flex items-center gap-3">
                  <Face seat={seat} size={32} />
                  <span className="flex-1">{WHO[seat].name}</span>
                  <Cash sum={pointsOf(game.players[seat])} size={20} />
                </li>
              ))}
          </ol>
          <GlassDialogFooter>
            <GlassDialogClose onClick={() => go('/cards/')}>退出</GlassDialogClose>
            <GlassDialogClose variant="solid" onClick={() => begin(players)}>
              再来一局
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </GameBase>
  )
}

/** Where a card lies, for a finger: at least as large as one; `isLit`: it can be bought now. */
function Spot({ at, label, isLit = false, unit, onPick }: { at: Rect; label: string; isLit?: boolean; unit: number; onPick: () => void }) {
  const hit = reach(at)
  return (
    <button type="button" className="absolute" style={box(hit)} aria-label={label} onClick={onPick}>
      {isLit && <span className="absolute ring-sky-300" style={{ ...box({ x: at.x - hit.x, y: at.y - hit.y, w: at.w, h: at.h }), borderRadius: 5 * unit, boxShadow: `0 0 0 ${2.5 * unit}px var(--color-sky-300)` }} />}
    </button>
  )
}

/** A player's picture: the first character of their name. */
function Face({ seat, size }: { seat: number; size: number }) {
  return (
    <span className={`grid flex-none place-items-center rounded-full font-bold text-white ${WHO[seat].colour}`} style={{ width: size, height: size, fontSize: size * 0.48 }}>
      {WHO[seat].name[0]}
    </span>
  )
}

/** A picture drawn already, `height` px high. (A copy: what is drawn is kept for others.) */
function Picture({ of, height }: { of: HTMLCanvasElement; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => ref.current?.getContext('2d')?.drawImage(of, 0, 0), [of])
  return <canvas ref={ref} width={of.width} height={of.height} style={{ height, width: (height * of.width) / of.height }} />
}

/** What a player has come to, as the cards print it: a banknote with the sum on it. */
function Cash({ sum, size }: { sum: number; size: number }) {
  return (
    <span
      className="grid flex-none place-items-center rounded-[3px] bg-[#e3edcf] leading-none font-bold text-[#14532d] ring-1 ring-[#14532d] ring-inset"
      style={{ fontSize: size, minWidth: size * 2.05, padding: `${size * 0.17}px ${size * 0.3}px` }}
    >
      ${sum}
    </span>
  )
}

/** What has just happened, large, in the middle of the table: whose turn it is, who took, kept, bought or earned what. */
function News({ said: { what }, layout }: { said: Said; layout: Layout }) {
  const u = layout.unit
  const pictures = useMemo(() => {
    switch (what.kind) {
      case 'took':
      case 'gaveBack':
        return what.chips.map((c) => (c === GOLD ? null : chipPicture(c)))
      case 'bought':
        return [drawn(cardFace(CARDS[what.card]), 4)]
      case 'kept':
        return [drawn(what.isHidden ? backFace(CARDS[what.card].tier) : cardFace(CARDS[what.card]), 4)]
      case 'earned':
        return [drawn(nobleFace(what.noble), 4)]
      default:
        return []
    }
  }, [what])
  const isChips = what.kind === 'took' || what.kind === 'gaveBack'
  const VERBS = { took: '拿取', gaveBack: '归还', bought: '购买', kept: '保留', earned: '获得贵族', passed: '略过', won: '获胜' }
  let words: ReactNode
  if (what.kind === 'turn')
    return (
      <div role="status" aria-label="轮到你了" className="pointer-events-none absolute -translate-1/2" style={{ left: layout.middle.x, top: layout.middle.y }}>
        <TurnSign width={330 * u} />
      </div>
    )
  if (what.kind === 'mustGiveBack') words = `请归还 ${what.n} 枚筹码`
  else
    words = (
      <>
        <Face seat={what.seat} size={34 * u} />
        {WHO[what.seat].name} {VERBS[what.kind]}
      </>
    )
  return (
    <div
      role="status"
      className="news pointer-events-none absolute flex w-max -translate-1/2 items-center bg-[#5d0d16] font-bold whitespace-nowrap text-[#fff3d6]"
      style={{ left: layout.middle.x, top: layout.middle.y, gap: 10 * u, borderRadius: 20 * u, fontSize: 21 * u, padding: `${12 * u}px ${20 * u}px`, boxShadow: `0 0 0 ${3 * u}px #d69a22, inset 0 0 0 ${3.5 * u}px #5d0d16, inset 0 0 0 ${5 * u}px #d69a22` }}
    >
      {words}
      {pictures.map((of, i) => (of ? <Picture key={i} of={of} height={(isChips ? 40 : 86) * u} /> : <span key={i} className="rounded-full bg-amber-400" style={{ width: 40 * u, height: 40 * u }} />))}
    </div>
  )
}
