// Chinese eight-ball rules.

import { freeSpot, type Ball, type ShotEvents } from './physics'
import { FOOT_X, HEAD_X, L, R, W, isSolid, isStripe, rackOrder, rackPositions } from './table'

export type Group = 'solid' | 'stripe'
export type Player = 0 | 1

export type Rules = {
  turn: Player
  groups: [Group | null, Group | null]
  /** The next shot is a break. */
  breaking: boolean
  /** Who broke this rack. */
  breaker: Player
  ballInHand: null | 'kitchen' | 'any'
  winner: Player | null
}

export type Foul = 'scratch' | 'miss' | 'wrong' | 'rail' | 'timeout'

export type Verdict = {
  foul: Foul | null
  /** The shooter keeps the table. */
  keep: boolean
  winner: Player | null
  /** Groups decided by this shot. */
  assign: Group | null
  /** Break with no pocket and fewer than four balls to a cushion: rack again, the other player breaks. */
  rerack: boolean
  /** The eight went down on the break: put it back on the foot spot. */
  respotEight: boolean
}

export const groupOf = (n: number): Group | null => (isSolid(n) ? 'solid' : isStripe(n) ? 'stripe' : null)
export const other = (p: Player): Player => (p === 0 ? 1 : 0)

export function groupBalls(balls: Ball[], g: Group) {
  return balls.filter((b) => b.on && groupOf(b.n) === g)
}

/** Balls the shooter may hit first. */
export function targets(rules: Rules, balls: Ball[]): number[] {
  const g = rules.groups[rules.turn]
  const on = balls.filter((b) => b.on && b.n !== 0)
  if (!g) return on.filter((b) => b.n !== 8).map((b) => b.n)
  const own = on.filter((b) => groupOf(b.n) === g)
  return own.length ? own.map((b) => b.n) : [8]
}

/** What a shot means. `before` is the table as it was when the shot was played. */
export function judge(rules: Rules, before: Ball[], ev: ShotEvents): Verdict {
  const me = rules.turn
  const g = rules.groups[me]
  const objects = ev.potted.filter((n) => n !== 0)
  const eight = objects.includes(8)
  const v: Verdict = { foul: null, keep: false, winner: null, assign: null, rerack: false, respotEight: false }

  if (rules.breaking) {
    if (ev.scratch) v.foul = 'scratch'
    if (eight) v.respotEight = true
    const legal = objects.length > 0 || ev.cushionBalls.size >= 4
    if (!legal && !v.foul) {
      v.rerack = true
      return v
    }
    if (!v.foul && objects.some((n) => n !== 8)) v.keep = true
    if (!v.foul && eight) v.keep = true
    return v
  }

  const legalFirst = targets(rules, before)
  if (ev.scratch) v.foul = 'scratch'
  else if (ev.first === -1) v.foul = 'miss'
  else if (!legalFirst.includes(ev.first)) v.foul = 'wrong'
  else if (!ev.cushionAfter && objects.length === 0) v.foul = 'rail'

  if (eight) {
    const cleared = g !== null && groupBalls(before, g).length === 0
    v.winner = cleared && !v.foul ? me : other(me)
    return v
  }
  if (v.foul) return v

  let mine = g
  if (!g) {
    const firstPot = objects.find((n) => groupOf(n))
    if (firstPot !== undefined) {
      mine = groupOf(firstPot)
      v.assign = mine
    }
  }
  v.keep = mine !== null && objects.some((n) => groupOf(n) === mine)
  return v
}

/** Applies a verdict and returns the new rules. */
export function apply(rules: Rules, balls: Ball[], v: Verdict): Rules {
  const me = rules.turn
  const next: Rules = { ...rules, groups: [...rules.groups] as Rules['groups'], breaking: false, ballInHand: null }
  if (v.winner !== null) {
    next.winner = v.winner
    return next
  }
  if (v.rerack) {
    next.breaker = other(rules.breaker)
    next.turn = next.breaker
    next.breaking = true
    next.ballInHand = 'kitchen'
    rack(balls)
    return next
  }
  if (v.respotEight) respotEight(balls)
  if (v.assign) {
    next.groups[me] = v.assign
    next.groups[other(me)] = v.assign === 'solid' ? 'stripe' : 'solid'
  }
  if (v.foul) {
    next.turn = other(me)
    next.ballInHand = rules.breaking ? 'kitchen' : 'any'
  } else if (!v.keep) {
    next.turn = other(me)
  }
  const cue = balls.find((b) => b.n === 0)!
  if (!cue.on) {
    cue.on = true
    cue.vx = cue.vy = 0
    placeDefault(balls, next.ballInHand === 'kitchen')
  }
  return next
}

/** The shooter ran out of time: a foul, and the other player has the cue ball in hand. Before the break, the other player breaks. */
export function timeOut(rules: Rules): Rules {
  const next: Rules = { ...rules, groups: [...rules.groups] as Rules['groups'], turn: other(rules.turn) }
  if (rules.breaking) {
    next.breaker = next.turn
    next.ballInHand = 'kitchen'
  } else {
    next.ballInHand = 'any'
  }
  return next
}

export function newRules(breaker: Player): Rules {
  return { turn: breaker, groups: [null, null], breaking: true, breaker, ballInHand: 'kitchen', winner: null }
}

export function newBalls(): Ball[] {
  const balls: Ball[] = []
  for (let n = 0; n < 16; n++) balls.push({ n, x: 0, y: 0, vx: 0, vy: 0, on: true, rx: 0, ry: 0 })
  rack(balls)
  return balls
}

export function rack(balls: Ball[]) {
  const order = rackOrder()
  const pos = rackPositions()
  for (const b of balls) {
    b.on = true
    b.vx = b.vy = 0
  }
  order.forEach((n, i) => {
    const b = balls.find((x) => x.n === n)!
    b.x = pos[i][0]
    b.y = pos[i][1]
  })
  const cue = balls.find((b) => b.n === 0)!
  cue.x = HEAD_X - 120
  cue.y = W / 2
}

function respotEight(balls: Ball[]) {
  const eight = balls.find((b) => b.n === 8)!
  eight.on = true
  eight.vx = eight.vy = 0
  for (let x = FOOT_X; x < L - R; x += 2) {
    if (freeSpot(balls, x, W / 2, false, 8)) {
      eight.x = x
      eight.y = W / 2
      return
    }
  }
  for (let x = FOOT_X; x > R; x -= 2) {
    if (freeSpot(balls, x, W / 2, false, 8)) {
      eight.x = x
      eight.y = W / 2
      return
    }
  }
}

/** Puts the cue ball back on the table after a scratch, somewhere sensible to start dragging from. */
function placeDefault(balls: Ball[], kitchen: boolean) {
  const cue = balls.find((b) => b.n === 0)!
  const startX = kitchen ? HEAD_X - 120 : HEAD_X
  for (let r = 0; r < 1200; r += 10) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const x = startX + Math.cos(a) * r
      const y = W / 2 + Math.sin(a) * r
      if (freeSpot(balls, x, y, kitchen, 0)) {
        cue.x = x
        cue.y = y
        return
      }
    }
  }
}
