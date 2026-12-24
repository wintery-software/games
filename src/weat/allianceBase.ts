// The combat centre of the Resistance Alliance: the park across from Orlo, fenced in about its aid station, and south of
// it, over the street that stays everyone's, the camp itself, on what was empty ground: its gate, the command tent
// (its inside: rooms/sites.ts `alliance`), what feeds it, what it is heard by, and what the model is trained on. All of
// it lies over the land, for the page and the server alike; how it looks: allianceBaseModel.ts; who keeps it, and what
// holds within its fences: allianceGuards.ts.

import { COMMAND, CONTAINER } from './allianceBaseModel'
import { heightsOf, stretchesAlong } from './fences'
import { topKey } from './fine'
import { CHUNK, chunkOf, cornerOf, inChunk } from './grid'
import { cellOf, heightOf, isMaterial, kindOf, SHAPES, shapeOf } from './kinds'
import type { Land } from './land'
import type { LeftStand, Stand } from './ruin'
import { groundIn } from './scar'

type Kind = LeftStand['kind']
type Span = readonly [x0: number, z0: number, x1: number, z1: number]

// ── What is fenced in ──

/** The park, and the camp: from where to where (x, z). */
export const PARK: Span = [441, 525.5, 578, 573.5]
export const CAMP: Span = [446, 598, 572, 684]
/** How far out of the fences a place is (m); 0 within them. */
export const farFromBase = (x: number, z: number) => Math.min(...[PARK, CAMP].map(([x0, z0, x1, z1]) => Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1))))
/** Whether a place is within the fences, or no farther out than `by` (m). */
export const isInBase = (x: number, z: number, by = 0) => farFromBase(x, z) <= by
/** Where one goes in and out, each by the middle of it: how wide, and which way it faces. The camp has one, wide enough for a truck. */
export const GATES = [
  { of: PARK, side: 'north', at: 514, w: 7 },
  { of: PARK, side: 'south', at: 452.5, w: 7 },
  { of: PARK, side: 'south', at: 552.5, w: 7 },
  { of: PARK, side: 'west', at: 534, w: 7 },
  { of: CAMP, side: 'north', at: 503, w: 9 },
] as const satisfies readonly { of: Span; side: 'north' | 'south' | 'west'; at: number; w: number }[]

/** How far before a way in the ground is kept free (m). */
const BEFORE_GATE = 6
/** Nothing of the war's is left lying in it, nor right at its fences, nor before its ways in (ruin.ts). */
export const BASE_CLEARED: readonly Span[] = [
  ...[PARK, CAMP].map(([x0, z0, x1, z1]): Span => [x0 - 1.2, z0 - 1.2, x1 + 1.2, z1 + 1.2]),
  ...GATES.map(({ of: [x0, z0, , z1], side, at, w }): Span => (side === 'west' ? [x0 - BEFORE_GATE, at - w / 2, x0, at + w / 2] : side === 'north' ? [at - w / 2, z0 - BEFORE_GATE, at + w / 2, z0] : [at - w / 2, z1, at + w / 2, z1 + BEFORE_GATE])),
]

// ── The camp ──

/** The command tent: its north-west corner on whole cells, inside one square of the land, and so wide and so deep (m); its front to the east. */
export const COMMAND_TENT = { x: 464, z: 625, w: COMMAND.d, d: COMMAND.w } as const
/** Its way in: the middle of its front. */
export const COMMAND_DOOR = { x: COMMAND_TENT.x + COMMAND_TENT.w + 0.6, z: COMMAND_TENT.z + COMMAND_TENT.d / 2 }
/** The containers, by their middles. */
const SERVERS = [[537, 611], [551, 611], [537, 617], [551, 617]] as const
/** What is walked and looked against as a wall is: cells, from and to, so many high. */
const BLOCKS: readonly (readonly [...Span, high: number])[] = [
  [COMMAND_TENT.x, COMMAND_TENT.z, COMMAND_TENT.x + COMMAND_TENT.w, COMMAND_TENT.z + COMMAND_TENT.d, 3],
  ...SERVERS.map(([x, z]) => [x - 6, z - 1, x + 6, z + 1, Math.floor(CONTAINER.h)] as const),
]

const [EAST, WEST, NORTH] = [Math.PI / 2, -Math.PI / 2, Math.PI]
/** What stands there: where, and the way its front is turned (0: to the south). */
const PUT: readonly (readonly [kind: Kind, x: number, z: number, turn?: number])[] = [
  // The gate: drawn aside, a bar up over the way, a booth, earth in baskets and concrete to slow whoever drives in.
  ['gatePost', 498.2, 598], ['gatePost', 507.8, 598], ['gate', 512.2, 599], ['boom', 498.4, 600.4], ['booth', 495.4, 602.2, EAST],
  ['baskets', 494.6, 595.9], ['baskets', 511.6, 595.9], ['sandbags', 509.6, 602.4, EAST], ['sandbags', 511.2, 604, 0],
  ['barrier', 498.4, 590.6, EAST], ['barrier', 507.6, 590.6, EAST],
  ['tower', 450, 602, NORTH], ['tower', 568, 602, NORTH], ['tower', 450, 680], ['tower', 568, 680],
  // The command tent, and before it.
  ['commandTent', COMMAND_TENT.x + COMMAND_TENT.w / 2, COMMAND_TENT.z + COMMAND_TENT.d / 2, EAST],
  ['flag', 482, 625.6, EAST], ['flag', 482, 638.4, EAST], ['stores', 479.4, 641.4, EAST], ['light', 486, 622, EAST],
  ['crates', 485.5, 640, 0.1], ['sandbags', 478.6, 627.4, EAST], ['sandbags', 478.6, 636.6, EAST],
  // What it is heard by.
  ['mast', 470, 652], ['dish', 480.5, 648, 0.3], ['dish', 480.5, 654, 0.3], ['generator', 461.5, 645.5, EAST],
  // What the model is trained on, and what feeds that.
  ...SERVERS.map(([x, z]) => ['servers', x, z] as const),
  ['generator', 564.5, 609, 0], ['generator', 564.5, 613, 0], ['generator', 564.5, 617, 0], ['fuelTank', 568.8, 624, EAST],
  ['cables', 560, 614], ['cables', 556, 614], ['cables', 552, 614], ['cables', 548, 614], ['cables', 544, 614], ['cables', 540, 614], ['cables', 536, 614], ['cables', 532, 614],
  ['light', 527, 622, 0], ['light', 561, 622, 0], ['stores', 526.5, 611, EAST],
  // What is brought there, and those who sleep.
  ['stores', 535, 652, 0], ['stores', 541, 652, 0.1], ['crates', 546, 650, 0.2], ['crates', 548.6, 652.8, -0.15], ['stores', 553, 652, NORTH], ['crates', 558, 651, 0.3], ['light', 530, 645, 0],
  ['barracks', 530, 674, NORTH], ['barracks', 539, 674, NORTH], ['barracks', 548, 674, NORTH], ['barracks', 557, 674, NORTH], ['light', 524, 666, 0], ['stores', 521, 672, EAST], ['crates', 563, 669, 0.2],
  // The park: its gates kept, and a few of the aid station's things by it.
  ['sandbags', 509, 527.6, 0], ['sandbags', 519, 527.6, 0], ['sandbags', 443.6, 529.4, EAST], ['sandbags', 443.6, 539.6, EAST],
  ['sandbags', 547.6, 571.4, 0], ['sandbags', 457.4, 571.4, 0], ['light', 519.4, 529.6, WEST], ['light', 557.4, 570, NORTH],
  ['stores', 493.6, 556.4, EAST], ['barracks', 520, 557.5, 0], ['crates', 514.4, 560.6, 0.3], ['flag', 494, 562, 0],
]

/** The fences' lines: round what they close in, the outside to the left, broken at the ways in. */
export const FENCE_LINES = ([['parkFence', PARK], ['campFence', CAMP]] as const).flatMap(([kind, of]) => {
  const [x0, z0, x1, z1] = of
  const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const
  const lines: [number, number][][] = [[]]
  for (const [i, side] of (['north', 'east', 'south', 'west'] as const).entries()) {
    const [a, b] = [corners[i], corners[(i + 1) % 4]]
    const far = Math.hypot(b[0] - a[0], b[1] - a[1])
    const at = (u: number): [number, number] => [a[0] + ((b[0] - a[0]) * u) / far, a[1] + ((b[1] - a[1]) * u) / far]
    const along = (g: (typeof GATES)[number]) => Math.abs(g.at - (side === 'north' || side === 'south' ? a[0] : a[1]))
    lines.at(-1)!.push([...a])
    for (const g of GATES.filter((g) => g.of === of && g.side === side).sort((p, q) => along(p) - along(q))) lines.at(-1)!.push(at(along(g) - g.w / 2)), lines.push([at(along(g) + g.w / 2)])
  }
  // (The last goes on into the first.)
  lines[0] = [...lines.pop()!, ...lines[0]]
  return lines.map((line) => [kind, line] as const)
})

// ── Its ways ──

/** The land's own tones (scripts/weat_map.py): gravel, and earth driven hard. */
const [GRAVEL, EARTH] = [16, 15]
/** Laid over what grew there, a later one over an earlier. */
const LAID: readonly (readonly [...Span, tone: number])[] = [
  [528, 643, 562, 661, EARTH], [524, 664, 564, 668, EARTH], [458, 642, 486, 660, EARTH],
  [499, 592, 507, 668, GRAVEL], [478, 628, 566, 636, GRAVEL], [477, 623, 489, 643, GRAVEL], [507, 662, 562, 666, GRAVEL], [542, 636, 550, 645, GRAVEL], [526, 604, 570, 628, GRAVEL],
]
const TONE_BITS = 11

/** How high over a square's ground what stands there goes; and how far out over its edges (m). */
const TALL: Partial<Record<Kind, number>> = { mast: 24, flag: 9, tower: 8, light: 8, commandTent: 10 }
const WIDE: Partial<Record<Kind, number>> = { commandTent: 8, servers: 6, barracks: 5, mast: 5, gate: 4 }
/** The land's own: what a player digs or puts has no tone. */
const BLOCK = cellOf('plaster') | (1 << TONE_BITS)

/** The land with the combat centre on it. */
export function withAllianceBase(land: Land): Land {
  type Laid = { stands: (readonly [Kind, number, number, number])[]; isFenced?: true; blocks: (typeof BLOCKS)[number][]; ways: (typeof LAID)[number][] }
  const at = new Map<number, Laid>()
  const laidIn = (c: number) => at.get(c) ?? at.set(c, { stands: [], blocks: [], ways: [] }).get(c)!
  for (const [kind, x, z, turn = 0] of PUT) laidIn(chunkOf(x, z)).stands.push([kind, x, z, turn])
  for (const [, line] of FENCE_LINES)
    for (let i = 1; i < line.length; i++) {
      const [[ax, az], [bx, bz]] = [line[i - 1], line[i]]
      const n = Math.ceil(Math.hypot(bx - ax, bz - az))
      for (let k = 0; k <= n; k++) laidIn(chunkOf(Math.floor(ax + ((bx - ax) * k) / n), Math.floor(az + ((bz - az) * k) / n))).isFenced = true
    }
  for (const [k, all] of [['blocks', BLOCKS], ['ways', LAID]] as const)
    for (const one of all) for (let x = Math.floor(one[0] / CHUNK) * CHUNK; x < one[2]; x += CHUNK) for (let z = Math.floor(one[1] / CHUNK) * CHUNK; z < one[3]; z += CHUNK) (laidIn(chunkOf(x, z))[k] as unknown[]).push(one)

  /** The cells of a column of a square that are its ground. */
  const groundOf = (cells: Uint16Array, c: number, x: number, z: number) => groundIn(cells, land.fineOf(c), x & (CHUNK - 1), z & (CHUNK - 1))
  /** Each column of a square that lies in a span, with the first cell over its ground. */
  const cellsIn = (c: number, [ax, az, bx, bz]: readonly number[], cells: Uint16Array, each: (x: number, z: number, n: number) => void) => {
    const [x0, z0] = cornerOf(c)
    for (let x = Math.max(ax, x0); x < Math.min(bx, x0 + CHUNK); x++)
      for (let z = Math.max(az, z0); z < Math.min(bz, z0 + CHUNK); z++) {
        const n = groundOf(cells, c, x, z)
        if (n) each(x, z, n)
      }
  }
  const chunk = (c: number) => {
    const cells = land.chunk(c)
    const laid = at.get(c)
    if (!laid || (!laid.blocks.length && !laid.ways.length)) return cells
    const before = cells.slice()
    for (const way of laid.ways)
      cellsIn(c, way, before, (x, z, n) => {
        const i = inChunk(x, n - 1, z)
        // (Not over a street or its walk; and whatever grew on it is gone.)
        if (kindOf(before[i]) !== 'dirt') return
        cells[i] = cellOf('gravel') | (SHAPES[shapeOf(before[i])].id << 6) | (way[4] << TONE_BITS)
        if (cells[i + 1] && !isMaterial(kindOf(cells[i + 1]))) cells[i + 1] = 0
      })
    for (const block of laid.blocks) cellsIn(c, block, before, (x, z, n) => cells.fill(BLOCK, inChunk(x, n, z), inChunk(x, n, z) + block[4]))
    return cells
  }
  // (Whatever the ground was told finer than by its cells, under a way, is under it.)
  const fineOf = (c: number) => {
    const fine = land.fineOf(c)
    const ways = at.get(c)?.ways
    if (!fine || !ways?.length) return fine
    const [tops, before] = [new Map(fine.tops), land.chunk(c)]
    for (const way of ways)
      cellsIn(c, way, before, (x, z, n) => {
        if (kindOf(before[inChunk(x, n - 1, z)]) === 'dirt') for (const y of [n - 0.5, n]) tops.delete(topKey(x, z, y))
      })
    return { ...fine, tops }
  }
  const heightAt = heightsOf({ chunk, fineOf })
  const stands = new Map<number, Stand[]>()
  const standsOf = (c: number) => {
    const known = stands.get(c)
    if (known) return known
    const cells = land.chunk(c)
    const made: Stand[] = laidIn(c).stands.map(([kind, x, z, turn], i) => {
      const [cx, cz] = [Math.floor(x), Math.floor(z)]
      const y = Math.max(1, groundOf(cells, c, cx, cz)) - 1
      return { kind, x, y: y + heightOf(cells[inChunk(cx, y, cz)]), z, turn, seed: ((c * 31 + i * 17) % 997) / 997 + 0.001, under: [cx, y, cz] }
    })
    if (laidIn(c).isFenced) made.push(...FENCE_LINES.flatMap(([kind, line]) => stretchesAlong(kind, line, heightAt, (x, z) => chunkOf(x, z) === c)))
    stands.set(c, made)
    return made
  }
  return {
    ...land,
    chunk,
    fineOf,
    topOf: (c) => land.topOf(c) + Math.max(0, at.get(c)?.isFenced ? 3 : 0, ...(at.get(c)?.stands ?? []).map(([kind]) => TALL[kind] ?? 3)),
    wideOf: (c) => Math.max(land.wideOf?.(c) ?? 0, at.get(c)?.isFenced ? 2 : 0, ...(at.get(c)?.stands ?? []).map(([kind]) => WIDE[kind] ?? 0)),
    standsOf: (c) => (at.has(c) ? [...(land.standsOf?.(c) ?? []), ...standsOf(c)] : (land.standsOf?.(c) ?? [])),
  }
}
