import { colourOf } from '@/components/colours'
import { colorOf } from '@/components/mapIcons'
import { SQUARE_PX } from '@/shared/squares'
import type { LandmarkKind } from '@/weat/landmarks'
import { arrowSquares, HOME, PIN, PLATE_T, SIGNS, SKULL, ZOMBIE } from '@/weat/mapSigns'
import { inkOf, LINE, paintSquares } from '@/weat/pixels'
import { ZONE_IDS, zoneOf } from '@/weat/zones'

// What Weat's maps draw alike, of the land and of a room: the player, the zombies, and a place's sign on its plate, in
// squares (weat/mapSigns.ts).

type At = readonly [x: number, y: number]

/** Pictures in squares on a map that is drawn sharper than they are, `ratio` pixels of its canvas to a px: `draw` in squares, from a corner of theirs on a whole pixel. */
function inSquares(g: CanvasRenderingContext2D, ratio: number, [left, top]: At, draw: () => void) {
  g.save()
  g.translate(Math.round(left * ratio) / ratio, Math.round(top * ratio) / ratio)
  g.scale(SQUARE_PX, SQUARE_PX)
  draw()
  g.restore()
}
/** A picture, its middle there; `isFoot`: its foot. */
export function drawPicture(g: CanvasRenderingContext2D, ratio: number, rows: readonly string[], [x, y]: At, isFoot = false) {
  const [w, h] = [rows[0].length * SQUARE_PX, rows.length * SQUARE_PX]
  inSquares(g, ratio, [x - w / 2, isFoot ? y - h : y - h / 2], () => paintSquares(g, rows))
}

/** A sign on its plate, in squares, from their corner. */
export function paintSign(g: CanvasRenderingContext2D, kind: LandmarkKind | 'exit', left = 0, top = 0) {
  const side = SIGNS[kind].length + 2 * PLATE_T
  // (Its corners cut by a square.)
  g.fillStyle = inkOf(LINE)!
  g.fillRect(left + 1, top, side - 2, side)
  g.fillRect(left, top + 1, side, side - 2)
  g.fillStyle = kind === 'exit' ? colourOf('map-exit') : (colorOf(kind) ?? inkOf('h')!)
  g.fillRect(left + 1, top + 1, side - 2, side - 2)
  paintSquares(g, SIGNS[kind], left + PLATE_T, top + PLATE_T)
}
/** A place's sign on its plate; the player's home, a picture of its own. */
export function drawSign(g: CanvasRenderingContext2D, ratio: number, kind: LandmarkKind, at: At) {
  if (kind === 'home') return drawPicture(g, ratio, HOME, at)
  const half = ((SIGNS[kind].length + 2 * PLATE_T) * SQUARE_PX) / 2
  inSquares(g, ratio, [at[0] - half, at[1] - half], () => paintSign(g, kind))
}

/** Where one zone (weat/zones.ts) ends and the next begins; `at`: where on the canvas a place is. */
export function drawZones(g: CanvasRenderingContext2D, at: (x: number, z: number) => readonly [number, number]) {
  g.save()
  // (All at once: a line two of them share is no brighter than another.)
  g.beginPath()
  for (const id of ZONE_IDS) {
    zoneOf(id).line.forEach(([x, z], i) => (i ? g.lineTo(...at(x, z)) : g.moveTo(...at(x, z))))
    g.closePath()
  }
  g.globalAlpha = 0.45
  g.lineWidth = 1.5
  g.lineJoin = 'round'
  g.strokeStyle = colourOf('foreground')
  g.stroke()
  g.restore()
}

/** The zombies, red; where the player last fell; the place they have marked, the pin's point on it; and the player, facing as they do: `heading`, from up. */
export const drawZombies = (g: CanvasRenderingContext2D, ratio: number, all: readonly At[]) => all.forEach((at) => drawPicture(g, ratio, ZOMBIE, at))
export const drawSkull = (g: CanvasRenderingContext2D, ratio: number, at: At) => drawPicture(g, ratio, SKULL, at)
export const drawPin = (g: CanvasRenderingContext2D, ratio: number, at: At) => drawPicture(g, ratio, PIN, at, true)
export const drawPlayer = (g: CanvasRenderingContext2D, ratio: number, at: At, heading: number) => drawPicture(g, ratio, arrowSquares(heading), at)
