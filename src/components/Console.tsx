import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'

import { GlassButton, GlassCard } from '@/components/liquid-glass'
import { CardArt, ChipArt } from '@/components/CardArt'
import RoomCanvas from '@/components/RoomCanvas'
import TableCanvas from '@/components/TableCanvas'
import { BallIcon, Brand, Clock } from '@/components/ui'
import { useNav } from '@/components/useNav'

type Activity = { href: string; mode: string; vs: string; icon: ReactNode }
type Game = { id: string; name: string; href: string; icon: ReactNode; activities: Activity[]; tile: string }

const PAD = 'px-[max(4vw,20px)]'
const FELT = 'bg-[radial-gradient(120%_100%_at_50%_25%,#1b7347,#0a3a22)]'
const CASINO = 'bg-[radial-gradient(120%_100%_at_50%_25%,#16684a,#082b1f)]'

const GAMES: Game[] = [
  {
    id: 'billiards',
    name: '台球',
    href: '/billiards/',
    icon: <BallIcon n={8} number size={52} />,
    activities: [
      { href: '/billiards/eight-ball/?vs=ai', mode: '中式八球', vs: '人机对战', icon: <BallIcon n={8} number size={34} /> },
      {
        href: '/billiards/eight-ball/?vs=duo',
        mode: '中式八球',
        vs: '双人对战',
        icon: (
          <span className="flex -space-x-2">
            <BallIcon n={1} number size={30} />
            <BallIcon n={9} number size={30} />
          </span>
        ),
      },
    ],
    tile: FELT,
  },
  {
    id: 'cards',
    name: '棋牌',
    href: '/cards/',
    icon: (
      <span className="flex">
        <CardArt card={{ rank: 1, suit: 's', id: 0 }} width={34} className="-rotate-[10deg] rounded-[3px] shadow-[0_2px_3px_rgba(0,0,0,0.4)]" />
        <CardArt card={{ rank: 13, suit: 'h', id: 1 }} width={34} className="mt-1 -ml-4 rotate-[8deg] rounded-[3px] shadow-[0_2px_3px_rgba(0,0,0,0.4)]" />
      </span>
    ),
    activities: [{ href: '/cards/blackjack/', mode: '21点', vs: '单人', icon: <ChipArt chip={100} size={38} className="shadow-[0_2px_3px_rgba(0,0,0,0.45)]" /> }],
    tile: CASINO,
  },
]

const d = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const q = matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(q.matches)
    const on = () => setReduced(q.matches)
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])
  return reduced
}

function Hint({ k, children }: { k: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <kbd className="grid h-6 min-w-6 place-items-center rounded-full bg-slate-900 px-1.5 font-sans text-[11px] font-semibold text-white dark:bg-slate-100 dark:text-slate-900">{k}</kbd>
      {children}
    </span>
  )
}

export default function Console() {
  const [selected, setSelected] = useState(0)
  const [ready, setReady] = useState(false)
  const reduced = useReducedMotion()
  const game = GAMES[selected]
  useNav()

  useEffect(() => {
    setReady(true)
    document.querySelector<HTMLElement>('[data-nav]')?.focus({ preventScroll: true })
  }, [])

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden lg:h-dvh lg:min-h-[640px]">
      {/* The selected game's own scene fills the screen behind everything. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        {game.id === 'cards' ? (
          // The card room's surveillance camera, live: a monitor's picture rather than a table in space.
          <div
            key={game.id}
            className="hero-in absolute top-[3%] right-[-30%] aspect-[16/10] w-[140%] [mask-composite:intersect] [mask-image:linear-gradient(to_bottom,transparent,#000_12%,#000_62%,transparent),linear-gradient(to_right,transparent,#000_28%)] sm:right-[-12%] sm:w-[100%] lg:top-[6%] lg:right-0 lg:w-[70%]"
          >
            {ready && <RoomCanvas demo still={reduced} sound={false} />}
          </div>
        ) : (
          <div key={game.id} className="hero-in absolute top-[4%] right-[-38%] w-[150%] [perspective:1600px] sm:right-[-20%] sm:w-[110%] lg:top-[10%] lg:right-[-12%] lg:w-[78%]">
            <div className="stage aspect-[2852/1582] [transform:rotateX(36deg)_rotateZ(-13deg)]">
              {ready && <TableCanvas mode="demo" sound={false} still={reduced} />}
            </div>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-slate-50 via-slate-50/60 via-30% to-transparent to-55% max-lg:hidden dark:from-[#070b14] dark:via-[#070b14]/75" />
        <div className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-slate-50 via-slate-50/85 via-45% to-transparent lg:h-[34%] dark:from-[#070b14] dark:via-[#070b14]/85" />
        <div className="absolute inset-x-0 top-0 h-[26%] bg-gradient-to-b from-slate-50 via-slate-50/70 to-transparent dark:from-[#070b14] dark:via-[#070b14]/70" />
      </div>

      <header className={`${PAD} flex items-center justify-between pt-[max(20px,env(safe-area-inset-top))]`}>
        <Brand />
        <Clock />
      </header>

      <nav aria-label="游戏" className={`${PAD} rise mt-[clamp(20px,4vh,40px)] flex items-center gap-4`} style={d(60)}>
        {GAMES.map((g, i) => {
          const on = i === selected
          return (
            <a
              key={g.id}
              href={g.href}
              data-nav
              aria-label={g.name}
              aria-current={on ? 'true' : undefined}
              onFocus={() => setSelected(i)}
              onMouseEnter={() => setSelected(i)}
              className="group relative shrink-0 rounded-[26px] p-1 outline-none"
            >
              <span aria-hidden className={`pointer-events-none absolute inset-0 rounded-[26px] ring-2 ring-sky-600/80 transition-opacity duration-300 dark:ring-sky-400/80 ${on ? 'opacity-100' : 'opacity-0'}`} />
              <GlassCard className={`rounded-[22px] p-[6px] transition-[width,height] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] ${on ? 'size-[104px]' : 'size-[80px]'}`}>
                <span className={`grid size-full place-items-center rounded-[17px] ${g.tile}`}>
                  <span className="transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] group-hover:rotate-[-12deg]">{g.icon}</span>
                </span>
              </GlassCard>
            </a>
          )
        })}
        <span key={game.id} className="tile-name text-[17px] font-semibold tracking-[-0.01em]">
          {game.name}
        </span>
      </nav>

      <main className={`${PAD} flex flex-1 flex-col justify-end pt-[30vh] pb-[clamp(24px,5vh,48px)] lg:pt-0`}>
        <h1 key={game.id} className="rise text-[clamp(72px,11vw,148px)] leading-[0.9] font-semibold tracking-[-0.05em]" style={d(140)}>
          {game.name}
        </h1>
        <div className="rise mt-[clamp(20px,3.5vh,32px)]" style={d(200)}>
          <GlassButton asChild size="xl" material="tinted" className="min-w-[160px] bg-sky-700 text-white dark:bg-sky-400 dark:text-sky-950">
            <a href={game.href} data-nav>
              开始
            </a>
          </GlassButton>
        </div>
        <ul className="rise mt-[clamp(24px,5vh,48px)] flex flex-wrap gap-4" style={d(260)}>
          {game.activities.map((a) => (
            <li key={a.href} className="max-sm:w-full">
              <a href={a.href} data-nav className="group block rounded-[26px] outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:focus-visible:ring-sky-400">
                <GlassCard className="flex w-full items-center gap-4 rounded-[26px] p-3 pr-6 transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] group-hover:-translate-y-1 sm:w-[260px]">
                  <span className={`grid size-14 shrink-0 place-items-center rounded-[16px] ${game.tile}`}>{a.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-[16px] font-semibold tracking-[-0.01em]">{a.mode}</span>
                    <span className="block text-[13px] opacity-60">{a.vs}</span>
                  </span>
                </GlassCard>
              </a>
            </li>
          ))}
        </ul>
      </main>

      <footer className={`${PAD} flex items-center justify-between gap-6 pb-[max(20px,env(safe-area-inset-bottom))] text-[13px] text-slate-500 dark:text-slate-400`}>
        <a href="https://wintery.io" className="underline-offset-[3px] hover:text-slate-900 hover:underline dark:hover:text-slate-100">
          wintery.io
        </a>
        <span className="flex items-center gap-5 [@media(pointer:coarse)]:hidden">
          <Hint k="←→">选择</Hint>
          <Hint k="A">开始</Hint>
        </span>
      </footer>
    </div>
  )
}
