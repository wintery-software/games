// Friends (worker/friends.ts), over a D1 made of Node's own SQLite.

import { beforeEach, expect, test } from 'vitest'

import { d1, migrated } from './d1'

import { FRIENDS_MAX, type FriendsNow } from '@/shared/friends'
import { actOnFriend, befriend, friendsOf } from '../worker/friends'

let db: ReturnType<typeof migrated>
let DB: D1Database
const add = (id: string) => db.prepare('INSERT INTO users (id, username, name, created_at) VALUES (?, ?, ?, 0)').run(id, `${id}_name`, id.toUpperCase())
beforeEach(() => {
  db = migrated()
  for (const id of ['a', 'b', 'c']) add(id)
  DB = d1(db) as unknown as D1Database
})
const ids = ({ friends, asking, asked }: FriendsNow) => [friends, asking, asked].map((all) => all.map((o) => o.id).join())
const now = async (id: string) => ids(await friendsOf(DB, id))

test('one is asked by their username, and is a friend once they accept', async () => {
  expect(await befriend(DB, 'b', { username: ' A_Name ' })).toEqual({ id: 'a', no: null })
  expect(await now('b')).toEqual(['', '', 'a'])
  expect((await friendsOf(DB, 'a')).asking).toEqual([{ id: 'b', username: 'b_name', name: 'B' }])
  // (Not by whoever asked.)
  expect(await actOnFriend(DB, 'b', 'a', 'accept')).toBeNull()
  expect(await now('b')).toEqual(['', '', 'a'])
  expect(await actOnFriend(DB, 'a', 'b', 'accept')).toBeNull()
  expect(await now('a')).toEqual(['b', '', ''])
  expect(await now('b')).toEqual(['a', '', ''])
})
test('two who ask each other are friends', async () => {
  expect((await Promise.all([befriend(DB, 'a', { id: 'b' }), befriend(DB, 'b', { id: 'a' })])).map((o) => o.no)).toEqual([null, null])
  expect(await now('a')).toEqual(['b', '', ''])
})
test('why one cannot be asked', async () => {
  const no = async (me: string, whom: Parameters<typeof befriend>[2]) => (await befriend(DB, me, whom)).no
  expect(await no('a', { username: 'nobody' })).toBe('unknown')
  expect(await no('a', { username: '' })).toBe('unknown')
  expect(await no('a', { username: 'system' })).toBe('unknown')
  expect(await no('a', { username: 'a_name' })).toBe('self')
  expect(await no('a', { id: 'b' })).toBeNull()
  expect(await no('a', { id: 'b' })).toBe('asked')
  await actOnFriend(DB, 'b', 'a', 'accept')
  expect(await no('a', { id: 'b' })).toBe('already')
  expect(await no('b', { id: 'a' })).toBe('already')
})
test('an asking is refused or taken back, a friend let go of, and neither for the other', async () => {
  await befriend(DB, 'a', { id: 'b' })
  await actOnFriend(DB, 'a', 'b', 'remove')
  expect(await now('a')).toEqual(['', '', 'b'])
  await actOnFriend(DB, 'b', 'a', 'drop')
  expect(await now('a')).toEqual(['', '', ''])
  await befriend(DB, 'a', { id: 'b' })
  await actOnFriend(DB, 'b', 'a', 'accept')
  // (Taken back just as it was accepted: they are friends.)
  await actOnFriend(DB, 'a', 'b', 'drop')
  expect(await now('a')).toEqual(['b', '', ''])
  await actOnFriend(DB, 'b', 'a', 'remove')
  expect(await now('a')).toEqual(['', '', ''])
})
test('no more friends than may be, those asked counted, those asking not', async () => {
  for (let i = 0; i < FRIENDS_MAX; i++) add(`n${i}`)
  await befriend(DB, 'b', { id: 'a' })
  for (let i = 0; i < FRIENDS_MAX; i++) expect((await befriend(DB, 'a', { id: `n${i}` })).no).toBeNull()
  expect((await befriend(DB, 'a', { id: 'c' })).no).toBe('full')
  expect(await actOnFriend(DB, 'a', 'b', 'accept')).toBe('full')
  expect((await befriend(DB, 'a', { id: 'b' })).no).toBe('full')
  await actOnFriend(DB, 'a', 'n0', 'drop')
  expect(await actOnFriend(DB, 'a', 'b', 'accept')).toBeNull()
})
