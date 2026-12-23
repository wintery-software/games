// The pictures the maps of Weat show of its land before the squares themselves are here (src/weat/map.ts): each part of
// it from straight above, a pixel to a cell, as the page draws it. To be made anew with any change to the land.
//
//   node scripts/weat-pictures.mjs      → public/weat/<part>.webp

import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'
import sharp from 'sharp'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const OF = `${ROOT}public`

const { outputFiles } = await build({
  stdin: {
    contents: `export { landFrom, LAND_URL, PICTURES } from './land'; export { survivorsLand } from './shut'; export { LandMap } from './map'; export { CHUNK, LAND_PARTS, PART_SIZE } from './grid'`,
    resolveDir: `${ROOT}src/weat`,
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
})
const { landFrom, LAND_URL, PICTURES, survivorsLand, LandMap, CHUNK, LAND_PARTS, PART_SIZE } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)

const file = async (url) => new Response(readFileSync(OF + url))
const made = await landFrom(await file(LAND_URL), file)
await made.parts.round(LAND_PARTS.map(([x, z]) => ({ x: x + PART_SIZE / 2, z: z + PART_SIZE / 2 })))
const land = survivorsLand(made)

const pictures = LAND_PARTS.map(() => new Uint8Array(PART_SIZE * PART_SIZE * 4))
const map = new LandMap(land.chunk, land.linesOf, (pixels, part, x, z) => {
  for (let row = 0; row < CHUNK; row++) pictures[part].set(pixels.subarray(row * CHUNK * 4, (row + 1) * CHUNK * 4), ((z + row) * PART_SIZE + x) * 4)
})
map.touchAll(0, 0)
map.renew(Infinity)

for (const name of readdirSync(`${OF}/weat`)) if (name.endsWith('.webp') && !PICTURES.includes(`/weat/${name}`)) rmSync(`${OF}/weat/${name}`)
for (const [i, pixels] of pictures.entries()) {
  const { size } = await sharp(pixels, { raw: { width: PART_SIZE, height: PART_SIZE, channels: 4 } }).removeAlpha().webp({ quality: 82 }).toFile(OF + PICTURES[i])
  console.log(PICTURES[i], `${(size / 1e3).toFixed(0)} KB`)
}
