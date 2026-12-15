// games.wintery.io: the static site, plus online rooms for eight-ball, and the card room's tables.
//
//   POST /api/rooms            makes a room and answers { code }
//   GET  /api/rooms/:code/ws   joins it over a WebSocket (?id=<user id>)
//   GET  /api/rooms/:code      answers { back }: whether that player should go back in (?id=<user id>)
//
//   POST /api/tables, GET /api/tables/:code/ws, GET /api/tables/:code: the same for blackjack (worker/blackjack.ts).
//   POST /api/doudizhu, GET /api/doudizhu/:code/ws, GET /api/doudizhu/:code: and for dou dizhu (worker/doudizhu.ts).
//
// Each room is one Durable Object. It holds the table, plays every shot itself with the same
// physics and rules as the page, and passes each player's aim to the other as it changes.

import { DurableObject } from 'cloudflare:workers'

import { CODE_ALPHABET, CODE_LENGTH, ROOM_CLOCKS, isCode, isUserId, type FromRoom, type Seats, type Stroke, type ToRoom } from '../src/billiards/net'
import { DT, MAX_SPEED, cloneBalls, freeSpot, isMoving, kick, newEvents, step, type Ball, type Sim } from '../src/billiards/physics'
import { apply, judge, newBalls, newRules, other, timeOut, type Player, type Rules } from '../src/billiards/rules'
import { handleAuth, userOf, type AuthEnv } from './auth'
import { CardTable } from './blackjack'
import { DdzTable } from './doudizhu'
import { changeChips, chipsChange, devChips } from './seats'

export { CardTable, DdzTable }

interface Env extends AuthEnv {
  ASSETS: Fetcher
  ROOMS: DurableObjectNamespace<Room>
  TABLES: DurableObjectNamespace<CardTable>
  DDZ: DurableObjectNamespace<DdzTable>
  /** On a local server only (.env): where the dev panel's settings files are written (scripts/settings-server.mjs). */
  SETTINGS_SERVER?: string
}

/** A room nobody is in is removed after this long. */
const IDLE_MS = 30 * 60 * 1000
/** After a shot, the clock starts once the balls have stopped on the players' screens: the shot's own length, and this. */
const SETTLE_MS = 1500
/** A shot that reaches the room just after the clock ran out still counts. */
const GRACE_MS = 600

type Saved = {
  code: string
  ids: [string | null, string | null]
  ready: [boolean, boolean]
  started: boolean
  balls: Ball[]
  rules: Rules
  /** Seconds per shot, 0 for none. */
  clock: number
  /** Whether the aim shows where the balls go after contact, for both players. */
  assist: boolean
  /** When the shot clock runs out, epoch ms; 0 when no clock runs. */
  deadline: number
  rematch: [boolean, boolean]
  touched: number
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const auth = await handleAuth(request, env)
    if (auth) return auth
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    // The dev panel's settings files, written on this machine: a local server's only (the site has no such address).
    if (url.pathname.startsWith('/api/settings/')) {
      if (!env.SETTINGS_SERVER) return new Response('Not found', { status: 404 })
      return fetch(new Request(env.SETTINGS_SERVER + url.pathname, request))
    }
    // Every room and table is for players signed in.
    const user = await userOf(request, env)
    if (!user) return new Response('Signed out', { status: 401 })
    /** The request on to a room or table, saying who it is from (set here only: the objects are reached through this Worker alone). */
    const as = () => {
      const r = new Request(request)
      r.headers.set('X-User-Id', user.id)
      r.headers.set('X-User-Name', encodeURIComponent(user.name))
      return r
    }
    // The dev panel's chips: on a local server only (DEV_ORIGINS, as its sign-in by name; never set on the site).
    // (GET: where they are now, at a table the seat's, and the fewest they may be left with; seats.ts, DevChips.)
    if (url.pathname === '/api/dev/chips' && (request.method === 'GET' || request.method === 'POST')) {
      if (!env.DEV_ORIGINS) return new Response('Not found', { status: 404 })
      let now
      if (request.method === 'GET') now = await devChips(env, user.id)
      else {
        const change = chipsChange(await request.json().catch(() => null))
        if (!change) return new Response('Bad request', { status: 400 })
        now = await changeChips(env, user.id, change)
      }
      // (Null: at a table that has no seat for the account any more.)
      if (!now) return Response.json({ error: 'not seated' }, { status: 409 })
      return Response.json({ user: { ...user, chips: now.chips }, floor: now.floor })
    }
    // The dev panel's 领取 claims, all given back: on a local server only.
    if (url.pathname === '/api/dev/claims' && request.method === 'POST') {
      if (!env.DEV_ORIGINS) return new Response('Not found', { status: 404 })
      await env.DB.prepare('UPDATE users SET claims = 0 WHERE id = ?').bind(user.id).run()
      return Response.json({ user: { ...user, claims: 0 } })
    }
    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      const asked = (await request.json().catch(() => ({}))) as { clock?: unknown; assist?: unknown }
      const clock = typeof asked.clock === 'number' && ROOM_CLOCKS.includes(asked.clock) ? asked.clock : 30
      const assist = asked.assist !== false
      for (let i = 0; i < 8; i++) {
        const code = newCode()
        if (await env.ROOMS.getByName(code).create(code, clock, assist)) return Response.json({ code })
      }
      return new Response('No room free', { status: 503 })
    }
    const ws = url.pathname.match(/^\/api\/rooms\/([^/]+)\/ws$/)
    if (ws) {
      const code = ws[1].toUpperCase()
      if (!isCode(code) || request.headers.get('Upgrade') !== 'websocket') return new Response('Bad request', { status: 400 })
      return env.ROOMS.getByName(code).fetch(as())
    }
    const peek = url.pathname.match(/^\/api\/rooms\/([^/]+)$/)
    if (peek && request.method === 'GET') {
      const code = peek[1].toUpperCase()
      if (!isCode(code)) return new Response('Bad request', { status: 400 })
      return Response.json({ back: await env.ROOMS.getByName(code).back(user.id) })
    }
    if (url.pathname === '/api/tables' && request.method === 'POST') {
      for (let i = 0; i < 8; i++) {
        const code = newCode()
        if (await env.TABLES.getByName(code).create(code)) return Response.json({ code })
      }
      return new Response('No table free', { status: 503 })
    }
    const tableWs = url.pathname.match(/^\/api\/tables\/([^/]+)\/ws$/)
    if (tableWs) {
      const code = tableWs[1].toUpperCase()
      if (!isCode(code) || request.headers.get('Upgrade') !== 'websocket') return new Response('Bad request', { status: 400 })
      return env.TABLES.getByName(code).fetch(as())
    }
    const tablePeek = url.pathname.match(/^\/api\/tables\/([^/]+)$/)
    if (tablePeek && request.method === 'GET') {
      const code = tablePeek[1].toUpperCase()
      if (!isCode(code)) return new Response('Bad request', { status: 400 })
      return Response.json({ back: await env.TABLES.getByName(code).back(user.id) })
    }
    if (url.pathname === '/api/doudizhu' && request.method === 'POST') {
      for (let i = 0; i < 8; i++) {
        const code = newCode()
        if (await env.DDZ.getByName(code).create(code)) return Response.json({ code })
      }
      return new Response('No table free', { status: 503 })
    }
    const ddzWs = url.pathname.match(/^\/api\/doudizhu\/([^/]+)\/ws$/)
    if (ddzWs) {
      const code = ddzWs[1].toUpperCase()
      if (!isCode(code) || request.headers.get('Upgrade') !== 'websocket') return new Response('Bad request', { status: 400 })
      return env.DDZ.getByName(code).fetch(as())
    }
    const ddzPeek = url.pathname.match(/^\/api\/doudizhu\/([^/]+)$/)
    if (ddzPeek && request.method === 'GET') {
      const code = ddzPeek[1].toUpperCase()
      if (!isCode(code)) return new Response('Bad request', { status: 400 })
      return Response.json({ back: await env.DDZ.getByName(code).back(user.id) })
    }
    return new Response('Not found', { status: 404 })
  },
} satisfies ExportedHandler<Env>

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH))
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')
}

export class Room extends DurableObject<Env> {
  room: Saved | null = null

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.room = (await ctx.storage.get<Saved>('room')) ?? null
      // Rooms made before the clock was a setting.
      if (this.room && this.room.clock === undefined) this.room.clock = 30
      if (this.room && this.room.assist === undefined) this.room.assist = true
    })
  }

  /** Called by the Worker for a new code. False if the code is already a room. */
  async create(code: string, clock = 30, assist = true) {
    if (this.room) return false
    this.room = {
      code,
      ids: [null, null],
      ready: [false, false],
      started: false,
      balls: newBalls(),
      rules: newRules(0),
      clock,
      assist,
      deadline: 0,
      rematch: [false, false],
      touched: Date.now(),
    }
    await this.save()
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS)
    return true
  }

  /**
   * Whether a player who sits here and opened the online game again should be put back in: a game
   * under way, a room still waiting for its game, or a finished game with the other player still here.
   */
  async back(id: string) {
    const room = this.room
    if (!room) return false
    const seat = room.ids.indexOf(id)
    if (seat === -1) return false
    return !room.started || this.live() || this.seats().online[other(seat as Player)]
  }

  async fetch(request: Request) {
    const id = request.headers.get('X-User-Id') ?? ''
    const [client, server] = Object.values(new WebSocketPair())
    const room = this.room
    let seat: Player | null = null
    if (room && isUserId(id)) {
      const known = room.ids.indexOf(id)
      if (known !== -1) seat = known as Player
      else if (room.ids[0] === null) seat = 0
      else if (room.ids[1] === null) seat = 1
    }
    if (!room || seat === null) {
      // Accepted only to say why, then closed.
      server.accept()
      send(server, { t: 'error', code: room ? 'full' : 'missing' })
      server.close(4004, room ? 'full' : 'missing')
      return new Response(null, { status: 101, webSocket: client })
    }

    // The same player in another tab: the newer one keeps the seat.
    for (const old of this.ctx.getWebSockets(id)) {
      send(old, { t: 'error', code: 'replaced' })
      old.close(4000, 'replaced')
    }
    const wasEmpty = this.sockets().length === 0
    this.ctx.acceptWebSocket(server, [id])
    server.serializeAttachment({ seat })
    room.ids[seat] = id
    room.touched = Date.now()
    // Back in an empty room: the clock starts again for whoever's turn it is.
    if (wasEmpty && this.live()) room.deadline = this.turnEnds(0)
    await this.save()
    await this.schedule()

    send(server, { t: 'state', seat, ready: room.ready[seat], started: room.started, clock: room.clock, assist: room.assist, left: this.left(), ...this.seats(), balls: room.balls, rules: room.rules })
    this.broadcast({ t: 'seats', ...this.seats() }, server)
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const room = this.room
    if (!room || typeof data !== 'string' || data.length > 2000) return
    const { seat } = ws.deserializeAttachment() as { seat: Player }
    let msg: ToRoom
    try {
      msg = JSON.parse(data)
    } catch {
      return
    }
    room.touched = Date.now()

    if (msg.t === 'live') {
      // Not stored: passed straight on to the other player.
      if (this.live() && room.rules.turn === seat) this.toSeat(other(seat), data)
      return
    }

    if (msg.t === 'ready') {
      room.ready[seat] = true
      if (!room.started && room.ready[0] && room.ready[1]) {
        room.started = true
        this.newGame(0)
      }
      await this.save()
      await this.schedule()
      return
    }

    if (msg.t === 'clock') {
      // The creator's to set, between games.
      if (seat !== 0 || this.live() || !ROOM_CLOCKS.includes(msg.clock)) return
      room.clock = msg.clock
      this.broadcast({ t: 'clock', clock: room.clock })
      await this.save()
      return
    }

    if (msg.t === 'assist') {
      if (seat !== 0 || this.live() || typeof msg.on !== 'boolean') return
      room.assist = msg.on
      this.broadcast({ t: 'assist', on: room.assist })
      await this.save()
      return
    }

    if (msg.t === 'end') {
      // Either player may quit: the room goes, and both are sent away.
      this.broadcast({ t: 'ended' })
      for (const s of this.ctx.getWebSockets()) s.close(4001, 'ended')
      this.room = null
      await this.ctx.storage.deleteAlarm()
      await this.ctx.storage.deleteAll()
      return
    }

    if (msg.t === 'rematch') {
      if (!room.started || room.rules.winner === null) return
      room.rematch[seat] = true
      if (room.rematch[0] && room.rematch[1]) this.newGame(other(room.rules.breaker))
      await this.save()
      await this.schedule()
      return
    }

    if (msg.t === 'shot') {
      if (!this.live() || room.rules.turn !== seat || (room.deadline && Date.now() > room.deadline + GRACE_MS)) {
        // Out of turn or out of time: put the player's table right.
        send(ws, { t: 'state', seat, ready: room.ready[seat], started: room.started, clock: room.clock, assist: room.assist, left: this.left(), ...this.seats(), balls: room.balls, rules: room.rules })
        return
      }
      const stroke = cleanStroke(msg)
      if (!stroke) return
      this.play(seat, stroke)
      await this.save()
      await this.schedule()
    }
  }

  async webSocketClose(ws: WebSocket) {
    const room = this.room
    if (!room) return
    room.touched = Date.now()
    this.broadcast({ t: 'seats', ...this.seats(ws) }, ws)
    await this.save()
    await this.schedule()
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws)
  }

  async alarm() {
    const room = this.room
    if (!room) return
    const now = Date.now()
    if (this.sockets().length === 0) {
      if (now - room.touched >= IDLE_MS) {
        await this.ctx.storage.deleteAll()
        this.room = null
        return
      }
    } else if (this.live() && room.deadline && now >= room.deadline + GRACE_MS) {
      const by = room.rules.turn
      room.rules = timeOut(room.rules)
      room.deadline = this.turnEnds(0)
      this.broadcast({ t: 'timeout', by, left: this.left(), balls: room.balls, rules: room.rules })
      await this.save()
    }
    await this.schedule()
  }

  // ── The game ──────────────────────────────────────────────────────────────

  /** A game is on and nobody has won it yet. */
  private live() {
    const room = this.room
    return !!room && room.started && room.rules.winner === null
  }

  private newGame(breaker: Player) {
    const room = this.room!
    room.balls = newBalls()
    room.rules = newRules(breaker)
    room.rematch = [false, false]
    room.deadline = this.turnEnds(0)
    this.broadcast({ t: 'start', left: this.left(), balls: room.balls, rules: room.rules })
  }

  /** Plays a shot to rest, exactly as the pages do, and tells both players how it ended. */
  private play(by: Player, stroke: Stroke) {
    const room = this.room!
    const balls = cloneBalls(room.balls)
    const cue = balls.find((b) => b.n === 0)!
    if (room.rules.ballInHand && stroke.c && freeSpot(balls, stroke.c.x, stroke.c.y, room.rules.ballInHand === 'kitchen', 0)) {
      cue.x = stroke.c.x
      cue.y = stroke.c.y
    } else {
      stroke.c = null
    }
    const before = cloneBalls(balls)
    const sim: Sim = { balls, spin: { x: 0, y: 0 }, ev: newEvents() }
    kick(sim, stroke.vx, stroke.vy, stroke.s)
    let steps = 0
    const most = Math.ceil(60 / DT)
    while (isMoving(sim.balls) && steps < most) {
      step(sim)
      steps++
    }
    for (const b of balls) {
      b.vx = b.vy = 0
      b.rx = b.ry = 0
    }
    const verdict = judge(room.rules, before, sim.ev)
    room.rules = apply(room.rules, balls, verdict)
    room.balls = balls
    room.deadline = room.rules.winner === null ? this.turnEnds(steps * DT * 1000 + SETTLE_MS) : 0
    this.broadcast({ t: 'shot', by, verdict, left: this.left(), ...stroke, balls: room.balls, rules: room.rules })
  }

  /** When a turn starting `after` ms from now runs out; 0 without a clock. */
  private turnEnds(after: number) {
    const room = this.room!
    return room.clock ? Date.now() + after + room.clock * 1000 : 0
  }

  // ── Plumbing ──────────────────────────────────────────────────────────────

  private left() {
    const room = this.room
    return room && room.deadline ? Math.max(0, room.deadline - Date.now()) : null
  }

  private sockets(except?: WebSocket) {
    return this.ctx.getWebSockets().filter((ws) => ws !== except && ws.readyState === WebSocket.OPEN)
  }

  private seats(except?: WebSocket): Seats {
    const room = this.room!
    const online: [boolean, boolean] = [false, false]
    for (const ws of this.sockets(except)) online[(ws.deserializeAttachment() as { seat: Player }).seat] = true
    return { ids: room.ids, online }
  }

  private toSeat(seat: Player, data: string) {
    const id = this.room!.ids[seat]
    if (!id) return
    for (const ws of this.ctx.getWebSockets(id)) if (ws.readyState === WebSocket.OPEN) ws.send(data)
  }

  private broadcast(msg: FromRoom, except?: WebSocket) {
    const data = JSON.stringify(msg)
    for (const ws of this.sockets(except)) ws.send(data)
  }

  private async save() {
    if (this.room) await this.ctx.storage.put('room', this.room)
  }

  /** One alarm does two jobs: the shot clock while anybody is here, and clearing the room once everybody has gone. */
  private async schedule() {
    const room = this.room
    if (!room) return
    const at = this.sockets().length > 0 && this.live() && room.deadline ? room.deadline + GRACE_MS : room.touched + IDLE_MS
    await this.ctx.storage.setAlarm(at)
  }
}

function send(ws: WebSocket, msg: FromRoom) {
  try {
    ws.send(JSON.stringify(msg))
  } catch {
    // Closed already.
  }
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

/** A stroke from a player, checked: no faster than the cue can hit, spin on the ball's face. */
function cleanStroke(m: Stroke): Stroke | null {
  if (!finite(m.a) || !finite(m.p) || !finite(m.vx) || !finite(m.vy) || !m.s || !finite(m.s.x) || !finite(m.s.y)) return null
  if (Math.sqrt(m.vx * m.vx + m.vy * m.vy) > MAX_SPEED * 1.0001) return null
  if (Math.sqrt(m.s.x * m.s.x + m.s.y * m.s.y) > 1.0001) return null
  const c = m.c && finite(m.c.x) && finite(m.c.y) ? { x: m.c.x, y: m.c.y } : null
  return { a: m.a, p: Math.max(0, Math.min(1, m.p)), s: { x: m.s.x, y: m.s.y }, vx: m.vx, vy: m.vy, c }
}
