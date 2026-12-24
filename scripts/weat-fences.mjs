// Where the fences and walls of Weat's land go: all along the lines they are mapped as, but where a car's lane goes
// through, or what is there is a house's roof (src/weat/fences.ts). Called by scripts/weat-map.py, with the lines:
//
//   python scripts/weat-map.py fences <folder…>      → src/weat/fences.json

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const { outputFiles } = await build({
  stdin: {
    contents: `export { landFrom, LAND_URL } from './land'; export { chunkOf, HEIGHT, inChunk, isLand, LAND_PARTS, PART_SIZE } from './grid'; export { isOldFence, isOldWall } from './fences'; export { isMaterial, kindOf, toneOf } from './kinds'`,
    resolveDir: `${ROOT}src/weat`,
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
})
const { landFrom, LAND_URL, chunkOf, HEIGHT, inChunk, isLand, LAND_PARTS, PART_SIZE, isOldFence, isOldWall, isMaterial, kindOf, toneOf } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)

const file = async (url) => new Response(readFileSync(`${ROOT}public${url}`))
const land = await landFrom(await file(LAND_URL), file)
await land.parts.round(LAND_PARTS.map(([x, z]) => ({ x: x + PART_SIZE / 2, z: z + PART_SIZE / 2 })))

const { gates, ...lines } = JSON.parse(readFileSync(0, 'utf8'))
const squares = new Map()
const columnAt = (x, z) => {
  const [i, k] = [Math.floor(x), Math.floor(z)]
  if (!isLand(i, k)) return null
  const c = chunkOf(i, k)
  if (!squares.has(c)) squares.set(c, land.chunk(c))
  return squares.get(c).subarray(inChunk(i, 0, k), inChunk(i, 0, k) + HEIGHT)
}

/** So often a line is looked at (m). */
const EVERY = 0.25
/** A gap no longer than this is a post in its way, and is closed; two ends as near as the second are one corner (m). */
const CLOSED_MOST = 2.5
const JOINED_MOST = 1.6
/** What is left of a line shorter than this is dropped (m). */
const LEAST = 1.2
/** Nearer than this to the middle of a lane, a car would brush it: it goes along beside that instead; nearer than the second, the lane goes through it (m). */
const LANE_R = 1.4
const THROUGH_R = 0.3
/** The ground beside it is looked at so far off (m). */
const ABOUT = 6
/** How wide a gate that is mapped on one stands open (m). */
const GATE_W = 3
/** What is higher than all about it by more (m) is a house's roof, or a bridge. */
const ROOF_LEAST = 4
const round = (v) => Math.round(v * 10) / 10

/** The parts of a line along which `has` says it is there. */
function partsOf(line, has) {
  const dots = []
  for (const [i, [bx, bz]] of line.entries()) {
    if (!i) continue
    const [ax, az] = line[i - 1]
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / EVERY))
    for (let k = i > 1 ? 1 : 0; k <= n; k++) dots.push({ x: ax + ((bx - ax) * k) / n, z: az + ((bz - az) * k) / n, isCorner: k === 0 || k === n })
  }
  for (const d of dots) d.is = has(d.x, d.z)
  for (let i = 0; i < dots.length; i++) {
    if (dots[i].is) continue
    let to = i
    while (to < dots.length && !dots[to].is) to++
    if (i && to < dots.length && to - i <= CLOSED_MOST / EVERY && !dots.slice(i, to).some((d) => isRoof(d.x, d.z))) for (let k = i; k < to; k++) dots[k].is = true
    i = to
  }
  for (let i = 0; i < dots.length; i++) {
    const beside = []
    for (; i < dots.length; i++) {
      const lane = laneBy(dots[i].x, dots[i].z)
      if (!lane) break
      beside.push([dots[i], lane])
    }
    const isThrough = beside.some(([, l]) => l.far < THROUGH_R)
    for (const [d, l] of beside)
      if (isThrough) d.is = false
      else Object.assign(d, { x: l.x + ((d.x - l.x) / l.far) * LANE_R, z: l.z + ((d.z - l.z) / l.far) * LANE_R, isCorner: true })
  }
  // (A way in is one, however long the rest goes on.)
  for (const d of dots)
    for (const gate of d.is ? gates : [])
      if (Math.hypot(gate[0] - d.x, gate[1] - d.z) < GATE_W / 2) d.is = false
  const parts = []
  for (let i = 0; i < dots.length; i++) {
    if (!dots[i].is) continue
    let to = i
    while (to + 1 < dots.length && dots[to + 1].is) to++
    const part = dots.slice(i, to + 1).filter((d, k, all) => d.isCorner || !k || k === all.length - 1)
    if ((to - i) * EVERY >= LEAST) parts.push(plain(part).flatMap((d) => [round(d.x), round(d.z)]))
    i = to
  }
  return parts
}

const lanes = new Map()
for (const { at } of JSON.parse(readFileSync(`${ROOT}src/weat/lanes.json`, 'utf8')))
  for (let i = 2; i < at.length; i += 2) {
    const n = Math.max(1, Math.ceil(Math.hypot(at[i] - at[i - 2], at[i + 1] - at[i - 1]) / EVERY))
    for (let k = 0; k <= n; k++) {
      const [x, z] = [at[i - 2] + ((at[i] - at[i - 2]) * k) / n, at[i - 1] + ((at[i + 1] - at[i - 1]) * k) / n]
      const key = `${Math.floor(x / LANE_R)},${Math.floor(z / LANE_R)}`
      lanes.get(key)?.push([x, z]) ?? lanes.set(key, [[x, z]])
    }
  }
/** The nearest of a lane that is too near, and how far that is. */
function laneBy(x, z) {
  let best = null
  for (const i of [-1, 0, 1])
    for (const k of [-1, 0, 1])
      for (const [a, b] of lanes.get(`${Math.floor(x / LANE_R) + i},${Math.floor(z / LANE_R) + k}`) ?? []) {
        const far = Math.hypot(a - x, b - z)
        if (far < (best?.far ?? LANE_R)) best = { x: a, z: b, far }
      }
  return best
}
/** A line without the corners that lie as good as on it. */
function plain(dots) {
  const [a, b] = [dots[0], dots.at(-1)]
  const long = Math.hypot(b.x - a.x, b.z - a.z)
  const offs = dots.map((d) => (long ? Math.abs((b.x - a.x) * (d.z - a.z) - (b.z - a.z) * (d.x - a.x)) / long : Math.hypot(d.x - a.x, d.z - a.z)))
  const i = offs.indexOf(Math.max(...offs))
  return dots.length < 3 || offs[i] < 0.12 ? [a, b] : [...plain(dots.slice(0, i + 1)).slice(0, -1), ...plain(dots.slice(i))]
}
/** How high what one stands on there is, and what of the line itself is on it. */
const topAt = (x, z) => {
  const column = columnAt(x, z)
  let y = 0
  while (column && y < HEIGHT && isMaterial(kindOf(column[y])) && !isOldFence(column[y])) y++
  return y
}
const around = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4) * ABOUT, Math.sin((i * Math.PI) / 4) * ABOUT])
/** How high the highest thing there is, that is no post: over what is hollow, a way under the ground, too. */
const overAt = (x, z) => (columnAt(x, z)?.findLastIndex((cell) => cell && isMaterial(kindOf(cell)) && kindOf(cell) !== 'steel') ?? -1) + 1
const isRoof = (x, z) => overAt(x, z) - Math.min(...around.map(([dx, dz]) => overAt(x + dx, z + dz) || Infinity)) > ROOF_LEAST
/** Whether what is there is the open land's, and not a house's own floor. */
function isOutside(x, z) {
  const [column, y] = [columnAt(x, z), topAt(x, z) - 1]
  return !!column && !!toneOf(isOldWall(column[y]) ? column[y - 1] : column[y])
}
const has = (x, z) => isOutside(x, z) && !isRoof(x, z)
for (const all of [lines.fence, lines.wall])
  for (const [i, a] of all.entries())
    for (const b of all.slice(i + 1))
      for (const [p, q] of [[a[0], b[0]], [a[0], b.at(-1)], [a.at(-1), b[0]], [a.at(-1), b.at(-1)]]) if (Math.hypot(p[0] - q[0], p[1] - q[1]) < JOINED_MOST) p.splice(0, 2, ...q)
const made = { fences: lines.fence.flatMap((l) => partsOf(l, has)), walls: lines.wall.flatMap((l) => partsOf(l, has)) }
const rows = (all) => all.map((l) => `    ${JSON.stringify(l)}`).join(',\n')
writeFileSync(`${ROOT}src/weat/fences.json`, `{\n  "fences": [\n${rows(made.fences)}\n  ],\n  "walls": [\n${rows(made.walls)}\n  ]\n}\n`)
for (const [k, all] of Object.entries(made)) console.log(k, all.length, Math.round(all.reduce((n, l) => { for (let i = 2; i < l.length; i += 2) n += Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]); return n }, 0)), 'm')
