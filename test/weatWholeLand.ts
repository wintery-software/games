// Weat's own land for the tests, out of its files (public/weat): all its parts.

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import { LAND_PARTS, PART_SIZE } from '@/weat/grid'
import { LAND_URL, readLand } from '@/weat/land'

export async function wholeLand() {
  const land = readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`))), async (url) => new Response(readFileSync(`public${url}`)))
  await land.parts!.round(LAND_PARTS.map(([x, z]) => ({ x: x + PART_SIZE / 2, z: z + PART_SIZE / 2 })))
  return land
}
