import { describe, expect, it } from 'vitest'

import { Roads, type Road, type Route } from '@/weat/roads'
import ROADS from '@/weat/roads.json'
import { BLOCK, FLOOR, ground, whole } from './weatStreets'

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

describe('the streets of the map', () => {
  it('lead on into streets that begin where they end', () => {
    for (const r of ROADS as Road[]) {
      const [x, z] = r.at.slice(-2)
      for (const to of r.to) {
        const [a, b] = (ROADS as Road[])[to].at
        expect(Math.hypot(a - x, b - z)).toBeLessThan(60)
      }
    }
  })
})
