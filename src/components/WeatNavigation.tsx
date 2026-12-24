import { useEffect, useRef } from 'react'
import { ArrowTurnDownIcon, ArrowUp02Icon, ArrowUpLeft01Icon, ArrowUpRight01Icon, CornerUpLeftIcon, CornerUpRightIcon, Loading03Icon, Location01Icon, WalkingIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'

import { t } from '@/i18n'
import type { Leading } from '@/weat/navigation'
import type { Play } from '@/weat/play'
import type { Turn } from '@/weat/roads'
import { CONTROL, FIGURE, GROUND, NAME, NOTE, VALUE, WHOLE } from '@/weat/style'

// How a driver in Weat is led to the place they have marked (weat/navigation.ts): what to do next, in how far and into
// which street; or that the way is being worked out, or ends there.

const ICONS: Record<Turn, typeof ArrowUp02Icon> = {
  left: CornerUpLeftIcon,
  right: CornerUpRightIcon,
  keepLeft: ArrowUpLeft01Icon,
  keepRight: ArrowUpRight01Icon,
  back: ArrowTurnDownIcon,
  straight: ArrowUp02Icon,
  arrive: Location01Icon,
  walk: WalkingIcon,
}
const turnName = (turn: Turn) => t(`weat.way.turn.${turn}`)
/** Told to so many metres, from so far off on. */
const STEPS = [
  { from: 100, each: 10 },
  { from: 0, each: 5 },
] as const

/** As a sign tells it: to ten metres, and to five when near. */
export function farText(m: number) {
  const { each } = STEPS.find((s) => m >= s.from) ?? STEPS[STEPS.length - 1]
  return t('weat.unit.metres', { n: Math.round(m / each) * each })
}

export function Navigator({ play, leads, className }: { play: Play; leads: Leading | null; className?: string }) {
  const far = useRef<HTMLSpanElement>(null)
  const isGoing = leads?.is === 'going'
  // (With every picture: written to the words themselves.)
  useEffect(() => {
    if (!isGoing) return
    let raf = 0
    const turn = () => {
      raf = requestAnimationFrame(turn)
      const text = farText(play.leftToTurn)
      if (far.current && far.current.textContent !== text) far.current.textContent = text
    }
    turn()
    return () => cancelAnimationFrame(raf)
  }, [play, isGoing])
  if (!leads) return null
  const plate = cn(CONTROL, GROUND, 'pointer-events-none flex w-fit items-center gap-3 py-2 pr-4 pl-3', className)
  if (!isGoing) {
    const isPlanning = leads.is === 'planning'
    return (
      <div role="status" className={cn(plate, NAME)}>
        <HugeiconsIcon icon={isPlanning ? Loading03Icon : leads.is === 'walk' ? WalkingIcon : Location01Icon} className={cn('size-7 shrink-0 text-highlight', isPlanning && 'animate-spin')} />
        {t(`weat.way.${isPlanning ? 'planning' : leads.is === 'none' ? 'none' : leads.is === 'walk' ? 'walk' : 'there'}`)}
      </div>
    )
  }
  const { turn, name, then } = leads
  return (
    <div role="status" aria-label={t('weat.way.title')} className={plate}>
      <Sign turn={turn} className="size-9 text-highlight" />
      <div className="flex min-w-0 flex-col">
        <span ref={far} className={FIGURE} />
        <span className={cn(NAME, WHOLE, 'leading-5')}>{name ?? turnName(turn)}</span>
        {then && (
          <span className={cn(NOTE, 'mt-1 flex items-center gap-1')}>
            {t('weat.way.then')}
            <Sign turn={then} className={cn(VALUE, 'size-4')} />
          </span>
        )}
      </div>
    </div>
  )
}

/** (Back is to the left, across the other side of the street.) */
function Sign({ turn, className }: { turn: Turn; className?: string }) {
  return <HugeiconsIcon icon={ICONS[turn]} aria-label={turnName(turn)} className={cn('shrink-0', turn === 'back' && '-scale-x-100', className)} />
}
