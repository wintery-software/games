// The pictures of dust.py and splash.py, laid on one sheet: 8 across, the 32 of the half behind, then the 32 of the half before.
// Colours are as the square root (dark ones kept fine), and run out under what is not there, for its edges to have none but theirs.
//
//   node vfx/anycube/flipbook.mjs <the pictures' folder> <out, without its ending>

import { readdirSync } from 'node:fs'
import { join } from 'node:path'

import sharp from 'sharp'

const [from, out] = process.argv.slice(2)
const ACROSS = 8

async function read(name) {
  const { data, info } = await sharp(join(from, name)).toColourspace('rgb16').raw({ depth: 'ushort' }).toBuffer({ resolveWithObject: true })
  const px = new Uint16Array(data.buffer, data.byteOffset, data.length / 2)
  return { px: Float32Array.from(px, (v) => v / 65535), w: info.width, h: info.height }
}

/** Its colours run out, over what has next to nothing of it: each such spot takes those about it, by how much they are there. */
function spread({ px, w, h }) {
  // (Summed from the corner on, of each colour by how much is there, and of that: any square's sum is four of them.)
  const sums = new Float64Array((w + 1) * (h + 1) * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let k = 0; k < 4; k++) {
        const i = (y * w + x) * 4
        const at = (y + 1) * (w + 1) + x + 1
        sums[at * 4 + k] = (k < 3 ? px[i + k] * px[i + 3] : px[i + 3]) + sums[(at - 1) * 4 + k] + sums[(at - w - 1) * 4 + k] - sums[(at - w - 2) * 4 + k]
      }
  const rgb = new Float32Array(w * h * 3)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let r = 0; ; r = r * 2 + 1) {
        const [x0, x1, y0, y1] = [Math.max(0, x - r), Math.min(w, x + r + 1), Math.max(0, y - r), Math.min(h, y + r + 1)]
        const sum = (k) => sums[(y1 * (w + 1) + x1) * 4 + k] - sums[(y1 * (w + 1) + x0) * 4 + k] - sums[(y0 * (w + 1) + x1) * 4 + k] + sums[(y0 * (w + 1) + x0) * 4 + k]
        const there = sum(3)
        if (there <= 0.03 && r <= Math.max(w, h)) continue
        for (let k = 0; k < 3; k++) rgb[(y * w + x) * 3 + k] = there > 1e-6 ? Math.max(0, sum(k) / there) : 0
        break
      }
  return rgb
}

const names = readdirSync(from)
const count = names.filter((n) => n.startsWith('back-a-')).length
for (const side of ['a', 'b']) {
  if (!names.includes(`back-${side}-00.png`)) continue
  let sheet
  let wide = 0
  let high = 0
  for (const [h, half] of ['back', 'front'].entries())
    for (let f = 0; f < count; f++) {
      const one = await read(`${half}-${side}-${String(f).padStart(2, '0')}.png`)
      wide = one.w * ACROSS
      high = one.h * Math.ceil((count * 2) / ACROSS)
      sheet ??= new Uint8ClampedArray(wide * high * 4)
      const rgb = spread(one)
      const n = h * count + f
      const left = (n % ACROSS) * one.w
      const top = Math.floor(n / ACROSS) * one.h
      for (let y = 0; y < one.h; y++)
        for (let x = 0; x < one.w; x++) {
          const to = ((top + y) * wide + left + x) * 4
          const i = y * one.w + x
          for (let k = 0; k < 3; k++) sheet[to + k] = Math.sqrt(rgb[i * 3 + k]) * 255
          sheet[to + 3] = one.px[i * 4 + 3] * 255
        }
    }
  let picture = sharp(Buffer.from(sheet.buffer), { raw: { width: wide, height: high, channels: 4 } })
  // (How much of it is there is on the first sheet only.)
  if (side === 'b') picture = picture.removeAlpha()
  const name = `${out}${names.includes('back-b-00.png') ? `-${side}` : ''}.webp`
  // (Heat tells in the glow by its least steps: kept finer.)
  const { size } = await picture.webp({ quality: names.includes('back-b-00.png') ? 70 : 90, alphaQuality: 75, exact: true, effort: 6 }).toFile(name)
  console.log(name, wide, high, Math.round(size / 1024), 'kB')
}
