// The paper targets of a gun range (rooms/shops.ts): one on its wire before each lane, as far off as whoever stands
// there has sent it, with a hole where each shot went through. The server keeps them (`Papers`), as long as there is
// someone in the room.

import { FLOOR_Y, originOf } from './rooms'

/** How far down the room the lanes' trays are, from its far wall (m); and how many lanes there are, each so wide, its wire so far in. */
export const RANGE_D = 23
export const LANES = 20
export const LANE_W = 1.5
export const WIRE_X = 0.8
/** How far off a paper can be sent (m, from the tray). */
export const FARS_M = [5, 10, 15, 20] as const
/** A sheet, and how high it hangs (m). */
export const PAPER = { w: 0.58, h: 1, y: 0.95 }
/** How a sheet looks, in the room (paperModel.ts) and on the page's card (WeatPaper.tsx): on it a figure, a ring at its chest, and each hole in a bright edge, as on the sheets made to be read from afar. From the middle of the sheet, each part by its foot (m). */
export const SHEET = { color: '#ece8dc' }
export const FIGURE = {
  color: '#1d1f22',
  parts: [
    { w: 0.36, h: 0.3, y: -0.02 },
    { w: 0.28, h: 0.38, y: -0.4 },
    { w: 0.1, h: 0.05, y: 0.28 },
    { w: 0.16, h: 0.17, y: 0.31 },
  ],
}
export const RING = { color: '#8f9499', w: 0.13, y: 0.1, thick: 0.014 }
export const HOLE = { color: '#101112', w: 0.02, edge: { color: '#e6f04a', w: 0.042 } }
/** The most holes a sheet keeps: the oldest go. */
const HOLES_MOST = 60
/** However far a gun is any use, on a range its shot goes to the end of it (m). */
export const RANGE_M = 40
/** The most a shot is aimed up or down there, for each metre. */
export const RISE_MOST = 0.35

/** From the middle of the sheet, to the right and up, as who fires at it sees it (m). */
export type Hole = readonly [x: number, y: number]
export type Paper = { far: number; holes: readonly Hole[] }
export type PaperInfo = [lane: number, far: number, holes: readonly Hole[]]
type Point = { x: number; y: number; z: number }

/** Before anyone has sent it anywhere, each is somewhere else. */
export const newPaper = (lane: number): Paper => ({ far: FARS_M[(lane * 7 + 3) % FARS_M.length], holes: [] })
/** Which lane is before someone who stands there, in the world. */
export const laneAt = (slot: number, { x }: { x: number }) => Math.max(0, Math.min(LANES - 1, Math.floor((x - originOf(slot).x) / LANE_W)))
/** The middle of a lane's sheet, in the world. */
export function paperAt(slot: number, lane: number, { far }: Pick<Paper, 'far'>): Point {
  const o = originOf(slot)
  return { x: o.x + lane * LANE_W + WIRE_X, y: FLOOR_Y + PAPER.y + PAPER.h / 2, z: o.z + RANGE_D - far }
}
/** The way to aim from there, at the height a gun is held, to a point: which way, and how much up for each metre. */
export function wayToPaper(from: Point, to: Point) {
  const far = Math.max(1, Math.hypot(to.x - from.x, to.z - from.z))
  return { facing: Math.atan2(to.x - from.x, to.z - from.z), rise: Math.max(-RISE_MOST, Math.min(RISE_MOST, (to.y - from.y) / far)) }
}
/** Where a shot from one point to another goes through a sheet there; null: it does not. */
export function holeOf(at: Point, from: Point, to: Point): Hole | null {
  const t = (at.z - from.z) / (to.z - from.z)
  if (!(t > 0 && t <= 1)) return null
  const [x, y] = [from.x + (to.x - from.x) * t - at.x, from.y + (to.y - from.y) * t - at.y]
  return Math.abs(x) < PAPER.w / 2 && Math.abs(y) < PAPER.h / 2 ? [x, y] : null
}

const round = (v: number) => Math.round(v * 1000) / 1000

/** Those of the rooms there is someone in, on the server. */
export class Papers {
  private rooms = new Map<number, Map<number, Paper>>()

  of = (slot: number, lane: number) => this.rooms.get(slot)?.get(lane) ?? newPaper(lane)
  /** Of a room, those that are not as they were at first. */
  infoOf = (slot: number): PaperInfo[] => [...(this.rooms.get(slot) ?? [])].map(([lane, { far, holes }]) => [lane, far, holes])
  set(slot: number, lane: number, paper: Paper): PaperInfo {
    if (!this.rooms.has(slot)) this.rooms.set(slot, new Map())
    this.rooms.get(slot)!.set(lane, paper)
    return [lane, paper.far, paper.holes]
  }
  /** Shots from a point to where each ended: the sheets they went through. */
  shot(slot: number, from: Point, ends: readonly Point[]): PaperInfo[] {
    const struck = new Map<number, Hole[]>()
    for (const end of ends)
      for (let lane = 0; lane < LANES; lane++) {
        const hole = holeOf(paperAt(slot, lane, this.of(slot, lane)), from, end)
        if (hole) struck.set(lane, [...(struck.get(lane) ?? []), [round(hole[0]), round(hole[1])]])
      }
    return [...struck].map(([lane, holes]) => {
      const paper = this.of(slot, lane)
      return this.set(slot, lane, { ...paper, holes: [...paper.holes, ...holes].slice(-HOLES_MOST) })
    })
  }
  /** No one is in the room any more. */
  forget = (slot: number) => void this.rooms.delete(slot)
}
