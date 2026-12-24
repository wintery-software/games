// What is heard of the robots about the player: never a din, however many there are.
import { describe, expect, test } from 'vitest'

import { ROBOT_KINDS, type RobotKind } from '../src/weat/robots'
import { RobotVoices, type RobotGoing, type RobotSound } from '../src/weat/robotVoices'

const DT = 1 / 60
const EAR = { x: 0, y: 0, z: 0 }
/** So many of a kind for so long (s), and what is heard of them, when. */
function heard(kind: RobotKind, { n = 1, s = 60, v = 0, isAfter = (_t: number) => false }) {
  const all: { name: RobotSound; at: number }[] = []
  /** For how long (s) each goes on. */
  const going = new Map<RobotGoing, number>()
  let [at, seed] = [0, 7]
  const voices = new RobotVoices((name) => all.push({ name, at }), () => (seed = (seed * 16807) % 2147483647) / 2147483647)
  for (; at < s; at += DT) {
    voices.pass(DT, EAR)
    for (let id = 1; id <= n; id++) voices.turn({ id, kind, x: 0, y: 0, z: 0, v, stride: v * at * Math.PI, isAfter: isAfter(at) }, DT)
    for (const g of voices.going) going.set(g.sound, (going.get(g.sound) ?? 0) + DT)
  }
  return { all, voices, goes: (name: RobotGoing) => going.get(name) ?? 0, of: (name: RobotSound) => all.filter((h) => h.name === name) }
}

const AT = { id: 1, kind: 'humanoid', x: 0, y: 0, z: 0 } as const

describe('robots', () => {
  test('are heard to turn their joints now and then as they wander, and never all at once', () => {
    const alone = heard('humanoid', { s: 120 }).of('robot-idle')
    expect(alone.length).toBeGreaterThanOrEqual(5)
    expect(alone.length).toBeLessThanOrEqual(14)
    const crowd = heard('humanoid', { n: 30, s: 120 }).of('robot-idle')
    for (const [i, h] of crowd.entries()) if (i) expect(h.at - crowd[i - 1].at).toBeGreaterThan(2.9)
  })
  test('start once as they come after someone, and again only after a calm', () => {
    expect(heard('humanoid', { isAfter: (t) => t > 5 && Math.floor(t * 2) % 5 !== 0 }).of('robot-alert')).toHaveLength(1)
    expect(heard('humanoid', { isAfter: (t) => (t > 5 && t < 10) || t > 30 }).of('robot-alert')).toHaveLength(2)
  })
  test('are heard to run if they are hounds, and only as they run', () => {
    expect(heard('hound', { v: 3.9, s: 10, isAfter: () => true }).goes('robot-run')).toBeCloseTo(10, 0)
    expect(heard('hound', { v: 0.8 }).goes('robot-run')).toBe(0)
    expect(heard('humanoid', { v: 1.3, isAfter: () => true }).goes('robot-run')).toBe(0)
  })
  test('sound an alarm of their own kind as they come after someone', () => {
    const alarms = ROBOT_KINDS.map((kind) => heard(kind, { s: 2, isAfter: () => true }).all.map((h) => h.name).filter((name) => name.includes('alert')))
    for (const of of alarms) expect(of).toHaveLength(1)
    expect(new Set(alarms.flat()).size).toBe(ROBOT_KINDS.length)
  })
  test('warn once as a gun of the wall takes aim, however long it is after someone', () => {
    const { voices, of } = heard('sentry', { s: 0.1 })
    voices.blow('aim', { id: 1, kind: 'sentry', x: 6, y: 0, z: 0 }, 1.2)
    for (let at = 0; at < 1.2; at += DT) voices.pass(DT, EAR), voices.turn({ id: 1, kind: 'sentry', x: 6, y: 0, z: 0, v: 0, stride: 0, isAfter: true }, DT)
    expect(of('alert-sentry')).toHaveLength(1)
  })
  test('with a siren order to stop first, then wail from afar and yelp close by, for as long as it is on', () => {
    const { voices, of } = heard('patrol', { s: 0.1 })
    const goes = (isCalling: boolean, x: number, s = DT) => {
      for (let at = 0; at < s; at += DT) voices.pass(DT, EAR), voices.turn({ id: 1, kind: 'patrol', x, y: 0, z: 0, v: 0, stride: 0, isAfter: true, isCalling }, DT)
      return voices.going.map((g) => g.sound)
    }
    expect([goes(false, 30, 15), goes(true, 30), goes(true, 30, 2), goes(true, 14), goes(true, 8), goes(true, 14), goes(true, 20), goes(false, 20)]).toEqual([[], [], ['siren-wail'], ['siren-wail'], ['siren-yelp'], ['siren-yelp'], ['siren-wail'], []])
    expect(of('siren-stop')).toHaveLength(1)
    // (Off for a moment, it goes on with the pursuit; off for long, it orders again.)
    expect(goes(true, 20)).toEqual(['siren-wail'])
    expect(of('siren-stop')).toHaveLength(1)
    goes(false, 20, 15)
    expect(goes(true, 20)).toEqual([])
    expect(of('siren-stop')).toHaveLength(2)
  })
  test('are heard on their tracks and on their wheels only as they move, and on their rotors always', () => {
    expect(heard('demolisher', { v: 1, s: 10 }).goes('robot-tracks')).toBeCloseTo(10, 0)
    expect(heard('demolisher', { s: 10 }).goes('robot-tracks')).toBe(0)
    expect(heard('courier', { v: 0.8, s: 14 }).goes('robot-roll')).toBeCloseTo(14, 0)
    expect(heard('courier', { s: 14 }).goes('robot-roll')).toBe(0)
    expect(heard('sprayer', { s: 14 }).goes('robot-rotor')).toBeCloseTo(14, 0)
  })
  test('go on being heard through a moment of standing, and no longer', () => {
    const { voices } = heard('courier', { v: 0.8, s: 1 })
    const goes = (v: number, dt: number) => (voices.pass(dt, EAR), voices.turn({ id: 1, kind: 'courier', x: 0, y: 0, z: 0, v, stride: 0, isAfter: false }, dt), voices.going.length)
    expect([goes(0, 0.1), goes(0, 0.1), goes(0, 0.5), goes(0.8, 0.1)]).toEqual([1, 1, 0, 1])
  })
  test('are heard to walk on two legs as each foot falls, the heavy ones heavily, and however many there are never as one roar', () => {
    const steps = heard('humanoid', { v: 1, s: 10 }).of('robot-step').length
    expect(steps).toBeGreaterThanOrEqual(9)
    expect(steps).toBeLessThanOrEqual(10)
    expect(heard('riot', { v: 1, s: 10 }).of('robot-heavy-step').length).toBeGreaterThanOrEqual(9)
    expect(heard('humanoid', { s: 10 }).of('robot-step')).toHaveLength(0)
    expect(heard('demolisher', { v: 1, s: 10 }).of('robot-heavy-step')).toHaveLength(0)
    expect(heard('humanoid', { n: 40, v: 1, s: 10 }).of('robot-step').length).toBeLessThanOrEqual(10)
  })
  test('striking all at once are heard one at a time', () => {
    const { of, voices } = heard('humanoid', { s: 0.1 })
    for (let i = 0; i < 5; i++) voices.blow('strike', AT, 0.45)
    voices.pass(2, EAR)
    voices.blow('strike', AT, 0.45)
    expect(of('robot-attack')).toHaveLength(2)
  })
  test('with a breaker are heard as it lands, and not if they are stopped before', () => {
    const { of, voices } = heard('demolisher', { s: 0.1 })
    voices.blow('strike', { ...AT, kind: 'demolisher' }, 0.45)
    voices.pass(0.4, EAR)
    expect(of('robot-hammer')).toHaveLength(0)
    voices.pass(0.1, EAR)
    expect(of('robot-hammer')).toHaveLength(1)
    voices.pass(2, EAR)
    voices.blow('strike', { ...AT, kind: 'demolisher' }, 0.45)
    voices.stops(1)
    voices.pass(1, EAR)
    expect(of('robot-hammer')).toHaveLength(1)
  })
  test('out of earshot take no turn of one that is near', () => {
    const { of, voices } = heard('humanoid', { s: 0.1 })
    voices.blow('strike', { ...AT, x: 30 }, 0.45)
    expect(of('robot-attack')).toHaveLength(0)
    voices.blow('strike', { ...AT, x: 2 }, 0.45)
    expect(of('robot-attack')).toHaveLength(1)
  })
  test('hurt over and over, are not heard each time', () => {
    const { of, voices } = heard('humanoid', { s: 0.1 })
    for (let i = 0; i < 5; i++) voices.hurt(AT)
    expect(of('robot-hurt')).toHaveLength(1)
  })
})
