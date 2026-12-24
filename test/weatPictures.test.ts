// The pictures of the land from above (public/weat/*.webp, by scripts/weat-pictures.mjs) that the maps show where nothing
// has changed: they are of the land as it is made now.

import { readFileSync } from 'node:fs'

import sharp from 'sharp'
import { expect, it } from 'vitest'

import { CHUNK, chunkOf, LAND_PARTS, PART_SIZE } from '@/weat/grid'
import { LAND_URL, landFrom, PICTURES } from '@/weat/land'
import { LandMap } from '@/weat/map'
import { survivorsLand } from '@/weat/shut'

import { PARTS_HERE } from './weatWholeLand'

/** So many squares of each part are looked at, along each way. */
const LOOKS = 6
/** How far a colour of theirs may be off (of 255), all of a square's together: they are packed small, and lose a little. */
const OFF_MOST = 20

const file = async (url: string) => new Response(readFileSync(`public${url}`))

it('shows every part of the land as the page would draw it (if not: node scripts/weat-pictures.mjs)', async () => {
  const made = await landFrom(await file(LAND_URL), file)
  await made.parts!.round(PARTS_HERE.map(([x, z]) => ({ x: x + PART_SIZE / 2, z: z + PART_SIZE / 2 })))
  const land = survivorsLand(made)
  const pictures = await Promise.all(PICTURES.slice(0, PARTS_HERE.length).map((url) => sharp(`public${url}`).removeAlpha().raw().toBuffer()))
  const seen: string[] = []
  let n = 0
  const map = new LandMap(land.chunk, land.linesOf, (pixels, part, x, z) => {
    let off = 0
    for (let i = 0; i < CHUNK ** 2; i++) for (let q = 0; q < 3; q++) off += Math.abs(pixels[i * 4 + q] - pictures[part][((z + Math.floor(i / CHUNK)) * PART_SIZE + x + (i % CHUNK)) * 3 + q])
    n++
    if (off / CHUNK ** 2 / 3 > OFF_MOST) seen.push(`${LAND_PARTS[part].map((v, i) => v + [x, z][i]).join()}: ${(off / CHUNK ** 2 / 3).toFixed(0)}`)
  }, () => true)
  for (const [x, z] of PARTS_HERE) for (let i = 0; i < LOOKS; i++) for (let k = 0; k < LOOKS; k++) map.touchSquare(chunkOf(x + ((i + 0.5) * PART_SIZE) / LOOKS, z + ((k + 0.5) * PART_SIZE) / LOOKS))
  map.renew(Infinity)
  expect(n).toBeGreaterThan(PARTS_HERE.length * LOOKS ** 2)
  expect(seen).toEqual([])
})
