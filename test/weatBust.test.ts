import { MeshBasicMaterial } from 'three'
import { expect, it } from 'vitest'

import { bustSitters, living } from '@/weat/bust'
import { ROLES } from '@/weat/tips'

it('has as many pictures of each who serves as there are poses, in two shapes: eyes open and shut', () => {
  for (const role of ROLES) {
    const shapes = bustSitters({ role, id: 'staff reeds 1-0' }, new MeshBasicMaterial()).map(({ mesh }) => mesh.geometry)
    expect([shapes.length, new Set(shapes).size]).toEqual([16, 2])
  }
})
it('breathes, blinks and looks about by itself, and nods or shakes the head while it speaks', () => {
  const life = living()
  const framesFrom = (from: number, s: number) => new Set(Array.from({ length: s * 20 }, (_, i) => life.frameAt(from + i / 20)))
  const idle = framesFrom(0, 120)
  expect([...idle].every((f) => f >= 0 && f < 16)).toBe(true)
  // (Every one but the four of a nod.)
  expect(idle.size).toBe(12)
  life.speak(200, 6, false)
  expect([...framesFrom(200, 0.7)].some((f) => !idle.has(f))).toBe(true)
  life.speak(300, 6, true)
  expect([...framesFrom(300, 0.7)].every((f) => idle.has(f))).toBe(true)
})
