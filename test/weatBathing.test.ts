import * as T from 'three'
import { describe, expect, it } from 'vitest'

import { Bathing } from '@/weat/bathing'
import { BathModel, railOf } from '@/weat/bathModel'
import type { Effects } from '@/weat/effects'

const DT = 1 / 60
/** How it goes, frame by frame; `leaveS`: when they walk off. */
function run(leaveS = Infinity) {
  const b = new Bathing()
  const all = []
  for (let s = 0; !b.isOver && s < 20; s += DT) {
    if (s >= leaveS) b.leave()
    b.step(DT)
    all.push({ s, inside: b.inside, curtain: b.curtain, water: b.water, steam: b.steam, up: b.up })
  }
  return all
}

describe('having a shower', () => {
  it('takes about eight seconds, and ends as it began', () => {
    const all = run()
    expect(all.at(-1)!.s).toBeGreaterThan(7.5)
    expect(all.at(-1)!.s).toBeLessThan(9)
    for (const k of ['inside', 'curtain', 'water'] as const) expect(all.at(-1)![k]).toBeLessThan(0.02)
  })
  it('has the curtain round them before the water, and until it is off', () => {
    for (const { water, curtain, inside } of run()) if (water > 0.1) expect(curtain).toBeGreaterThan(0.8), expect(inside).toBeGreaterThan(0.95)
  })
  it('has nothing in it jump, broken off at any time', () => {
    for (const leaveS of [Infinity, 0.2, 0.7, 1.5, 4, 7.2]) {
      const all = run(leaveS)
      for (let i = 1; i < all.length; i++) for (const k of ['inside', 'curtain', 'water', 'steam', 'up'] as const) expect(Math.abs(all[i][k] - all[i - 1][k])).toBeLessThan(0.07)
    }
    expect(run(4).at(-1)!.s).toBeLessThan(5.4)
  })
  it('hides them from every side: the curtain drawn, no gap is left between its folds', () => {
    const place = { id: 'shower', x: 0, y: 0, z: 0, turn: 0, w: 2, d: 1 }
    const bath = new BathModel(place, (g) => new T.Mesh(g))
    const b = new Bathing()
    const effects = { steam: () => {} } as unknown as Effects
    for (let s = 0; s < 4; s += DT) b.step(DT), bath.turn(DT, b, effects)
    const { position } = (bath as unknown as { curtain: T.Mesh }).curtain.geometry.attributes
    const { x0, x1, z0, z1 } = railOf(place)
    const covers = (is: (x: number, z: number) => boolean, along: 'x' | 'z', from: number, to: number) => {
      const n = position.count / 100
      const spans: [number, number][] = []
      // (Two boxes to each fold: the cloth and its band.)
      for (let i = 0; i < 100; i += 2) {
        const at = Array.from({ length: n }, (_, q) => [position.getX(i * n + q), position.getZ(i * n + q)])
        if (at.every(([x, z]) => is(x, z))) spans.push([Math.min(...at.map((p) => p[along === 'x' ? 0 : 1])), Math.max(...at.map((p) => p[along === 'x' ? 0 : 1]))])
      }
      let reached = from + 0.06
      for (const [a, z] of spans.sort((p, q) => p[0] - q[0])) if (a <= reached + 1e-4) reached = Math.max(reached, z)
      expect(reached).toBeGreaterThan(to - 0.06)
    }
    covers((_, z) => Math.abs(z - z1) < 0.09, 'x', x0, x1)
    covers((_, z) => Math.abs(z - z0) < 0.09, 'x', x0, x1)
    covers((x) => Math.abs(x - x0) < 0.09, 'z', z0, z1)
    covers((x) => Math.abs(x - x1) < 0.09, 'z', z0, z1)
  })
})
