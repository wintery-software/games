import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon } from '@hugeicons/core-free-icons'

import { CardArt } from '@/components/CardArt'
import { CARD_H, CARD_W } from '@/cards/art'

// What one of the others holds, as a picture and a number (the card games'): their cards left, three backs fanned
// as in a hand; their traps (gan deng yan's), a back laid face down with a warning on it.

/** The back's white border (mm, as paintBack draws it), left off here: so small, it reads as a rim round each card. */
const BORDER = 4.2

/** A back in a card's box `w` px wide, its red field only (the border's room left empty). */
function Back({ w }: { w: number }) {
  const cut = (w * BORDER) / CARD_W
  const h = Math.round((w * CARD_H) / CARD_W)
  return (
    <div className="relative" style={{ width: w, height: h }}>
      <div className="absolute overflow-hidden rounded-[3px] ring-1 ring-black/40" style={{ inset: cut }}>
        <div className="absolute flex" style={{ left: -cut, top: -cut }}>
          <CardArt card={null} width={w} />
        </div>
      </div>
    </div>
  )
}

/** Three backs fanned as in a hand (degrees, round a point below them). */
const FAN = [-24, -6, 12]

/** The fan of backs, `w` px a card (its box 62 by 46 at 26 px a card, the rest in proportion). */
export function CardFan({ w = 26 }: { w?: number }) {
  const k = w / 26
  return (
    <div className="relative shrink-0" style={{ width: 62 * k, height: 46 * k }} aria-hidden>
      {FAN.map((deg) => (
        <div key={deg} className="absolute flex" style={{ top: 1 * k, left: 23 * k, transform: `rotate(${deg}deg)`, transformOrigin: `${13 * k}px ${60 * k}px` }}>
          <Back w={w} />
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
        <Back w={w} />
      </div>
      <HugeiconsIcon icon={Alert02Icon} size={Math.round(w * 0.7)} strokeWidth={2.4} className="relative fill-fuchsia-400 text-slate-950" />
    </div>
  )
}
