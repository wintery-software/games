import { describe, expect, it } from 'vitest'

import { isWithinCordon } from '@/weat/cordon'
import { Grid, HEIGHT } from '@/weat/grid'
import { LANDMARKS } from '@/weat/landmarks'
import { Roads, type Road, type Route } from '@/weat/roads'
import ROADS from '@/weat/roads.json'
import { withPits } from '@/weat/scar'
import { survivorsLand } from '@/weat/shut'
import { solidsOf } from '@/weat/solids'
import { BLOCK, FLOOR, ground, whole } from './weatStreets'
import { isHere, wholeLand } from './weatWholeLand'

const told = (r: Route | null) => r?.steps.map((s) => `${s.turn}${s.name ? ` ${s.name}` : ''}`)

describe('the way by car', () => {
  it('goes by the streets, and tells each turn', () => {
    const r = whole(new Roads(BLOCK).route(ground(), { x: 150, z: 102, y: FLOOR, facing: Math.PI / 2 }, { x: 200, z: 198 }))
    expect(told(r)).toEqual(['right East Lane', 'right Second Street', 'arrive'])
    expect(r!.dots[0]).toMatchObject({ at: 0 })
    expect(r!.steps[0].at).toBeGreaterThan(125)
    expect(r!.steps[0].at).toBeLessThan(150)
    expect(r!.length).toBeGreaterThan(300)
    expect(r!.length).toBeLessThan(340)
  })
  it('goes round where nothing gets by', () => {
    const roads = new Roads(BLOCK)
    const from = { x: 150, z: 102, y: FLOOR, facing: Math.PI / 2 }
    const wall = ground([[285, 140, 315, 142]])
    expect(told(whole(roads.route(wall, from, { x: 200, z: 198 })))).not.toContain('right East Lane')
  })
  it('makes no turn that may not be made', () => {
    const only = BLOCK.map((r) => ({ ...r, to: r.name === 'First Street' ? r.to.filter((i) => BLOCK[i].name !== 'East Lane') : r.to }))
    const r = whole(new Roads(only).route(ground(), { x: 250, z: 102, y: FLOOR, facing: Math.PI / 2 }, { x: 302, z: 150 }))
    expect(r!.steps.map((s) => s.name)).not.toEqual(['East Lane', null])
  })
  it('keeps clear of where they turned back from', () => {
    const from = { x: 150, z: 102, y: FLOOR, facing: Math.PI / 2 }
    const r = whole(new Roads(BLOCK).route(ground(), from, { x: 200, z: 198 }, { shunned: [{ x: 298, z: 150 }] }))
    expect(told(r)).not.toContain('right East Lane')
  })
})

describe('the streets of the map', async () => {
  it('lead on into streets that begin where they end', () => {
    for (const r of ROADS as Road[]) {
      const [x, z] = r.at.slice(-2)
      for (const to of r.to) {
        const [a, b] = (ROADS as Road[])[to].at
        expect(Math.hypot(a - x, b - z)).toBeLessThan(60)
      }
    }
  })
  const land = survivorsLand(await wholeLand())
  const grid = new Grid((c) => withPits(land, c), solidsOf(land))
  const roads = new Roads()
  const from = { x: 387, z: 172, y: grid.floorUnder(387, 172, HEIGHT), facing: 1.2 }
  const by = (id: string) => whole(roads.route(grid, from, LANDMARKS.find((l) => l.id === id)!.to))!
  it('are clear, all of them, as the land was made', () => {
    // (One that is not goes among SHUT in scripts/weat_roads.py: play.ts takes them all for clear where nothing has changed since.)
    // (But where the wall round the land shuts them, and beyond it.)
    expect(roads.shutOn(grid, (x, z) => !isHere(x, z, 8)).filter(({ x, z }) => isWithinCordon(x, z, 8))).toEqual([])
  }, 120_000)
  it('lead no one through the wall round the land', () => {
    for (const l of LANDMARKS)
      for (const { x, z } of whole(roads.route(grid, from, l.to, { isAsMade: () => true }))?.dots ?? []) expect(isWithinCordon(x, z), `${x} ${z}`).toBe(true)
  })
  it('lead to the places there are', () => {
    expect(by('mcdonalds').steps.map((s) => s.name).slice(0, 2)).toEqual(['West Brokaw Road', 'Coleman Avenue'])
    for (const id of ['costco', 'costco-gas', 'orlo', 'alba', 'aid', 'reeds', 'police', 'station']) expect(by(id).steps.at(-1)!.turn, id).toBe('arrive')
  })
})
