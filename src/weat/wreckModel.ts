// A car that something has happened to (cars.ts has its size, model.ts the whole one): run into, burnt, its doors left
// open, its glass broken. Each harm is told by itself, and what is not told is whole, so that a car with one flat tyre
// is the same car as one burnt out. Its front to +z, its left to +x.

import * as T from 'three'

import { carBody } from './carBody'
import { designOf } from './carDesigns'
import { BODIES, isTallCar, sizeOf } from './cars'
import { type Builder, CAR_COLOURS } from './model'

/** From 0, whole, to 1. In fours: the front left, the front right, the back left, the back right. */
export type Harm = {
  /** Burnt: its paint gone, its glass and tyres with it from about a half on. */
  burnt?: number
  /** Pushed in from each side. */
  front?: number
  back?: number
  left?: number
  right?: number
  /** Broken (from 0.5 on it has fallen out). */
  glass?: { front?: number; back?: number; left?: number; right?: number }
  /** Without air; 1: the tyre is gone from its rim. */
  tyres?: readonly [number, number, number, number]
  /** Open. */
  doors?: readonly [number, number, number, number]
  hood?: number
  trunk?: number
  /** How long it has stood, by the dust on it; not told, it is any. */
  dust?: number
  /** What was in its trunk is still there. */
  isPacked?: boolean
}

const GLASS = '#2b3840'
const CRACK = '#a9bcc4'
const INSIDE = '#14171a'
const SEAT = '#2f3336'
const STEEL = '#4b4d4f'
const CHAR = '#2a2523'
const RUST = ['#5e3a28', '#6f4630', '#4a3228'] as const
const ASH = '#8b8781'
const DUST = '#6a6255'
/** The shut lid of its trunk and its hood are so thick. */
const PANEL_T = 0.05
const FLOOR_Y = 0.3
const WAIST_Y = 0.88
/** Where its front window's foot is, from its middle. */
const DASH = 0.95
const CUSHION = 0.28

const [from, to] = [new T.Color(), new T.Color()]
const mix = (a: string, b: string, k: number) => `#${from.set(a).lerp(to.set(b), Math.max(0, Math.min(1, k))).getHexString()}`

/** `look`: which body it is (0 to 15); `glassTo`: it is a player's own (carBody.ts), and there goes the glass of those that are finely made. */
export function wreck(b: Builder, look: number, harm: Harm = {}, glassTo: Builder | null = null) {
  const { burnt = 0, front = 0, back = 0, left = 0, right = 0, hood = 0, trunk = 0, tyres = [0, 0, 0, 0], doors = [0, 0, 0, 0] } = harm
  const isBurnt = burnt > 0.5
  const glass = { front: 0, back: 0, left: 0, right: 0, ...harm.glass }
  const { w, l, h, from: rear } = sizeOf(look)
  const isTall = isTallCar(look)
  // (It has stood there since: dust, and what came down on it.)
  const paint = mix(CAR_COLOURS[(look % BODIES) % CAR_COLOURS.length], DUST, harm.dust ?? b.span(0.4, 0.78))
  const design = designOf(look)
  if (design) return carBody(b, design, burnt > 0.5 ? paint : mix(paint, CHAR, burnt), harm, glassTo)
  // (A burnt one is no one colour: bare steel gone to rust, char and ash.)
  const c = () => (isBurnt ? mix(b.pick(RUST), b.pick([CHAR, CHAR, ASH]), b.span(0.15, 0.75)) : mix(paint, CHAR, burnt))
  const [half, end] = [w / 2, l / 2]
  // It sits lower on what is left of its wheels.
  const sunk = Math.min(1, tyres.reduce((a, t) => a + t, 0) / 4 + (isBurnt ? 0.8 : 0)) * 0.13
  b.in(0, -sunk, 0, 0, () => {
    const [nose, tail] = [end - front * 0.75, -end + back * 0.65]
    const boot = rear - 0.05
    // The middle of it, with its sills; and before and behind it, pushed in as far as they have been.
    const side = (s: number, k: number) => {
      const z0 = Math.min(boot, -1)
      b.box(0.12, WAIST_Y - FLOOR_Y, DASH - z0, c(), s * (half - 0.06 - k * 0.24), FLOOR_Y, (DASH + z0) / 2, s * k * 0.09, 0.03)
      if (k > 0.2) b.part('box', c(), s * (half - 0.05 - k * 0.12), 0.56, -0.35, 0.1, 0.4, 0.8, 0.1, s * 0.5 * k, 0.2, 0, 0.1), b.part('box', c(), s * (half - 0.05 - k * 0.12), 0.6, 0.35, 0.1, 0.36, 0.7, -0.12, -s * 0.45 * k, 0.1, 0, 0.1)
    }
    side(1, left)
    side(-1, right)
    b.box(w - 0.2, 0.1, DASH - boot, INSIDE, 0, FLOOR_Y, (DASH + boot) / 2, 0, 0)
    // The front: its wings, what is under the hood, and the hood.
    const long = nose - DASH
    for (const s of [-1, 1]) b.box(0.3, WAIST_Y - FLOOR_Y - front * 0.1, long, c(), s * (half - 0.16 - front * 0.08), FLOOR_Y, DASH + long / 2, s * front * 0.16, 0.03)
    b.box(w - 0.5, 0.34, long - 0.1, front > 0.3 || hood > 0.2 || isBurnt ? STEEL : INSIDE, 0, FLOOR_Y, DASH + long / 2, 0, 0.1)
    b.part('box', c(), 0, 0.5 - front * 0.05, nose - 0.05, w - 0.1, 0.42 - front * 0.1, 0.12, front * 0.25, front * 0.18, front * 0.12, 0, 0.02)
    if (hood > 0.05) {
      // Up on its hinges, by the front window.
      const a = hood * 1.05
      b.part('box', c(), 0, WAIST_Y + (Math.sin(a) * long) / 2, DASH + (Math.cos(a) * long) / 2, w - 0.25, PANEL_T, long, -a, 0, 0, 0, 0.02)
    } else if (front > 0.25) {
      // Folded up across its middle.
      const rise = front * 0.34
      b.part('box', c(), 0, WAIST_Y + rise / 2, DASH + long * 0.25, w - 0.2, PANEL_T, long * 0.56, -Math.atan2(rise, long * 0.5), 0, front * 0.08, 0, 0.02)
      b.part('box', c(), 0, WAIST_Y + rise / 2, DASH + long * 0.73, w - 0.24, PANEL_T, long * 0.56, Math.atan2(rise, long * 0.5), 0, -front * 0.1, 0, 0.02)
    } else b.box(w - 0.04, PANEL_T, long, c(), 0, WAIST_Y - 0.04, DASH + long / 2, 0, 0)
    // Behind: a trunk, or, of a tall one, the end of its cabin.
    const deep = boot - tail
    if (deep > 0.1) {
      for (const s of [-1, 1]) b.box(0.2, WAIST_Y - FLOOR_Y, deep, c(), s * (half - 0.11 - back * 0.08), FLOOR_Y, tail + deep / 2, -s * back * 0.14, 0.03)
      b.box(w - 0.4, 0.14, deep, INSIDE, 0, FLOOR_Y, tail + deep / 2, 0, 0)
      if (trunk > 0.05) {
        const a = trunk * 1.2
        b.part('box', c(), 0, WAIST_Y + (Math.sin(a) * deep) / 2, boot - (Math.cos(a) * deep) / 2, w - 0.25, PANEL_T, deep, a, 0, 0, 0, 0.02)
        if (harm.isPacked) b.box(0.6, 0.3, 0.5, '#7a3f36', -0.3, FLOOR_Y + 0.14, tail + deep * 0.5, 0.2), b.box(0.45, 0.34, 0.4, '#3d5a72', 0.36, FLOOR_Y + 0.14, tail + deep * 0.5, -0.15)
      } else b.part('box', c(), 0, WAIST_Y - 0.02 + back * 0.08, tail + deep / 2, w - 0.06, PANEL_T, deep, back * 0.3, 0, back * 0.06, 0, 0.02)
    }
    b.part('box', c(), 0, 0.54, tail + 0.05, w - 0.1, 0.46, 0.12, -back * 0.3, back * 0.14, 0, 0, 0.02)
    // Within: seats; or, burnt, their springs.
    for (const [z, wide] of [[0.12, 0.5], [-0.85, 0.62]] as const)
      for (const s of [-1, 1]) {
        const tone = isBurnt ? STEEL : SEAT
        b.box(wide, CUSHION, 0.46, tone, s * 0.38, FLOOR_Y + 0.08, z, 0, 0.08)
        b.part('box', tone, s * 0.38, 0.86, z - 0.26, wide - 0.06, 0.6, 0.12, -0.16, 0, 0, 0, 0.08)
      }
    // The cabin: its posts, its roof, and what glass there still is.
    const top = h - (isBurnt ? 0.1 : 0.03)
    const [wide, cab] = [w - 0.26, h - WAIST_Y - 0.06]
    const roof = [rear + (isTall ? 0.12 : 0.45), 0.42] as const
    for (const s of [-1, 1]) {
      b.beam([s * (wide / 2 + 0.03), WAIST_Y - 0.04, DASH - 0.02], [s * (wide / 2 - 0.03), top - 0.04, roof[1]], 0.08, c())
      b.beam([s * (wide / 2 + 0.03), WAIST_Y - 0.04, -0.36], [s * (wide / 2 - 0.03), top - 0.04, -0.36], 0.08, c())
      b.beam([s * (wide / 2 + 0.03), WAIST_Y - 0.04, rear + 0.05], [s * (wide / 2 - 0.03), top - 0.04, roof[0]], 0.1, c())
      const gone = isBurnt ? 1 : s > 0 ? glass.left : glass.right
      const pane = (z0: number, z1: number) => {
        if (gone < 0.5) {
          b.part('box', GLASS, s * (wide / 2 + 0.005), WAIST_Y + cab / 2, (z0 + z1) / 2, 0.03, cab, z1 - z0, 0, 0, s * 0.05, 0, 0)
          if (gone > 0.05) for (let i = 0; i < 5; i++) b.part('box', CRACK, s * (wide / 2 + 0.03), WAIST_Y + cab * b.span(0.3, 0.7), b.span(z0 + 0.2, z1 - 0.2), 0.02, 0.03, b.span(0.2, 0.45), b.span(-1.2, 1.2), 0, 0, 0, 0)
        }
        // (A little of it still stands along the sill.)
        else if (!isBurnt) for (let z = z0 + 0.1; z < z1 - 0.05; z += 0.22) if (b.rnd() < 0.6) b.part('box', GLASS, s * (wide / 2 + 0.01), WAIST_Y + 0.04, z, 0.02, b.span(0.08, 0.22), 0.12, b.span(-0.5, 0.5), 0, 0, 0, 0)
      }
      pane(-0.3, DASH - 0.34)
      pane(roof[0] + 0.06, -0.42)
    }
    const slant = (z0: number, z1: number, gone: number) => {
      const [dy, dz] = [top - 0.05 - WAIST_Y, z1 - z0]
      const at = (k: number, x: number, wd: number, long: number) => b.part('box', GLASS, x, WAIST_Y + dy * k, z0 + dz * k, wd, 0.03, long, Math.atan2(-dy, dz), 0, 0, 0, 0)
      if (gone < 0.5) at(0.5, 0, wide - 0.06, Math.hypot(dy, dz))
      else if (!isBurnt) for (let x = -wide / 2 + 0.12; x < wide / 2; x += 0.26) if (b.rnd() < 0.65) at(0.1, x, 0.16, b.span(0.12, 0.26))
      // (Cracked all over, and white with it.)
      if (gone > 0.05 && gone < 0.5) for (let i = 0; i < 7; i++) b.part('box', CRACK, b.span(-0.5, 0.5), WAIST_Y + dy * 0.5 + 0.03, z0 + dz * b.span(0.35, 0.65), 0.03, 0.03, b.span(0.2, 0.5), Math.atan2(-dy, dz), b.span(-1.2, 1.2), 0, 0, 0)
    }
    slant(DASH, roof[1], isBurnt ? 1 : glass.front)
    slant(rear, roof[0], isBurnt ? 1 : glass.back)
    b.part('box', c(), 0, top - 0.02 - (isBurnt ? 0.05 : 0), (roof[0] + roof[1]) / 2, wide - 0.02, 0.07, roof[1] - roof[0] + 0.06, isBurnt ? 0.04 : 0, 0, isBurnt ? 0.05 : 0, 0, 0.02)
    // Its doors, swung out from their front edges.
    doors.forEach((open, i) => {
      if (open < 0.05) return
      const s = i % 2 ? -1 : 1
      const hinge = i < 2 ? DASH - 0.18 : -0.38
      const wideDoor = i < 2 ? 1.05 : 0.88
      b.box(0.14, WAIST_Y - FLOOR_Y - 0.12, wideDoor - 0.12, INSIDE, s * (half - 0.055), FLOOR_Y + 0.08, hinge - wideDoor / 2, 0, 0)
      b.in(s * (half - 0.02), 0, hinge, -s * open * 1.15, () => {
        b.box(0.07, WAIST_Y - FLOOR_Y - 0.04, wideDoor, c(), 0, FLOOR_Y + 0.02, -wideDoor / 2, 0, 0.02)
        if (!isBurnt && (s > 0 ? glass.left : glass.right) < 0.5) b.box(0.03, cab - 0.04, wideDoor - 0.24, GLASS, 0, WAIST_Y, -wideDoor / 2 - 0.04, 0, 0)
        else for (const z of [-0.06, -wideDoor + 0.06]) b.box(0.05, cab - 0.06, 0.05, c(), 0, WAIST_Y, z)
      })
    })
    if (!isBurnt) {
      for (const [i, s] of [1, -1].entries()) {
        if (front < 0.35 || (i && front < 0.7)) b.box(0.36, 0.11, 0.05, '#dfe5e8', s * 0.66, 0.56, nose, 0, 0)
        if (back < 0.35 || (i && back < 0.7)) b.box(0.34, 0.12, 0.05, '#9c2320', s * 0.68, 0.6, tail - 0.01, 0, 0)
      }
    }
  })
  // Its wheels stand on the ground, whatever has become of the rest.
  ;[[1, 1.42], [-1, 1.42], [1, -1.4], [-1, -1.4]].forEach(([s, z], i) => {
    const flat = isBurnt ? 1 : tyres[i]
    const pushed = z > 0 ? front * 0.22 : -back * 0.2
    const rim = Math.PI / 2
    const [x, at] = [s * (half - 0.08), z - pushed]
    if (flat > 0.95) return b.part('tube', isBurnt ? '#5b524b' : '#7d8388', x, 0.2, at, 0.2, 0.18, 0.2, 0, i ? 0.1 : -0.2, rim)
    const high = 0.33 - flat * 0.09
    b.part('tube', '#1f2022', x, high, at, high, 0.2 + flat * 0.05, 0.33 + flat * 0.03, 0, 0, rim)
    b.part('tube', '#9aa0a5', s * (half - 0.02), high - flat * 0.02, at, 0.19, 0.12, 0.19, 0, 0, rim)
  })
}

/** What has become of one left in the street: burnt out, run into, or left with its doors open and gone through since. */
export function harmFrom(rnd: () => number): Harm {
  const some = (chance: number, a = 0.4, b = 1) => (rnd() < chance ? a + rnd() * (b - a) : 0)
  const four = (chance: number, a = 0.4, b = 1) => [some(chance, a, b), some(chance, a, b), some(chance, a, b), some(chance, a, b)] as const
  const kind = rnd()
  if (kind < 0.42) return { burnt: 0.75 + rnd() * 0.25, front: some(0.4, 0.2, 0.7), back: some(0.25, 0.2, 0.6), doors: four(0.3), hood: some(0.3, 0.3), trunk: some(0.35, 0.4) }
  if (kind < 0.73) {
    const isFront = rnd() < 0.65
    return { burnt: some(0.25, 0.1, 0.4), front: isFront ? 0.4 + rnd() * 0.6 : some(0.2, 0.2, 0.5), back: isFront ? some(0.25, 0.3, 0.8) : 0.5 + rnd() * 0.5, left: some(0.35), right: some(0.35), hood: isFront ? 0 : some(0.2), doors: four(0.22), tyres: four(0.35, 0.5, 0.9), glass: { front: isFront ? 0.2 + rnd() * 0.8 : some(0.4), back: isFront ? some(0.3) : 0.6, left: some(0.5), right: some(0.5) } }
  }
  if (kind < 0.94) return { doors: [some(0.8), some(0.6), some(0.45), some(0.45)], trunk: some(0.6, 0.6), hood: some(0.12, 0.6), isPacked: rnd() < 0.5, left: some(0.12, 0.2, 0.6), tyres: four(0.15, 0.5, 0.9), glass: { front: some(0.25, 0.1, 0.9), back: some(0.25), left: some(0.45), right: some(0.45) } }
  // One stripped of what could be used.
  return { tyres: [1, 1, some(0.6, 0.98), some(0.6, 0.98)], hood: 0.9, doors: four(0.4), glass: { front: some(0.5), back: some(0.5), left: 1, right: 1 } }
}
