import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon } from '@hugeicons/core-free-icons'

import { CardArt } from '@/components/CardArt'

// What one of the others holds, as a picture and a number (the card games'): their cards left, three backs fanned
// as in a hand, the same in every game; their traps (gan deng yan's), a warning.

/** Three backs fanned as in a hand (degrees, round a point below them). */
const FAN = [-24, -6, 12]

/**
 * The fan of backs, `w` px a card: its box 62 by 46 at 26 px a card, the rest in proportion, the corners too (as round
 * on a small card as on a large one, they make it a disc).
 */
export function CardFan({ w = 26 }: { w?: number }) {
  const k = w / 26
  return (
    <div className="relative shrink-0" style={{ width: 62 * k, height: 46 * k }} aria-hidden>
      {FAN.map((deg) => (
        <div key={deg} className="absolute flex overflow-hidden" style={{ top: 1 * k, left: 23 * k, borderRadius: 4 * k, transform: `rotate(${deg}deg)`, transformOrigin: `${13 * k}px ${60 * k}px` }}>
          <CardArt card={null} width={w} />
        </div>
      ))}
    </div>
  )
}

/** A trap: a warning, `w` px a card (as wide as a card and a half, to stand beside a fan of them). */
export function TrapMark({ w = 26 }: { w?: number }) {
  const size = Math.round(w * 1.5)
  return <HugeiconsIcon icon={Alert02Icon} size={size} strokeWidth={2} className="shrink-0 text-fuchsia-400" aria-hidden />
}
