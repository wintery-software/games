import { type ReactNode, useEffect, useState } from 'react'

import { cn } from 'cn'
import { GlassButton } from '@/components/kit'
import { clockText } from '@/components/WeatDetails'
import { WeatTip } from '@/components/WeatTip'
import { richOf, t } from '@/i18n'
import { discPath, ringPath, SQUARE_PX } from '@/shared/squares'
import { hoursOf, type Operation } from '@/weat/medical'
import { FIGURE, NAME, WORDS } from '@/weat/style'

// What one under the knife sees until it is over, here or come back (weat/medical.ts): the clock on the operating room's
// wall, on which the hours of the surgery go by while they wait their minutes, and their heart on the monitor, as far as
// it has come.

/** How long it takes to come, and to go (ms); and how often it is drawn anew. */
const COME_MS = 900
const GO_MS = 1600
const DRAW_EVERY_MS = 200

const ROW_H = 36
const BASE = 24
/** One beat of the heart, a height for each square across: a rise, the spike, a longer rise, and rest. */
const BEAT = [0, 0, 0, 0, 1, 2, 3, 3, 2, 1, 0, 0, 0, -2, -4, 4, 13, 21, 14, 3, -7, -3, 0, 0, 0, 0, 1, 2, 3, 4, 5, 5, 5, 4, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
/** (Each square reaches to the height of the one before.) */
const BEAT_PATH = BEAT.map((h, x) => {
  const was = BEAT[(x || BEAT.length) - 1]
  const [top, low] = [Math.max(h, was), Math.min(h, was)]
  return `M${x} ${BASE - top}h1v${top - low + 2}h-1z`
}).join('')

/** That trace all along a strip, so many beats as it is wide. */
const Trace = ({ id, className, children }: { id: string; className?: string; children: ReactNode }) => (
  <svg className={cn('absolute inset-0 size-full', className)} aria-hidden="true">
    <defs>
      <pattern id={id} width={BEAT.length * SQUARE_PX} height={ROW_H * SQUARE_PX} patternUnits="userSpaceOnUse">
        <g transform={`scale(${SQUARE_PX})`}>{children}</g>
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill={`url(#${id})`} />
  </svg>
)

const CLOCK_N = 72
const MIDDLE = CLOCK_N / 2
/** The squares of a line from so far to so far off the clock's middle, `turn` of the whole way round, `thick` squares wide. */
function handPath(turn: number, from: number, to: number, thick: number) {
  const [x, y] = [Math.sin(turn * 2 * Math.PI), -Math.cos(turn * 2 * Math.PI)]
  const squares = new Set<string>()
  for (let r = from; r <= to; r += 0.5) squares.add(`M${Math.round(MIDDLE + x * r - thick / 2)} ${Math.round(MIDDLE + y * r - thick / 2)}h${thick}v${thick}h${-thick}z`)
  return [...squares].join('')
}
const MARKS = Array.from({ length: 12 }, (_, i) => i % 3 ? handPath(i / 12, 29.5, 29.5, 2) : handPath(i / 12, 26, 30, 2)).join('')
const FACE = { disc: discPath(CLOCK_N), ring: ringPath(CLOCK_N, 3), pin: discPath(CLOCK_N, MIDDLE - 3) }
/** The clock on the wall, `h` hours after it stood at twelve. */
const Clock = ({ h }: { h: number }) => (
  <svg viewBox={`0 0 ${CLOCK_N} ${CLOCK_N}`} style={{ width: CLOCK_N * SQUARE_PX }} className="shrink-0" aria-hidden="true">
    <path d={FACE.disc} className="fill-popover" />
    <path d={FACE.ring} className="fill-pixel-edge" />
    <path d={MARKS} className="fill-muted-foreground" />
    <path d={handPath(h / 12, 0, 15, 4)} className="fill-foreground" />
    <path d={handPath(h % 1, 0, 24, 2)} className="fill-foreground" />
    <path d={FACE.pin} className="fill-good" />
  </svg>
)

/** `now`: the time on the earth. There until the surgery is over, and then it goes, and the bed they lie in is seen. */
export function Surgery({ of, now, onQuit }: { of: Operation | null; now: () => number; onQuit: () => void }) {
  const [shown, setShown] = useState(of)
  if (of && of !== shown) setShown(of)
  const [, setDrawn] = useState(0)
  useEffect(() => {
    if (!shown) return
    const timer = of ? setInterval(() => setDrawn((n) => n + 1), DRAW_EVERY_MS) : setTimeout(() => setShown(null), GO_MS)
    return () => clearTimeout(timer)
  }, [!of, !shown])
  if (!shown) return null
  const { what, from, until } = shown
  // (The page's clock may be a little off the server's.)
  const leftMs = of ? Math.min(until - from, Math.max(0, until - now())) : 0
  const share = 1 - leftMs / (until - from)
  const hours = hoursOf(what)
  const name = t(`weat.surgery.${what}`)
  return (
    <section
      aria-label={name}
      className={cn('dark fixed inset-0 z-40 flex flex-col items-center justify-center gap-8 bg-shade text-foreground transition-opacity ease-in-out starting:opacity-0 landscape-phone:gap-3', !of && 'pointer-events-none opacity-0')}
      style={{ transitionDuration: `${of ? COME_MS : GO_MS}ms` }}
    >
      <div className="flex flex-col items-center gap-6 px-6 text-center landscape-phone:flex-row landscape-phone:gap-8 landscape-phone:text-left">
        <Clock h={share * hours} />
        <div className="flex flex-col gap-1">
          <h2 className={FIGURE}>{name}</h2>
          <p className={cn(NAME, WORDS)}>{t('weat.unit.hours', { n: hours })}</p>
        </div>
      </div>
      <div role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(share * 100)} className="relative w-full overflow-hidden" style={{ height: ROW_H * SQUARE_PX }}>
        <Trace id="surgery-ahead" className="text-muted-foreground/40">
          <path d={`M0 ${BASE}h2v2h-2zM8 ${BASE}h2v2h-2zM16 ${BASE}h2v2h-2zM24 ${BASE}h2v2h-2zM32 ${BASE}h2v2h-2zM40 ${BASE}h2v2h-2zM48 ${BASE}h2v2h-2z`} fill="currentColor" />
        </Trace>
        <div className="absolute inset-y-0 left-0 overflow-hidden border-r-6 border-good bg-shade transition-[width] duration-200 ease-linear" style={{ width: `${share * 100}%` }}>
          <Trace id="surgery-done" className="text-good">
            <path d={BEAT_PATH} fill="currentColor" />
          </Trace>
        </div>
      </div>
      <p className={cn(NAME, WORDS)}>{richOf(['weat.unit.left', { time: clockText(Math.ceil(leftMs / 1000)) }], (time) => <span className="tabular-nums text-foreground">{time}</span>)}</p>
      <WeatTip className="px-6" />
      <GlassButton size="md" onClick={onQuit}>
        {t('shared.do.quit')}
      </GlassButton>
    </section>
  )
}
