// Weat's own land for the tests, out of its files (public/weat): all its parts that are kept with the code. (The others
// of the city, `city/…`, are too large for that, and are on the machine that serves them.)

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import { LAND_PARTS, PART_SIZE, PART_SQUARES } from '@/weat/grid'
import { type Land, LAND_URL, LAND_URLS, readLand } from '@/weat/land'

export const PARTS_HERE = LAND_PARTS.filter((_, i) => !LAND_URLS[i].startsWith('/weat/city/'))

/** Whether (x, z) is on one of them, and so far from its edges (m). */
export const isHere = (x: number, z: number, by = 0) => PARTS_HERE.some(([x0, z0]) => x >= x0 + by && x < x0 + PART_SIZE - by && z >= z0 + by && z < z0 + PART_SIZE - by)

/** The numbers of their squares. */
export const SQUARES_HERE = LAND_PARTS.flatMap((_, i) => (LAND_URLS[i].startsWith('/weat/city/') ? [] : Array.from({ length: PART_SQUARES }, (_, c) => i * PART_SQUARES + c)))

/** What of the city's lanes lies on them, from one end to the other. */
export const isLaneHere = ({ at }: { at: readonly number[] }) => at.every((x, i) => i % 2 || isHere(x, at[i + 1]))

export async function wholeLand() {
  const land = readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`))), async (url) => new Response(readFileSync(`public${url}`)))
  await land.parts!.round(PARTS_HERE.map(([x, z]) => ({ x: x + PART_SIZE / 2, z: z + PART_SIZE / 2 })))
  // (It ends where they do: no square waits for the part beside it, and no road leads into one.)
  land.parts!.isReady = (c) => land.parts!.isHere(Math.floor(c / PART_SQUARES))
  return { ...land, roads: land.roads.filter(([x, z]) => isHere(x, z)) }
}
/** Its squares, those that wait for a part that is not here not known, as in the game. */
export const squaresHere = (land: Land) => (c: number) => (land.parts?.isReady(c) === false ? null : land.chunk(c))

/** A lane that lies wholly in the first part, along the city's own streets: the freeways are in the others. */
export const isInFirstPart = ({ at }: { at: readonly number[] }) => at.every((v) => v >= 0 && v <= PART_SIZE)
