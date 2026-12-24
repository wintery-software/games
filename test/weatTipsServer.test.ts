// The survival guide's lines as kept on the server (worker/weatTips.ts), over a D1 made of Node's own SQLite.

import { beforeEach, describe, expect, it } from 'vitest'

import { d1, migrated } from './d1'

import type { AdminEnv } from '../worker/admin'
import type { User } from '../worker/auth'
import { handleWeatTips } from '../worker/weatTips'

describe('the list kept on the server', () => {
  const winter: User = { id: 'u1', username: 'winter', name: '甲', chips: 0, totalChips: 0, claims: 0 }
  const player: User = { id: 'u2', username: 'player', name: '乙', chips: 0, totalChips: 0, claims: 0 }
  let env: AdminEnv
  beforeEach(() => {
    env = { DB: d1(migrated()), DEV_ORIGINS: 'http://localhost:4321' } as unknown as AdminEnv
  })
  const call = async (user: User, method: string, body?: unknown) => {
    const r = (await handleWeatTips(new Request('http://x/api/weat/tips', { method, body: body === undefined ? undefined : JSON.stringify(body) }), env, user))!
    return { status: r.status, json: (await r.json().catch(() => null)) as unknown }
  }
  it('is none until edited, then what was last kept, to everyone', async () => {
    expect((await call(player, 'GET')).json).toEqual({ tips: null, version: 0, canEdit: false })
    expect(await call(winter, 'PUT', { tips: { 'zh-CN': ['甲 ', '乙'] }, version: 0 })).toEqual({ status: 200, json: { version: 1 } })
    expect(await call(winter, 'PUT', { tips: { 'zh-CN': ['丙'] }, version: 1 })).toEqual({ status: 200, json: { version: 2 } })
    expect((await call(player, 'GET')).json).toEqual({ tips: { 'zh-CN': ['丙'] }, version: 2, canEdit: false })
    expect((await call(winter, 'GET')).json).toMatchObject({ canEdit: true })
  })
  it('is not overwritten by an edit from an older one', async () => {
    expect((await call(winter, 'PUT', { tips: { 'zh-CN': ['甲'] }, version: 3 })).status).toBe(409)
    await call(winter, 'PUT', { tips: { 'zh-CN': ['甲'] }, version: 0 })
    expect((await call(winter, 'PUT', { tips: { 'zh-CN': ['乙'] }, version: 0 })).status).toBe(409)
    expect((await call(player, 'GET')).json).toMatchObject({ tips: { 'zh-CN': ['甲'] }, version: 1 })
  })
  it('is edited by an admin alone, on a local server alone, and only into a list', async () => {
    expect((await call(player, 'PUT', { tips: { 'zh-CN': ['甲'] }, version: 0 })).status).toBe(403)
    expect((await call(winter, 'PUT', { tips: { 'zh-CN': [] }, version: 0 })).status).toBe(400)
    expect((await call(winter, 'PUT', { tips: { 'zh-CN': ['甲'] } })).status).toBe(400)
    env = { ...env, DEV_ORIGINS: undefined } as AdminEnv
    expect((await call(winter, 'PUT', { tips: { 'zh-CN': ['甲'] }, version: 0 })).status).toBe(404)
    expect((await call(winter, 'GET')).json).toEqual({ tips: null, version: 0, canEdit: false })
  })
})
