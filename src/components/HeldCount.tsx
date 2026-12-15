import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon } from '@hugeicons/core-free-icons'

import { CardArt } from '@/components/CardArt'

// What one of the others holds, as a picture and a number (the card games'): their cards left, three backs fanned
// as in a hand; their traps (gan deng yan's), a back laid face down with a warning on it.

/** Three backs fanned as in a hand (degrees, round a point below them). */
const FAN = [-24, -6, 12]

/** The fan of backs, `w` px a card (its box 62 by 46 at 26 px a card, the rest in proportion). */
export function CardFan({ w = 26 }: { w?: number }) {
  const k = w / 26
  return (
    <div className="relative shrink-0" style={{ width: 62 * k, height: 46 * k }} aria-hidden>
      {FAN.map((deg) => (
        <div key={deg} className="absolute flex" style={{ top: 1 * k, left: 23 * k, transform: `rotate(${deg}deg)`, transformOrigin: `${13 * k}px ${60 * k}px` }}>
          <CardArt card={null} width={w} className="rounded-[4px]" />
        </div>
      ))}
    </div>
  )
}

/** A trap: a back laid face down, turned a little, with a warning on it, `w` px wide. */
export function TrapMark({ w = 26 }: { w?: number }) {
  const h = Math.round((w * 88) / 63)
  return (
    <div className="relative flex shrink-0 items-center justify-center" style={{ width: h, height: h }} aria-hidden>
      <div className="absolute flex" style={{ transform: 'rotate(-12deg)' }}>
        <CardArt card={null} width={w} className="rounded-[4px]" />
      </div>
      <HugeiconsIcon icon={Alert02Icon} size={Math.round(w * 0.7)} strokeWidth={2.4} className="relative fill-fuchsia-400 text-slate-950" />
    </div>
  )
}
