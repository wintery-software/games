// The pictures the maps of Weat show of its land before the squares themselves are here (src/weat/map.ts): each part of
// it from straight above, a pixel to a cell, as the page draws it. To be made anew with any change to the land.
//
//   node scripts/weat-pictures.mjs      → public/weat/<part>.webp, and one of all of it, a quarter as fine: <all>.webp (land.json, `whole`)

import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'
import sharp from 'sharp'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const OF = `${ROOT}public`

const { outputFiles } = await build({
  stdin: {
    contents: `export { landFrom, LAND_URL, PICTURES } from './land'; export { survivorsLand } from './shut'; export { LandMap } from './map'; export { CHUNK, LAND_FROM, LAND_PARTS, LAND_TO, PART_SIZE, PART_SQUARES } from './grid'`,
    resolveDir: `${ROOT}src/weat`,
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
})
const { landFrom, LAND_URL, PICTURES, survivorsLand, LandMap, CHUNK, LAND_FROM, LAND_PARTS, LAND_TO, PART_SIZE, PART_SQUARES } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)

const file = async (url) => new Response(readFileSync(OF + url))
const made = await landFrom(await file(LAND_URL), file)
const land = survivorsLand(made)

const SMALLER = 4
const small = PART_SIZE / SMALLER
const pieces = []
const written = new Set()
for (const [i, [x0, z0]] of LAND_PARTS.entries()) {
  // (With the parts round it, as far as what stands in them shows in it; those farther off go again.)
  const about = [0, 0.5, 1].flatMap((u) => [0, 0.5, 1].map((v) => ({ x: x0 + u * PART_SIZE, z: z0 + v * PART_SIZE })))
  made.parts.tend(about)
  await made.parts.round(about)
  const all = new Uint8Array(PART_SIZE * PART_SIZE * 4)
  const map = new LandMap(land.chunk, land.linesOf, (pixels, part, x, z) => {
    if (part === i) for (let row = 0; row < CHUNK; row++) all.set(pixels.subarray(row * CHUNK * 4, (row + 1) * CHUNK * 4), ((z + row) * PART_SIZE + x) * 4)
  })
  for (let c = 0; c < PART_SQUARES; c++) map.touchSquare(i * PART_SQUARES + c)
  map.renew(Infinity)
  const picture = sharp(all, { raw: { width: PART_SIZE, height: PART_SIZE, channels: 4 } }).removeAlpha()
  const { size } = await picture.clone().webp({ quality: 82 }).toFile(OF + PICTURES[i])
  written.add(PICTURES[i])
  pieces.push({ input: await picture.clone().resize(small, small).png().toBuffer(), left: (x0 - LAND_FROM[0]) / SMALLER, top: (z0 - LAND_FROM[1]) / SMALLER })
  console.log(PICTURES[i], `${(size / 1e3).toFixed(0)} KB`)
}

const [width, height] = LAND_TO.map((v, i) => (v - LAND_FROM[i]) / SMALLER)
const whole = await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(pieces).webp({ quality: 80 }).toBuffer()
const name = `${createHash('sha256').update(whole).digest('hex').slice(0, 12)}.webp`
writeFileSync(`${OF}/weat/${name}`, whole)
written.add(`/weat/${name}`)
const told = `${ROOT}src/weat/land.json`
writeFileSync(told, readFileSync(told, 'utf8').replace(/^(\{\n  "file": "[^"]*",)(\n  "whole": "[^"]*",)?/, `$1\n  "whole": "${name}",`))
console.log(name, `${(whole.length / 1e3).toFixed(0)} KB`)
for (const old of readdirSync(`${OF}/weat`)) if (old.endsWith('.webp') && !written.has(`/weat/${old}`)) rmSync(`${OF}/weat/${old}`)
