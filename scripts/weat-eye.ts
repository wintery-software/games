// A picture of one of Weat's assets, drawn on the processor alone, in plain colours with a sun and its shadows: for
// scripts/weat-asset-maker.mjs, which bundles this with the game's code as it is in a worktree, and runs it allowed to read
// that worktree and to write its one file, and nothing else.
//
//   node --permission … <bundle> <worktree> <view as JSON (src/weat/assets.ts)> <file>: `W H` and then the pixels (RGB)

import { readFileSync, writeFileSync } from 'node:fs'
import type { BufferGeometry } from 'three'
import type { View } from '@/weat/assets'
import { bake } from '@/weat/carBake'
import { buildChunk, TINT_MAX } from '@/weat/chunk'
import { doorsOf } from '@/weat/doors'
import { drawWallSigns, entranceModel } from '@/weat/entrances'
import { gearModel, isLong } from '@/weat/gearModel'
import { chunkOf, Grid, isInside } from '@/weat/grid'
import { iconOf } from '@/weat/iconList'
import { landFrom, LAND_URL } from '@/weat/land'
import { Builder } from '@/weat/model'
import type { DropKind } from '@/weat/net'
import { buildRoom } from '@/weat/roomModel'
import { FLOOR_Y, originOf } from '@/weat/rooms'
import { PLACES, planOf } from '@/weat/rooms/all'
import { withPits } from '@/weat/scar'
import { survivorsLand } from '@/weat/shut'
import { solidsOf } from '@/weat/solids'

const [ROOT, ASKED, OUT] = process.argv.slice(2)
const view = JSON.parse(ASKED) as View
const [W, H, FINER] = [1200, 750, 2]
type V3 = [number, number, number]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V3) => a.map((v) => v / Math.hypot(...a)) as V3

/** What is drawn: corners, three to a triangle, with their normals and colours. */
const at: V3[] = [], normals: V3[] = [], colours: V3[] = []
const add = (g: BufferGeometry, tint = 1) => {
  const { position: p, normal: n, color: c } = g.attributes
  const count = g.index ? g.index.count : (p?.count ?? 0)
  for (let i = 0; i < count; i++) {
    const j = g.index ? g.index.getX(i) : i
    at.push([p.getX(j), p.getY(j), p.getZ(j)])
    normals.push([n.getX(j), n.getY(j), n.getZ(j)])
    colours.push([c.getX(j) * tint, c.getY(j) * tint, c.getZ(j) * tint])
  }
}
/** The middle of what there is, and how much of it there is to each side. */
const bounds = () => {
  const [low, high] = [Math.min, Math.max].map((f) => [0, 1, 2].map((k) => at.reduce((m, p) => f(m, p[k]), f === Math.min ? Infinity : -Infinity)))
  return { middle: low.map((v, k) => (v + high[k]) / 2) as V3, size: low.map((v, k) => high[k] - v) as V3 }
}

/** `half`: how much is seen to each side of `middle`; `turn` and `down`: which way it is looked, from the north and from level (degrees); `isLaid`: with what is up at the left. */
type Eye = { middle: V3; half: number; turn: number; down: number; isLaid?: boolean }
async function scene(): Promise<Eye> {
  if ('gear' in view) {
    add(gearModel(view.gear as DropKind))
    const { middle, size } = bounds()
    // (A weapon stands on its grip, what it is seen by to its side.)
    const isLaid = isLong(view.gear as DropKind)
    return { middle, half: Math.max(size[0], size[1] * (isLaid ? 1 : 1.6), size[2]) * 0.62, turn: size[2] > size[0] ? 65 : 25, down: isLaid ? 0 : 18, isLaid }
  }
  if ('room' in view) {
    const plan = planOf(view.room)
    const { inside, walls } = buildRoom(plan, 0)
    const { turn = 0, near } = view
    add(inside.geometry())
    const { middle, size } = bounds()
    // (The walls it is looked over are left out.)
    for (const [side, faces] of [['north', 0], ['west', 90], ['south', 180], ['east', 270]] as const) if (Math.cos(((turn - faces) * Math.PI) / 180) > -0.1) add(walls[side].geometry())
    if (near) return { middle: [originOf(0).x + near[0], FLOOR_Y + near[1], originOf(0).z + near[2]], half: near[3], turn, down: 15 }
    return { middle, half: Math.max(size[0], size[2] * 1.4) * 0.55, turn, down: 40 }
  }
  if (!('land' in view)) throw new Error('no view')
  const [x, z, half, turn] = view.land
  const file = async (url: string) => new Response(readFileSync(`${ROOT}/public${url}`))
  const made = await landFrom(await file(LAND_URL), file)
  await made.parts?.round([{ x, z }])
  const land = survivorsLand(made)
  const grid = new Grid((c) => withPits(land, c), solidsOf(land))
  const seen = new Set<number>()
  for (let a = -half * 2; a <= half * 2; a += 8) for (let b = -half * 2; b <= half * 2; b += 8) if (isInside(x + a, 0, z + b)) seen.add(chunkOf(x + a, z + b))
  for (const c of seen) {
    const model = buildChunk(grid, c, land.linesOf(c), land.fineOf(c), { all: land.tones, trims: land.trims }, { chunk: land.chunk, fineOf: land.fineOf, scarOf: land.pitsOf ?? (() => null) } as never, land.standsOf?.(c) ?? [], land.grimeOf?.(c))
    add(model.land, TINT_MAX)
    add(model.things)
  }
  add(entranceModel(land, doorsOf(land, PLACES).filter((d) => Math.hypot(d.x - x, d.z - z) < half * 3)).model.geometry())
  const signs = new Builder(1)
  drawWallSigns(signs, land)
  add(signs.geometry())
  return { middle: [x, grid.floorUnder(x, z, 63) + half * 0.35, z], half, turn, down: 12 }
}

function draw({ middle, half, turn, down, isLaid }: Eye) {
  const [t, e] = [turn, down].map((d) => (d * Math.PI) / 180)
  const ahead: V3 = [-Math.sin(t) * Math.cos(e), -Math.sin(e), -Math.cos(t) * Math.cos(e)]
  const level: V3 = [Math.cos(t), 0, -Math.sin(t)]
  const over = cross(level, ahead)
  const [right, up] = isLaid ? [over.map((v) => -v) as V3, level] : [level, over]
  // (The sun stands behind the one who looks, to the left.)
  const sun = unit([0, 1, 2].map((c) => up[c] * 0.9 - right[c] * 0.6 - ahead[c] * 0.6) as V3)
  const sunRight = unit(cross(up, sun))
  const sunUp = cross(sun, sunRight)
  const [w, h, q] = [W * FINER, H * FINER, 4096]
  const [k, s] = [w / (2 * half), q / (6 * half)]
  const depth = new Float32Array(w * h).fill(Infinity)
  const [first, lit] = [new Int32Array(w * h).fill(-1), new Float32Array(q * q).fill(Infinity)]
  const spread = (P: V3[], W: number, H: number, put: (i: number, z: number) => void) => {
    const [a, b, c] = P
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (Math.abs(area) < 1e-9) return
    const [xs, ys] = [P.map((p) => p[0]), P.map((p) => p[1])]
    for (let y = Math.max(0, Math.ceil(Math.min(...ys) - 0.5)); y <= Math.min(H - 1, Math.max(...ys) - 0.5); y++)
      for (let x = Math.max(0, Math.ceil(Math.min(...xs) - 0.5)); x <= Math.min(W - 1, Math.max(...xs) - 0.5); x++) {
        const u = ((b[0] - x - 0.5) * (c[1] - y - 0.5) - (b[1] - y - 0.5) * (c[0] - x - 0.5)) / area
        const v = ((c[0] - x - 0.5) * (a[1] - y - 0.5) - (c[1] - y - 0.5) * (a[0] - x - 0.5)) / area
        if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) put(y * W + x, u * a[2] + v * b[2] + (1 - u - v) * c[2])
      }
  }
  const onSun = (p: V3): V3 => [q / 2 + dot(p, sunRight) * s, q / 2 + dot(p, sunUp) * s, -dot(p, sun)]
  for (let i = 0; i + 2 < at.length; i += 3) {
    const P = [0, 1, 2].map((j) => at[i + j].map((v, a) => v - middle[a]) as V3)
    spread(P.map((p): V3 => [w / 2 + dot(p, right) * k, h / 2 - dot(p, up) * k, dot(p, ahead)]), w, h, (j, z) => void (z < depth[j] && ((depth[j] = z), (first[j] = i))))
    spread(P.map(onSun), q, q, (j, z) => void (z < lit[j] && (lit[j] = z)))
  }
  const out = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const sum: V3 = [0, 0, 0]
      for (let n = 0; n < FINER * FINER; n++) {
        const [px, py] = [x * FINER + (n % FINER), y * FINER + Math.floor(n / FINER)]
        const j = py * w + px
        const i = first[j]
        if (i < 0) {
          for (const c of [0, 1, 2]) sum[c] += [0.36, 0.42, 0.48][c]
          continue
        }
        let normal = normals[i]
        if (dot(normal, ahead) > 0) normal = normal.map((v) => -v) as V3
        const [sx, sy] = [(px + 0.5 - w / 2) / k, (h / 2 - py - 0.5) / k]
        const [a, b, z] = onSun([0, 1, 2].map((c) => right[c] * sx + up[c] * sy + ahead[c] * depth[j]) as V3)
        const isLit = (lit[Math.floor(b) * q + Math.floor(a)] ?? Infinity) > z - half * 0.008
        const light = (isLit ? Math.max(0, dot(normal, sun)) * 1.5 : 0) + 0.42 + 0.18 * dot(normal, up)
        for (const c of [0, 1, 2]) sum[c] += colours[i][c] * light
      }
      for (const c of [0, 1, 2]) out[(y * W + x) * 3 + c] = Math.min(255, 255 * Math.min(1, sum[c] / (FINER * FINER)) ** (1 / 2.2))
    }
  return { width: W, height: H, data: out }
}

/** An icon in the middle, as large as it goes; the text's own colour as white, a colour of the page's styles by what stands for it. */
function enlarged(asset: string) {
  const icon = iconOf(asset, readFileSync(`${ROOT}/src/components/weatIcons.ts`, 'utf8'))
  if (!icon) throw new Error('no such icon')
  const px = Math.floor((H * 0.8) / Math.max(icon.w, icon.h))
  const [left, top] = [(W - icon.w * px) >> 1, (H - icon.h * px) >> 1]
  const data = Buffer.alloc(W * H * 3, 0x17)
  icon.inks.forEach((ink, i) => {
    if (!ink) return
    const colour = Buffer.from(/#([0-9a-f]{6})/i.exec(ink)?.[1] ?? 'ffffff', 'hex')
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) colour.copy(data, ((top + Math.floor(i / icon.w) * px + y) * W + left + (i % icon.w) * px + x) * 3)
  })
  return { width: W, height: H, data }
}

const { width, height, data } = 'paint' in view ? bake() : 'icon' in view ? enlarged(view.icon) : draw(await scene())
writeFileSync(OUT, Buffer.concat([Buffer.from(`${width} ${height}\n`), data]))
