// What is heard of the zombies about the player: never a din, however many there are.
import { describe, expect, test } from 'vitest'

import type { ZombieKind } from '../src/weat/zombies'
import { ZombieVoices, type ZombieSound } from '../src/weat/zombieVoices'

const DT = 1 / 60
const EAR = { x: 0, y: 0, z: 0 }
/** So many of a kind for so long (s), and what is heard of them, when. */
function heard(kind: ZombieKind, { n = 1, s = 60, v = 0, isAfter = (_t: number) => false }) {
  const all: { name: ZombieSound; at: number }[] = []
  let [at, seed] = [0, 7]
  const voices = new ZombieVoices((name) => all.push({ name, at }), () => (seed = (seed * 16807) % 2147483647) / 2147483647)
  for (; at < s; at += DT) {
    voices.pass(DT, EAR)
    for (let id = 1; id <= n; id++) voices.turn({ id, kind, x: 0, y: 0, z: 0, v, stride: at * v * 2, isAfter: isAfter(at) }, DT)
  }
  return { all, voices, of: (name: ZombieSound) => all.filter((h) => h.name === name) }
}

describe('zombies', () => {
  test('groan now and then as they wander, and never all at once', () => {
    const alone = heard('walker', { s: 120 }).of('zombie-groan')
    expect(alone.length).toBeGreaterThanOrEqual(5)
    expect(alone.length).toBeLessThanOrEqual(14)
    const crowd = heard('walker', { n: 30, s: 120 }).of('zombie-groan')
    for (const [i, h] of crowd.entries()) if (i) expect(h.at - crowd[i - 1].at).toBeGreaterThan(2.9)
  })
  test('growl once as they come after someone, and again only after a calm', () => {
    expect(heard('walker', { isAfter: (t) => t > 5 && Math.floor(t * 2) % 5 !== 0 }).of('zombie-alert')).toHaveLength(1)
    expect(heard('walker', { isAfter: (t) => (t > 5 && t < 10) || t > 30 }).of('zombie-alert')).toHaveLength(2)
  })
  test('snarl while they run one down, if they are runners; no other does', () => {
    const { of } = heard('runner', { v: 3.9, isAfter: () => true })
    expect(of('zombie-snarl').length).toBeGreaterThanOrEqual(7)
    expect(of('zombie-snarl').length).toBeLessThanOrEqual(14)
    expect(of('zombie-alert')).toHaveLength(0)
    expect(heard('walker', { v: 1.3, isAfter: () => true }).of('zombie-snarl')).toHaveLength(0)
  })
  test('are heard to step if they are brutes and to drag themselves if they crawl, only as they move', () => {
    expect(heard('brute', { v: 1, s: 10 }).of('zombie-brute-step').length).toBeGreaterThan(4)
    expect(heard('brute', { s: 10 }).of('zombie-brute-step')).toHaveLength(0)
    expect(heard('crawler', { v: 0.8, s: 14 }).of('zombie-drag')).toHaveLength(10)
    expect(heard('crawler', { s: 14 }).of('zombie-drag')).toHaveLength(0)
  })
  test('striking all at once are heard one at a time', () => {
    const { of, voices } = heard('walker', { s: 0.1 })
    for (let i = 0; i < 5; i++) voices.blow('strike', { x: 0, y: 0, z: 0 })
    voices.pass(2, EAR)
    voices.blow('strike', { x: 0, y: 0, z: 0 })
    voices.blow('scream', { x: 0, y: 0, z: 0 })
    expect(of('zombie-attack')).toHaveLength(2)
    expect(of('zombie-scream')).toHaveLength(1)
  })
  test('out of earshot take no turn of one that is near', () => {
    const { of, voices } = heard('walker', { s: 0.1 })
    voices.blow('strike', { x: 30, y: 0, z: 0 })
    expect(of('zombie-attack')).toHaveLength(0)
    voices.blow('strike', { x: 2, y: 0, z: 0 })
    expect(of('zombie-attack')).toHaveLength(1)
  })
  test('hurt over and over, are not heard each time', () => {
    const { of, voices } = heard('walker', { s: 0.1 })
    for (let i = 0; i < 5; i++) voices.hurt({ id: 1, x: 0, y: 0, z: 0 })
    expect(of('zombie-hurt')).toHaveLength(1)
  })
})
