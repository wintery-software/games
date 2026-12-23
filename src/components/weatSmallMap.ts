import { colorOf } from '@/components/mapIcons'
import { rimSquares, RIM_T } from '@/weat/compass'
import type { LandmarkKind } from '@/weat/landmarks'
import { arrowSquares, HOME, PIN, PLATE_T, SIGNS, SKULL, ZOMBIE } from '@/weat/mapSigns'
import { inkOf, LINE, paintSquares } from '@/weat/pixels'

// Weat's small map, round and in squares as the world's own pictures are: what lies on it, its rim, and the places on that
// kept for the compass and the weather. What of the land or the room is under it, useWeatMap.ts and weatRoomMap.ts draw.

/** How large a square is on the page (px). */
export const SQUARE_PX = 2
/** The way out of a room, as its sign is. */
const EXIT = '#15803d'
/** The land is so much darker, for what lies on it to be seen. */
const DIM = 0.16
/** The compass and the weather lie on the rim, at the lower left and the lower right, each so far round (px): what matters is not under them. */
const EARS_AT = Math.SQRT1_2
const EAR_R_PX = 25

type At = readonly [x: number, y: number]

/** What is drawn on a round map of `size` px across: places on it are told from its middle (px), and each picture lies on whole squares. */
export class SmallMap {
  readonly squares: number
  constructor(
    readonly g: CanvasRenderingContext2D,
    readonly size: number,
  ) {
    this.squares = Math.round(size / SQUARE_PX)
  }

  /** From here on what is drawn is in px from the middle; what was there is gone. */
  begin() {
    const { g, size, squares } = this
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, squares, squares)
    g.setTransform(squares / size, 0, 0, squares / size, squares / 2, squares / 2)
  }
  /** Every square in a colour of its own, by where its middle is, from the map's (px). */
  fill(colorAt: (right: number, down: number) => string) {
    const { g, squares } = this
    const half = squares / 2
    g.save()
    g.setTransform(1, 0, 0, 1, 0, 0)
    for (let j = 0; j < squares; j++) {
      const y = j + 0.5 - half
      // (A stretch of one colour is one box.)
      let [from, was] = [0, '']
      for (let i = 0; i <= squares; i++) {
        const color = i < squares ? colorAt((i + 0.5 - half) * SQUARE_PX, y * SQUARE_PX) : ''
        if (color === was) continue
        g.fillStyle = was
        if (was) g.fillRect(from, j, i - from, 1)
        ;[from, was] = [i, color]
      }
    }
    g.restore()
  }
  /** The land is drawn: darker, for the rest. */
  dim() {
    const { g, size } = this
    g.globalAlpha = DIM
    g.fillStyle = inkOf(LINE)!
    g.fillRect(-size / 2, -size / 2, size, size)
    g.globalAlpha = 1
  }
  /** Where something `half` px round is seen: where it is, or, off the map or under what lies on the rim, the way it lies. */
  inSight([x, y]: At, half: number): At {
    const { size } = this
    const far = Math.hypot(x, y)
    if (!far) return [x, y]
    const ear = (size / 2) * EARS_AT
    let r = Math.min(far, size / 2 - half - RIM_T * SQUARE_PX)
    while (r > 0 && Math.hypot(Math.abs((x / far) * r) - ear, (y / far) * r - ear) < EAR_R_PX + half) r -= SQUARE_PX
    return [(x / far) * r, (y / far) * r]
  }
  /** A picture, its middle there; `isFoot`: its foot. */
  put(rows: readonly string[], [x, y]: At, isFoot = false) {
    const { g, squares } = this
    const [w, h] = [rows[0].length, rows.length]
    const left = Math.round(squares / 2 + x / SQUARE_PX - w / 2)
    const top = Math.round(squares / 2 + y / SQUARE_PX - (isFoot ? h : h / 2))
    g.save()
    g.setTransform(1, 0, 0, 1, 0, 0)
    paintSquares(g, rows, left, top)
    g.restore()
    return [left, top]
  }
  /** A place's sign on its plate. */
  sign(kind: LandmarkKind | 'exit', [x, y]: At) {
    if (kind === 'home') return void this.put(HOME, [x, y])
    const { g, squares } = this
    const rows = SIGNS[kind]
    const side = rows.length + 2 * PLATE_T
    const [left, top] = [x, y].map((v) => Math.round(squares / 2 + v / SQUARE_PX - side / 2))
    g.save()
    g.setTransform(1, 0, 0, 1, 0, 0)
    // (Its corners cut by a square.)
    g.fillStyle = inkOf(LINE)!
    g.fillRect(left + 1, top, side - 2, side)
    g.fillRect(left, top + 1, side, side - 2)
    g.fillStyle = kind === 'exit' ? EXIT : (colorOf(kind) ?? inkOf('h')!)
    g.fillRect(left + 1, top + 1, side - 2, side - 2)
    paintSquares(g, rows, left + PLATE_T, top + PLATE_T)
    g.restore()
  }
  zombies(all: readonly At[]) {
    for (const at of all) this.put(ZOMBIE, at)
  }
  skull(at: At) {
    this.put(SKULL, this.inSight(at, (SKULL.length * SQUARE_PX) / 2))
  }
  pin(at: At) {
    const half = (PIN.length * SQUARE_PX) / 2
    const [x, y] = this.inSight([at[0], at[1] - half], half)
    this.put(PIN, [x, y + half], true)
  }
  /** The player, facing so far from up (rad); then the rim, and nothing past it. */
  end(at: At, heading: number) {
    this.put(arrowSquares(heading), at)
    const { g, squares } = this
    const { disc, rim } = rimOf(squares)
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'destination-in'
    g.drawImage(disc, 0, 0)
    g.globalCompositeOperation = 'source-over'
    g.drawImage(rim, 0, 0)
  }
}

/** The rim of a map so many squares across, and all within it. */
function rimOf(squares: number) {
  if (rims?.squares === squares) return rims
  const picture = (rows: string[]) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = squares
    paintSquares(canvas.getContext('2d')!, rows)
    return canvas
  }
  const rows = rimSquares(squares)
  const filled = rows.map((r) => r.replace(/[^.].*[^.]/, (all) => LINE.repeat(all.length)))
  return (rims = { squares, rim: picture(rows), disc: picture(filled) })
}
let rims: { squares: number; rim: HTMLCanvasElement; disc: HTMLCanvasElement } | null = null
