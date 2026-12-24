// The cars that are heard, each from where it is: its engine or its motor (engine.ts), and its tyres; higher as it comes
// nearer, lower as it goes.

import { isElectric, isTallCar, makeOf } from '../cars'
import { Engine, ENGINES, Motor, type Turns } from '../engine'
import { farOf, nearestOf, nearness, shiftOf, type Place } from '../mixer'
import { load } from '../recordings'
import { STILL, type Tyres } from '../tyres'
import { begin, deskNow, onSilence, turnRate } from './desk'
import { endLoop, HEARD_MIN, loopRecording, turnLoop, TURNS_S } from './goingOn'
import { earNow, MOVES_S, Path, veilOf } from './path'
import { ENGINE, LOOPS } from './registry'

/** One: whose (its id, and how it looks), where it is, how fast it goes (m/s), whether its engine runs and is given gas, whether the player sits in it, and what its tyres do (as loud as they are from there). */
export type CarHeard = { id: number; look: number; at: Place; v: number; isRunning: boolean; isPulling: boolean; isOwn: boolean; tyres: Tyres }
const TYRES = Object.keys(STILL) as (keyof Tyres)[]
/** A bicycle's hub ticks as it was recorded at this speed (m/s), and faster or slower with it, between these. */
const FREEWHEEL_V = 4
const FREEWHEEL_RATES = [0.6, 1.9] as const
const ticksAt = (v: number) => Math.min(FREEWHEEL_RATES[1], Math.max(FREEWHEEL_RATES[0], Math.abs(v) / FREEWHEEL_V))
/** So many are heard at once, the nearest, each by itself. */
const CARS_MOST = 4
/** How soon one is gone that runs no more (s). */
const GONE_S = 0.08
/** One that stands is first heard so late (s): it may have only now been started, and that is a sound of its own. */
const CATCHES_S = 1.1
/** How fast it comes nearer or goes is told over so long (s); a leap of its place is no speed (m/s). */
const COMES_S = 0.15
const COMES_MOST_V = 60
/** `rateK` and `k`: how much faster, and louder, its recording is to be played than the one its engine was made by. */
type Part = { source: AudioBufferSourceNode; gain: GainNode; rateK: number; k: number }
/** `bright`: the way of what of it is not softened, once it has any; `goesV`: how fast it goes away (m/s). */
type CarHere = { path: Path; bright: Path | null; far: number; at: number; goesV: number; engine: { from: number; turns: Turns; parts: Part[] } | null }
const cars = new Map<number, CarHere>()
export const carsNow = () => ({ cars: cars.size })
/** Whose turn it is to be looked for behind a wall, by turns: one a frame. */
let looked = 0
let areTyresAsked = false

function endEngine(c: AudioContext, is: CarHere) {
  for (const { gain, source } of is.engine?.parts ?? []) gain.gain.setTargetAtTime(0, c.currentTime, GONE_S), source.stop(c.currentTime + GONE_S * 6)
  is.engine = null
}
onSilence((c) => {
  if (c) for (const is of cars.values()) endEngine(c, is)
  cars.clear()
})

/** Its engine, begun; null, while its recordings are not there. */
function startEngine(c: AudioContext, { look, v, isPulling }: CarHeard, into: AudioNode): CarHere['engine'] {
  const turns: Turns = isElectric(look) ? new Motor() : new Engine(ENGINES[makeOf(look)], isTallCar(look))
  const all = turns.loops.map(({ file }) => loopRecording(c, file))
  if (!all.every((r) => !!r)) return null
  const at = turns.turnsAt(v, isPulling, c.currentTime)
  // (Both of its recordings from the same place on, but not where another's are.)
  const from = Math.random() * Math.min(...all.map((r) => r!.takes[0].s))
  const parts = turns.loops.map(({ hz }, i): Part => {
    const { takes, k, hz: found = hz } = all[i]!
    const rateK = hz / found
    const source = c.createBufferSource()
    Object.assign(source, { buffer: takes[0].buffer, loop: true })
    begin(source, at[i].rate * rateK)
    const gain = c.createGain()
    gain.gain.value = 0
    source.connect(gain).connect(into)
    source.start(0, from)
    return { source, gain, rateK, k }
  })
  return { from: Math.abs(v) < 1 ? c.currentTime + CATCHES_S : c.currentTime, turns, parts }
}
/** The cars about now, told every frame: the nearest of those that can be heard are, each engine and its tyres from where it is. */
export function setCars(all: readonly CarHeard[]) {
  const desk = deskNow()
  if (!desk) return
  const { c, strips } = desk
  const ear = earNow()
  const now = c.currentTime
  const isRolling = ({ tyres }: CarHeard) => Object.values(tyres).some((k) => k >= HEARD_MIN)
  const there = all.map((e) => ({ ...e, far: e.isOwn || !ear ? 0 : farOf(ear, e.at) })).filter((e) => (e.isRunning && e.far < ENGINE.heard) || isRolling(e))
  const heard = nearestOf(there, CARS_MOST, (e) => cars.has(e.id))
  for (const [id, is] of cars) {
    if (heard.some((e) => e.id === id)) continue
    cars.delete(id)
    endEngine(c, is)
    for (const name of TYRES) endLoop(c, `${id} ${name}`, GONE_S)
  }
  // (Once a car rolls, all of them are fetched: a skid is over before its recording could come.)
  if (!areTyresAsked && heard.some(isRolling)) (areTyresAsked = true), TYRES.forEach((name) => void load(c, LOOPS[name].file))
  looked++
  for (const [i, e] of heard.entries()) {
    const at = e.isOwn && ear ? ear : e.at
    let is = cars.get(e.id)
    if (!is) cars.set(e.id, (is = { path: new Path(c, strips[ENGINE.kind].into, { at, heard: ENGINE.heard, veil: e.isOwn ? 0 : veilOf(at), mayDull: true }), bright: null, far: e.far, at: now, goesV: 0, engine: null }))
    const { path } = is
    const dt = now - is.at
    if (dt > 0) {
      const v = (e.far - is.far) / dt
      if (Math.abs(v) < COMES_MOST_V) is.goesV += ((e.isOwn ? 0 : v) - is.goesV) * Math.min(1, dt / COMES_S)
      Object.assign(is, { far: e.far, at: now })
    }
    if (e.isOwn) path.veil = 0
    else if (i === looked % heard.length) path.veil = veilOf(at)
    path.at = at
    if (is.bright) Object.assign(is.bright, { at, veil: path.veil })
    for (const way of [path, is.bright]) way?.turn(e.isOwn ? MOVES_S : TURNS_S)
    const shift = shiftOf(is.goesV)
    const intoOf = (name: keyof Tyres) => (LOOPS[name].isBright ? (is.bright ??= new Path(c, strips[ENGINE.kind].bright, { at, heard: ENGINE.heard, veil: path.veil, mayDull: true })) : path).into
    for (const name of TYRES) turnLoop(c, `${e.id} ${name}`, name, e.tyres[name], () => intoOf(name), Math.round(shift * (name === 'freewheel' ? ticksAt(e.v) : 1) * 200) / 200)
    if (!e.isRunning || e.far >= ENGINE.heard) endEngine(c, is)
    else is.engine ??= startEngine(c, e, path.into)
    if (!is.engine || now < is.engine.from) continue
    for (const [n, turning] of is.engine.turns.turnsAt(e.v, e.isPulling, now).entries()) {
      const { source, gain, rateK, k } = is.engine.parts[n]
      turnRate(c, source, turning.rate * rateK * shift, TURNS_S)
      gain.gain.setTargetAtTime(ENGINE.gain * turning.k * k * nearness(e.far, ENGINE.heard), now, TURNS_S)
    }
  }
}
