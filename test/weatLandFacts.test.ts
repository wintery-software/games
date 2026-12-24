// What the admin page tells of each part of Weat's land (src/weat/landFacts.json, src/weat/around.json: scripts/weat-map.py `facts`,
// scripts/weat_aerial.py), held against the land itself.

import { existsSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import AROUND from '@/weat/around.json'
import { LAND_PARTS, PART_SIZE } from '@/weat/grid'
import { LAND_URLS } from '@/weat/land'
import FACTS from '@/weat/landFacts.json'
import { NORTH_UP, toMap } from '@/weat/map'

describe('the facts of the land', () => {
  it('are told of every part, and of the file it is in', () => {
    expect(Object.keys(FACTS).toSorted()).toEqual(LAND_PARTS.map((p) => p.join()).toSorted())
    for (const [i, part] of LAND_PARTS.entries()) {
      const facts = (FACTS as Record<string, { file: string; bytes: number }>)[part.join()]
      expect(`/weat/${facts.file}`, `${part}: run scripts/weat-map.py facts`).toBe(LAND_URLS[i])
      // (The files are not in git: where they are not, there is nothing to measure.)
      const at = `public${LAND_URLS[i]}`
      if (existsSync(at)) expect(statSync(at).size, `${part}`).toBe(facts.bytes)
    }
  })
  it('lie on a photograph that holds every part', () => {
    const { x, z, w, h } = AROUND.picture
    // (It has north up, and the land lies turned from that.)
    const [left, top] = toMap(x, z, NORTH_UP)
    for (const [px, pz] of LAND_PARTS)
      for (const [a, b] of [[0, 0], [PART_SIZE, 0], [0, PART_SIZE], [PART_SIZE, PART_SIZE]]) {
        const [r, d] = toMap(px + a, pz + b, NORTH_UP)
        expect(r >= left && d >= top && r <= left + w && d <= top + h, `${px},${pz}`).toBe(true)
      }
  })
})
