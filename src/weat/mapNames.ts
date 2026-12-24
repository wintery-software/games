// What is written on the player's map, and where: the icons and the names of its places (landmarks.ts), and the streets'
// names along them, and the levels of its zones (zones.ts). The whole land's at once, as it is so large and turned so: nothing comes or goes as the map is
// dragged. Nothing lies over another: the higher in rank is there first, and what has no room is left out.

import { t } from '@/i18n'
import type { Landmark } from './landmarks'
import { nameTurn, toMap } from './map'
import { STREETS } from './places'
import { type Rises, levelsOf, ZONE_IDS, type ZoneId, zoneOf } from './zones'

/** The size of an icon's plate on the whole map (px). */
export const BADGE_PX = 22
/** How it is written: how wide a text is, how high its letters, and how high one line is over the next (px). */
export type Writing = { widthOf: (text: string) => number; namePx: number; linePx: number }
/** A name longer than so many times its height goes on two lines. */
const LINE_MAX = 9
/** Clear between one thing and the next, and between an icon and its name (px). */
const CLEAR_PX = 3
const NAME_GAP_PX = 4
/** Places of each rank are shown from this large on (px to a metre). */
const LEAST_SCALES = [0, 0, 0.6, 1.1]
/** Those of a higher rank than this come before the streets. */
const STREETS_RANK = 2
/** A street has its name again after so much, about, and never sooner than so much (px). */
const AGAIN_PX = 300
const APART_PX = 220
/** Tried at so many of those steps to either side of where it would be. */
const ASIDE = [0, 0.125, -0.125, 0.25, -0.25, 0.375, -0.375]
/** It is written where the street runs no farther off the straight than this (px). */
const BENT_PX = 5

/** A box on the map: its middle, half its size, and how far it is turned (rad). */
type Box = { x: number; y: number; w: number; h: number; turn: number }
/** `x`, `y`: from where the land's own (0, 0) is on the map, right and down (px). */
export type PlaceName = { of: Landmark; x: number; y: number; /** Its name, line by line, and the middle of it; none: no room for it, or no name. */ text: { lines: string[]; x: number; y: number; w: number; h: number } | null }
export type StreetName = { name: string; x: number; y: number; turn: number; w: number }
/** The levels of a zone's robots: the word, and the number after it. */
export type ZoneName = { id: ZoneId; word: string; levels: string; from: number; x: number; y: number; w: number }
export type MapNames = { places: PlaceName[]; streets: StreetName[]; zones: ZoneName[] }
/** Tried at so many places round where it would be (px). */
const ZONE_ASIDE = [[0, 0], [0, 22], [0, -22], [0, 44], [0, -44], [60, 0], [-60, 0]] as const

function isOver(a: Box, b: Box) {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  if (Math.hypot(dx, dy) > Math.hypot(a.w, a.h) + Math.hypot(b.w, b.h) + CLEAR_PX) return false
  // Apart along a side of either of them.
  for (const turn of [a.turn, a.turn + Math.PI / 2, b.turn, b.turn + Math.PI / 2]) {
    const [ux, uy] = [Math.cos(turn), Math.sin(turn)]
    const half = (o: Box) => o.w * Math.abs(Math.cos(o.turn - turn)) + o.h * Math.abs(Math.sin(o.turn - turn))
    if (Math.abs(dx * ux + dy * uy) > half(a) + half(b) + CLEAR_PX) return false
  }
  return true
}

/** What there is room for: `isFree`: nothing `taken` lies there; `isSeen`: nor anything of `overs`. */
export function roomUnder(overs: readonly Over[] = []) {
  const taken: Box[] = []
  const hidden = overs.map(({ x, y, r }): Box => ({ x, y, w: r, h: r, turn: 0 }))
  return {
    taken,
    isFree: (box: Box) => !taken.some((o) => isOver(box, o)),
    isSeen: (box: Box) => !hidden.some((o) => isOver(box, o)),
  }
}
export type Room = ReturnType<typeof roomUnder>

/** On one line, or on two about as long. */
export function linesOf(name: string, { widthOf, namePx }: Writing) {
  const words = name.split(' ')
  if (words.length < 2 || widthOf(name) <= LINE_MAX * namePx) return [name]
  const both = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
  const longer = (l: string[]) => Math.max(...l.map(widthOf))
  return both.reduce((a, b) => (longer(b) < longer(a) ? b : a))
}

/** A street's line as it is on the map: where it is after so much of it (px). */
function walker(points: [number, number][]) {
  const ends = [0]
  for (let i = 1; i < points.length; i++) ends.push(ends[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  const at = (l: number): [number, number] => {
    const i = Math.max(1, Math.min(points.length - 1, ends.findIndex((e) => e >= l)))
    const k = (l - ends[i - 1]) / (ends[i] - ends[i - 1] || 1)
    return [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * k, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * k]
  }
  return { at, length: ends[ends.length - 1] }
}

/** A piece of the map: its middle, and half its size (px). */
export type Sight = { x: number; y: number; w: number; h: number }
const EVERYWHERE: Sight = { x: 0, y: 0, w: Infinity, h: Infinity }

/** Something drawn over the map, that hides what is written under it: its middle, and half its size (px). */
export type Over = { x: number; y: number; r: number }

type Street = { name: string; at: readonly number[] }
/** Streets, each with the circle it lies in (m). */
export const circled = <S extends Street>(streets: readonly S[]) => streets.map((s) => {
  const [xs, zs] = [0, 1].map((k) => s.at.filter((_, i) => i % 2 === k))
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  return { ...s, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2 }
})
export type Circled = ReturnType<typeof circled>[number]
const STREETS_IN = circled(STREETS)
/** Names are laid out for what is in sight and so much more to every side, anew once that has moved so far (px). */
const SIGHT_STEP_PX = 512
/** What is to be laid out of the map for a view of it so large, with (x, z) in its middle. */
export function sightOf(x: number, z: number, scale: number, turn: number, w: number, h: number): Sight {
  const [mx, my] = toMap(x * scale, z * scale, turn).map((v) => Math.round(v / SIGHT_STEP_PX) * SIGHT_STEP_PX)
  return { x: mx, y: my, w: w / 2 + SIGHT_STEP_PX, h: h / 2 + SIGHT_STEP_PX }
}

/** Streets' names along their lines, where there is `room` for them, the longest first. */
export function namesAlong(of: readonly Circled[], scale: number, turn: number, { widthOf, namePx }: Pick<Writing, 'widthOf' | 'namePx'>, sight: Sight, { taken, isFree, isSeen }: Room): StreetName[] {
  const streets: StreetName[] = []
  // (Twice as far apart, or half, and never in between: so the names stay where they are as the map grows.)
  const step = 2 ** Math.round(Math.log2(AGAIN_PX / scale)) * scale
  const isInSight = (x: number, y: number, r = 0) => Math.abs(x - sight.x) <= sight.w + r && Math.abs(y - sight.y) <= sight.h + r
  const lines = of.filter((s) => isInSight(...toMap(s.x * scale, s.z * scale, turn), s.r * scale)).map(({ name, at }) => {
    const points: [number, number][] = []
    for (let i = 0; i < at.length; i += 2) points.push(toMap(at[i] * scale, at[i + 1] * scale, turn))
    return { name, ...walker(points) }
  }).sort((a, b) => b.length - a.length)
  for (const { name, at, length } of lines) {
    const w = widthOf(name)
    // From its middle outward; each a little to either side, where it does not go just there.
    for (let n = 0; n * step < length + step; n++) {
      const middle = length / 2 + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * step
      ASIDE.map((k) => middle + k * step).some((l) => {
        if (l < w / 2 || l > length - w / 2) return false
        const [x, y] = at(l)
        if (!isInSight(x, y)) return false
        const [[ax, ay], [bx, by]] = [at(l - w / 2), at(l + w / 2)]
        const along = Math.atan2(by - ay, bx - ax)
        const isBent = [0.25, 0.5, 0.75].some((k) => {
          const [px, py] = at(l + (k - 0.5) * w)
          return Math.abs((px - ax) * Math.sin(along) - (py - ay) * Math.cos(along)) > BENT_PX
        })
        const box = { x, y, w: w / 2, h: namePx / 2, turn: nameTurn(along, 0) }
        if (isBent || streets.some((o) => o.name === name && Math.hypot(o.x - x, o.y - y) < APART_PX) || !isFree(box) || !isSeen(box)) return false
        taken.push(box)
        streets.push({ name, x, y, turn: box.turn, w })
        return true
      })
    }
  }
  return streets
}

/** All that is written on the map, `scale` px to a metre and turned so. No name goes under `overs`, where there is another place for it. `sight`: only there are streets named; a whole city has too many. */
export function namesOn(landmarks: readonly Landmark[], scale: number, turn: number, writing: Writing, overs: readonly Over[] = [], rises: Rises = {}, sight: Sight = EVERYWHERE): MapNames {
  const { widthOf, namePx, linePx } = writing
  const room = roomUnder(overs)
  const { taken, isFree, isSeen } = room
  const places: PlaceName[] = []
  const zones: ZoneName[] = []

  const putPlaces = (of: readonly Landmark[]) => {
    const half = BADGE_PX / 2
    const those: PlaceName[] = []
    for (const l of of) {
      const [x, y] = toMap(l.x * scale, l.z * scale, turn)
      const box = { x, y, w: half, h: half, turn: 0 }
      if (scale < LEAST_SCALES[l.rank] || !isFree(box)) continue
      taken.push(box)
      those.push({ of: l, x, y, text: null })
    }
    // Their names once all their icons are there: beside them, or where else there is room.
    for (const p of those) {
      if (!p.of.name) continue
      const lines = linesOf(p.of.name, writing)
      const [w, h] = [Math.max(...lines.map(widthOf)) / 2, (lines.length * linePx) / 2]
      const [aside, off] = [half + NAME_GAP_PX + w, half + NAME_GAP_PX + h]
      const boxAt = ([dx, dy]: readonly number[]): Box => ({ x: p.x + dx, y: p.y + dy, w, h, turn: 0 })
      const all = ([[aside, 0], [-aside, 0], [0, off], [0, -off]] as const).filter((d) => isFree(boxAt(d)))
      const free = all.find((d) => isSeen(boxAt(d))) ?? all[0]
      if (!free) continue
      p.text = { lines, x: p.x + free[0], y: p.y + free[1], w: w * 2, h: h * 2 }
      taken.push({ x: p.text.x, y: p.text.y, w, h, turn: 0 })
    }
    places.push(...those)
  }

  const putZones = () => {
    for (const id of ZONE_IDS) {
      const { at, line } = zoneOf(id)
      const { from, to } = levelsOf(id, rises)
      const levels = `${from}–${to}`
      const word = t('weat.hud.level')
      const w = widthOf(word) + widthOf(levels)
      const xs = line.map(([x]) => x)
      if ((Math.max(...xs) - Math.min(...xs)) * scale < w) continue
      const [x, y] = toMap(at[0] * scale, at[1] * scale, turn)
      const box = ZONE_ASIDE.map(([dx, dy]): Box => ({ x: x + dx, y: y + dy, w: w / 2, h: namePx / 2, turn: 0 })).find((b) => isFree(b) && isSeen(b))
      if (!box) continue
      taken.push(box)
      zones.push({ id, word, levels, from, x: box.x, y: box.y, w })
    }
  }

  putPlaces(landmarks.filter((l) => l.rank < STREETS_RANK))
  putZones()
  const streets = namesAlong(STREETS_IN, scale, turn, writing, sight, room)
  putPlaces(landmarks.filter((l) => l.rank >= STREETS_RANK))
  return { places, streets, zones }
}
