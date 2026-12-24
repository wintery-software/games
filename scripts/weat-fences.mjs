// Where the fences and walls of Weat's land go: the lines they are mapped as, as far as the land has them, for the land
// itself has only which cells each goes through (src/weat/fences.ts). Called by scripts/weat-map.py, with the lines:
//
//   python scripts/weat-map.py fences <folder…>      → src/weat/fences.json

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const { outputFiles } = await build({
  stdin: {
    contents: `export { landFrom, LAND_URL } from './land'; export { chunkOf, HEIGHT, inChunk, isLand, LAND_PARTS, PART_SIZE } from './grid'; export { isOldFence, isOldWall } from './fences'; export { isMaterial, kindOf } from './kinds'`,
    resolveDir: `${ROOT}src/weat`,
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
})
const { landFrom, LAND_URL, chunkOf, HEIGHT, inChunk, isLand, LAND_PARTS, PART_SIZE, isOldFence, isOldWall, isMaterial, kindOf } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)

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

/** So often a line is looked at, and so far beside it (m). */
const EVERY = 0.25
const BESIDE = 0.3
/** A gap no longer than this is where a tree stands in it, and is closed; what is left of a line shorter than this is dropped (m). */
const CLOSED_MOST = 2.5
const LEAST = 1.2
/** How wide a gate that is mapped on one stands open (m). */
const GATE_W = 3
/** Ground that is higher or lower than beside it by more (m) is a building's, or a street's under a bridge. */
const STEP_MOST = 1.5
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
  const most = CLOSED_MOST / EVERY
  for (let i = 0; i < dots.length; i++) {
    if (dots[i].is) continue
    let to = i
    while (to < dots.length && !dots[to].is) to++
    if (i && to < dots.length && to - i <= most && dots.slice(i, to).every((d) => Math.abs(topAt(d.x, d.z) - topAt(dots[i - 1].x, dots[i - 1].z)) <= STEP_MOST)) for (let k = i; k < to; k++) dots[k].is = true
    i = to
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
    if ((to - i) * EVERY >= LEAST) parts.push(part.flatMap((d) => [round(d.x), round(d.z)]))
    i = to
  }
  return parts
}

const near = (isOne) => (x, z) => [[0, 0], [BESIDE, 0], [-BESIDE, 0], [0, BESIDE], [0, -BESIDE]].some(([dx, dz]) => columnAt(x + dx, z + dz)?.some(isOne))
/** How high what one stands on there is, and what of the line itself is on it. */
const topAt = (x, z) => {
  const column = columnAt(x, z)
  let y = 0
  while (column && y < HEIGHT && isMaterial(kindOf(column[y])) && !isOldFence(column[y])) y++
  return y
}
const made = { fences: lines.fence.flatMap((l) => partsOf(l, near(isOldFence))), walls: lines.wall.flatMap((l) => partsOf(l, near(isOldWall))) }
const rows = (all) => all.map((l) => `    ${JSON.stringify(l)}`).join(',\n')
writeFileSync(`${ROOT}src/weat/fences.json`, `{\n  "fences": [\n${rows(made.fences)}\n  ],\n  "walls": [\n${rows(made.walls)}\n  ]\n}\n`)
for (const [k, all] of Object.entries(made)) console.log(k, all.length, Math.round(all.reduce((n, l) => { for (let i = 2; i < l.length; i += 2) n += Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]); return n }, 0)), 'm')
