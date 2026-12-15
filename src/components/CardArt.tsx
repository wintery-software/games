import { useEffect, useRef, useState } from 'react'

import { CARD_H, CARD_W, courtReady, courtsLoaded, paintBack, paintChipFace, paintFace } from '@/cards/art'
import type { Chip } from '@/cards/blackjack/game'
import type { Card } from '@/cards/deck'

/** A canvas drawn once by `paint` at the screen's sharpness. */
function Painted({ w, h, paint, className = '', label }: { w: number; h: number; paint: (g: CanvasRenderingContext2D, pw: number, ph: number) => void; className?: string; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!
    const k = Math.min(3, devicePixelRatio || 1)
    c.width = Math.round(w * k)
    c.height = Math.round(h * k)
    paint(c.getContext('2d')!, c.width, c.height)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h])
  return <canvas ref={ref} width={w} height={h} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={className} style={{ width: w, height: h }} />
}

/** A playing card, flat: its face, or its back. */
export function CardArt({ card, width = 63, className = '' }: { card: Card | null; width?: number; className?: string }) {
  const h = Math.round((width * CARD_H) / CARD_W)
  // A court card is drawn again once its picture has loaded.
  const [ready, setReady] = useState(() => !card || courtReady(card))
  useEffect(() => {
    if (!ready) void courtsLoaded().then(() => setReady(true))
  }, [ready])
  return <Painted key={ready ? 1 : 0} w={width} h={h} className={className} paint={(g, w, ph) => (card ? paintFace(g, card, w, ph) : paintBack(g, w, ph))} />
}

/** A casino chip, seen from above. */
export function ChipArt({ chip, size = 40, className = '' }: { chip: Chip; size?: number; className?: string }) {
  return <Painted w={size} h={size} className={`rounded-full ${className}`} paint={(g, w) => paintChipFace(g, chip, w)} />
}
