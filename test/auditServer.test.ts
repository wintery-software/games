// The audit log (migrations/0032, worker/audit.ts): nothing that admins manage is changed without a row in it, and no row is
// ever changed or taken away. Over a D1 made of Node's own SQLite.

import { globSync, readFileSync } from 'node:fs'
import { beforeEach, expect, test } from 'vitest'

import { attributeText, objectText, typeText, valueText } from '@/weat/auditText'
import { changeHeld, heldOf } from '@/weat/changes'
import { newStack, PACK_SLOTS, type Pack } from '@/weat/gear'
import { type EconomyChange, economyDefault } from '@/weat/economy'
import { GUN_DEFAULTS } from '@/weat/gunEdits'
import { type EditedTips, PAGE_TIPS, tipEditsOf } from '@/weat/tips'
import { type Act, actOf, auditChoices, audited, entriesBetween, pending, readAudit, sendPending } from '../worker/audit'
import type { User } from '../worker/auth'
import { SYSTEM_ID } from '../worker/system'
import { changeEconomy } from '../worker/weatEconomy'
import { auditOf, d1, migrated, WHY } from './d1'

const winter: User = { id: 'u1', username: 'winter', name: '甲', chips: 0, totalChips: 0, claims: 0 }
const act = (more: Partial<Act> = {}): Act => ({ at: 5, actor: 'u1', source: 'page', request: 'r1', version: '0.7.1', commit: 'c1', reason: '测试', ...more })
const ALL = { from: 0, to: Number.MAX_SAFE_INTEGER }
let db: ReturnType<typeof migrated>
let env: { DB: D1Database }
beforeEach(() => {
  db = migrated()
  db.prepare("INSERT INTO users (id, username, name, created_at) VALUES ('u1', 'winter', '甲', 0)").run()
  env = { DB: d1(db) as unknown as D1Database }
})
const rename = (model: string) => env.DB.prepare('INSERT INTO weat_alliance (id, model) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET model = excluded.model').bind(model)
const model = () => db.prepare('SELECT model FROM weat_alliance').get()?.model ?? null

test('a row is never changed, taken away or put in the place of another', async () => {
  await audited(env.DB, act(), [rename('X')])
  const was = db.prepare('SELECT * FROM audit_log').all()
  const { id } = db.prepare('SELECT MAX(id) AS id FROM audit_log').get()!
  for (const sql of [
    "UPDATE audit_log SET reason = 'x'",
    'DELETE FROM audit_log',
    `INSERT OR REPLACE INTO audit_log (id, at, actor, source, request, action, type, object, attribute, reason) VALUES (${id}, 0, 'x', 'page', 'x', 'update', 'x', '', 'x', 'x')`,
    `INSERT INTO audit_log (id, at, actor, source, request, action, type, object, attribute, reason) VALUES (${id}, 0, 'x', 'page', 'x', 'update', 'x', '', 'x', 'x') ON CONFLICT (id) DO UPDATE SET reason = 'x'`,
  ])
    expect(() => db.exec(sql), sql).toThrow('append-only')
  expect(db.prepare('SELECT * FROM audit_log').all()).toEqual(was)
})

test('a change and its row are made together, or neither is', async () => {
  const first = model()
  await expect(audited(env.DB, act({ reason: ' ' }), [rename('X')])).rejects.toThrow()
  expect([model(), auditOf(db)]).toEqual([first, []])
  await expect(audited(env.DB, act(), [rename('X'), env.DB.prepare('INSERT INTO nowhere VALUES (1)')])).rejects.toThrow()
  expect([model(), auditOf(db), db.prepare('SELECT COUNT(*) AS n FROM audit_now').get()!.n]).toEqual([first, [], 0])
  await audited(env.DB, act(), [rename('X')])
  expect([model(), auditOf(db)]).toEqual(['X', [['u1', 'alliance', '', 'model', first, 'X']]])
  // (What stays as it was is no change.)
  await audited(env.DB, act(), [rename('X')])
  expect(auditOf(db)).toHaveLength(1)
})

test('a change to the database itself is written down too, and is not how the server makes one', async () => {
  await expect(rename('X').run()).rejects.toThrow('audited')
  db.exec("UPDATE weat_alliance SET model = 'Y'")
  expect(db.prepare('SELECT actor, source, reason, after FROM audit_log ORDER BY id DESC LIMIT 1').get()).toMatchObject({ actor: SYSTEM_ID, source: 'direct', reason: '直接更改数据库', after: 'Y' })
})

test('of numbers kept as what is another than the game’s own, it tells both, and what goes by the game’s again', async () => {
  const keep = (guns: object, request: string) => audited(env.DB, act({ request }), [env.DB.prepare('INSERT INTO weat_guns (id, guns, version, edited_by, edited_at) VALUES (1, ?, 1, ?, 0) ON CONFLICT (id) DO UPDATE SET guns = excluded.guns').bind(JSON.stringify(guns), 'u1')], GUN_DEFAULTS)
  const { damage } = GUN_DEFAULTS.ak47
  await keep({ ak47: { damage: 99 } }, 'a')
  await keep({}, 'b')
  expect(db.prepare("SELECT action, object, attribute, before, after FROM audit_log WHERE source = 'page' ORDER BY id").all().map((r) => Object.values(r))).toEqual([
    ['update', 'ak47', 'damage', damage, 99],
    ['restore', 'ak47', 'damage', 99, damage],
  ])
})

test('of the economy it tells what was changed from its default, and what goes by it again', async () => {
  const change = (value: number | null, was: number | null, request: string, more: { place?: string; item?: string } = {}) => changeEconomy(env.DB, act({ request }), true, [{ place: '', item: 'water', value, was, ...more } as EconomyChange])
  const [water, sells] = [economyDefault('', 'water'), { place: 'aid', item: 'sells/pistol' }]
  expect(await change(9, water, 'a')).toBe(true)
  expect(await change(water, 9, 'b')).toBe(true)
  expect(await change(1, 0, 'c', sells)).toBe(true)
  expect(await change(0, 1, 'd', sells)).toBe(true)
  const told = db.prepare("SELECT request, action, attribute, before, after FROM audit_log WHERE source = 'page' AND attribute NOT LIKE 'held/%' ORDER BY id").all().map((r) => Object.values(r))
  expect(told).toEqual([
    ['a', 'update', 'water', water, 9],
    ['b', 'restore', 'water', 9, water],
    ['c', 'update', 'sells/pistol', 0, 1],
    ['d', 'restore', 'sells/pistol', 1, 0],
  ])
})

test('of the guide it tells each line that was changed from its default, or goes by it again, and no other', async () => {
  const keep = async (tips: EditedTips, request: string) => {
    await audited(env.DB, act({ request }), [env.DB.prepare('INSERT INTO weat_tips (id, tips, version, edited_by, edited_at) VALUES (1, ?, 1, ?, 0) ON CONFLICT (id) DO UPDATE SET tips = excluded.tips').bind(JSON.stringify(tipEditsOf(tips)), 'u1')], PAGE_TIPS)
    return db.prepare("SELECT action, object, attribute, before, after FROM audit_log WHERE source = 'page' AND request = ? ORDER BY attribute, object").all(request).map((r) => Object.values(r)).filter(([, , attribute]) => attribute !== 'order')
  }
  const [first, ...rest] = PAGE_TIPS.source
  const own = { text: '甲', isSynced: true }
  expect(await keep({ source: [own, ...rest], own: { en: ['Mine'] } }, 'a')).toEqual([
    ['create', 'Mine', 'en', null, 'Mine'],
    ['delete', first.text, 'isSynced', +first.isSynced, null],
    ['create', '甲', 'isSynced', null, 1],
    ['delete', first.text, 'zh-CN', first.text, null],
    ['create', '甲', 'zh-CN', null, '甲'],
  ])
  expect(await keep({ source: [{ ...first, isSynced: !first.isSynced }, ...rest], own: {} }, 'b')).toEqual([
    ['delete', 'Mine', 'en', 'Mine', null],
    ['create', first.text, 'isSynced', null, +!first.isSynced],
    ['delete', '甲', 'isSynced', 1, null],
    ['restore', first.text, 'zh-CN', null, first.text],
    ['delete', '甲', 'zh-CN', '甲', null],
  ])
  expect(await keep(PAGE_TIPS, 'c')).toEqual([['restore', first.text, 'isSynced', +!first.isSynced, +first.isSynced]])
  // (As it was kept before: all of it.)
  db.prepare('UPDATE weat_tips SET tips = ?').run(JSON.stringify({ source: [own, ...PAGE_TIPS.source], own: {} }))
  expect(await keep(PAGE_TIPS, 'd')).toEqual([['delete', '甲', 'isSynced', 1, null], ['delete', '甲', 'zh-CN', '甲', null]])
})

test('nothing is changed without a reason, said in a header', async () => {
  const asked = (headers: Record<string, string>) => actOf(new Request('http://x', { headers }), {}, winter)
  for (const no of [{}, { 'X-Reason': '' }, { 'X-Reason': '%20' }, { 'X-Reason': '%' }, { 'X-Reason': 'x'.repeat(201) }] as Record<string, string>[]) expect(await asked(no)).toBeNull()
  expect(await asked(WHY)).toMatchObject({ actor: 'u1', source: 'page', reason: '测试', commit: null })
  const ASSETS = { fetch: async () => Response.json({ version: 'v', protocol: 1, weat: { number: '0.7.2', commit: 'abc' } }) } as unknown as Fetcher
  expect(await actOf(new Request('http://x', { headers: WHY }), { ASSETS }, SYSTEM_ID)).toMatchObject({ actor: SYSTEM_ID, source: 'system', version: '0.7.2', commit: 'abc' })
})

test('of a secret it tells only that it was changed', () => {
  expect(entriesBetween('user', 'u1', { password: 'a', coins: 1 }, { password: 'b', coins: 1 })).toEqual([{ action: 'update', type: 'user', object: 'u1', attribute: 'password', before: null, after: '已更改' }])
})

test('what a world keeps itself is handed on until it is there, once', async () => {
  const kept = new Map<string, unknown>(Object.entries(pending(act(), entriesBetween('user', 'u1', { coins: 1, 'pack/water': 2 }, { coins: 5 }))))
  let isGone = true
  const storage = { list: async () => new Map(kept), delete: async (key: string) => (isGone ? kept.delete(key) : false) } as unknown as DurableObjectStorage
  await expect(sendPending(storage, { prepare: () => ({ bind: () => ({}) }), batch: () => Promise.reject(new Error('away')) } as unknown as D1Database)).rejects.toThrow('away')
  expect(kept.size).toBe(1)
  isGone = false
  await sendPending(storage, env.DB)
  isGone = true
  await sendPending(storage, env.DB)
  expect(kept.size).toBe(0)
  expect(auditOf(db)).toEqual([['u1', 'user', 'u1', 'coins', 1, 5], ['u1', 'user', 'u1', 'pack/water', 2, null]])
  expect(pending(act(), [])).toEqual({})
})

test('what a player has is told by place and kind', () => {
  const pack = Array(PACK_SLOTS).fill(null) as Pack
  pack[0] = { ...newStack('water', 0), n: 2 }
  pack[3] = { ...newStack('water', 0), n: 1 }
  pack[4] = { ...newStack('pistol', 0), q: 3 }
  const p = { pack, coins: 7, x: 1.4, z: -2, worn: {}, effects: {} }
  const was = heldOf(p)
  expect(was).toMatchObject({ coins: 7, position: '1, -2', 'pack/water': 3, 'pack/pistol@3': 1 })
  expect(changeHeld(p, { do: 'take', from: 'pack', slot: 0, kind: 'water', q: 0, n: 2 }, 0)).toBe('ok')
  expect(entriesBetween('user', 'u1', was, heldOf(p))).toEqual([{ type: 'user', object: 'u1', attribute: 'pack/water', before: 3, after: 1 }])
})

test('it is read newest first, by who, what, which version and when', async () => {
  await audited(env.DB, act({ at: 10, request: 'a' }), [rename('X')])
  await audited(env.DB, act({ at: 20, request: 'b', actor: SYSTEM_ID, source: 'schedule', version: '0.7.2' }), [rename('Y')])
  expect((await readAudit(env.DB, {}, ALL)).rows.slice(0, 2).map((e) => [e.at, e.actor.username, e.after, e.version, e.commit])).toEqual([[20, 'system', 'Y', '0.7.2', 'c1'], [10, 'winter', 'X', '0.7.1', 'c1']])
  const only = async (asked: object, then = ALL) => (await readAudit(env.DB, { type: 'alliance', ...asked }, then)).rows.filter((e) => e.source !== 'direct').map((e) => e.after)
  expect(await only({ actor: 'u1' })).toEqual(['X'])
  expect(await only({ version: '0.7.2' })).toEqual(['Y'])
  expect(await only({ attribute: 'other' })).toEqual([])
  expect(await only({}, { from: 10, to: 20 })).toEqual(['X'])
  const { rows, total } = await readAudit(env.DB, { type: 'alliance' }, ALL, 2)
  expect([rows, total]).toEqual([[], 2])
  const choices = await auditChoices(env.DB, { actor: 'u1' }, { from: 0, to: 100 })
  expect([choices.actor.map((c) => c.name).sort(), choices.version.map((c) => c.value)]).toEqual([['甲', '系统'], ['0.7.1']])
})

test('it is told in words', () => {
  expect([objectText('shop', 'aid', null), attributeText('shop', 'shop/buyRate'), valueText('shop', 'shop/buyRate', 0.25)]).toEqual(['WEAT 救护站', '收购价比例', '25%'])
  expect([attributeText('economy', 'held/water'), valueText('economy', 'held/water', 1)]).toEqual(['瓶装水：价格：手动设定', '是'])
  expect([attributeText('user', 'pack/water'), attributeText('user', 'try:coins'), valueText('user', 'ban/until', 'forever')]).toEqual(['背包：瓶装水', '金币（try）', '永久'])
  expect([objectText('luck', 'a/节日', null), valueText('luck', 'days', '[704]'), valueText('luck', 'set', null)]).toEqual(['节日', '7月4日', '按规则'])
  expect([valueText('gun', 'lack', 0.5), valueText('market', 'level', '2026M11 312.5')]).toEqual(['50%', '2026 年 11 月：312.5'])
  expect([objectText('building', 'height/7', null), attributeText('building', 'value'), valueText('building', 'value', 12.5), valueText('building', 'value', 0)]).toEqual(['高度有误 7', '判定', '采纳，高度 12.5 m', '不采纳'])
  expect([typeText('tip'), attributeText('past', '编辑提示文案'), attributeText('past', '编辑枪械')]).toEqual(['文本', '编辑文本', '编辑枪械'])
  expect([attributeText('new', 'thing'), objectText('new', 'x', null), valueText('new', 'thing', 3)]).toEqual(['thing', 'x', '3'])
})

// ── For whoever adds a table or a page ──

/** Written to as the game is played, not by admins. */
const NOT_MANAGED = ['weat_contributions', 'weat_asset_runs']
/** What is not told of a table's columns: who and when are in the log anyway, and a number of versions says nothing. */
const NOT_TOLD: Record<string, readonly string[]> = {
  admins: ['added_by', 'added_at'],
  reports: ['*'],
  weat_market: ['read_at'],
  weat_guns: ['id', 'version', 'edited_by', 'edited_at'],
  weat_functions: ['id', 'version', 'edited_by', 'edited_at'],
  weat_tips: ['id', 'version', 'edited_by', 'edited_at'],
  weat_checks: ['id', 'version', 'edited_by', 'edited_at'],
  weat_cars: ['id', 'version', 'edited_by', 'edited_at'],
  weat_alliance: ['id'],
  weat_economy: ['set_by', 'set_at'],
  weat_translations: ['at', 'tried_at'],
  weat_sanctions: ['set_by', 'set_at'],
  weat_asset_tasks: ['id', 'added_by', 'added_at', 'changed_at'],
  weat_asset_making: ['id', 'seen_at'],
  weat_repair_plan: ['id', 'since', 'seen_at'],
  weat_repair_runs: ['id', 'is_asked', 'begun_at'],
  // (What went wrong is no one's to change; the change made is by its commit.)
  weat_repairs: ['id', 'issue', 'facts', 'diff', 'run', 'added_at', 'changed_at'],
}
/** There from the start, and never added to or taken away. */
const FIXED: Record<string, readonly string[]> = { weat_asset_making: ['UPDATE'], weat_repair_plan: ['UPDATE'], weat_repair_runs: ['INSERT', 'UPDATE'], admins: ['INSERT', 'DELETE'], reports: ['UPDATE', 'DELETE'] }

test('every table that admins manage writes down its changes, with every column', () => {
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND (name LIKE 'weat\\_%' ESCAPE '\\' OR name IN ('admins', 'reports')) ORDER BY name").all().map((t) => t.name as string).filter((t) => !NOT_MANAGED.includes(t))
  expect(tables.length).toBeGreaterThan(10)
  for (const table of tables) {
    const triggers = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = ? AND name LIKE 'audit%'").all(table).map((t) => t.sql as string)
    for (const on of FIXED[table] ?? ['INSERT', 'UPDATE', 'DELETE']) expect(triggers.some((t) => t.includes(`AFTER ${on} ON ${table}`)), `${table}: no trigger AFTER ${on} (migrations/0032_audit_log.sql says how)`).toBe(true)
    const columns = db.prepare('SELECT name FROM pragma_table_info(?)').all(table).map((c) => c.name as string)
    const isTold = (c: string) => triggers.some((t) => new RegExp(`\\b(NEW|OLD)\\.${c}\\b`).test(t))
    const exempt = NOT_TOLD[table] ?? []
    if (!exempt.includes('*')) expect(columns.filter((c) => !isTold(c) && !exempt.includes(c)), `${table}: not in the audit log`).toEqual([])
  }
})

test('no code changes the log, and what admins manage is written to only where it is audited', () => {
  const later = globSync('migrations/*.sql').filter((f) => f > 'migrations/0033')
  for (const f of [...globSync('worker/*.ts'), ...globSync('scripts/*.mjs'), ...later]) {
    const code = readFileSync(f, 'utf8')
    expect(code, f).not.toMatch(/\b(UPDATE|DELETE FROM|REPLACE INTO|INSERT INTO|DROP TABLE|ALTER TABLE)\s+(IF EXISTS\s+)?audit_log\b(?! BEGIN)/i)
    expect(code, f).not.toMatch(/DROP TRIGGER\s+(IF EXISTS\s+)?audit_log_/i)
  }
  const writes = /\b(INSERT INTO|UPDATE|DELETE FROM)\s+(weat_(?!contributions|asset_runs)|admins\b)/
  for (const f of globSync('worker/*.ts')) if (writes.test(readFileSync(f, 'utf8'))) expect(readFileSync(f, 'utf8'), f).toMatch(/\bawait audited[<(]/)
  // (The pages, too: a change asked for by itself is refused for want of a reason.)
  for (const f of globSync('src/components/{WeatAdmin,Admin,Report,Audit}*.tsx')) if (!f.endsWith('AuditReason.tsx') && !f.endsWith('ReportProblem.tsx')) expect(readFileSync(f, 'utf8'), `${f}: use sendAdmin`).not.toMatch(/method: '(POST|PUT|DELETE)'[^)]*headers/)
})
