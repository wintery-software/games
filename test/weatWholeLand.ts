// Weat's own land for the tests, out of its files (public/weat): all its parts that are kept with the code. (The others
// of the city, `city/…`, are too large for that, and are on the machine that serves them.)

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import { LAND_PARTS, PART_SIZE } from '@/weat/grid'
import { LAND_URL, LAND_URLS, readLand } from '@/weat/land'

export const PARTS_HERE = LAND_PARTS.filter((_, i) => !LAND_URLS[i].startsWith('/weat/city/'))

export async function wholeLand() {
  const land = readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`))), async (url) => new Response(readFileSync(`public${url}`)))
  await land.parts!.round(PARTS_HERE.map(([x, z]) => ({ x: x + PART_SIZE / 2, z: z + PART_SIZE / 2 })))
  return land
}

/** A lane that lies wholly in the first part, along the city's own streets: the freeways are in the others. */
export const isInFirstPart = ({ at }: { at: readonly number[] }) => at.every((v) => v >= 0 && v <= PART_SIZE)
