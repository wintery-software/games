import { useEffect, useRef, useState } from 'react'
import { cn } from 'cn'

import type { Play } from '@/weat/play'
import { placeName, vehicleName } from '@/weat/say'
import { OVER_BRIEFLY } from '@/weat/style'
import { type Line, LINES, type Told, Whereabouts } from '@/weat/whereabouts'

// Where the player is, at the lower right, as they come there: the place, the car, the part of the city, the street.
// What is told and when is whereabouts.ts's; here it is drawn: names alone, what one went into in the colour of what stands out.

const LOOK_MS = 250
const LOOKS: Record<Line, string> = {
  vehicle: 'text-[20px] leading-7 text-highlight max-sm:text-[17px] landscape-phone:text-[16px] landscape-phone:leading-6',
  place: 'text-[20px] leading-7 text-highlight max-sm:text-[17px] landscape-phone:text-[16px] landscape-phone:leading-6',
  area: 'text-[16px] leading-6',
  street: 'text-[13px] leading-5',
}

/** `isSeen`: whether the world is in view. */
export function WeatWhereabouts({ play, isSeen, className }: { play: Play; isSeen: boolean; className?: string }) {
  const of = useRef<Whereabouts>(null)
  const [now, setNow] = useState<{ told: Told; isShown: boolean }>({ told: {}, isShown: false })
  useEffect(() => {
    if (!isSeen) return
    const whereabouts = (of.current ??= new Whereabouts())
    whereabouts.again()
    const look = () => {
      const at = play.whereabouts()
      if (!at) return
      const { x, z, place, isInside, look } = at
      const next = whereabouts.turn(performance.now(), { x, z, isInside, place: place && placeName(place), vehicle: look === null ? null : vehicleName(look) })
      setNow((was) => (was.told === next.told && was.isShown === next.isShown ? was : next))
    }
    look()
    const timer = setInterval(look, LOOK_MS)
    return () => (clearInterval(timer), setNow({ told: {}, isShown: false }))
  }, [play, isSeen])
  return (
    <div role="status" data-whereabouts="" inert={!now.isShown} className={cn('!pointer-events-none flex w-max max-w-[min(24rem,calc(100vw-11rem))] flex-col items-end text-right text-balance transition-opacity duration-200 ease-out inert:opacity-0 inert:duration-700', OVER_BRIEFLY, className)}>
      {LINES.map((line) => now.told[line] && <span key={line} className={LOOKS[line]}>{now.told[line]}</span>)}
    </div>
  )
}
