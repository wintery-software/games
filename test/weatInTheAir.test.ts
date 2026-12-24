import { type InstancedMesh, Vector3 } from 'three'
import { expect, it } from 'vitest'

import { Effects } from '@/weat/effects'

const UP = new Vector3(0, 1, 0)
const drawn = (e: Effects) => e.group.children.filter((o): o is InstancedMesh => 'isInstancedMesh' in o).map((o) => (o.visible ? o.count : 0))

it('draws of chips, smoke and fire no more than are in the air', () => {
  const e = new Effects()
  expect(drawn(e)).toEqual([0, 0, 0])
  e.wound(0, 0, 0, 0)
  e.sparks(0, 1, 0, 0)
  e.move(0.01, UP, 20, 1)
  expect(drawn(e)).toEqual([5, 0, 4])
  // (Smoke comes a moment after what it is of.)
  e.thud(0, 0, 0)
  e.move(0.24, UP, 20, 1)
  expect(drawn(e)[1]).toBe(12)
  for (let i = 0; i < 40; i++) e.move(0.1, UP, 20, 1)
  expect(drawn(e)).toEqual([0, 0, 0])
})

it('has one of each kind to be drawn, before anything happens', () => {
  const e = new Effects()
  e.all(0, 0, 0)
  expect(drawn(e).every((n) => n > 0)).toBe(true)
  e.clear()
  expect(drawn(e)).toEqual([0, 0, 0])
})
