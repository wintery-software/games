import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import { GlassButton, GlassCard } from '@/components/liquid-glass'
import { ChipArt } from '@/components/CardArt'
import RoomCanvas from '@/components/RoomCanvas'
import { BackButton } from '@/components/ui'
import { Blackjack as Game, CHIPS, score, type Chip, type Outcome, type Snap, type TableEvent } from '@/cards/blackjack'
import type { Room } from '@/cards/room'
import { armSound, setSound } from '@/cards/sound'

const KEY = 'games:blackjack'
const START = 1000

function load(): { bankroll: number; sound: boolean } {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { bankroll?: number; sound?: boolean }
    return { bankroll: typeof s.bankroll === 'number' && s.bankroll >= 0 ? Math.floor(s.bankroll) : START, sound: s.sound !== false }
  } catch {
    return { bankroll: START, sound: true }
  }
}

function save(g: Game, sound: boolean) {
  // Chips still on the circle before the deal are the player's; once dealt, they are in play.
  localStorage.setItem(KEY, JSON.stringify({ bankroll: g.bankroll + g.bet, sound }))
}

const OUTCOME: Record<Outcome, string> = { blackjack: 'Blackjack', win: '赢', push: '平局', lose: '输', bust: '爆牌' }
const TONE: Record<Outcome, string> = { blackjack: 'text-amber-300', win: 'text-emerald-300', push: 'text-slate-200', lose: 'text-rose-300', bust: 'text-rose-300' }

const money = (n: number) => n.toLocaleString('en-US')

/** What the header and the controls cover of the camera's picture (CSS px). */
const INSETS = { top: 96, bottom: 220 }

/** The camera's on-screen display: its name and the table's in one corner, the date and time in the other. */
function Osd() {
  const [now, setNow] = useState('')
  useEffect(() => {
    const pad = (n: number) => String(n).padStart(2, '0')
    const tick = () => {
      const d = new Date()
      setNow(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}  ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`)
    }
    tick()
    const t = window.setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [])
  const text = 'font-mono text-[11px] sm:text-[13px] tracking-[0.06em] text-white/85 [text-shadow:0_0_1px_rgba(0,0,0,0.9),0_1px_2px_rgba(0,0,0,0.8)] blur-[0.25px] tabular-nums uppercase'
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-[max(64px,calc(env(safe-area-inset-top)+56px))] flex justify-between px-[max(3vw,14px)]">
      <div className={text}>
        <div>CAM 07 · PIT 2</div>
        <div>BJ-04 · 6D S17</div>
      </div>
      <div className={`${text} text-right`}>
        <div>{now}</div>
        <div className="flex items-center justify-end gap-1.5">
          <span className="rec inline-block size-[7px] rounded-full bg-red-500" />
          REC
        </div>
      </div>
    </div>
  )
}

function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 5 6 9H3v6h3l5 4z" />
      {on ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 5 6M21 9l-5 6" />}
    </svg>
  )
}

/** One total: the dealer's or a hand's, with how it came out. */
function Total({ label, cards, outcome, active }: { label: string; cards: Snap['dealer']; outcome?: Outcome | null; active?: boolean }) {
  const up = cards.filter((t) => t.up).map((t) => t.card)
  if (!cards.length) return null
  const { total, soft } = score(up)
  const shown = soft && total < 21 && up.length > 1 && outcome == null ? `${total - 10}/${total}` : String(total)
  return (
    <span className={`flex items-center gap-2 rounded-full px-3 py-1 ${active ? 'bg-white/15 ring-1 ring-white/30' : ''}`}>
      <span className="text-[13px] text-white/60">{label}</span>
      <span className="text-[17px] font-semibold tabular-nums">{up.length ? shown : '—'}</span>
      {outcome && <span className={`text-[14px] font-semibold ${TONE[outcome]}`}>{OUTCOME[outcome]}</span>}
    </span>
  )
}

function Action({ children, onClick, disabled, tinted, hint }: { children: ReactNode; onClick: () => void; disabled?: boolean; tinted?: boolean; hint?: string }) {
  return (
    <GlassButton
      size="lg"
      material={tinted ? 'tinted' : 'clear'}
      className={`min-w-[96px] max-sm:h-11 max-sm:min-w-[74px] max-sm:px-4 ${tinted ? 'bg-emerald-400 text-emerald-950' : ''}`}
      disabled={disabled}
      onClick={onClick}
      aria-keyshortcuts={hint}
    >
      {children}
    </GlassButton>
  )
}

export default function Blackjack() {
  const game = useRef<Game | null>(null)
  const room = useRef<Room | null>(null)
  const [snap, setSnap] = useState<Snap | null>(null)
  const [idle, setIdle] = useState(true)
  const [, setTick] = useState(0)
  const [sound, setSoundOn] = useState(true)
  const [net, setNet] = useState<number | null>(null)
  const roundStart = useRef(0)

  if (!game.current && typeof window !== 'undefined') {
    const saved = load()
    game.current = new Game({ bankroll: saved.bankroll })
  }
  const g = game.current

  useEffect(() => {
    const s = load()
    setSoundOn(s.sound)
    setSound(s.sound)
    return armSound()
  }, [])

  const refresh = () => setTick((t) => t + 1)

  /** Sends what the game did to the room, and keeps the bankroll. */
  const commit = useCallback(() => {
    const gg = game.current!
    const events = gg.drain()
    if (!events.length) return
    setIdle(false)
    room.current?.play(events)
    save(gg, sound)
    refresh()
  }, [sound])

  const onReady = (r: Room) => {
    room.current = r
    r.show(g!.snap())
    setSnap(g!.snap())
  }
  const onStep = (e: TableEvent) => {
    setSnap(e.snap)
    if (e.kind === 'collect') setNet(e.snap.bankroll - roundStart.current)
    if (e.kind === 'clear' || e.kind === 'bet' || e.kind === 'unbet') setNet(null)
  }
  const onIdle = () => {
    setIdle(true)
    refresh()
  }

  const act = (fn: (gg: Game) => boolean | void) => {
    const gg = game.current
    if (!gg || !idle) return
    fn(gg)
    commit()
  }
  const deal = () =>
    act((gg) => {
      if (gg.phase === 'done' || (gg.phase === 'bet' && !gg.bet)) gg.rebet(1)
      roundStart.current = gg.bankroll + gg.bet
      gg.deal()
    })

  // Keys: H hit, S stand, D double, P split, Space or Enter deal; 1–6 the chips.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement)?.closest?.('input, textarea')) return
      const gg = game.current
      if (!gg) return
      const k = e.key.toLowerCase()
      if (gg.phase === 'play') {
        if (k === 'h') act((x) => x.hit())
        else if (k === 's') act((x) => x.stand())
        else if (k === 'd') act((x) => x.double())
        else if (k === 'p') act((x) => x.split())
      } else if (gg.phase === 'insurance') {
        if (k === 'y') act((x) => x.insure(true))
        else if (k === 'n') act((x) => x.insure(false))
      } else if ((k === ' ' || k === 'enter') && !(e.target as HTMLElement)?.closest?.('button, a')) {
        e.preventDefault()
        deal()
      } else if (/^[1-6]$/.test(k)) act((x) => x.addChip(CHIPS[Number(k) - 1]))
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const toggleSound = () => {
    const on = !sound
    setSoundOn(on)
    setSound(on)
    if (g) save(g, on)
  }

  const phase = g?.phase ?? 'bet'
  const betting = phase === 'bet' || phase === 'done'
  const broke = !!g && betting && g.bankroll + g.bet < CHIPS[0]
  const shownBank = snap?.bankroll ?? g?.bankroll ?? 0
  const onTable = snap ? snap.hands.reduce((s, h) => s + h.stake + h.win, 0) + snap.insurance + snap.insuranceWin : 0
  const canDeal = !!g && idle && ((phase === 'bet' && g.bet > 0) || (betting && g.canRebet(1)) || (phase === 'bet' && !g.bet && g.lastBet > 0 && g.bankroll >= g.lastBet))

  return (
    <div className="relative h-dvh overflow-hidden bg-black text-white">
      <div className="absolute inset-0">
        <RoomCanvas onReady={onReady} onStep={onStep} onIdle={onIdle} sound insets={INSETS} label="21点牌桌的监控画面" />
      </div>
      <Osd />

      <header className="absolute inset-x-0 top-0 flex items-center gap-3 px-[max(3vw,12px)] pt-[max(12px,env(safe-area-inset-top))]">
        <BackButton href="/cards/" label="返回" />
        <h1 className="text-[18px] font-semibold tracking-[-0.01em]">21点</h1>
        <div className="flex-1" />
        <GlassCard className="flex h-10 items-center gap-2 rounded-full px-4">
          <ChipArt chip={100} size={20} />
          <span className="text-[15px] font-semibold tabular-nums">{money(shownBank)}</span>
        </GlassCard>
        <GlassButton size="md" material="clear" className="!px-0 w-10" onClick={toggleSound} aria-label={sound ? '关闭声音' : '打开声音'} aria-pressed={sound}>
          <SpeakerIcon on={sound} />
        </GlassButton>
      </header>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%] bg-gradient-to-t from-black/75 via-black/30 to-transparent" />

      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-3 pb-[max(14px,env(safe-area-inset-bottom))]">
        {/* The totals, and how the round came out. */}
        <div className="flex min-h-9 flex-wrap items-center justify-center gap-1.5" aria-live="polite">
          {snap && <Total label="庄家" cards={snap.dealer} />}
          {snap?.hands.map((h, j) => (
            <Total key={j} label={snap.hands.length > 1 ? `第${j + 1}手` : '你'} cards={h.cards} outcome={h.outcome} active={snap.hands.length > 1 && snap.active === j} />
          ))}
          {net !== null && (
            <span className={`rise rounded-full bg-black/40 px-3 py-1 text-[15px] font-semibold tabular-nums ${net > 0 ? 'text-emerald-300' : net < 0 ? 'text-rose-300' : 'text-slate-200'}`}>
              {net > 0 ? `+${money(net)}` : net < 0 ? `−${money(-net)}` : '±0'}
            </span>
          )}
          {betting && !!onTable && !net && <span className="rounded-full bg-black/40 px-3 py-1 text-[14px] tabular-nums text-white/80">下注 {money(onTable)}</span>}
        </div>

        {phase === 'play' && (
          <div className="flex flex-wrap justify-center gap-2.5">
            <Action tinted onClick={() => act((x) => x.hit())} disabled={!idle || !g?.canHit()} hint="H">要牌</Action>
            <Action onClick={() => act((x) => x.stand())} disabled={!idle} hint="S">停牌</Action>
            <Action onClick={() => act((x) => x.double())} disabled={!idle || !g?.canDouble()} hint="D">加倍</Action>
            <Action onClick={() => act((x) => x.split())} disabled={!idle || !g?.canSplit()} hint="P">分牌</Action>
          </div>
        )}

        {phase === 'insurance' && (
          <div className="flex flex-col items-center gap-2.5">
            <span className="text-[14px] text-white/80">庄家明牌是 A，要买保险吗？（{money(g?.insuranceCost ?? 0)}，赔 2 比 1）</span>
            <div className="flex gap-2.5">
              <Action tinted onClick={() => act((x) => x.insure(true))} disabled={!idle} hint="Y">买保险</Action>
              <Action onClick={() => act((x) => x.insure(false))} disabled={!idle} hint="N">不买</Action>
            </div>
          </div>
        )}

        {betting && !broke && (
          <>
            <div className="flex items-center gap-1.5 sm:gap-2.5" role="group" aria-label="筹码">
              {CHIPS.map((c, i) => {
                const can = !!g && idle && g.canBet(c)
                return (
                  <button
                    key={c}
                    type="button"
                    aria-label={`下注 ${c}`}
                    aria-keyshortcuts={String(i + 1)}
                    disabled={!can}
                    onClick={() => act((x) => x.addChip(c as Chip))}
                    className="rounded-full shadow-[0_3px_6px_rgba(0,0,0,0.5)] transition-[translate,opacity] duration-200 ease-out outline-none hover:-translate-y-1 focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:translate-y-0 disabled:opacity-30"
                  >
                    <ChipArt chip={c as Chip} size={46} className="max-sm:!size-[44px]" />
                  </button>
                )
              })}
            </div>
            <div className="flex flex-wrap justify-center gap-2.5">
              {phase === 'bet' && !!g?.bet ? (
                <Action onClick={() => act((x) => x.clearBet())} disabled={!idle}>清除</Action>
              ) : (
                <Action onClick={() => act((x) => x.rebet(2))} disabled={!idle || !g?.canRebet(2)}>加倍重复</Action>
              )}
              <Action tinted onClick={deal} disabled={!canDeal} hint="Enter">
                {phase === 'bet' && g?.bet ? '发牌' : g?.lastBet ? `重复下注 ${money(g.lastBet)}` : '发牌'}
              </Action>
            </div>
          </>
        )}

        {broke && (
          <div className="flex flex-col items-center gap-2.5">
            <span className="text-[14px] text-white/80">筹码输光了。</span>
            <Action
              tinted
              onClick={() =>
                act((x) => {
                  x.bankroll += START
                  room.current?.show(x.snap())
                  setSnap(x.snap())
                  save(x, sound)
                })
              }
            >
              再领 {money(START)} 筹码
            </Action>
          </div>
        )}
      </div>
    </div>
  )
}
