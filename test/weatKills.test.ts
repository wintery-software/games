import { describe, expect, test } from 'vitest'

import { GEAR } from '@/weat/gear'
import { gearModel } from '@/weat/gearModel'
import { CRITICAL_ART, KILL_ART } from '@/weat/killIcons'
import { isTold, type Kill, killerOf, killOf, killText, type Line, linesAt, partOf, type Who, withKill, withWhat } from '@/weat/kills'
import type { Means } from '@/weat/net'
import type { RobotKind } from '@/weat/robots'
import { MARK_H, MARK_W, weaponMark } from '@/weat/weaponMark'

const who = (id: string, side: Who['side'] = 'player'): Who => ({ id, name: id, side })
const ME = who('me', 'me')
const MATE = who('mate', 'mate')
const [A, B] = [who('a'), who('b')]
const GUARD = who('guard 1', 'none')
const robot = (kind: RobotKind = 'hound', id = '7'): Kill['of'] => ({ id, name: kind, side: 'none', robot: kind })
const SHOT: Means = { what: 'player', gear: 'ak47' }

describe('what a player is told of', () => {
  test('every death of a player, and of the others those of their own team’s doing', () => {
    expect(isTold(killOf(A, B, SHOT))).toBe(true)
    expect(isTold(killOf(null, B, { what: 'robot', kind: 'hound' }))).toBe(true)
    expect(isTold(killOf(GUARD, B, SHOT))).toBe(true)
    for (const of of [robot(), GUARD]) {
      expect(isTold(killOf(ME, of, SHOT))).toBe(true)
      expect(isTold(killOf(MATE, of, SHOT))).toBe(true)
      expect(isTold(killOf(A, of, SHOT))).toBe(false)
      expect(isTold(killOf(null, of, { what: 'car' }))).toBe(false)
    }
  })
  test('the part they have in it', () => {
    expect([killOf(ME, B, SHOT), killOf(A, ME, SHOT), killOf(MATE, B, SHOT), killOf(ME, ME, { what: 'player' })].map(partOf)).toEqual(['did', 'killed', null, 'killed'])
  })
})

describe('what a line shows', () => {
  const shows = (by: Who | null, means: Means, of: Kill['of'] = B) => [killerOf(killOf(by, of, means))?.name, withWhat(killOf(by, of, means))]
  test('who, with what, whom', () => {
    expect(shows(A, SHOT)).toEqual(['a', { weapon: 'ak47' }])
    expect(shows(A, { what: 'player' })).toEqual(['a', { icon: 'fists' }])
    expect(shows(A, { what: 'car' })).toEqual(['a', { icon: 'car' }])
    expect(shows(A, { what: 'carBlast' })).toEqual(['a', { icon: 'blast' }])
    expect(shows(A, { what: 'effect', effect: 'bleeding' }, robot())).toEqual(['a', { effect: 'bleeding' }])
  })
  test('their own doing, or no one’s: no one at the left', () => {
    expect(shows(B, { what: 'player' })).toEqual([undefined, { icon: 'self' }])
    expect(shows(B, { what: 'carBlast' })).toEqual([undefined, { icon: 'blast' }])
    expect(shows(null, { what: 'fall' })).toEqual([undefined, { icon: 'fall' }])
    expect(shows(null, { what: 'effect', effect: 'wire' })).toEqual([undefined, { effect: 'wire' }])
  })
  test('a robot by its kind, with what that kind does', () => {
    expect(shows(null, { what: 'robot', kind: 'hound' })).toEqual(['机器犬', { icon: 'strike' }])
    expect(shows(null, { what: 'robot', kind: 'charger' })).toEqual(['充电车', { icon: 'blast' }])
    expect(shows(null, { what: 'robot', kind: 'sprayer' })).toEqual(['喷洒机', { icon: 'spray' }])
  })
  test('in words, for who hears it', () => {
    const said = (by: Who | null, means: Means) => killText(killOf(by, B, means))
    expect(said(B, { what: 'player' })).toBe('b 被自己击倒')
    expect(said(null, { what: 'fall' })).toBe('b 从高处坠落')
    expect(said(null, { what: 'effect', effect: 'wire' })).toMatch(/^b 因.+倒下$/)
    expect(said(null, { what: 'robot', kind: 'hound' })).toBe('b 被机器犬击倒')
    expect(said(null, { what: 'car' })).toBe('b 被车辆击倒')
    expect(said(A, { what: 'car' })).toBe('a 使用车辆击倒 b')
    expect(said(A, { what: 'player' })).toBe('b 被 a 击倒')
  })
})

describe('the lines there are at once', () => {
  const all = (kills: Kill[], most?: number) => kills.reduce<Line[]>((lines, kill, i) => withKill(lines, kill, i, most), [])
  test('robots of a kind killed in one way are one line, players never', () => {
    const lines = all([killOf(ME, robot('hound', '1'), SHOT), killOf(ME, robot('hound', '2'), SHOT), killOf(MATE, robot('hound', '3'), SHOT), killOf(ME, robot('courier', '4'), SHOT), killOf(ME, robot('hound', '5'), { what: 'car' }), killOf(A, B, SHOT), killOf(A, B, SHOT)], 9)
    expect(lines.map((l) => l.n)).toEqual([2, 1, 1, 1, 1, 1])
  })
  test('with too many, robots go before players, and the player’s own last; the newest is always there', () => {
    const own = killOf(ME, B, SHOT)
    const lines = all([own, killOf(MATE, robot('hound'), SHOT), killOf(A, B, SHOT), killOf(B, A, SHOT)], 3)
    expect(lines.map((l) => l.kill.of.id)).toEqual(['b', 'b', 'a'])
    expect(lines[0].kill).toBe(own)
    expect(withKill(lines, killOf(MATE, robot('courier'), SHOT), 9, 3).at(-1)!.kill.of.robot).toBe('courier')
  })
  test('each goes by itself, the player’s own later', () => {
    const lines = all([killOf(A, B, SHOT), killOf(ME, B, SHOT)])
    expect([4000, 6000, 8000].map((now) => linesAt(lines, now).length)).toEqual([2, 1, 0])
  })
})

describe('its pictures', () => {
  test('have rows of one length, no higher than the line has room for', () => {
    for (const rows of [...Object.values(KILL_ART), CRITICAL_ART]) {
      expect(new Set(rows.map((r) => r.length)).size, rows.join('\n')).toBe(1)
      expect(rows.length).toBeLessThanOrEqual(MARK_H)
    }
  })
  test('every weapon has one of its own model, that points to the right', () => {
    for (const kind of (Object.keys(GEAR) as (keyof typeof GEAR)[]).filter((k) => ['weapon', 'gun'].includes(GEAR[k].is))) {
      const rows = weaponMark(gearModel(kind, true), GEAR[kind].is === 'gun')
      expect(rows.length, kind).toBeLessThanOrEqual(MARK_H)
      expect(rows[0].length, kind).toBeLessThanOrEqual(MARK_W)
      expect(rows.join('').split('#').length, kind).toBeGreaterThan(40)
    }
    const rows = weaponMark(gearModel('ak47', true), true)
    // (Its stock and grip are at the left and below, its barrel at the right.)
    const inks = (from: number, to: number) => rows.map((r) => r.slice(from, to)).join('').split('#').length
    expect(inks(0, 10)).toBeGreaterThan(inks(38, 48))
  })
})
