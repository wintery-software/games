// What of Weat is to be made anew by hand (worker/weatAssets.ts), over a D1 made of Node's own SQLite; and what a change
// leaves as it was (src/weat/assets.ts).

import { existsSync } from 'node:fs'
import type { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { type AssetsNow, assetsOf, type AssetsOver, madeOf, touchedByGuns, touchedByName } from '@/weat/assets'
import { GEAR_KINDS, gearOf, type GearKind } from '@/weat/gear'
import { GUN_DEFAULTS } from '@/weat/gunEdits'
import { GUN_SOUNDS } from '@/weat/gunSounds'
import { placeOfId, planOf } from '@/weat/rooms/all'
import type { User } from '../worker/auth'
import { SYSTEM_ID } from '../worker/system'
import { handleWeatAssets } from '../worker/weatAssets'
import { d1, migrated, WHY } from './d1'

type Env = Parameters<typeof handleWeatAssets>[1]
const user = (id: string, username: string): User => ({ id, username, name: username, chips: 0, totalChips: 0, claims: 0 })
const [winter, player] = [user('u1', 'winter'), user('u2', 'player')]
let sqlite: DatabaseSync
let env: Env
beforeEach(() => {
  sqlite = migrated()
  env = { DB: d1(sqlite), DEV_ORIGINS: 'http://x' } as unknown as Env
})
afterEach(() => void vi.useRealTimers())
const ask = async (by: User | typeof SYSTEM_ID, method: string, path = '', body?: object) => {
  const r = await handleWeatAssets(new Request(`http://x/api/weat/assets${path}`, { method, headers: WHY, ...(body && { body: body instanceof Uint8Array ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body) }) }), env, by)
  return { status: r?.status ?? 0, json: r?.headers.get('Content-Type')?.includes('json') ? await r.json() : r && new Uint8Array(await r.arrayBuffer()) } as { status: number; json: any }
}
const now = async () => (await ask(winter, 'GET')).json as AssetsNow
const over = async (query = '') => (await ask(winter, 'GET', `/over${query}`)).json as AssetsOver
const states = async () => (await now()).tasks.map((t) => [t.asset, t.state])
const add = (assets: string[], wish = '重画') => ask(winter, 'POST', '', { assets, wish })
const make = () => ask(SYSTEM_ID, 'POST', '/next')
const REV = 'a'.repeat(40)

test('all are drawn from files there are, and seen somewhere', () => {
  for (const a of assetsOf(GEAR_KINDS)) {
    const made = madeOf(a, (k) => gearOf(k as GearKind).is === 'gun')!
    for (const f of made.files) expect(existsSync(f), f).toBe(true)
    if ('room' in made.view) expect(planOf(made.view.room), a).toBeTruthy()
    if (/^(sign|room)/.test(a)) expect(placeOfId(a.split('/')[1]), a).toBeTruthy()
  }
})

test('a change touches only what does not follow it', () => {
  expect(['costco', 'costco-gas', 'reeds', 'orlo', 'mcdonalds'].flatMap(touchedByName)).toEqual(['sign/mcdonalds'])
  const by = (edits: object) => touchedByGuns({}, { ak47: edits }, GUN_DEFAULTS, GUN_SOUNDS, () => 0.4)
  expect(by({ damage: 1 })).toEqual([])
  expect(by({ reloadS: 30 })).toEqual([])
  expect(by({ holds: 75 })).toEqual(['gear/ak47'])
  expect(by({ reloadS: 0.5 })).toEqual(['sound/guns/rifle-magazine-out', 'sound/guns/rifle-magazine-in', 'sound/guns/rifle-bolt-open', 'sound/guns/rifle-bolt-shut'])
})

test('they are an admin’s alone, and on a local server', async () => {
  expect((await ask(player, 'GET')).json).toMatchObject({ tasks: [], canEdit: false })
  expect((await ask(player, 'POST', '', { assets: ['paint/cars'], wish: '甲' })).status).toBe(403)
  expect((await ask(player, 'PUT', '/making', { isOn: true, aDay: 1 })).status).toBe(403)
  expect((await ask(winter, 'POST', '/next')).status).toBe(404)
  env = { ...env, DEV_ORIGINS: undefined } as unknown as Env
  expect((await ask(winter, 'GET')).status).toBe(404)
})

test('one is open for an asset at a time; a sound is astra’s', async () => {
  expect((await add(['sign/reeds', 'sound/guns/ak47-shot', 'sign/reeds'])).json).toEqual({ added: 2 })
  expect((await add(['sign/reeds', 'gear/ak47'])).json).toEqual({ added: 1 })
  for (const bad of [['sign/nowhere'], ['gear/none'], ['../x'], []]) expect((await add(bad)).status, `${bad}`).toBe(400)
  expect((await add(['paint/cars'], ' ')).status).toBe(400)
  expect(await states()).toEqual([['gear/ak47', 'waiting'], ['sound/guns/ak47-shot', 'astra'], ['sign/reeds', 'waiting']])
})

test('none is made until that is turned on, and no more than so many in 24 hours', async () => {
  await add(['sign/reeds', 'gear/ak47'])
  expect((await make()).json).toEqual({ task: null })
  expect((await now()).making).toMatchObject({ isOn: false, today: 0, seenAt: expect.any(Number) })
  expect((await ask(winter, 'PUT', '/making', { isOn: true, aDay: 4 })).status).toBe(400)
  expect((await ask(winter, 'PUT', '/making', { isOn: true, aDay: 1 })).status).toBe(200)
  expect((await make()).json).toMatchObject({ task: { asset: 'sign/reeds', wish: '重画', state: 'making' }, made: { files: ['src/weat/signs.ts'] }, isApproved: false })
  expect((await make()).json).toEqual({ task: null })
  sqlite.prepare('UPDATE weat_asset_runs SET begun_at = begun_at - 86400001').run()
  expect((await make()).json.task.asset).toBe('gear/ak47')
  // (Those of before are told of their own time, but count no longer.)
  expect((await now()).making.today).toBe(1)
  expect([await over(), await over('?time=1d')]).toMatchObject([{ rows: [], total: 0, runs: 2 }, { runs: 1 }])
})

test('taken twice in one millisecond, each is another task, and each is counted once', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  await add(['sign/reeds', 'gear/ak47', 'paint/cars'])
  await ask(winter, 'PUT', '/making', { isOn: true, aDay: 2 })
  const taken = await Promise.all([make(), make(), make()])
  expect(taken.map((r) => r.json.task?.asset)).toEqual(['sign/reeds', 'gear/ak47', undefined])
  expect(sqlite.prepare('SELECT task FROM weat_asset_runs').all().map((r) => r.task)).toEqual(taken.slice(0, 2).map((r) => r.json.task.id))
  expect((await now()).making.today).toBe(2)
  expect(await states()).toEqual([['paint/cars', 'waiting'], ['gear/ak47', 'making'], ['sign/reeds', 'making']])
})

test('made, it is looked at, sent back with a word, made again, and put in the game only once an admin says so', async () => {
  await add(['sign/reeds'])
  await ask(winter, 'PUT', '/making', { isOn: true, aDay: 3 })
  const { id } = (await make()).json.task
  const act = (act: string, note?: string) => ask(winter, 'POST', `/${id}`, { act, note })
  const picture = new Uint8Array([1, 2, 3])
  const finish = async () => {
    for (const side of ['before', 'after']) expect((await ask(SYSTEM_ID, 'PUT', `/${id}/${side}`, picture)).status).toBe(200)
    expect((await ask(SYSTEM_ID, 'POST', `/${id}/done`, { state: 'ready', told: '已改', rev: REV })).status).toBe(200)
  }
  expect((await act('approve')).status).toBe(409)
  expect((await ask(SYSTEM_ID, 'POST', `/${id}/done`, { state: 'replaced', told: '' })).status).toBe(409)
  await finish()
  expect((await ask(winter, 'GET', `/${id}/after`)).json).toEqual(picture)
  expect((await ask(SYSTEM_ID, 'PUT', `/${id}/after`, picture)).status).toBe(409)
  expect((await act('return')).status).toBe(400)
  expect((await act('return', '再大一些')).status).toBe(200)
  expect((await make()).json.task).toMatchObject({ id, notes: ['再大一些'], rev: REV })
  await finish()
  expect((await make()).json).toEqual({ task: null })
  expect((await act('approve')).status).toBe(200)
  await ask(winter, 'PUT', '/making', { isOn: false, aDay: 3 })
  expect((await make()).json).toMatchObject({ task: { id, rev: REV }, isApproved: true })
  expect((await ask(SYSTEM_ID, 'POST', `/${id}/done`, { state: 'replaced', told: '已改' })).status).toBe(200)
  expect((await now()).tasks).toEqual([])
  expect(await over()).toMatchObject({ rows: [{ state: 'replaced', pictures: true, told: '已改' }], total: 1, runs: 2, replaced: 1 })
  expect(await over('?page=2')).toMatchObject({ rows: [], total: 1 })
  expect((await act('cancel')).status).toBe(409)
  const log = sqlite.prepare("SELECT source, attribute, before, after FROM audit_log WHERE attribute IN ('state', 'isOn', 'notes') ORDER BY id").all().map((r) => Object.values(r).join(' '))
  expect(log).toEqual(['page state  waiting', 'page isOn 0 1', 'system state waiting making', 'system state making ready', 'page state ready waiting', 'page notes  ["再大一些"]', 'system state waiting making', 'system state making ready', 'page state ready approved', 'page isOn 1 0', 'system state approved replaced'])
})

test('cancelled as it is made, what is made is not taken; broken off, it has failed and may be made again', async () => {
  await add(['sign/reeds', 'gear/ak47'])
  await ask(winter, 'PUT', '/making', { isOn: true, aDay: 3 })
  const first = (await make()).json.task.id
  expect((await ask(winter, 'POST', `/${first}`, { act: 'cancel' })).status).toBe(200)
  expect((await ask(SYSTEM_ID, 'POST', `/${first}/done`, { state: 'ready', told: '', rev: REV })).status).toBe(409)
  const second = (await make()).json.task.id
  sqlite.prepare('UPDATE weat_asset_tasks SET changed_at = changed_at - 3700000 WHERE id = ?').run(second)
  await make()
  expect((await now()).tasks[0]).toMatchObject({ id: second, state: 'failed', told: '制作中断' })
  expect((await ask(winter, 'POST', `/${second}`, { act: 'again' })).status).toBe(200)
  expect((await add(['sign/reeds'])).json).toEqual({ added: 1 })
})
