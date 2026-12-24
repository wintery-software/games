// A car that something has happened to (cars.ts has its size, model.ts the whole one): run into, burnt, its doors left
// open, its glass broken. Each harm is told by itself, and what is not told is whole, so that a car with one flat tyre
// is the same car as one burnt out. Its front to +z, its left to +x.

import * as T from 'three'

import { carBody, type WheelsTo } from './carBody'
import { designOf } from './carDesigns'
import { type Builder, paintOf } from './model'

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

const CHAR = '#2a2523'
const DUST = '#6a6255'

const [from, to] = [new T.Color(), new T.Color()]
const mix = (a: string, b: string, k: number) => `#${from.set(a).lerp(to.set(b), Math.max(0, Math.min(1, k))).getHexString()}`

/** `look`: which body it is (0 to 15, or a taxi's); `glassTo`: it is a player's own (carBody.ts), and there goes its glass; `wheelsTo`: it goes, and there go its wheels. */
export function wreck(b: Builder, look: number, harm: Harm = {}, glassTo: Builder | null = null, wheelsTo: WheelsTo | null = null) {
  const { burnt = 0 } = harm
  // (It has stood there since: dust, and what came down on it.)
  const paint = mix(paintOf(look), DUST, harm.dust ?? b.span(0.4, 0.78))
  carBody(b, designOf(look), burnt > 0.5 ? paint : mix(paint, CHAR, burnt), harm, glassTo, wheelsTo)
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
