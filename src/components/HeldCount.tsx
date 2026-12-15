import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon } from '@hugeicons/core-free-icons'

import { CARD_H, CARD_W } from '@/cards/art'

// What one of the others holds, as a picture and a number (the card games'): their cards left, three cards fanned
// as in a hand; their traps (gan deng yan's), a warning. Plain shapes, flat, with no edge round them: so small, a
// card's own printed border, or any ring, reads as a rim round the picture.

/** Three cards fanned as in a hand (degrees, round a point below them), back to front, each a shade lighter so one stands off the next. */
const FAN = [
  { deg: -24, fill: 'bg-rose-900' },
  { deg: -6, fill: 'bg-rose-700' },
  { deg: 12, fill: 'bg-rose-500' },
]

/** The fan, `w` px a card (its box 62 by 46 at 26 px a card, the rest in proportion). */
export function CardFan({ w = 26 }: { w?: number }) {
  const k = w / 26
  const h = Math.round((w * CARD_H) / CARD_W)
  return (
    <div className="relative shrink-0" style={{ width: 62 * k, height: 46 * k }} aria-hidden>
      {FAN.map(({ deg, fill }) => (
        <div key={deg} className={`absolute rounded-[2px] ${fill}`} style={{ width: w, height: h, top: 1 * k, left: 23 * k, transform: `rotate(${deg}deg)`, transformOrigin: `${13 * k}px ${60 * k}px` }} />
      ))}
    </div>
  )
}

/** A trap: a warning, `w` px a card (as wide as a card and a half, to stand beside a fan of them). */
export function TrapMark({ w = 26 }: { w?: number }) {
  const size = Math.round(w * 1.5)
  return <HugeiconsIcon icon={Alert02Icon} size={size} strokeWidth={2} className="shrink-0 text-fuchsia-400" aria-hidden />
}
