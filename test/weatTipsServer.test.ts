// The survival guide's lines as kept on the server (worker/weatTips.ts), and translated there (worker/weatTranslation.ts,
// worker/weatTranslator.ts), over a D1 made of Node's own SQLite, with a Claude API made up here.

import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SOURCE_LOCALE } from '@/i18n/locales'
import { OTHER_LOCALES, PAGE_TIPS, TIPS } from '@/weat/tips'
import type { Translation } from '@/weat/translation'

import { d1, migrated, WHY } from './d1'

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}))
type User = { id: string; username: string; name: string; chips: number; totalChips: number; claims: number }
type Handler = (request: Request, env: unknown, user: User) => Promise<Response | null>
type Translator = { schedule(): Promise<unknown>; alarm(): Promise<void> }
// (Checked with the platform's types: test/seats.test.ts.)
const worker = (path: string) => import(/* @vite-ignore */ path)
const { handleWeatTips } = (await worker('../worker/weatTips.ts')) as { handleWeatTips: Handler }
const { handleWeatTranslation, WeatTranslator } = (await worker('../worker/weatTranslator.ts')) as { handleWeatTranslation: Handler; WeatTranslator: new (ctx: unknown, env: unknown) => Translator }

const winter: User = { id: 'u1', username: 'winter', name: '甲', chips: 0, totalChips: 0, claims: 0 }
const player: User = { id: 'u2', username: 'player', name: '乙', chips: 0, totalChips: 0, claims: 0 }
const HOUR_MS = 3_600_000
const synced = (...texts: string[]) => ({ source: texts.map((text) => ({ text, isSynced: true })), own: {} })

let env: Record<string, unknown>
let translator: Translator
let alarmAt: number | null
let api: Server
/** The lines asked for, one request after another; and what is answered, but for a translation of each. */
let asked: string[][]
let answer: ((texts: string[]) => { status?: number; tips?: object[]; error?: string }) | null

beforeEach(async () => {
  asked = []
  answer = null
  alarmAt = null
  api = createServer((req, res) => {
    let body = ''
    req.on('data', (d) => (body += d))
    req.on('end', () => {
      const tips = JSON.parse(JSON.parse(body).messages[0].content) as { id: number; text: string }[]
      asked.push(tips.map((t) => t.text))
      const { status = 200, error, tips: said = tips.map(({ id, text }) => ({ id, ...Object.fromEntries(OTHER_LOCALES.map((l) => [l, `${l} ${text}`])) })) } = answer?.(tips.map((t) => t.text)) ?? {}
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(error ? { type: 'error', error: { type: 'x', message: error } } : { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [{ type: 'text', text: JSON.stringify({ tips: said }) }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }))
    })
  })
  await new Promise<void>((done) => api.listen(0, '127.0.0.1', done))
  const kept = new Map<string, unknown>()
  const storage = {
    get: async (k: string) => structuredClone(kept.get(k)),
    put: async (k: string | object, v?: unknown) => {
      for (const [key, value] of typeof k === 'string' ? [[k, v] as const] : Object.entries(k)) kept.set(key, structuredClone(value))
    },
    list: async ({ prefix }: { prefix: string }) => new Map([...kept].filter(([k]) => k.startsWith(prefix))),
    delete: async (k: string) => kept.delete(k),
    getAlarm: async () => alarmAt,
    setAlarm: async (at: number) => void (alarmAt = at),
    deleteAlarm: async () => void (alarmAt = null),
  }
  env = { DB: d1(migrated()), DEV_ORIGINS: 'http://localhost:4321', ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`, WEAT_TRANSLATOR: { getByName: () => translator } }
  translator = new WeatTranslator({ storage }, env)
})
afterEach(() => void api.close())

const call = async (handle: Handler, path: string, user: User, method: string, body?: unknown) => {
  const r = (await handle(new Request(`http://x/api/weat/${path}`, { method, headers: WHY, body: body === undefined ? undefined : JSON.stringify(body) }), env, user))!
  return { status: r.status, json: (await r.json().catch(() => null)) as Record<string, unknown> }
}
const tips = (user: User, method: string, body?: unknown) => call(handleWeatTips, 'tips', user, method, body)
const translation = async (body?: unknown, user = winter) => {
  const { status, json } = await call(handleWeatTranslation, 'translation', user, body ? 'POST' : 'GET', body)
  return { status, ...(json as unknown as Translation) }
}
const toldNow = async () => (await tips(player, 'GET')).json.told as Record<string, string[]>
/** The alarm goes off, as the platform has it. */
const ring = () => ((alarmAt = null), translator.alarm())

describe('the list kept on the server', () => {
  it('is none until edited, then what was last kept, to everyone', async () => {
    expect((await tips(player, 'GET')).json).toEqual({ tips: null, version: 0, canEdit: false, told: TIPS })
    expect(await tips(winter, 'PUT', { tips: synced('甲 ', '乙'), version: 0 })).toEqual({ status: 200, json: { version: 1 } })
    expect(await tips(winter, 'PUT', { tips: { ...synced('丙'), own: { en: ['Mine'] } }, version: 1 })).toEqual({ status: 200, json: { version: 2 } })
    expect((await tips(player, 'GET')).json).toMatchObject({ tips: { ...synced('丙'), own: { en: ['Mine'] } }, version: 2, canEdit: false, told: { [SOURCE_LOCALE]: ['丙'], en: ['Mine'], ja: [] } })
    expect((await tips(winter, 'GET')).json).toMatchObject({ canEdit: true })
  })
  it('is kept as what is not as by default', async () => {
    const [first, ...rest] = PAGE_TIPS.source
    const kept = async () => JSON.parse((await (env.DB as D1Database).prepare('SELECT tips FROM weat_tips').first<{ tips: string }>())!.tips) as unknown
    await tips(winter, 'PUT', { tips: { source: [{ ...first, text: '甲' }, ...rest], own: {} }, version: 0 })
    expect(await kept()).toEqual({ changed: { [first.text]: { text: '甲', isSynced: first.isSynced } }, added: [], own: {} })
    expect((await tips(winter, 'GET')).json).toMatchObject({ tips: { source: [{ ...first, text: '甲' }, ...rest] } })
    await tips(winter, 'PUT', { tips: PAGE_TIPS, version: 1 })
    expect(await kept()).toEqual({ changed: {}, added: [], own: {} })
  })
  it('is not overwritten by an edit from an older one', async () => {
    expect((await tips(winter, 'PUT', { tips: synced('甲'), version: 3 })).status).toBe(409)
    await tips(winter, 'PUT', { tips: synced('甲'), version: 0 })
    expect((await tips(winter, 'PUT', { tips: synced('乙'), version: 0 })).status).toBe(409)
    expect((await tips(player, 'GET')).json).toMatchObject({ tips: synced('甲'), version: 1 })
  })
  it('is edited by an admin alone, on a local server alone, and only into a list', async () => {
    expect((await tips(player, 'PUT', { tips: synced('甲'), version: 0 })).status).toBe(403)
    expect((await tips(winter, 'PUT', { tips: synced(), version: 0 })).status).toBe(400)
    expect((await tips(winter, 'PUT', { tips: synced('甲') })).status).toBe(400)
    env.DEV_ORIGINS = undefined
    expect((await tips(winter, 'PUT', { tips: synced('甲'), version: 0 })).status).toBe(404)
    expect((await tips(winter, 'GET')).json).toMatchObject({ tips: null, version: 0, canEdit: false })
  })
})

describe('the lines waiting to be translated', () => {
  const page = PAGE_TIPS.source.find((tip) => tip.isSynced)!.text
  it('are those synced that the page has no translation of, told elsewhere once they have one', async () => {
    await tips(winter, 'PUT', { tips: { source: [...synced('甲', page, '乙').source, { text: '丙', isSynced: false }], own: {} }, version: 0 })
    expect((await translation()).waiting).toEqual([{ text: '甲', trouble: null }, { text: '乙', trouble: null }])
    expect((await toldNow()).en).toHaveLength(1)
    expect(await translation({ act: 'run' })).toMatchObject({ isRunning: true })
    expect(alarmAt).toBeLessThanOrEqual(Date.now())
    await ring()
    expect(asked).toEqual([['甲', '乙']])
    const { waiting, said, isRunning, last } = await translation()
    expect({ waiting, isRunning, last }).toMatchObject({ waiting: [], isRunning: false, last: { done: 2, failed: 0, trouble: null } })
    expect(said['乙'].es).toBe('es 乙')
    expect((await toldNow()).ja).toEqual(expect.arrayContaining(['ja 甲', 'ja 乙']))
    // Only what is new is asked for.
    await tips(winter, 'PUT', { tips: synced('甲', '丁'), version: 1 })
    await ring()
    expect(asked[1]).toEqual(['丁'])
    expect((await toldNow()).en).toEqual(['en 甲', 'en 丁'])
  })
  it('go when they are no longer synced, their translations too', async () => {
    await tips(winter, 'PUT', { tips: synced('甲', '乙'), version: 0 })
    await ring()
    await tips(winter, 'PUT', { tips: { source: [{ text: '甲', isSynced: false }, { text: '乙', isSynced: true }], own: {} }, version: 1 })
    expect((await toldNow()).en).toEqual(['en 乙'])
    await tips(winter, 'PUT', { tips: synced('甲', '乙'), version: 2 })
    expect((await translation()).waiting).toEqual([{ text: '甲', trouble: null }])
  })
  it('go on waiting when they could not be, with why', async () => {
    await tips(winter, 'PUT', { tips: synced('甲', '乙'), version: 0 })
    answer = () => ({ status: 401, error: 'no' })
    await ring()
    expect(await translation()).toMatchObject({ waiting: [{ text: '甲', trouble: 'Claude API 密钥无效' }, { trouble: 'Claude API 密钥无效' }], last: { done: 0, failed: 2 } })
    answer = () => ({ tips: [{ id: 0, en: 'x'.repeat(200), 'zh-TW': 'x', ja: 'x', ko: 'x', es: 'x' }] })
    await ring()
    expect((await translation()).waiting).toEqual([{ text: '甲', trouble: '译文为空或过长：English' }, { text: '乙', trouble: '返回内容缺少此条' }])
    expect((await toldNow()).en).toEqual([])
    env.ANTHROPIC_API_KEY = undefined
    await ring()
    expect(await translation()).toMatchObject({ hasKey: false, last: { failed: 2, trouble: '未配置 Claude API 密钥' } })
    env.ANTHROPIC_API_KEY = 'k'
    answer = null
    await ring()
    expect((await translation()).waiting).toEqual([])
  })
})

describe('the schedule', () => {
  it('is every 24 hours from the first edit on, or as often as an admin says', async () => {
    await tips(winter, 'PUT', { tips: synced('甲'), version: 0 })
    const { nextAt } = await translation()
    expect(nextAt! - Date.now()).toBeGreaterThan(24 * HOUR_MS - 5000)
    expect(alarmAt).toBe(nextAt)
    // By hand in between: the next time stays.
    await translation({ act: 'run' })
    await ring()
    expect([alarmAt, (await translation()).nextAt]).toEqual([nextAt, nextAt])
    const { nextAt: sooner } = await translation({ act: 'schedule', everyHours: 6 })
    expect(Math.abs(sooner! - Date.now() - 6 * HOUR_MS)).toBeLessThan(5000)
    vi.useFakeTimers({ now: sooner! + 1000, toFake: ['Date'] })
    await ring()
    expect(alarmAt).toBe(sooner! + 6 * HOUR_MS)
    vi.useRealTimers()
    expect(await translation({ act: 'schedule', everyHours: 0 })).toMatchObject({ nextAt: null })
    expect(alarmAt).toBe(null)
    await translation({ act: 'run' })
    await ring()
    expect(alarmAt).toBe(null)
  })
  it('is an admin’s to see and to change', async () => {
    expect((await translation(undefined, player)).status).toBe(403)
    expect((await translation({ act: 'run' }, player)).status).toBe(403)
    expect((await translation({ act: 'schedule', everyHours: 5 })).status).toBe(400)
    env.DEV_ORIGINS = undefined
    expect((await translation()).status).toBe(404)
  })
})
