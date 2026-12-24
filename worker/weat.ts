// The shared world on the server: one Durable Object per area, which runs it (src/weat/game.ts) while anyone is
// there, ten times a second, and keeps it: what changed is written every few seconds and as the last one leaves.
// With nobody there it stands still.
//
// The players' code runs in the same object (src/weat/sandbox.ts), in an engine of its own. Before this goes to the
// site it moves to a Worker of its own, reached by a service binding, for Cloudflare's CPU limit to stop what the
// engine cannot (the tests on Cloudflare of 2026-12-22 were made so); here only `Runner` would change.

import { Buffer } from 'node:buffer'

import base from '@jitl/quickjs-ng-wasmfile-release-sync'
import { DurableObject } from 'cloudflare:workers'
import { newVariant } from 'quickjs-emscripten-core'

import wasm from '../node_modules/@jitl/quickjs-ng-wasmfile-release-sync/dist/emscripten-module.wasm'
import { isUserId } from '../src/shared/codes'
import { FRIEND_ACTS } from '../src/shared/friends'
import { isSame } from '../src/shared/same'
import type { Contribution } from '../src/weat/alliance'
import { placesOf, squaresKept, World, type Kept, type Player } from '../src/weat/game'
import { LAND_URL, landFrom, squaresOfLand, type Land } from '../src/weat/land'
import { RUIN } from '../src/weat/ruin'
import { levelOf } from '../src/weat/attributes'
import { Pace } from '../src/weat/chat'
import { FIRST_POLICY } from '../src/weat/luck'
import { giverAt } from '../src/weat/errands'
import type { Stretch, TimeRange } from '../src/shared/timeRange'
import { FIRST_AREA, isLand, LAND_PARTS } from '../src/weat/grid'
import type { GearKind } from '../src/weat/gear'
import { type Change, changeHeld, COINS_MOST, heldOf, type Result } from '../src/weat/changes'
import type { PutOut, ToWorld } from '../src/weat/net'
import { renewKept } from '../src/weat/oldKept'
import { TICK_MS, type WorldPerformance } from '../src/weat/performance'
import type { Shop } from '../src/weat/shops'
import { Sandbox } from '../src/weat/sandbox'
import { CODE_MAX } from '../src/weat/script'
import type { HistoryKind, OnePlayer, PlayerNow, Sanctions } from '../src/weat/users'
import { PLACE, WEATHER_URL, weatherFrom, type Weather } from '../src/weat/weather'
import { makeAllFull } from '../src/weat/whole'
import { type Act, type Entry, entriesBetween, pending, sendPending, systemAct } from './audit'
import { actOnFriend, befriend, friendsOf } from './friends'
import { contribute, modelKept, STAGE_REASON } from './weatAlliance'
import { economyKept } from './weatEconomy'
import { numberEditsKept } from './weatFunctions'
import { gunEditsKept } from './weatGuns'
import { carNameEditsKept } from './weatCars'
import { deviceOf, History } from './weatHistory'
import { type LuckAsk, luckEntries, type LuckNow, luckNowEntry, luckReason } from './weatLuck'
import { Meter } from './weatMeter'
import { askedBy, Pages } from './weatPages'
import { sanctionsOf } from './weatSanctions'
import { keepProblem } from './errors'
import { shopNamesKept } from './weatShops'
import { weatVersion } from './weatVersion'

const SAVE_EVERY_MS = 5000
/** How often it is written down that those who are there still are. */
const SEEN_EVERY_MS = 60_000
/** So much may be done with friends at once by one player, and once more every so often (s). */
const FRIEND_BURST = 10
const FRIEND_EVERY_S = 1
/** The most messages heard from one socket in a second. */
const HEARD_A_S_MAX = 50
/** How often the real weather is asked for; after no answer, sooner; and how long an answer is waited for. */
const WEATHER_EVERY_MS = 15 * 60_000
const WEATHER_AGAIN_MS = 2 * 60_000
const WEATHER_WAIT_MS = 8000
/** The most keys one write to the storage takes. */
const PUT_MAX = 128
const REPLACED: PutOut = { code: 'replaced' }

type Env = { ASSETS: Fetcher; DB: D1Database; /** Set on a dev machine alone (auth.ts). */ DEV_ORIGINS?: string; /** Of that machine's server, for the memory it uses (weatMeter.ts). */ DEV_INSPECTOR?: string }


export class WeatArea extends DurableObject<Env> {
  private world!: World
  private land!: Land
  private timer: ReturnType<typeof setInterval> | null = null
  private at = 0
  private savedAt = 0
  /** When the weather is next asked for. */
  private weatherAt = 0
  private heard = new Map<WebSocket, number>()
  /** Which setting of the luck it is by; and what the log last said it was. */
  private luckVersion = 0
  private luckTold: number | undefined
  private pages = new Pages<WebSocket>()
  private history!: History
  private seenAt = 0
  /** How often each does something with their friends; and, counted up, which telling of them is each one's last. */
  private friendPaces = new WeakMap<WebSocket, Pace>()
  private friendsTold = new Map<string, number>()
  private tellings = 0
  private meter: Meter

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.meter = new Meter({ sql: ctx.storage.sql, counts: () => this.world.counts(), parts: () => this.world.partsPlayed(), local: env.DEV_ORIGINS ? { db: env.DB, inspector: env.DEV_INSPECTOR } : null })
    void weatVersion(env).then((v) => v && this.meter.runs(v.commit))
    const load = async () => {
      const sandbox = await Sandbox.make(newVariant(base, { wasmModule: wasm }))
      const kept = Object.fromEntries(await ctx.storage.list({ start: 'chunk:', end: 'player:' })) as Kept
      const meta = await ctx.storage.get('meta')
      Object.assign(kept, Object.fromEntries(await ctx.storage.list({ prefix: 'scar:' })), Object.fromEntries(await ctx.storage.list({ prefix: 'tablet:' })), Object.fromEntries(await ctx.storage.list({ prefix: 'room:' })), Object.fromEntries(await ctx.storage.list({ prefix: 'team:' })), { meta, sheep: await ctx.storage.get('sheep'), zones: await ctx.storage.get('zones') })
      const ask = (url: string) => env.ASSETS.fetch(`https://assets${url}`)
      const land = (this.land = await landFrom(await ask(LAND_URL), ask))
      if (land.parts) land.parts.tookMs = (ms) => this.meter.spent('land', ms)
      const last = (meta as { land?: string } | undefined)?.land
      // (Not here any more: the world begins again.)
      const was = last && last !== `${land.id}+${RUIN}` ? await squaresOfLand(last, squaresKept(kept), ask).catch(() => undefined) : undefined
      // (What is carried over from the land it was, and what lies about, is put down on the parts it is on.)
      await land.parts?.round(placesOf(kept, !!was))
      this.world = new World(sandbox, land, kept, undefined, undefined, was)
      this.history = new History(ctx.storage.sql, Date.now())
      this.luckVersion = (kept.luckVersion as number | undefined) ?? 0
      this.luckTold = kept.luckTold as number | undefined
      await Promise.all([this.gunsEdited(), this.functionsEdited(), this.carsEdited(), this.economyChanged()])
      await this.contributed([...this.world.given.values()])
      const known = await ctx.storage.get<{ place?: string; weather: Weather; at: number }>('weather')
      // (Of another place: asked for anew.)
      if (known?.place === PLACE.name) (this.world.weather = known.weather), (this.weatherAt = known.at + WEATHER_EVERY_MS)
      // Sockets of before this object was made again: they come back by themselves, to the world as it was kept.
      for (const ws of ctx.getWebSockets()) ws.close(1012, 'again')
    }
    // (What keeps it from being loaded is kept elsewhere than in its own storage, which goes back to what it was.)
    void ctx.blockConcurrencyWhile(() => load().catch(async (e) => {
      await keepProblem(env, 'server', 'world', e)
      throw e
    }))
  }

  /** The guns are as last edited on the admin page, from now on (weatGuns.ts); as they were, should that not be known. */
  async gunsEdited() {
    try {
      this.world.setGuns(await gunEditsKept(this.env.DB))
    } catch (e) {
      this.failed('guns', e)
    }
  }

  /** The numbers the functions go by are as last edited on the admin page, from now on (weatFunctions.ts); as they were, should that not be known. */
  async functionsEdited() {
    try {
      this.world.setNumbers(await numberEditsKept(this.env.DB))
    } catch (e) {
      this.failed('functions', e)
    }
  }

  /** The cars go by the names last given on the admin page, from now on (weatCars.ts); as they were, should those not be known. */
  async carsEdited() {
    try {
      this.world.setCarNames(await carNameEditsKept(this.env.DB))
    } catch (e) {
      this.failed('cars', e)
    }
  }

  /** What all costs, and what the shops and the alliance's model are called, is as it now is in the database (weatEconomy.ts, weatShops.ts, weatAlliance.ts); as it was, should that not be known. */
  async economyChanged() {
    try {
      const [economy, names, model] = await Promise.all([economyKept(this.env.DB), shopNamesKept(this.env.DB), modelKept(this.env.DB)])
      this.world.setEconomy(economy)
      this.world.setShopNames(names)
      this.world.setGoals({ model })
    } catch (e) {
      this.failed('economy', e)
    }
  }

  /** One after another, for the last to be told to be how it is. */
  private contributing: Promise<void> = Promise.resolve()
  /** What players have added to the alliance's goals, as it is kept here, is written in the database (weatAlliance.ts); by that, how far the goals have come. Should it not be, it stays kept, and is written the next time. */
  private contributed(given: readonly Contribution[] = []) {
    return (this.contributing = this.contributing.then(async () => {
      try {
        const area = this.ctx.id.name ?? FIRST_AREA
        const points = await contribute(this.env.DB, area, given)
        this.world.written(given)
        this.world.setGoals({ points })
        for (const { goal, stage } of this.world.completed.splice(0)) {
          const act = await systemAct(this.env, 'system', STAGE_REASON)
          await this.ctx.storage.put(this.noted(act, [{ action: 'update', type: 'alliance', object: '', attribute: `stage/${goal}`, before: stage - 1, after: stage }]))
          await this.tellNoted()
        }
      } catch (e) {
        console.warn('alliance:', e)
      }
    }))
  }

  /**
   * Changes something of a player (weatGifts.ts, weatUsers.ts), here or not, once for each `run`: its name is kept in the
   * same write as that is. 'ok', also if it was made before; or why it was not: 'room', no room for all; 'down', they have
   * fallen; 'stranger', they were never here; 'gone', it is not there any more; 'coins', they have fewer; 'away', they
   * are not here, and have to be. Null: that name is of something else.
   */
  async change(run: string, id: string, change: Change, act: Act): Promise<Result | null> {
    const key = `run:${run}`
    const asked = JSON.stringify([id, change])
    const before = await this.ctx.storage.get<{ asked: string }>(key)
    if (before) return before.asked === asked ? 'ok' : null
    const done = { [key]: { asked, at: Date.now() } }
    const keep = async (was: ReturnType<typeof heldOf>, now: Player) => {
      await this.save({ ...done, [`player:${id}`]: now, ...this.noted(act, entriesBetween('user', id, was, heldOf(now))) })
      await this.tellNoted()
    }
    // (The land there, before anything of theirs is looked at.)
    if (change.do === 'move' && change.to) await this.land.parts?.round([giverAt(change.to)])
    const kept = this.world.players.has(id) ? undefined : await this.ctx.storage.get<Player>(`player:${id}`)
    // (Asked again: they may have come meanwhile.)
    if (this.world.players.has(id)) {
      const now = () => this.world.playerKept(this.world.players.get(id)!)
      const was = heldOf(now())
      const result = this.world.change(id, change)
      if (result === 'ok') await keep(was, structuredClone(now()))
      return result
    }
    if (!kept) return 'stranger'
    renewKept(kept)
    const was = heldOf(kept)
    if (change.do === 'move') {
      const at = change.to && this.world.beforeDoor(change.to)
      if (!at) return change.to ? 'room' : 'away'
      Object.assign(kept, at, { inRoom: undefined, land: this.land.id })
    } else if (change.do === 'full') {
      const { coins = 0 } = kept
      if (!makeAllFull(kept, Date.now(), COINS_MOST)) return 'room'
      if (kept.coins > coins) this.world.noteChange(id, kept.coins - coins)
    } else {
      const result = changeHeld(kept, change, Date.now())
      if (result !== 'ok') return result
      if (change.do === 'coins') this.world.noteChange(id, change.n)
    }
    await keep(was, kept)
    return 'ok'
  }

  /** Every player there has been (weatUsers.ts), and how many were here on each day. (All of them are read: a few thousand at most.) */
  async players(fromDay: number, aheadMin: number): Promise<{ players: PlayerNow[]; active: Record<number, number> }> {
    const kept = await this.ctx.storage.list<Player>({ prefix: 'player:' })
    const visits = this.history.lastVisits()
    const here = [...this.world.players.values()].map((p) => this.world.playerKept(p))
    const all = new Map([...kept.values(), ...here].map((p) => [p.id, p]))
    const players = [...all.values()].map((p) => ({ id: p.id, level: levelOf(p.xp ?? 0).level, coins: p.coins ?? 0, at: { x: p.x, z: p.z }, place: p.inRoom?.place ?? null, isOnline: this.world.players.has(p.id), visit: visits.get(p.id) ?? null }))
    return { players, active: this.history.activeOn(fromDay, aheadMin) }
  }
  async player(id: string, time: Stretch): Promise<OnePlayer> {
    const kept = await this.ctx.storage.get<Player>(`player:${id}`)
    if (kept) renewKept(kept)
    const here = this.world.players.get(id)
    return { player: here ? structuredClone(this.world.playerKept(here)) : (kept ?? null), isOnline: !!here, isDown: !!here?.isDown, visits: this.history.visitsOf(id), coins: this.history.coinsOf(id, time) }
  }
  async notesOf(id: string, of: HistoryKind, time: Stretch, page: number) {
    // (What is not kept yet, too.)
    await this.save()
    return this.history.notesOf(id, of, time, page)
  }

  /** Puts a player out, and tells them why; whether they were here. */
  async putOut(id: string, why: PutOut) {
    const ws = this.pages.socketOf(id)
    if (!ws) return false
    this.refuse(ws, why)
    await this.goes(id, ws)
    return true
  }
  /** The same, as an admin does it. */
  async kick(id: string, act: Act) {
    if (!this.pages.socketOf(id)) return false
    await this.ctx.storage.put(this.noted(act, [{ type: 'user', object: id, attribute: 'isOnline', before: 1, after: 0 }]))
    await this.putOut(id, { code: 'kicked' })
    await this.tellNoted()
    return true
  }
  /** What a player may not do is so as it now is in the database (weatSanctions.ts). */
  async sanctioned(id: string) {
    const { ban } = await this.sanctions(id)
    if (ban) await this.putOut(id, { code: 'banned', ...ban })
  }
  /** (None, should it not be known.) */
  private async sanctions(id: string): Promise<Sanctions> {
    try {
      const all = await sanctionsOf(this.env.DB, id)
      if (all.mute) this.world.mutes.set(id, all.mute.until)
      else this.world.mutes.delete(id)
      return all
    } catch (e) {
      console.warn('sanctions:', e)
      return {}
    }
  }

  async fetch(request: Request) {
    const id = request.headers.get('X-User-Id') ?? ''
    const name = decodeURIComponent(request.headers.get('X-User-Name') ?? '')
    if (!isUserId(id)) return new Response('Bad request', { status: 400 })
    // (Before anything of theirs is looked at: nobody comes or goes between that and their coming in.)
    const [{ ban }] = await Promise.all([this.sanctions(id), this.gunsEdited(), this.functionsEdited(), this.carsEdited(), this.economyChanged(), this.contributed()])
    const lastPage = await this.ctx.storage.get<string>(`seat:${id}`)
    const was = this.world.players.has(id) ? null : await this.ctx.storage.get<Player>(`player:${id}`)
    if (was) await this.land.parts?.round([was])
    // (Read again: something may have been given to them while the land was fetched.)
    const kept = this.world.players.has(id) ? null : await this.ctx.storage.get<Player>(`player:${id}`)
    // (From here on all at once: of two that come together the later one stays.)
    const [client, server] = Object.values(new WebSocketPair())
    const asked = askedBy(request.url)
    const { isLet, old } = ban ? { isLet: false } : this.pages.take(id, asked, server, lastPage)
    if (old) this.refuse(old, REPLACED)
    if (!isLet) {
      // Accepted only to say why, then closed.
      server.accept()
      this.refuse(server, ban ? { code: 'banned', ...ban } : REPLACED)
      return new Response(null, { status: 101, webSocket: client })
    }
    if (asked.page !== lastPage) void this.ctx.storage.put(`seat:${id}`, asked.page)
    this.ctx.acceptWebSocket(server, [id])
    const player = this.world.join(id, name, kept, true)
    this.history.came(id, deviceOf(request.headers.get('User-Agent') ?? ''), Date.now())
    this.send(server, this.world.hello(player))
    void this.tellFriends(id)
    this.begin()
    return new Response(null, { status: 101, webSocket: client })
  }

  /** A page that does not have the player, or no longer: it is told why, and not heard any more. */
  private refuse(ws: WebSocket, why: PutOut) {
    this.send(ws, { t: 'error', ...why })
    try {
      ws.close(4000, why.code)
    } catch {
      // Closed already.
    }
  }

  /** The shops as they are now, how many play, and how far each zone has risen (weatShops.ts). */
  async shops() {
    return { shops: this.world.shopsNow(), online: this.world.players.size, rises: this.world.zones.now }
  }
  /** A shop has so many of a thing, as an admin sets it, until the next truck. */
  async setStock(shop: Shop, kind: GearKind, n: number, act: Act) {
    const attribute = `stock/${kind}`
    await this.save(this.noted(act, entriesBetween('shop', shop.id, { [attribute]: this.world.setStock(shop, kind, n) }, { [attribute]: n })))
    await this.tellNoted()
  }

  /** The luck there is, and what it is by (weatLuck.ts). */
  async luck(): Promise<LuckNow> {
    const { world } = this
    // (With nobody there it is not asked for: rules may go by it.)
    if (Date.now() >= this.weatherAt) await this.askWeather(Date.now())
    return { set: world.luckSet, policy: world.luckPolicy, version: this.luckVersion, now: world.luck, last: world.luckByRules().last, facts: world.luckFacts() }
  }
  /** As an admin sets it: null, and nothing done, if it has been set anew since the version they saw. */
  async setLuck({ set, policy, version }: LuckAsk, act: Act): Promise<LuckNow | null> {
    if (version !== this.luckVersion) return null
    const entries = luckEntries({ set: this.world.luckSet, policy: this.world.luckPolicy }, { set, policy })
    this.luckVersion++
    this.world.luckSet = set
    this.world.luckPolicy = policy
    // (All in one go; no one hears of the change before it is kept. What it now is, is in the log as set, not as changed by itself.)
    this.luckTold = this.world.luck
    // (Rules that are the default ones are not kept, and so are those of whichever version the site is of.)
    const isPreset = isSame(policy, FIRST_POLICY)
    await Promise.all([
      this.ctx.storage.put({ luck: set, ...(isPreset ? {} : { luckPolicy: policy }), luckVersion: this.luckVersion, luckTold: this.luckTold, ...this.noted(act, entries) }),
      isPreset && this.ctx.storage.delete('luckPolicy'),
    ])
    await this.tellNoted()
    return this.luck()
  }
  /** Luck that has changed by its rules is written down in the audit log, as done by the site itself. */
  private async tellLuck() {
    const { luck } = this.world
    const was = this.luckTold
    if (luck === was) return
    this.luckTold = luck
    try {
      const act = await systemAct(this.env, 'schedule', luckReason(this.world.luckPolicy, this.world.luckByRules()))
      await this.ctx.storage.put({ luckTold: luck, ...this.noted(act, [luckNowEntry(was, luck)]) })
      await this.tellNoted()
    } catch (e) {
      this.failed('luck', e)
    }
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const id = this.ctx.getTags(ws)[0]
    if (!this.pages.isOn(id, ws)) return
    const n = (this.heard.get(ws) ?? 0) + 1
    this.heard.set(ws, n)
    this.meter.heard(typeof data === 'string' ? Buffer.byteLength(data) : data.byteLength)
    if (n > HEARD_A_S_MAX || typeof data !== 'string' || data.length > CODE_MAX * 4) return
    let m: ToWorld
    try {
      m = JSON.parse(data)
    } catch {
      return
    }
    if (m?.t === 'ping') return Number.isFinite(m.at) ? this.send(ws, { t: 'pong', at: m.at }) : undefined
    if (m?.t === 'befriend' || m?.t === 'friend') return this.hearOfFriend(id, ws, m)
    const to = this.world.leadsTo(m)
    if (to && isLand(to.x, to.z)) await this.land.parts?.round([to]).catch((e) => this.failed('land', e))
    // (Taken over while the land was fetched.)
    if (!this.pages.isOn(id, ws)) return
    const began = performance.now()
    try {
      if (m?.t !== 'dev') this.world.hear(id, m)
      else if (this.env.DEV_ORIGINS) this.world.dev(id, m)
    } catch (e) {
      this.meter.failed(`message ${m?.t}`, e)
      throw e
    } finally {
      this.meter.spent('hear', performance.now() - began)
    }
  }

  /** Friends are the accounts', kept in the database (friends.ts): the world itself knows nothing of them. */
  private async hearOfFriend(id: string, ws: WebSocket, m: Extract<ToWorld, { t: 'befriend' | 'friend' }>) {
    let pace = this.friendPaces.get(ws)
    if (!pace) this.friendPaces.set(ws, (pace = new Pace(FRIEND_BURST, FRIEND_EVERY_S)))
    const isSoon = !pace.take(Date.now() / 1000)
    try {
      if (m.t === 'befriend') {
        const whom = m.whom as Record<string, unknown> | undefined
        const by = typeof whom?.id === 'string' ? { id: whom.id } : { username: String(whom?.username ?? '') }
        const { id: other, no } = isSoon ? ({ id: null, no: 'later' } as const) : await befriend(this.env.DB, id, by)
        this.send(ws, { t: 'befriended', ask: m.ask, no })
        if (!no) await Promise.all([this.tellFriends(id), this.tellFriends(other!)])
      } else if (!isSoon && FRIEND_ACTS.includes(m.act)) {
        const other = String(m.id)
        const no = await actOnFriend(this.env.DB, id, other, m.act)
        if (no) this.send(ws, { t: 'no', said: [`weat.friend.no.${no}`] })
        await Promise.all([this.tellFriends(id), this.tellFriends(other)])
      }
    } catch (e) {
      this.failed('friends', e)
    }
  }
  /** Tells a player who is here of their friends, as they now are. */
  private async tellFriends(id: string) {
    if (!this.pages.socketOf(id)) return
    const telling = ++this.tellings
    this.friendsTold.set(id, telling)
    try {
      const now = await friendsOf(this.env.DB, id)
      // (Asked for again meanwhile: only the last is told, which is as new as any.)
      const ws = this.friendsTold.get(id) === telling && this.pages.socketOf(id)
      if (ws) this.send(ws, { t: 'friends', ...now })
    } catch (e) {
      this.failed('friends', e)
    }
  }

  async webSocketClose(ws: WebSocket) {
    await this.goes(this.ctx.getTags(ws)[0], ws)
  }
  private async goes(id: string, ws: WebSocket) {
    this.heard.delete(ws)
    // (On another page since, or on another socket of the same: still here.)
    if (!this.pages.close(id, ws)) return
    this.friendsTold.delete(id)
    const player = this.world.leave(id)
    this.history.went(id, Date.now())
    // (With all else that has changed: what they had laid down or taken up is never in two places, or in none.)
    if (player) await this.save({ [`player:${id}`]: player })
    if (this.world.players.size) return
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.meter.stop()
    this.world.drain()
    await this.save()
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws)
  }

  private begin() {
    if (this.timer) return
    this.at = this.savedAt = Date.now()
    this.timer = setInterval(() => this.beat(), TICK_MS)
  }

  /** A tick, measured. */
  private beat() {
    this.meter.begin()
    try {
      this.turn()
    } catch (e) {
      this.meter.failed('tick', e)
      throw e
    } finally {
      this.meter.end()
    }
  }
  private turn() {
    const now = Date.now()
    if (Math.floor(now / 1000) !== Math.floor(this.at / 1000)) this.heard.clear()
    const dt = Math.min(0.3, (now - this.at) / 1000)
    this.at = now
    if (now >= this.weatherAt) void this.askWeather(now)
    this.land.parts?.tend(this.world.whereabouts())
    this.world.tick(dt)
    void this.tellLuck()
    this.meter.did('world')
    // (What has marked the land for good is kept at once.)
    if (this.world.isMarked) {
      this.savedAt = now
      void this.save()
      this.meter.did('save')
    }
    const { all, each } = this.world.drain()
    const text = JSON.stringify(all)
    const bytes = Buffer.byteLength(text)
    for (const ws of this.ctx.getWebSockets()) {
      const id = this.ctx.getTags(ws)[0]
      if (!this.pages.isOn(id, ws)) continue
      const own = each.filter((e) => e.to === id).map((e) => e.msg)
      try {
        ws.send(text)
        this.meter.sent(bytes)
      } catch {
        // Closed already.
      }
      for (const m of own) this.send(ws, m)
    }
    if (now - this.seenAt > SEEN_EVERY_MS) (this.seenAt = now), this.history.seen(now)
    this.meter.did('send')
    if (now - this.savedAt > SAVE_EVERY_MS) {
      this.savedAt = now
      void this.save()
      this.meter.did('save')
    }
  }

  /** Sends a socket a message, if it is still open. */
  private send(ws: WebSocket, msg: object) {
    const text = JSON.stringify(msg)
    try {
      ws.send(text)
      this.meter.sent(Buffer.byteLength(text))
    } catch {
      // Closed already.
    }
  }
  /** For the write that makes the change, and then handed on to the audit log (audit.ts). In another area than the one all play in: `area:attribute`. */
  private noted(act: Act, entries: readonly Entry[]) {
    const area = this.ctx.id.name ?? FIRST_AREA
    this.isTold = false
    return pending(act, area === FIRST_AREA ? entries : entries.map((e) => ({ ...e, attribute: `${area}:${e.attribute}` })))
  }
  private isTold = false
  /** (What does not come through is handed on at the next save.) */
  private async tellNoted() {
    this.isTold = true
    try {
      await sendPending(this.ctx.storage, this.env.DB)
    } catch (e) {
      this.isTold = false
      this.failed('audit', e)
    }
  }

  /** Something the world goes on without, for now. */
  private failed(where: string, e: unknown) {
    console.warn(`${where}:`, e)
    this.meter.failed(where, e)
  }

  /** How the server does (weatPerformance.ts). */
  async performance(range: TimeRange | null): Promise<WorldPerformance> {
    const { parts } = this.land
    const counts = this.world.countsByPart()
    return {
      ...(await this.meter.tell(range)),
      // (A land without parts is all here.)
      parts: LAND_PARTS.map(([x, z], i) => ({ x, z, isHere: parts?.isHere(i) ?? true, ...counts[i] })),
      rises: this.world.zones.now,
    }
  }

  /** What was noted since, for its repair (weatRepairs.ts). */
  async events(from: number) {
    return this.meter.events(from)
  }

  /** The real weather, asked for; the last stays while there is no answer. */
  private async askWeather(now: number) {
    this.weatherAt = now + WEATHER_AGAIN_MS
    try {
      const answer = await fetch(WEATHER_URL, { signal: AbortSignal.timeout(WEATHER_WAIT_MS) })
      const weather = answer.ok ? weatherFrom(await answer.json()) : null
      if (!weather) return this.failed('weather', `no answer to use: ${answer.status}`)
      this.weatherAt = now + WEATHER_EVERY_MS
      this.world.setWeather(weather)
      await this.ctx.storage.put('weather', { place: PLACE.name, weather, at: now })
    } catch (e) {
      this.failed('weather', e)
    }
  }

  /** What has changed, and `more`, written; all of it in one go. */
  private async save(more?: Kept) {
    const given = [...this.world.given.values()]
    const kept = Object.entries({ ...this.world.save(), ...more })
    const notes = this.world.takeNotes()
    const began = performance.now()
    await this.ctx.storage.transaction(async (tx) => {
      this.history.write(notes)
      const gone = kept.filter(([, v]) => v === null).map(([k]) => k)
      for (let i = 0; i < gone.length; i += PUT_MAX) await tx.delete(gone.slice(i, i + PUT_MAX))
      const stays = kept.filter(([, v]) => v !== null)
      for (let i = 0; i < stays.length; i += PUT_MAX) await tx.put(Object.fromEntries(stays.slice(i, i + PUT_MAX)))
    })
    this.meter.saved(performance.now() - began)
    if (given.length) await this.contributed(given)
    if (!this.isTold) void this.tellNoted()
  }
}
