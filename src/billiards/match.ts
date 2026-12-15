// One game on one canvas: the table, the players' turns, input, the computer and the drawing loop.

import { think, type Plan } from './ai'
import type { Level } from '../shared/levels'
import type { FromRoom, Live, Stroke, Table } from './net'
import type { ReplayShot } from './position'
import { cloneBalls, cueVelocity, DT, freeSpot, isMoving, kick, nearestPocket, newEvents, step, strike, type Ball, type Sim, type Spin } from './physics'
import { Renderer, type Sinking } from './renderer'
import { apply, groupBalls, judge, newBalls, newRules, other, targets, timeOut, type Foul, type Group, type Player, type Rules, type Verdict } from './rules'
import { sound, unlock } from './sound'
import { HEAD_X, L, POCKET_DEPTH, R, W } from './table'

export type Mode = 'ai' | 'duo' | 'demo' | 'online'

export type Ui = {
  turn: Player
  groups: [Group | null, Group | null]
  onTable: number[]
  /** Balls the shooter may hit, by number. */
  targets: number[]
  phase: 'aim' | 'moving' | 'over'
  human: boolean
  ballInHand: Rules['ballInHand']
  breaking: boolean
  winner: Player | null
  power: number
  spin: Spin
  /** Off the table (computer and two players on one device): when the shot clock runs out, on performance.now()'s clock. */
  deadline: number | null
  /** The computer's turn, from the moment the balls stop till it strikes. */
  thinking: boolean
  /** A seed's shots being played out before the game (see replay): the shot under way, of how many. */
  replay: { shot: number; of: number } | null
}

/** A short message about the last shot. `text` is the plain wording; the other fields let the page colour it. */
export type Note = { id: number; text: string } & (
  | { kind: 'rerack' }
  | { kind: 'foul'; who: string; detail: string }
  | { kind: 'assign'; who: string; group: Group }
  | { kind: 'eight' }
)
type NoteBody = Note extends infer N ? (N extends Note ? Omit<N, 'id'> : never) : never

const FOUL: Record<Foul, string> = {
  scratch: '母球落袋',
  miss: '空杆',
  wrong: '先碰非目标球',
  rail: '无球碰库',
  timeout: '超时',
}

type Shot = Extract<FromRoom, { t: 'shot' }>
type Timeout = Extract<FromRoom, { t: 'timeout' }>

type AiStep = {
  stage: 'think' | 'place' | 'look' | 'turn' | 'charge' | 'hold'
  t: number
  /** The search while it runs, a few simulated shots a frame. */
  mind?: Generator<void, Plan>
  plan?: Plan
  /** How long it looks this shot over (s), once it has chosen it. */
  look?: number
  from?: { x: number; y: number; angle: number }
}

/** Gravity (mm/s²), and the step a falling ball is moved by (s). */
const G = 9810
const SINK_STEP_S = 1 / 480
/** How fast (1/s) a ball on a hole's edge loses its motion along the edge (see fall). */
const RIM_RUB = 30

/**
 * After the balls stop, the computer stands back AI_REST_S (s) before it takes up its cue, as a
 * player would. Then it looks the shot over before it turns the cue: AI_LOOK_S for the easiest shot,
 * AI_PONDER_S more for the hardest, a quarter more or less at random, and never over AI_LOOK_MAX_S.
 */
const AI_REST_S = 0.8
const AI_LOOK_S = 0.35
const AI_PONDER_S = 1.5
const AI_LOOK_MAX_S = 2.2

const lookTime = (hard = 0.5) => Math.min(AI_LOOK_MAX_S, (AI_LOOK_S + hard * AI_PONDER_S) * (0.75 + Math.random() * 0.5))

/** A replay runs this many times as fast as life, and the computer looks each shot over this long (s). */
const REPLAY_SPEED = 4
const REPLAY_LOOK_S = 0.2

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export class Match {
  mode: Mode
  names: [string, string]
  renderer: Renderer
  canvas: HTMLCanvasElement
  balls: Ball[] = newBalls()
  rules: Rules = newRules(0)
  sim: Sim
  phase: 'aim' | 'stroke' | 'moving' | 'over' = 'aim'
  aim = 0
  power = 0
  spin: Spin = { x: 0, y: 0 }
  stroke = 0
  strokeT = 0
  cueAlpha = 0
  /** A thing to play with held (see props.ts): where the finger went down, and whether it has moved since. */
  prop: { x: number; y: number; moved: boolean } | null = null
  /** The cue ball's place at the strike; the cue stays there while it fades. */
  cueFrom: { x: number; y: number } | null = null
  sinking: Sinking[] = []
  before: Ball[] = []
  /** The crowd jeered this shot already: a scratch and a lost black 8 together get one jeer. */
  private jeered = false
  /** Object balls the player at the table potted in a row this turn, for the crowd's approval. */
  private streak = { by: -1, balls: 0 }
  time = 0
  acc = 0
  raf = 0
  last = 0
  visible = true
  /** Nothing drawn and nothing played while set (a scene kept for later, out of sight). */
  paused = false
  ai: AiStep | null = null
  /** How well the computer plays. */
  level: Level = 'normal'
  /**
   * What a finger on the table moves. A line through the cue ball's centre, across the aim, splits
   * the table. `stick`: a finger on the cue's side of it turns the cue round the ball as the finger
   * goes round, for big turns. `fine`: a finger on the far side turns the aim a little for a long
   * slide across it, for the last fraction of a degree. `cue`: the cue ball itself, in hand.
   * Neither turn jumps when the finger lands: only its movement counts.
   */
  drag: null | 'cue' | 'stick' | 'fine' = null
  /** Where the finger last was, in world units. */
  dragFrom = { x: 0, y: 0 }
  /** A popover is open over the table: a press is for closing it, not for aiming. */
  covered = false
  coveredUntil = 0
  onUi: (ui: Ui) => void
  onNote: (n: Note) => void
  noteId = 0
  soundOn: boolean
  watch = 0
  restartTimer = 0
  /** Demo without motion: the rack stays where it is. */
  still: boolean
  /** Waiting for the players: drawn, but nobody can shoot until `begin()`. */
  held: boolean
  /** Before the game: the shots that led to a seed's position, played out (see replay), and that position. */
  replaying: { shots: ReplayShot[]; next: number; end: Table } | null = null

  // Online: this page plays one seat; the room plays every shot and has the last word on how it ended.
  seat: Player = 0
  onLive: (l: Live) => void
  onStroke: (s: Stroke) => void
  /** How the shot now rolling ended, from the room. */
  outcome: (Table & { verdict: Verdict }) | null = null
  /** The other player's stroke, played when the cue comes through. */
  theirs: Stroke | null = null
  /** What came from the room while a shot was still rolling here. */
  backlog: (Shot | Timeout)[] = []
  /** The other player is moving the cue ball. */
  theyPlace = false
  liveT = 0
  liveKey = ''

  /** Show where the balls go after contact. */
  assist = true
  /** The device's lean, read every frame (tilt.ts keeps it); the 3D camera leans with it. */
  tilt: { x: number; y: number } = { x: 0, y: 0 }
  /** Seconds per shot off the table, 0 for no clock. (Online, the room keeps the clock.) */
  clock = 0
  turnEnds: number | null = null

  constructor(
    canvas: HTMLCanvasElement,
    mode: Mode,
    opts: {
      names?: [string, string]
      onUi?: (ui: Ui) => void
      onNote?: (n: Note) => void
      onLive?: (l: Live) => void
      onStroke?: (s: Stroke) => void
      sound?: boolean
      still?: boolean
      held?: boolean
      /** The hall over the whole window (see Renderer); the default everywhere but the home page's demo. */
      wide?: boolean
    },
  ) {
    this.canvas = canvas
    this.mode = mode
    this.names = opts.names ?? ['', '']
    this.onUi = opts.onUi ?? (() => {})
    this.onNote = opts.onNote ?? (() => {})
    this.onLive = opts.onLive ?? (() => {})
    this.onStroke = opts.onStroke ?? (() => {})
    this.soundOn = opts.sound ?? true
    this.still = opts.still ?? false
    this.held = opts.held ?? false
    this.renderer = new Renderer(canvas, opts.wide ?? mode !== 'demo')
    this.sim = {
      balls: this.balls,
      spin: { x: 0, y: 0 },
      ev: newEvents(),
      onHit: (kind, speed, b) => {
        if (kind === 'pocket') {
          const p = nearestPocket(b.x, b.y)
          this.sinking.push({ n: b.n, x: b.x, y: b.y, vx: b.vx, vy: b.vy, px: p.x, py: p.y, r: p.r, z: 0, vz: 0, speed, inside: false, knocked: false, t: 0, out: null })
        }
        if (!this.loud()) return
        if (kind === 'ball') sound.ball(speed)
        else if (kind === 'cushion') sound.cushion(speed)
        // The pocket sounds when the ball hits it (see sink), a moment after this.
        else if (this.blunder(b.n)) this.jeer()
      },
    }
    this.aimAtRack()
    if (mode !== 'demo') this.bind()
  }

  start() {
    const tick = (t: number) => {
      this.raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, this.last ? (t - this.last) / 1000 : 0)
      this.last = t
      if (!this.visible || this.paused) return
      this.update(dt)
      // Under a menu or a popover, while the table waits for a shot, the picture holds still: the glass
      // over it pictures what is behind it, and a picture that changes (the camera's grain, a lean
      // of the phone) is pictured again on every frame.
      if (this.covered && this.phase === 'aim') return
      this.draw()
    }
    this.raf = requestAnimationFrame(tick)
    // Rest while scrolled out of view. (Measured by hand: an IntersectionObserver can report a 3D-tilted canvas as hidden.)
    this.watch = window.setInterval(() => {
      const r = this.canvas.getBoundingClientRect()
      const on = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
      if (on !== this.visible) {
        this.visible = on
        this.last = 0
      }
    }, 400)
    this.emit()
    this.maybeAi()
  }

  /** The table as it stands, drawn. */
  private draw() {
    this.renderer.draw({
      balls: this.balls,
      sinking: this.sinking,
      aim: this.phase === 'over' ? null : this.aim,
      power: this.power,
      stroke: this.stroke,
      cueAlpha: this.cueAlpha,
      cueAt: this.phase === 'moving' ? this.cueFrom : null,
      // Online, each player sees the other's line too.
      guide: this.mode !== 'demo' && !this.held && (this.isHuman() || this.mode === 'online') && this.phase === 'aim',
      assist: this.assist,
      tilt: this.tilt,
      hand: this.mode !== 'demo' && !this.held && this.isHuman() && this.phase === 'aim' && this.rules.ballInHand !== null,
      kitchen: this.rules.ballInHand === 'kitchen',
      time: this.time,
    })
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    clearTimeout(this.restartTimer)
    clearInterval(this.watch)
    this.unbind?.()
    this.renderer.dispose()
  }

  resize(w: number, h: number) {
    // As sharp as the screen, a phone's 3× too (see Stage.resize), as the card rooms are.
    this.renderer.resize(w, h, window.devicePixelRatio || 1)
    // A canvas sized again is cleared, and the page shows it as it is at the end of the frame: drawn
    // again now, not at the next frame (a ResizeObserver's call comes after this frame's drawing), or
    // the table goes black for a frame (and stays so under a menu, where the picture holds still).
    if (this.raf && !this.paused) this.draw()
  }

  isHuman(p: Player = this.rules.turn) {
    if (this.mode === 'demo') return false
    if (this.mode === 'ai') return p === 0
    if (this.mode === 'online') return p === this.seat
    return true
  }

  ui(): Ui {
    return {
      turn: this.rules.turn,
      groups: this.rules.groups,
      onTable: this.balls.filter((b) => b.on && b.n !== 0).map((b) => b.n),
      targets: targets(this.rules, this.balls).sort((a, b) => a - b),
      phase: this.phase === 'over' ? 'over' : this.phase === 'aim' ? 'aim' : 'moving',
      human: this.isHuman(),
      ballInHand: this.rules.ballInHand,
      breaking: this.rules.breaking,
      winner: this.rules.winner,
      power: this.phase === 'aim' ? this.power : 0,
      spin: this.spin,
      deadline: this.turnEnds,
      thinking: this.ai !== null,
      replay: this.replaying ? { shot: Math.max(1, this.replaying.next), of: this.replaying.shots.length } : null,
    }
  }

  /** Sounds play: they are on, and this is not a replay. */
  private loud() {
    return this.soundOn && !this.replaying
  }

  private emit() {
    this.onUi(this.ui())
  }

  private note(body: NoteBody) {
    if (this.mode === 'demo' || this.replaying) return
    this.onNote({ ...body, id: ++this.noteId } as Note)
  }

  // ── Controls ────────────────────────────────────────────────────────────────

  /** Lets the held match start. */
  begin() {
    if (!this.held) return
    this.skipReplay()
    this.held = false
    this.startClock()
    this.emit()
    this.maybeAi()
  }

  /** Sets the shot clock (0: none); a turn under way starts again with it. */
  setClock(seconds: number) {
    this.clock = seconds
    this.startClock()
    this.emit()
  }

  /** A new turn for a player at this device: the clock starts, if there is one. */
  private startClock() {
    const on = this.clock > 0 && (this.mode === 'ai' || this.mode === 'duo') && !this.held && this.phase === 'aim' && this.isHuman() && this.rules.winner === null
    this.turnEnds = on ? performance.now() + this.clock * 1000 : null
  }

  /** The clock ran out: a foul, and the other player has the cue ball in hand. */
  private outOfTime() {
    const who = this.names[this.rules.turn]
    this.rules = timeOut(this.rules)
    this.drag = null
    this.power = 0
    this.spin = { x: 0, y: 0 }
    this.note({ kind: 'foul', who, detail: FOUL.timeout, text: `${who} 犯规 · ${FOUL.timeout}` })
    if (this.rules.breaking) this.aimAtRack()
    this.startClock()
    this.emit()
    this.maybeAi()
  }

  /** A popover opens or closes over the table; the press that closes it does not aim. */
  setCovered(on: boolean) {
    this.covered = on
    if (!on) this.coveredUntil = performance.now() + 300
  }

  canControl() {
    return !this.held && this.phase === 'aim' && this.isHuman() && this.rules.winner === null
  }

  setPower(p: number) {
    if (!this.canControl()) return
    this.power = Math.max(0, Math.min(1, p))
    this.emit()
  }

  setSpin(s: Spin) {
    if (!this.canControl()) return
    this.spin = s
    this.emit()
  }

  nudge(delta: number) {
    if (!this.canControl()) return
    this.aim += delta
  }

  shoot() {
    if (this.held || this.phase !== 'aim') return
    if (this.mode === 'online' && !this.isHuman()) return
    if (this.power < 0.02) {
      this.power = 0
      this.emit()
      return
    }
    unlock()
    this.phase = 'stroke'
    this.strokeT = 0
    this.turnEnds = null
    this.emit()
  }

  /** A new game: a fresh rack, or the table `from` (a seed's position, see position.ts) as it is there. */
  newGame(from?: Table) {
    clearTimeout(this.restartTimer)
    this.replaying = null
    const breaker = this.rules.winner === null ? 0 : other(this.rules.breaker)
    this.balls = from ? cloneBalls(from.balls) : newBalls()
    this.sim.balls = this.balls
    this.rules = from ? { ...from.rules, groups: [...from.rules.groups] } : newRules(breaker)
    this.phase = 'aim'
    this.power = 0
    this.spin = { x: 0, y: 0 }
    this.sinking = []
    this.ai = null
    this.drag = null
    this.renderer.newRack()
    if (this.rules.breaking) this.aimAtRack()
    else this.aimAtTarget()
    this.startClock()
    this.emit()
    this.maybeAi()
  }

  /**
   * Before the game: plays `shots` (a seed's, see position.ts) on the table, REPLAY_SPEED times as
   * fast and without sound, as the computer plays, and ends on `end`, the seed's position.
   */
  replay(shots: ReplayShot[], end: Table) {
    if (!this.held || shots.length === 0) return this.newGame(end)
    this.newGame(shots[0].from)
    this.replaying = { shots, next: 0, end }
    this.emit()
  }

  /** Ends a replay at once, on its position. */
  skipReplay() {
    if (this.replaying) this.newGame(this.replaying.end)
  }

  /** The replay's next shot, from the table it was played on; after the last, its position. */
  private replayNext() {
    const r = this.replaying!
    const shot = r.shots[r.next++]
    if (!shot) return this.newGame(r.end)
    // The table as it was: the same as here, but for a bad break, which racks the balls anew at random.
    this.balls = cloneBalls(shot.from.balls)
    this.sim.balls = this.balls
    this.rules = { ...shot.from.rules, groups: [...shot.from.rules.groups] }
    if (this.rules.breaking) this.aimAtRack()
    else this.aimAtTarget()
    this.ai = { stage: 'think', t: 0, plan: shot.plan, look: REPLAY_LOOK_S }
    this.emit()
  }

  // ── Online ──────────────────────────────────────────────────────────────────

  /** Puts the table as the room has it, dropping whatever was under way here. */
  load(t: Table) {
    this.balls = cloneBalls(t.balls)
    this.sim.balls = this.balls
    this.rules = t.rules
    this.phase = t.rules.winner === null ? 'aim' : 'over'
    this.sinking = []
    this.outcome = null
    this.theirs = null
    this.backlog = []
    this.theyPlace = false
    this.drag = null
    this.power = 0
    this.stroke = 0
    this.spin = { x: 0, y: 0 }
    this.renderer.newRack()
    if (t.rules.breaking) this.aimAtRack()
    else this.aimAtTarget()
    this.emit()
  }

  /** Moves the balls to where the room has them. Each keeps its turn, so nothing visibly jumps. */
  private snap(balls: Ball[]) {
    for (const b of balls) {
      const mine = this.balls.find((x) => x.n === b.n)!
      mine.x = b.x
      mine.y = b.y
      mine.on = b.on
      mine.vx = mine.vy = 0
    }
  }

  /** A message from the room about play. */
  fromRoom(m: FromRoom) {
    if (m.t === 'live') {
      if (this.held || this.phase !== 'aim' || this.isHuman()) return
      const changed = m.p !== this.power || m.s.x !== this.spin.x || m.s.y !== this.spin.y
      this.aim = m.a
      this.power = m.p
      this.spin = m.s
      this.theyPlace = m.h
      if (m.c && this.rules.ballInHand) {
        const cue = this.balls.find((b) => b.n === 0)!
        cue.x = m.c.x
        cue.y = m.c.y
      }
      if (changed) this.emit()
    } else if (m.t === 'shot') {
      if (m.by === this.seat && (this.phase === 'stroke' || this.phase === 'moving') && !this.outcome) {
        // Our own shot, still rolling here: it ends as the room says.
        this.outcome = m
      } else if (this.phase !== 'aim') {
        this.backlog.push(m)
      } else if (m.by === this.seat) {
        this.settle(m)
      } else {
        this.playTheirs(m)
      }
    } else if (m.t === 'timeout') {
      if (this.phase === 'aim' || (m.by === this.seat && !this.outcome && this.phase !== 'over')) {
        // Out of time, maybe with a shot already struck here that the room never took.
        if (this.phase !== 'aim') this.load(m)
        this.timedOut(m)
      } else {
        this.backlog.push(m)
      }
    }
  }

  private playTheirs(m: Shot) {
    if (m.c) {
      const cue = this.balls.find((b) => b.n === 0)!
      cue.x = m.c.x
      cue.y = m.c.y
    }
    this.aim = m.a
    this.power = m.p
    this.spin = m.s
    this.theirs = m
    this.outcome = m
    this.theyPlace = false
    this.phase = 'stroke'
    this.strokeT = 0
    this.emit()
  }

  /** A shot that is over before it could be shown: straight to how it ended. */
  private settle(m: Shot) {
    this.snap(m.balls)
    this.rules = m.rules
    this.phase = m.rules.winner === null ? 'aim' : 'over'
    this.aimAtTarget()
    this.emit()
  }

  private timedOut(m: Timeout) {
    const who = this.names[m.by]
    this.snap(m.balls)
    this.rules = m.rules
    this.drag = null
    this.power = 0
    this.theyPlace = false
    this.note({ kind: 'foul', who, detail: FOUL.timeout, text: `${who} 犯规 · ${FOUL.timeout}` })
    this.emit()
  }

  /** After a shot here, catch up with what the room said meanwhile: all but the last at once. */
  private catchUp() {
    const q = this.backlog
    this.backlog = []
    const last = q.pop()
    for (const m of q) {
      if (m.t === 'shot') this.settle(m)
      else this.timedOut(m)
    }
    if (last) this.fromRoom(last)
  }

  /** About ten times a second, the shooter's hands go to the other player, when they have moved. */
  private sendLive(dt: number) {
    this.liveT += dt
    if (this.liveT < 0.1) return
    this.liveT = 0
    const cue = this.balls.find((b) => b.n === 0)!
    const round = (v: number, k: number) => Math.round(v * k) / k
    const l: Live = {
      a: round(this.aim, 1e4),
      p: round(this.power, 1e3),
      s: { x: round(this.spin.x, 1e3), y: round(this.spin.y, 1e3) },
      c: this.rules.ballInHand ? { x: round(cue.x, 10), y: round(cue.y, 10) } : null,
      h: this.drag === 'cue',
    }
    const key = JSON.stringify(l)
    if (key === this.liveKey) return
    this.liveKey = key
    this.onLive(l)
  }

  private aimAtRack() {
    const cue = this.balls.find((b) => b.n === 0)!
    const apex = this.balls.find((b) => b.n === 1)!
    this.aim = Math.atan2(apex.y - cue.y, apex.x - cue.x)
  }

  private aimAtTarget() {
    const cue = this.balls.find((b) => b.n === 0)!
    const t = targets(this.rules, this.balls)
    let best: Ball | null = null
    let bd = Infinity
    for (const n of t) {
      const b = this.balls.find((x) => x.n === n)!
      const d = Math.hypot(b.x - cue.x, b.y - cue.y)
      if (d < bd) {
        bd = d
        best = b
      }
    }
    if (best) this.aim = Math.atan2(best.y - cue.y, best.x - cue.x)
  }

  private unbind?: () => void

  private bind() {
    const c = this.canvas
    const screen = (e: PointerEvent) => {
      const r = c.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const pos = (e: PointerEvent) => {
      const p = screen(e)
      return this.renderer.toWorld(p.x, p.y)
    }
    const down = (e: PointerEvent) => {
      unlock()
      if (this.covered || performance.now() < this.coveredUntil) return
      // The things lying about can be played with whenever, whoever's turn it is.
      if (this.renderer.grab(e.clientX, e.clientY)) {
        this.prop = { x: e.clientX, y: e.clientY, moved: false }
        c.setPointerCapture(e.pointerId)
        return
      }
      if (!this.canControl()) return
      const p = pos(e)
      const cue = this.balls.find((b) => b.n === 0)!
      const px = 1 / this.renderer.scale // world units per screen pixel
      const d = Math.hypot(p.x - cue.x, p.y - cue.y)
      // Ahead of the cue ball along the aim (negative: behind it, on the cue's side).
      const along = (p.x - cue.x) * Math.cos(this.aim) + (p.y - cue.y) * Math.sin(this.aim)
      if (this.rules.ballInHand && d < Math.max(R * 2.2, 22 * px)) this.drag = 'cue'
      else this.drag = along < 0 ? 'stick' : 'fine'
      this.dragFrom = p
      c.setPointerCapture(e.pointerId)
    }
    const move = (e: PointerEvent) => {
      if (this.prop) {
        if (Math.hypot(e.clientX - this.prop.x, e.clientY - this.prop.y) > 6) this.prop.moved = true
        if (this.prop.moved) this.renderer.hold(e.clientX, e.clientY)
        return
      }
      if (!this.drag || !this.canControl()) return
      const p = pos(e)
      const from = this.dragFrom
      this.dragFrom = p
      if (this.drag === 'cue') {
        this.placeCue(p.x, p.y)
        return
      }
      const cue = this.balls.find((b) => b.n === 0)!
      if (this.drag === 'stick') {
        // However far the finger turned round the cue ball, the cue turns with it.
        const was = Math.atan2(from.y - cue.y, from.x - cue.x)
        const now = Math.atan2(p.y - cue.y, p.x - cue.x)
        if (Math.hypot(p.x - cue.x, p.y - cue.y) > R) this.aim += Math.atan2(Math.sin(now - was), Math.cos(now - was))
      } else {
        // A slide across the aim swings the line ahead with it: 0.001 rad (about 0.06°) a screen pixel.
        const side = -(p.x - from.x) * Math.sin(this.aim) + (p.y - from.y) * Math.cos(this.aim)
        this.aim += side * this.renderer.scale * 0.001
      }
    }
    const up = () => {
      if (this.prop) {
        this.renderer.letGo()
        this.prop = null
      }
      this.drag = null
    }
    const wheel = (e: WheelEvent) => {
      if (!this.canControl()) return
      e.preventDefault()
      this.aim += Math.sign(e.deltaY) * (e.shiftKey ? 0.01 : 0.0025)
    }
    c.addEventListener('pointerdown', down)
    c.addEventListener('pointermove', move)
    c.addEventListener('pointerup', up)
    c.addEventListener('pointercancel', up)
    c.addEventListener('wheel', wheel, { passive: false })
    this.unbind = () => {
      c.removeEventListener('pointerdown', down)
      c.removeEventListener('pointermove', move)
      c.removeEventListener('pointerup', up)
      c.removeEventListener('pointercancel', up)
      c.removeEventListener('wheel', wheel)
    }
  }

  /** Moves the cue ball as close to (x, y) as the rules and the other balls allow. */
  private placeCue(x: number, y: number) {
    const kitchen = this.rules.ballInHand === 'kitchen'
    const cue = this.balls.find((b) => b.n === 0)!
    x = Math.max(R + 1, Math.min((kitchen ? HEAD_X : L) - R - 1, x))
    y = Math.max(R + 1, Math.min(W - R - 1, y))
    if (freeSpot(this.balls, x, y, kitchen, 0)) {
      cue.x = x
      cue.y = y
      return
    }
    // Slide along towards the pointer as far as it is free.
    const sx = cue.x
    const sy = cue.y
    for (let t = 1; t > 0; t -= 0.05) {
      const px = sx + (x - sx) * t
      const py = sy + (y - sy) * t
      if (freeSpot(this.balls, px, py, kitchen, 0)) {
        cue.x = px
        cue.y = py
        return
      }
    }
  }

  // ── The loop ────────────────────────────────────────────────────────────────

  private update(dt: number) {
    if (this.replaying) dt *= REPLAY_SPEED
    this.time += dt
    // No cue on the table until the players are ready, nor while the cue ball is being placed. With
    // the cue ball in hand, the computer takes up its cue only once it has placed it and looked the shot over.
    const aiHand = this.ai?.stage === 'place' || this.ai?.stage === 'look' || (this.ai?.stage === 'think' && this.rules.ballInHand !== null)
    const placing = this.drag === 'cue' || aiHand || (this.theyPlace && !this.isHuman())
    const resting = this.ai?.stage === 'think' && this.ai.t < AI_REST_S * this.aiSlow()
    // The cue while the shot is aimed and through the stroke (a replay's too, which plays while the
    // match is held).
    const wantCue = (!this.held || this.replaying !== null) && !placing && !resting && (this.phase === 'aim' || this.phase === 'stroke') ? 1 : 0
    // In after a shot, gently; out the moment it strikes the cue ball, quickly.
    this.cueAlpha += (wantCue - this.cueAlpha) * Math.min(1, dt * (wantCue ? 7 : 14))
    // Close enough is there: a still picture needs no new frame.
    if (Math.abs(wantCue - this.cueAlpha) < 0.004) this.cueAlpha = wantCue
    if (this.phase === 'moving' && this.cueAlpha < 0.02) this.cueAlpha = 0

    if (this.phase === 'stroke') {
      this.strokeT += dt
      const back = 18 + this.power * 260
      const k = Math.min(1, this.strokeT / (0.06 + this.power * 0.05))
      this.stroke = -back * k * k
      if (k >= 1) this.release()
    } else if (this.phase === 'moving') {
      this.stroke = Math.max(this.stroke - dt * 900, -(18 + this.power * 260) - 60)
      this.acc += dt
      let n = 0
      while (this.acc >= DT && n < 80) {
        step(this.sim)
        this.acc -= DT
        n++
      }
      if (!isMoving(this.balls) && this.sinking.length === 0) this.endShot()
    }

    this.sink(dt)

    if (this.ai) this.stepAi(dt)
    else if (this.replaying && this.phase === 'aim') this.replayNext()
    if (this.mode === 'online' && this.canControl()) this.sendLive(dt)
    if (this.turnEnds !== null && this.phase === 'aim' && performance.now() >= this.turnEnds) this.outOfTime()
  }

  /**
   * A potted ball, moment by moment, as a real one falls. Before it is wholly over the hole it rolls
   * over the hole's edge, pivoting on it, and drops only as far as the edge lets it; a fast one flies
   * clear of the edge. Then nothing holds it up: it falls with gravity, keeping its speed across, till
   * it hits the back of the pocket (the leather round the hole) or the bottom, and bounces a little
   * off each. The first knock is what you hear. At rest on the bottom it rolls off into its pipe,
   * which runs under the table to the trough in the middle of the left end, and goes from view under the edge of the hole.
   */
  private sink(dt: number) {
    for (const s of this.sinking) {
      s.t += dt
      // Small steps: a fast ball crosses a hole in a few hundredths of a second.
      const n = Math.ceil(dt / SINK_STEP_S)
      for (let i = 0; i < n; i++) this.fall(s, dt / n)
    }
    this.sinking = this.sinking.filter((s) => !(s.out && Math.hypot(s.x - s.px, s.y - s.py) > s.r + R) && s.t <= 3)
  }

  private fall(s: Sinking, dt: number) {
    const rx = s.x - s.px
    const ry = s.y - s.py
    const dist = Math.hypot(rx, ry) || 1
    const nx = rx / dist
    const ny = ry / dist
    if (s.out) {
      // Down the pipe: it slopes towards the trough.
      s.vx += s.out.x * 1600 * dt
      s.vy += s.out.y * 1600 * dt
      const side = Math.exp(-dt * 6)
      const along = s.vx * s.out.x + s.vy * s.out.y
      s.vx = s.out.x * along + (s.vx - s.out.x * along) * side
      s.vy = s.out.y * along + (s.vy - s.out.y * along) * side
      s.x += s.vx * dt
      s.y += s.vy * dt
      return
    }
    // How far the ball's middle is in over the hole's edge.
    const over = s.r - dist
    // Within a hair of wholly over, it is off the edge.
    if (!s.inside && over >= R - 2) s.inside = true
    if (!s.inside) {
      if (over <= 0) {
        // Still on the cloth before the hole: the slate is bevelled down into it, and the cloth slows it.
        const rub = Math.exp(-dt * 4)
        s.vx = s.vx * rub - nx * 1500 * dt
        s.vy = s.vy * rub - ny * 1500 * dt
        s.z = s.vz = 0
      } else {
        // On the edge: gravity turns it over the edge, inwards, and it drops no lower than the edge lets it.
        const sin = over / R
        const lip = R - Math.sqrt(R * R - over * over)
        s.vz += G * dt
        s.z += s.vz * dt
        if (s.z >= lip) {
          s.z = lip
          s.vz = 0
          // (At least as hard as the bevel pulls, so that it never balances on the edge.)
          const a = Math.max(1500, (5 / 7) * G * sin * Math.sqrt(1 - sin * sin))
          const rub = Math.exp(-dt * 4)
          s.vx = s.vx * rub - nx * a * dt
          s.vy = s.vy * rub - ny * a * dt
          // A real ball does not ride round the hole's edge: the jaws and the pocket's leather stop
          // it, so its motion along the edge dies fast and it tips in near where it came over.
          const along = s.vy * nx - s.vx * ny
          const lose = 1 - Math.exp(-dt * RIM_RUB)
          s.vx += ny * along * lose
          s.vy -= nx * along * lose
        }
      }
    } else {
      s.vz += G * dt
      s.z += s.vz * dt
    }
    // The pocket's wall all round, from the moment it is potted: the jaws' and the back's leather
    // above the cloth, the pocket below. Going out against it, the ball is thrown back in; the leather
    // gives, taking most of the speed into it and some along it. (Even a ball that only grazes the
    // hole's edge goes in, as the rules have it.) Down in the hole, which narrows a little going down
    // (see Stage), the ball stays wholly inside it.
    const wall = s.r * (1 - 0.28 * Math.min(1, s.z / POCKET_DEPTH)) - R
    const outward = s.vx * nx + s.vy * ny
    if (dist > wall && outward > 0) {
      this.knock(s, outward)
      s.vx = (s.vx - outward * nx) * 0.6 - outward * nx * 0.3
      s.vy = (s.vy - outward * ny) * 0.6 - outward * ny * 0.3
      if (s.inside) {
        s.x = s.px + nx * wall
        s.y = s.py + ny * wall
      }
    }
    if (s.inside) {
      if (s.z >= POCKET_DEPTH) {
        s.z = POCKET_DEPTH
        if (s.vz > 0) this.knock(s, s.vz)
        s.vz = s.vz > 500 ? -s.vz * 0.3 : 0
        // On the bottom it rubs to a stop, then rolls off.
        const rub = Math.exp(-dt * 9)
        s.vx *= rub
        s.vy *= rub
        if (s.vz === 0 && Math.hypot(s.vx, s.vy) < 150) {
          // The pipes run under the table to the trough in the middle of the left end (x = 0),
          // whichever way the table is shown: from the left corners along that end, inwards; from
          // the others along the table's length, leftwards.
          s.out = s.px < L / 4 ? { x: 0, y: Math.sign(W / 2 - s.py) } : { x: -1, y: 0 }
        }
      }
    }
    s.x += s.vx * dt
    s.y += s.vy * dt
  }

  /** The ball hits the pocket: the first time, at the speed it came in with, it sounds. */
  private knock(s: Sinking, speed: number) {
    if (s.knocked || speed < 100) return
    s.knocked = true
    if (this.loud()) sound.pocket(s.speed)
  }

  /**
   * A ball in a pocket that the crowd jeers, for either player: the cue ball, or the black 8 before
   * the shooter's group is cleared (that loses the game). A small foul gets no jeer.
   */
  private blunder(n: number) {
    if (this.mode === 'demo') return false
    if (n === 0) return true
    if (n !== 8 || this.rules.breaking) return false
    const g = this.rules.groups[this.rules.turn]
    return g === null || groupBalls(this.before, g).length > 0
  }

  /**
   * The crowd approves a good shot by either player, about once a game: two balls or more potted
   * in one shot, or the fourth ball in a row in one turn. Not on the break, and not on the shot
   * that wins, which gets the cheer.
   */
  private approve(was: Rules, v: Verdict) {
    const potted = this.before.filter((b) => b.on && b.n !== 0 && b.n !== 8 && !this.balls.some((x) => x.n === b.n && x.on)).length
    if (this.streak.by !== was.turn) this.streak = { by: was.turn, balls: 0 }
    const from = this.streak.balls
    const good = !was.breaking && v.keep && !v.foul
    this.streak.balls = good ? from + potted : 0
    if (!good || v.winner !== null || this.mode === 'demo' || !this.loud()) return
    if (potted >= 2 || (from < 4 && from + potted >= 4)) sound.nice()
  }

  private jeer() {
    if (this.jeered) return
    this.jeered = true
    sound.jeer()
  }

  private release() {
    this.before = cloneBalls(this.balls)
    this.jeered = false
    const cue = this.balls.find((b) => b.n === 0)
    this.cueFrom = cue ? { x: cue.x, y: cue.y } : null
    if (cue) this.renderer.mark(cue.x, cue.y, this.power)
    if (this.mode === 'online') {
      // Theirs as the room sent it; ours worked out once, sent, and played from the same numbers.
      let s = this.theirs
      if (!s) {
        const { vx, vy } = cueVelocity(this.aim, this.power)
        s = { a: this.aim, p: this.power, s: { ...this.spin }, vx, vy, c: this.rules.ballInHand && cue ? { x: cue.x, y: cue.y } : null }
        this.onStroke(s)
      }
      this.theirs = null
      kick(this.sim, s.vx, s.vy, s.s)
    } else {
      strike(this.sim, this.aim, this.power, this.spin)
    }
    if (this.loud()) sound.cue(this.power)
    this.phase = 'moving'
    this.acc = 0
    this.emit()
  }

  private endShot() {
    // Online, the shot ends when the room has said how.
    if (this.mode === 'online' && !this.outcome) return
    const was = this.rules
    const shooter = this.names[was.turn]
    let v: Verdict
    if (this.mode === 'online') {
      const o = this.outcome!
      this.outcome = null
      v = o.verdict
      this.snap(o.balls)
      this.rules = o.rules
    } else {
      v = judge(was, this.before, this.sim.ev)
      this.rules = apply(was, this.balls, v)
    }
    this.power = 0
    this.stroke = 0
    this.spin = { x: 0, y: 0 }
    this.approve(was, v)
    if (v.winner !== null) {
      this.phase = 'over'
      if (this.mode === 'demo') this.restartTimer = window.setTimeout(() => this.newGame(), 2600)
    } else {
      this.phase = 'aim'
      if (v.rerack) {
        this.renderer.newRack()
        this.aimAtRack()
        this.note({ kind: 'rerack', text: '开球无效 · 对方重新开球' })
      } else {
        if (v.foul) this.note({ kind: 'foul', who: shooter, detail: FOUL[v.foul], text: `${shooter} 犯规 · ${FOUL[v.foul]}` })
        else if (v.assign) this.note({ kind: 'assign', who: shooter, group: v.assign, text: `${shooter}打${v.assign === 'solid' ? '全色' : '花色'}` })
        else if (v.respotEight) this.note({ kind: 'eight', text: '黑八复位' })
        this.aimAtTarget()
      }
    }
    this.startClock()
    this.emit()
    this.maybeAi()
    if (this.mode === 'online') this.catchUp()
  }

  // ── The computer ────────────────────────────────────────────────────────────

  private maybeAi() {
    if (this.mode === 'online' || this.still || this.held || this.phase !== 'aim' || this.isHuman() || this.rules.winner !== null) return
    this.ai = { stage: 'think', t: 0 }
    this.emit()
  }

  /** The demo on the home page plays at a gentler pace. */
  private aiSlow() {
    return this.mode === 'demo' ? 1.5 : 1
  }

  private stepAi(dt: number) {
    const ai = this.ai!
    ai.t += dt
    const cue = this.balls.find((b) => b.n === 0)!
    const slow = this.aiSlow()
    if (ai.stage === 'think') {
      if (!ai.plan) {
        ai.mind ??= think(this.rules, this.balls, this.level)
        // About half a frame's time to think in, and at least one step.
        const until = performance.now() + 7
        let r = ai.mind.next()
        while (!r.done && performance.now() < until) r = ai.mind.next()
        if (r.done) {
          ai.plan = r.value
          ai.look = lookTime(r.value.hard)
        }
      }
      // With the cue ball in hand it looks the shot over once the ball is placed (see 'look').
      if (!ai.plan || ai.t < (AI_REST_S + (ai.plan.place ? 0 : ai.look!)) * slow) return
      const p = ai.plan
      this.ai = { stage: p.place ? 'place' : 'turn', t: 0, plan: p, look: ai.look, from: { x: cue.x, y: cue.y, angle: this.aim } }
      return
    }
    const p = ai.plan!
    const from = ai.from!
    if (ai.stage === 'place') {
      const k = ease(Math.min(1, ai.t / (0.5 * slow)))
      cue.x = from.x + (p.place!.x - from.x) * k
      cue.y = from.y + (p.place!.y - from.y) * k
      if (k >= 1) this.ai = { ...ai, stage: 'look', t: 0 }
      return
    }
    if (ai.stage === 'look') {
      if (ai.t >= ai.look! * slow) this.ai = { ...ai, stage: 'turn', t: 0 }
      return
    }
    if (ai.stage === 'turn') {
      let delta = p.angle - from.angle
      delta = Math.atan2(Math.sin(delta), Math.cos(delta))
      const dur = (0.35 + Math.min(1, Math.abs(delta)) * 0.5) * slow
      const k = ease(Math.min(1, ai.t / dur))
      this.aim = from.angle + delta * k
      if (k >= 1) {
        this.spin = p.spin
        this.ai = { ...ai, stage: 'charge', t: 0 }
        this.emit()
      }
      return
    }
    if (ai.stage === 'charge') {
      const k = ease(Math.min(1, ai.t / (0.55 * slow)))
      this.power = p.power * k
      this.emit()
      if (k >= 1) this.ai = { ...ai, stage: 'hold', t: 0 }
      return
    }
    if (ai.stage === 'hold' && ai.t > 0.18 * slow) {
      this.ai = null
      this.aim = p.angle
      this.power = p.power
      if (!this.replaying) return this.shoot()
      // A replay plays while the match is held, where shoot() does nothing.
      this.phase = 'stroke'
      this.strokeT = 0
      this.emit()
    }
  }
}
