import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { CHAT_BURST, CHAT_EVERY_S, CHAT_MAX, cleanText, Pace } from '@/weat/chat'
import { NEAR_R } from '@/weat/alliance'
import { type Here, type Kept, World } from '@/weat/game'
import { newStack } from '@/weat/gear'
import { HEIGHT } from '@/weat/grid'
import type { FromWorld } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import { loadOf } from '@/weat/stats'
import { INVITE_S, TEAM_MAX } from '@/weat/teams'
import { VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const NOON = Date.UTC(2026, 11, 21, 20)
const make = (kept?: Kept, now = () => NOON) => new World(sandbox, VILLAGE, kept, () => 0.5, now, undefined, { isBuildable: false, hasRobots: false })
const [X, Z] = [47.5, 47.5]
/** What each has been told since the last time. */
const told = (w: World) => {
  const { all, each } = w.drain()
  expect(JSON.stringify(all)).not.toContain('"chat"')
  return each
}
type Chat = Extract<FromWorld, { t: 'chat' }>
const chats = (w: World) => told(w).flatMap(({ to, msg }) => (msg.t === 'chat' ? [[to, (msg as Chat).channel, (msg as Chat).name, (msg as Chat).text].join(' ')] : []))
const teamUp = (w: World, by: string, to: string) => (w.hear(by, { t: 'invite', id: to }), w.hear(to, { t: 'answer', id: by, isYes: true }))
const crowd = (w: World, ...ids: string[]) => ids.map((id) => Object.assign(w.join(id, id.toUpperCase()), { x: X, z: Z, y: w.grid.floorUnder(X, Z, HEIGHT), sparedUntil: 0 }) as Here)

describe('what is said', () => {
  test('one line, nothing unseen in it, no longer than may be', () => {
    expect(cleanText('  你好\n\t世界  ')).toBe('你好 世界')
    expect(cleanText('a‮b​c\u0000')).toBe('abc')
    expect(cleanText('<b>x</b>')).toBe('<b>x</b>')
    expect(cleanText('👨‍👩‍👧')).toBe('👨‍👩‍👧')
    for (const none of ['', '  ', '​', '‍‍', 'ㅤ']) expect(cleanText(none)).toBe('')
    expect([...cleanText('😀'.repeat(300))]).toHaveLength(CHAT_MAX)
  })
  test('so many at once, then one every so often', () => {
    const p = new Pace(2, 3)
    expect([0, 0, 0, 2, 3, 4, 100, 100, 100].map((t) => p.take(t))).toEqual([true, true, false, false, true, false, true, true, false])
  })
})

describe('who hears it', () => {
  test('the city: all; near: those within 500 m of one another, by the door of the room they are in', () => {
    const w = make()
    const [a, b, c] = crowd(w, 'a', 'b', 'c')
    b.x = a.x + NEAR_R
    c.x = a.x + NEAR_R + 0.5
    told(w)
    w.hear('a', { t: 'chat', channel: 'near', text: '嗨' })
    expect(chats(w)).toEqual(['a near A 嗨', 'b near A 嗨'])
    w.hear('a', { t: 'chat', channel: 'city', text: '嗨' })
    expect(chats(w)).toHaveLength(3)
    // In a room, which lies far off the land.
    a.inside = { place: 'x', slot: 0, out: { x: a.x, y: 0, z: a.z, facing: 0 } }
    a.x += 5000
    w.hear('b', { t: 'chat', channel: 'near', text: '在' })
    expect(chats(w)).toEqual(['a near B 在', 'b near B 在', 'c near B 在'])
  })
  test('the team: its own, however far; with none, no one', () => {
    const w = make()
    const [, b] = crowd(w, 'a', 'b', 'c')
    b.x += 900
    w.hear('a', { t: 'chat', channel: 'team', text: '嗨' })
    expect(told(w).at(-1)).toEqual({ to: 'a', msg: { t: 'no', said: ['weat.no.noTeam'] } })
    teamUp(w, 'a', 'b')
    told(w)
    w.hear('a', { t: 'chat', channel: 'team', text: '嗨' })
    expect(chats(w)).toEqual(['a team A 嗨', 'b team A 嗨'])
  })
  test('nonsense is not heard, nor too much at once', () => {
    const w = make()
    crowd(w, 'a')
    told(w)
    for (const m of [{ channel: 'all', text: 'x' }, { channel: 'city' }, { channel: 'city', text: 5 }, { channel: 'city', text: ' ' }]) w.hear('a', { t: 'chat', ...m } as never)
    expect(told(w)).toEqual([])
    for (let i = 0; i < 20; i++) w.hear('a', { t: 'chat', channel: 'city', text: `${i}` })
    const all = told(w)
    expect(all.filter((e) => e.msg.t === 'chat')).toHaveLength(CHAT_BURST + 1)
    expect(all.at(-1)!.msg).toEqual({ t: 'no', said: ['weat.no.chatTooOften'] })
    for (let i = 0; i < CHAT_EVERY_S * 10 + 1; i++) w.tick(0.1)
    told(w)
    w.hear('a', { t: 'chat', channel: 'city', text: '又' })
    expect(chats(w)).toHaveLength(1)
  })
})

describe('teams', () => {
  const teamOf = (w: World, id: string) => told(w).filter((e) => e.to === id && e.msg.t === 'team').at(-1)?.msg as Extract<FromWorld, { t: 'team' }> | undefined
  test('asked and answered: yes makes one, no does not, and is not asked again at once', () => {
    const w = make()
    crowd(w, 'a', 'b')
    told(w)
    w.hear('a', { t: 'invite', id: 'b' })
    expect(teamOf(w, 'b')).toMatchObject({ members: [], invites: [{ id: 'a', name: 'A' }] })
    w.hear('b', { t: 'answer', id: 'a', isYes: false })
    expect(teamOf(w, 'a')).toMatchObject({ members: [], asked: [] })
    w.hear('a', { t: 'invite', id: 'b' })
    expect(told(w).map((e) => e.msg.t)).toEqual(['no'])
    teamUp(w, 'b', 'a')
    expect(teamOf(w, 'a')!.members.map((m) => m.id)).toEqual(['b', 'a'])
    // Not asked: no one is let in.
    crowd(w, 'c')
    w.hear('c', { t: 'answer', id: 'a', isYes: true })
    expect(w.teams.isMate('a', 'c')).toBe(false)
  })
  test('an invitation is over in a while, and as who sent it goes', () => {
    const w = make()
    crowd(w, 'a', 'b', 'c')
    w.hear('a', { t: 'invite', id: 'b' })
    for (let i = 0; i <= INVITE_S + 1; i++) w.tick(1)
    expect(teamOf(w, 'b')!.invites).toEqual([])
    w.hear('c', { t: 'invite', id: 'b' })
    w.leave('c')
    expect(teamOf(w, 'b')!.invites).toEqual([])
  })
  test('no more than may be, and none who has one', () => {
    const w = make()
    const ids = ['a', 'b', 'c', 'd', 'e', 'f']
    crowd(w, ...ids)
    for (const id of ids.slice(1, TEAM_MAX)) teamUp(w, 'a', id)
    teamUp(w, 'a', 'e')
    expect(w.teams.isMate('a', 'd')).toBe(true)
    expect(w.teams.isMate('a', 'e')).toBe(false)
    teamUp(w, 'e', 'f')
    teamUp(w, 'e', 'a')
    expect(w.teams.isMate('a', 'e')).toBe(false)
  })
  test('each is told how the others are, as it changes; and no one else is', () => {
    const w = make()
    const [a, , c] = crowd(w, 'a', 'b', 'c')
    const mates = () => told(w).flatMap(({ to, msg }) => (msg.t === 'mate' ? [{ to, ...msg }] : []))
    a.pack[a.hand] = newStack('machete', NOON)
    a.pack[a.hand + 1] = newStack('bandage', NOON)
    teamUp(w, 'a', 'b')
    const first = mates()
    expect(first.map((m) => [m.to, m.id])).toEqual([['b', 'a'], ['a', 'b']])
    // Of the pack, what is in hand and what all of it weighs, no more.
    expect(first[0].pack.map((s) => s?.kind)).toEqual(['machete'])
    expect(first[0].kg).toBeCloseTo(loadOf(a), 1)
    expect(mates()).toEqual([])
    Object.assign(a, { effects: { bleeding: 20 }, spans: { bleeding: 20 } })
    for (let i = 0; i < 20; i++) w.tick(0.1)
    const bled = mates()
    expect(bled.every((m) => m.to === 'b' && m.id === 'a')).toBe(true)
    expect(bled.at(-1)!.health).toBeLessThan(100)
    expect(bled.at(-1)!.effects.bleeding).toBeLessThan(20)
    // One who comes into it is told of all, and all of them.
    c.health = 40
    teamUp(w, 'a', 'c')
    expect(new Set(mates().map((m) => `${m.to}${m.id}`))).toEqual(new Set(['ab', 'ac', 'ba', 'bc', 'ca', 'cb']))
    w.hear('a', { t: 'quitTeam' })
    expect(mates().some((m) => m.to === 'a' || m.id === 'a')).toBe(false)
  })
  test('one goes: the rest stay; the last alone has none', () => {
    const w = make()
    crowd(w, 'a', 'b', 'c')
    teamUp(w, 'a', 'b')
    teamUp(w, 'b', 'c')
    w.hear('a', { t: 'quitTeam' })
    expect([w.teams.isMate('a', 'b'), w.teams.isMate('b', 'c')]).toEqual([false, true])
    w.hear('b', { t: 'quitTeam' })
    expect(w.teams.isMate('c', 'c')).toBe(false)
    expect(teamOf(w, 'c')!.members).toEqual([])
    expect(Object.entries(w.save()).filter(([k]) => k.startsWith('team:')).map(([, v]) => v)).toEqual([null])
  })
  test('kept while its players are gone, and while the world stands still; one gone a day is out of it', () => {
    let now = NOON
    const w = make(undefined, () => now)
    crowd(w, 'a', 'b', 'c')
    teamUp(w, 'a', 'b')
    teamUp(w, 'a', 'c')
    w.leave('b')
    const again = make(structuredClone(w.save()), () => now)
    crowd(again, 'a', 'c', 'd')
    expect(teamOf(again, 'a')!.members.map((m) => [m.id, m.isHere])).toEqual([['a', true], ['b', false], ['c', true]])
    now += 25 * 3600_000
    again.hear('a', { t: 'invite', id: 'd' })
    expect(again.teams.isMate('a', 'b')).toBe(false)
    expect(again.teams.isMate('a', 'c')).toBe(true)
  })
  test('mates do not hurt one another; others do', () => {
    const w = make()
    const [a, b, c] = crowd(w, 'a', 'b', 'c')
    a.pack[0] = newStack('machete', NOON)
    a.hand = 0
    b.z = c.z = a.z + 1
    teamUp(w, 'a', 'b')
    w.tick(0.1)
    w.hear('a', { t: 'swing', facing: 0 })
    expect(b.health).toBe(100)
    expect(c.health).toBeLessThan(100)
  })
})
