import { createContext, useContext, useEffect, useRef } from 'react'

import { ArrowUp01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassCard, Tip } from '@/components/kit'
import { CLEAR_OPTICS, CLEAR_TINT } from '@/components/Pill'
import { wholeText } from '@/shared/formats'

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

/**
 * A card table's turn clock: round glass, lit on the player's own turn (`mine`). In the middle of the table (`at`),
 * between the plays, its arrow at whoever's turn it is (`deg`, from straight up; it turns the short way round to the
 * next); or, with neither, by the one whose turn it is, where its parent has it. `size`: 48 px across, or 40.
 * `left`: its seconds, or null while no number shows; `until`: when they are up (ms), told in its tip. `redraw`: what changes as a move lands under it (the table as
 * last shown): its glass pictures the table under it again.
 */
export function TurnClock({ at, deg, left, until, mine, redraw, size = 48 }: { at?: { x: number; y: number }; deg?: number; size?: 40 | 48; left: number | null; until: number | null; mine: boolean; redraw: unknown }) {
  /** The arrow, in degrees from straight up, counted on round. */
  const arrow = useRef(0)
  if (deg !== undefined) arrow.current += ((((deg - arrow.current) % 360) + 540) % 360) - 180
  const glass = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let n = 0
    const id = window.setInterval(() => {
      glass.current?.querySelector('[data-glass-host]:not([data-glass-3d])')?.dispatchEvent(new Event('glass-measure'))
      if (++n >= 12) clearInterval(id)
    }, 120)
    return () => clearInterval(id)
  }, [redraw])
  return (
    <div className={`pointer-events-none ${at ? 'absolute -translate-x-1/2 -translate-y-1/2' : 'relative'}`} style={at && { left: at.x, top: at.y }} aria-live="off">
      {/* A round of the kit's glass card, 48 px as a large control is, clear over the table: nothing to press. On the
          player's turn, tinted glass in the accent, its arrow in the same colour. (Not the kit's badge: its text flows,
          and a number that flows and ticks cannot be read.) */}
      <ClockFace value={{ left }}>
        <Tip content={left !== null && until !== null && <span className="whitespace-nowrap tabular-nums">{wholeText(until)}</span>}>
          <div ref={glass} role="timer" aria-label={left !== null ? `剩余 ${left} 秒` : '倒计时'} className="pointer-events-auto">
            {/* (One material all along, its tint the accent's on the player's turn: a change of material draws the
                glass anew, a frame of it flat as it starts, a jolt as the turn comes and goes.) */}
            <GlassCard tint={mine ? 0.9 : CLEAR_TINT} optics={CLEAR_OPTICS} className={`flex ${size === 48 ? 'size-12 text-[19px]' : 'size-10 text-[17px]'} items-center justify-center rounded-full font-num font-bold ${mine ? '[--glass-tint:#b8e6fe] dark:[--glass-tint:#74d4ff]' : ''}`}>
              <span className={mine ? 'text-sky-950' : ''}>
                <ClockDigits />
              </span>
            </GlassCard>
          </div>
        </Tip>
      </ClockFace>
      {deg !== undefined && (
        <div className="absolute inset-0 transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `rotate(${arrow.current}deg)` }}>
          <HugeiconsIcon icon={ArrowUp01Icon} size={18} strokeWidth={3} className={`absolute -top-[17px] left-1/2 -translate-x-1/2 ${mine ? 'text-sky-200 dark:text-sky-300' : 'text-white'}`} />
        </div>
      )}
    </div>
  )
}
