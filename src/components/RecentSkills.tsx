import { useLayoutEffect, useRef, useState, type PointerEvent, type Ref } from 'react'

import { still, useSettle } from '@/components/useSettle'
import { paintTile, photosLoaded } from '@/cards/gandengyan/art'
import { RECENT, type Recent } from '@/cards/gandengyan/game'
import { SKILLS } from '@/cards/gandengyan/skills'
import { framesOf, restOf, settling, type State } from '@/shared/motion'

// The skill cards gan deng yan's table played last, in a column, the newest at its top (held sideways, in a row, the
// newest at its left): each its picture, in a rounded
// square. One comes out of the card as it was shown large, from where that is and as fast as it goes, into the first
// place; the others move on one, and the oldest goes.

/** Between one and the next (px). */
const GAP = 6
/** How long one takes to its place, and the others to make room (ms). */
const FLY_MS = 720
const MOVE_MS = 520
/** As it comes out of a card still there, it is there to be seen after this long (ms). */
const COME_MS = 140
/** It is drawn this large (px): it comes from the size it has on the card shown. */
const DRAWN = 256

export type TileHold = { onHold: (r: Recent, e: PointerEvent) => void; onMove: (e: PointerEvent) => void; onLet: () => void }

/** A picture's side (px), and whether they are in a row. */
type Laid = { size: number; isRow: boolean }
type TileProps = { of: Recent; /** Its place from the first (RECENT: gone). */ at: number; from: State | null; onGone: () => void; nameOf: (seat: number) => string } & Laid & TileHold

function Tile({ of, at, size, isRow, from, onGone, nameOf, onHold, onMove, onLet }: TileProps) {
  const place = useRef<HTMLDivElement>(null)
  const art = useRef<HTMLCanvasElement>(null)
  useSettle(place, at, MOVE_MS, (v) => ({ transform: `translate${isRow ? 'X' : 'Y'}(${v * (size + GAP)}px)`, opacity: Math.min(1, Math.max(0, RECENT - v)) }), { onRest: at >= RECENT ? onGone : undefined })
  useLayoutEffect(() => {
    const c = art.current!
    c.width = c.height = DRAWN
    paintTile(c.getContext('2d')!, of.skill, DRAWN)
    // (Again once its picture has come.)
    void photosLoaded().then(() => c.isConnected && paintTile(c.getContext('2d')!, of.skill, DRAWN))
    if (still()) return
    const b = place.current!.parentElement!.getBoundingClientRect()
    const rest = { x: b.x + size / 2, y: b.y + size / 2, w: size, h: size }
    const start = from ?? { at: [rest.x, rest.y, size * 0.6], v: [0, 0, 0] }
    const ms = restOf(FLY_MS)
    const a = c.animate(framesOf(settling(start, [rest.x, rest.y, size], FLY_MS), rest, ms, (t) => ({ opacity: Math.min(1, t / COME_MS) })), { duration: ms })
    return () => a.cancel()
    // (It comes once.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const { name } = SKILLS[of.skill]
  return (
    <div
      ref={place}
      role="img"
      aria-label={`${name}，来自 ${nameOf(of.seat)}`}
      className="pointer-events-auto absolute top-0 left-0"
      style={{ width: size, height: size, zIndex: RECENT - at }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        onHold(of, e)
      }}
      onPointerMove={onMove}
      onPointerUp={onLet}
      onPointerCancel={onLet}
    >
      <canvas ref={art} className="size-full" aria-hidden />
    </div>
  )
}

/**
 * `recent`: the last played, the newest first. `from`: where the card just shown was, and how fast it went, as it left
 * (its picture's middle and size), by its number.
 */
export function RecentSkills({ ref, recent, from, className, ...rest }: { ref?: Ref<HTMLDivElement>; recent: Recent[]; from: (r: Recent) => State | null; className?: string; nameOf: (seat: number) => string } & Laid & TileHold) {
  const long = RECENT * (rest.size + GAP) - GAP
  const [kept, setKept] = useState<Recent[]>(recent)
  // (Those that were there and are no more go out at its foot.)
  const all = [...recent, ...kept.filter((k) => !recent.some((r) => r.n === k.n && r.id === k.id))]
  if (all.length !== kept.length || all.some((r, i) => r.n !== kept[i].n || r.id !== kept[i].id)) setKept(all)
  return (
    <div ref={ref} className={`pointer-events-none ${className ?? ''}`} style={{ width: rest.isRow ? long : rest.size, height: rest.isRow ? rest.size : long }}>
      {all.map((r) => {
        const i = recent.indexOf(r)
        return <Tile key={`${r.n}-${r.id}`} of={r} at={i < 0 ? RECENT : i} from={from(r)} onGone={() => setKept((k) => k.filter((x) => x !== r))} {...rest} />
      })}
    </div>
  )
}
