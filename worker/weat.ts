// The shared world on the server: one Durable Object per area, which runs it (src/weat/game.ts) while anyone is
// there, ten times a second, and keeps it: what changed is written every few seconds and as the last one leaves.
// With nobody there it stands still.
//
// The players' code runs in the same object (src/weat/sandbox.ts), in an engine of its own. Before this goes to the
// site it moves to a Worker of its own, reached by a service binding, for Cloudflare's CPU limit to stop what the
// engine cannot (the tests on Cloudflare of 2026-12-22 were made so); here only `Runner` would change.

import base from '@jitl/quickjs-ng-wasmfile-release-sync'
import { DurableObject } from 'cloudflare:workers'
import { newVariant } from 'quickjs-emscripten-core'

import wasm from '../node_modules/@jitl/quickjs-ng-wasmfile-release-sync/dist/emscripten-module.wasm'
import { isUserId } from '../src/shared/codes'
import { World, type Kept, type Player } from '../src/weat/game'
import { pack } from '../src/weat/grid'
import type { FromWorld, ToWorld } from '../src/weat/net'
import { Sandbox } from '../src/weat/sandbox'
import { CODE_MAX } from '../src/weat/script'
import { PLACE, WEATHER_URL, weatherFrom, type Weather } from '../src/weat/weather'
import { send } from './table'

const TICK_MS = 100
const SAVE_EVERY_MS = 5000
/** The most messages heard from one socket in a second. */
const HEARD_A_S_MAX = 50
/** How often the real weather is asked for; after no answer, sooner; and how long an answer is waited for. */
const WEATHER_EVERY_MS = 15 * 60_000
const WEATHER_AGAIN_MS = 2 * 60_000
const WEATHER_WAIT_MS = 8000
/** The most keys one write to the storage takes. */
const PUT_MAX = 128

export class WeatArea extends DurableObject<object> {
  private world!: World
  private timer: ReturnType<typeof setInterval> | null = null
  private at = 0
  private savedAt = 0
  /** When the weather is next asked for. */
  private weatherAt = 0
  /** Sockets whose first picture of the world is being packed: what is said to them meanwhile, in order. */
  private waiting = new Map<WebSocket, FromWorld[]>()
  private heard = new Map<WebSocket, number>()

  constructor(ctx: DurableObjectState, env: object) {
    super(ctx, env)
    void ctx.blockConcurrencyWhile(async () => {
      const sandbox = await Sandbox.make(newVariant(base, { wasmModule: wasm }))
      const kept = Object.fromEntries(await ctx.storage.list({ start: 'chunk:', end: 'player:' })) as Kept
      const meta = await ctx.storage.get('meta')
      Object.assign(kept, Object.fromEntries(await ctx.storage.list({ prefix: 'tablet:' })), { meta, sheep: await ctx.storage.get('sheep') })
      this.world = new World(sandbox, kept)
      const known = await ctx.storage.get<{ place?: string; weather: Weather; at: number }>('weather')
      // (Of another place: asked for anew.)
      if (known?.place === PLACE.name) (this.world.weather = known.weather), (this.weatherAt = known.at + WEATHER_EVERY_MS)
      // Sockets of before this object was made again: they come back by themselves, to the world as it was kept.
      for (const ws of ctx.getWebSockets()) ws.close(1012, 'again')
    })
  }

  async fetch(request: Request) {
    const id = request.headers.get('X-User-Id') ?? ''
    const name = decodeURIComponent(request.headers.get('X-User-Name') ?? '')
    if (!isUserId(id)) return new Response('Bad request', { status: 400 })
    const [client, server] = Object.values(new WebSocketPair())
    for (const old of this.ctx.getWebSockets(id)) {
      send(old, { t: 'error', code: 'replaced' })
      old.close(4000, 'replaced')
    }
    const kept = this.world.players.has(id) ? null : await this.ctx.storage.get<Player>(`player:${id}`)
    this.ctx.acceptWebSocket(server, [id])
    const player = this.world.join(id, name, kept)
    // The world as it is now; what happens while it is packed is told after it.
    const hello = this.world.hello(player)
    const cells = this.world.grid.cells.slice()
    this.waiting.set(server, [])
    void pack(cells).then((packed) => {
      send(server, { ...hello, cells: packed })
      for (const m of this.waiting.get(server) ?? []) send(server, m)
      this.waiting.delete(server)
    })
    this.begin()
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const n = (this.heard.get(ws) ?? 0) + 1
    this.heard.set(ws, n)
    if (n > HEARD_A_S_MAX || typeof data !== 'string' || data.length > CODE_MAX * 4 || this.waiting.has(ws)) return
    let m: ToWorld
    try {
      m = JSON.parse(data)
    } catch {
      return
    }
    this.world.hear(this.ctx.getTags(ws)[0], m)
  }

  async webSocketClose(ws: WebSocket) {
    this.heard.delete(ws)
    this.waiting.delete(ws)
    const id = this.ctx.getTags(ws)[0]
    // (Come back in another tab: still here.)
    if (this.ctx.getWebSockets(id).some((other) => other !== ws && other.readyState === WebSocket.OPEN)) return
    const player = this.world.leave(id)
    if (player) await this.ctx.storage.put(`player:${id}`, player)
    if (this.world.players.size) return
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.world.drain()
    await this.save()
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws)
  }

  private begin() {
    if (this.timer) return
    this.at = this.savedAt = Date.now()
    this.timer = setInterval(() => this.turn(), TICK_MS)
  }

  private turn() {
    const now = Date.now()
    if (Math.floor(now / 1000) !== Math.floor(this.at / 1000)) this.heard.clear()
    const dt = Math.min(0.3, (now - this.at) / 1000)
    this.at = now
    if (now >= this.weatherAt) void this.askWeather(now)
    this.world.tick(dt)
    const { all, each } = this.world.drain()
    const text = JSON.stringify(all)
    for (const ws of this.ctx.getWebSockets()) {
      const id = this.ctx.getTags(ws)[0]
      const own = each.filter((e) => e.to === id).map((e) => e.msg)
      const queue = this.waiting.get(ws)
      if (queue) queue.push(all, ...own)
      else {
        try {
          ws.send(text)
        } catch {
          // Closed already.
        }
        for (const m of own) send(ws, m)
      }
    }
    if (now - this.savedAt > SAVE_EVERY_MS) {
      this.savedAt = now
      void this.save()
    }
  }

  /** The real weather, asked for; the last stays while there is no answer. */
  private async askWeather(now: number) {
    this.weatherAt = now + WEATHER_AGAIN_MS
    try {
      const answer = await fetch(WEATHER_URL, { signal: AbortSignal.timeout(WEATHER_WAIT_MS) })
      const weather = answer.ok ? weatherFrom(await answer.json()) : null
      if (!weather) return console.warn('weather: no answer to use', answer.status)
      this.weatherAt = now + WEATHER_EVERY_MS
      this.world.setWeather(weather)
      await this.ctx.storage.put('weather', { place: PLACE.name, weather, at: now })
    } catch (e) {
      console.warn('weather:', e)
    }
  }

  /** What has changed, written; all of it in one go wherever it fits one. */
  private async save() {
    const kept = Object.entries(this.world.save())
    await this.ctx.storage.transaction(async (tx) => {
      const gone = kept.filter(([, v]) => v === null).map(([k]) => k)
      if (gone.length) await tx.delete(gone)
      const stays = kept.filter(([, v]) => v !== null)
      for (let i = 0; i < stays.length; i += PUT_MAX) await tx.put(Object.fromEntries(stays.slice(i, i + PUT_MAX)))
    })
  }
}
