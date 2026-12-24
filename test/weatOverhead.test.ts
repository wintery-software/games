import { expect, test } from 'vitest'
import { clearOf } from '@/weat/overhead'

const at = (x: number, y: number, far: number, isFirst = false) => ({ x, y, far, isFirst })

test('of two over one another the nearer is told, and one being hurt before both', () => {
  const [near, far] = [at(100, 100, 2), at(130, 105, 6)]
  expect([...clearOf([far, near])]).toEqual([near])
  const hurt = at(120, 100, 9, true)
  expect([...clearOf([near, far, hurt])]).toEqual([hurt])
})

test('those side by side, or one above another, are all told', () => {
  expect(clearOf([at(100, 100, 2), at(180, 100, 3), at(100, 120, 4)]).size).toBe(3)
})
