// The traffic lights (signals.ts): those the map has and no others, each on its corner, and never green both ways.

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import { expect, test } from 'vitest'

import { chunkOf, CHUNKS } from '@/weat/grid'
import { LAND_URL, readLand } from '@/weat/land'
import LANES from '@/weat/lanes.json'
import { armOf, lightOf, SIGNALS, SIGNALS_BEFORE } from '@/weat/signals'
import { survivorsLand } from '@/weat/shut'
import { isOver, solidsOf } from '@/weat/solids'

const land = survivorsLand(readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`)))))
const stands = Array.from({ length: CHUNKS * CHUNKS }, (_, c) => land.standsOf!(c)).flat()

test('stands only where the map has one, upright, each once', () => {
  const all = stands.filter((s) => s.kind === 'signal')
  expect(all.map((s) => s.signal).sort((a, b) => a! - b!)).toEqual(SIGNALS.map((_, i) => i))
  for (const s of all) {
    const of = SIGNALS[s.signal!]
    expect([s.x, s.z]).toEqual([of.x, of.z])
    expect(Number.isFinite(s.y), `${s.x},${s.z}`).toBe(true)
    expect(land.topOf(chunkOf(s.x, s.z)), `${s.x},${s.z}`).toBeGreaterThan(s.y + 5)
  }
})

test('has none of those the land was made with', () => {
  for (const at of SIGNALS_BEFORE) {
    const [x, z] = at.split(',').map(Number)
    const boxes = land.fineOf(chunkOf(x, z))?.boxes ?? []
    expect(boxes.filter((b) => b.under[0] === x % 16 && b.under[2] === z % 16)).toEqual([])
  }
})

test('has its pole off the lanes, with nothing against it', () => {
  for (const { x, z } of SIGNALS) {
    let least = Infinity
    for (const { at } of LANES as { at: number[] }[]) for (let i = 2; i < at.length; i += 2) {
      const [dx, dz] = [at[i] - at[i - 2], at[i + 1] - at[i - 1]]
      const k = Math.max(0, Math.min(1, ((x - at[i - 2]) * dx + (z - at[i - 1]) * dz) / (dx * dx + dz * dz || 1)))
      least = Math.min(least, Math.hypot(at[i - 2] + dx * k - x, at[i - 1] + dz * k - z))
    }
    expect(least, `${x},${z}`).toBeGreaterThan(1.6)
    // (Its own box, and no other's: no wreck, no wall, no barrier.)
    expect(solidsOf(land).at(Math.floor(x), Math.floor(z)).filter((s) => isOver(s, x, z)).length, `${x},${z}`).toBe(1)
  }
})

test('looks at those who come over the crossing', () => {
  for (const s of SIGNALS) {
    const others = SIGNALS.filter((o) => o.crossing === s.crossing && o !== s)
    if (others.length < 2) continue
    const [x, z] = [others.reduce((n, o) => n + o.x, 0) / others.length, others.reduce((n, o) => n + o.z, 0) / others.length]
    const { turn, long } = armOf(s)
    expect((x - s.x) * Math.cos(turn) - (z - s.z) * Math.sin(turn), `${s.x},${s.z}`).toBeGreaterThan(0)
    expect(long).toBeGreaterThan(4)
  }
})

test('goes green, yellow, red, and is never green or yellow both ways', () => {
  for (let crossing = 0; crossing < 6; crossing++) {
    const seen = [new Set<string>(), new Set<string>()]
    const next = { green: 'yellow', yellow: 'red', red: 'green' }
    let was = [lightOf(crossing, 0, 0), lightOf(crossing, 1, 0)]
    for (let ms = 0; ms < 120000; ms += 250) {
      const now = [lightOf(crossing, 0, ms), lightOf(crossing, 1, ms)]
      expect(now.filter((l) => l === 'red').length).toBeGreaterThan(0)
      now.forEach((l, i) => (seen[i].add(l), l !== was[i] && expect(l).toBe(next[was[i]])))
      was = now
    }
    for (const s of seen) expect([...s].sort()).toEqual(['green', 'red', 'yellow'])
  }
})
