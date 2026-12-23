// What of the world is heard at this page, and when: a foot as it falls, by what is under it; what is dug and put, by
// what it is of; the machines and the sheep near; and what is round the player, birds by day, crickets by night, now and then. It
// says what is to be heard and how far off; sound.ts plays it.

import { HEIGHT, WATER_Y, type Grid } from './grid'
import { isGrass, kindOf, type Kind } from './kinds'
import type { Piece } from './machine'
import { isWetAt } from './walk'

/** What a thing sounds made of; and what a foot can fall on besides. */
export type Stuff = 'plant' | 'earth' | 'sand' | 'stone' | 'wood' | 'metal' | 'glass'
export type Ground = Stuff | 'snow' | 'water'
export type Sound = `${'step' | 'jump' | 'land'}-${Ground}` | `${'hit' | 'break' | 'put'}-${Stuff}` | 'splash' | 'fuse' | 'blast' | 'shot' | 'thunder' | 'hurt' | 'fall' | 'rise' | 'leg' | 'sheep' | 'say' | 'start'
/** What goes on all the time, each from 0 (not heard) to 1. */
export type Around = { rain: number; birds: number; crickets: number; wind: number; water: number; wheels: number; propeller: number }
export const SILENT: Around = { rain: 0, birds: 0, crickets: 0, wind: 0, water: 0, wheels: 0, propeller: 0 }

type Place = { x: number; y: number; z: number }
type Walking = Place & { stride: number }
type MachineNear = Place & { far: number; goingS: number; pieces: readonly Piece[] }
type Air = { day: number; rain: number; snow: number; storm: number; white: number; windV: number }

/** Of the ground, so much is white before a foot falls on snow. */
const SNOW_WHITE = 0.5
/** Faster down than this (units/s) a fall is heard to end, and one into the water to splash. */
const LAND_V = 2.5
/** A fall this fast is as loud as one gets. */
const LAND_V_MAX = 11
/** Up faster than this, it is a jump and not a step up. */
const JUMP_V_MIN = 2
/** How far a machine is heard to go, and water to lap (units); and the wind that is loudest (m/s). */
const MACHINE_FAR = 24
const WATER_FAR = 9
const WIND_V = 9
/** How often what is round the player is looked at (s). */
const AROUND_EVERY_S = 0.25
/** A sheep bleats after so long, somewhere between (s). */
const BLEAT_S = [14, 50] as const
/** Birds, crickets and wind come now and then, each in its own time: heard for so long (one bird's call or so), then quiet for so long, somewhere between (s). Only the rain goes on as long as it falls. */
const PASSING = ['birds', 'crickets', 'wind'] as const
const HEARD_S = [10, 14] as const
const QUIET_S = [60, 150] as const
/** A machine's leg comes down each time this much of its way is gone (as stage.ts moves them). */
const LEG_PACE = Math.PI / 3.2

const STUFF: Partial<Record<Kind, Stuff>> = {
  dirt: 'earth', sand: 'sand', stone: 'stone', brick: 'stone', tablet: 'stone', glass: 'glass', crystal: 'glass', window: 'glass', asphalt: 'stone', concrete: 'stone', plaster: 'stone', tile: 'stone', gravel: 'sand', wood: 'wood', powder: 'wood', tree: 'wood', pine: 'wood', straw: 'plant', bush: 'plant', wheat: 'plant',
}
/** What a cell sounds made of. (Every part not named is of iron.) */
export const stuffOf = (cell: number): Stuff => STUFF[kindOf(cell) ?? 'dirt'] ?? 'metal'

/** What someone standing at `p` stands on. `white`: how much of the ground is under snow. */
export function groundAt(grid: Grid, p: Place, white: number): Ground {
  if (isWetAt(p.y)) return 'water'
  // (Through a bush, or wheat.)
  const amid = grid.get(Math.floor(p.x), Math.floor(p.y + 0.1), Math.floor(p.z))
  if (amid && stuffOf(amid) === 'plant') return 'plant'
  const under = (dx: number, dz: number) => grid.get(Math.floor(p.x + dx), Math.floor(p.y - 0.12), Math.floor(p.z + dz))
  // (Down to a little under them: they settle onto it. At an edge, what is under the side of the foot.)
  const cell = under(0, 0) || under(0.28, 0) || under(-0.28, 0) || under(0, 0.28) || under(0, -0.28)
  // Nothing of the land there: a machine.
  if (!cell) return 'metal'
  if (white > SNOW_WHITE && grid.floorUnder(p.x, p.z, HEIGHT) <= p.y + 0.1) return 'snow'
  return isGrass(cell) ? 'plant' : stuffOf(cell)
}

/** How near water is, 0 (none in earshot) to 1 (beside it). */
export function waterNear(grid: Grid, p: Place) {
  let far = WATER_FAR
  for (let dx = -WATER_FAR; dx <= WATER_FAR; dx += 1.5)
    for (let dz = -WATER_FAR; dz <= WATER_FAR; dz += 1.5) {
      const d = Math.hypot(dx, dz)
      if (d < far && p.x + dx >= 0 && p.z + dz >= 0 && grid.isKnown(p.x + dx, p.z + dz) && grid.floorUnder(p.x + dx, p.z + dz, HEIGHT) < WATER_Y) far = d
    }
  return 1 - far / WATER_FAR
}

const between = ([least, most]: readonly [number, number]) => least + Math.random() * (most - least)

export class Ears {
  private feet = new WeakMap<object, { n: number; isUp: boolean; isWet: boolean; vy: number }>()
  private legs = new WeakMap<object, number>()
  private bleats = new WeakMap<object, number>()
  private lookS = 0
  /** (Quiet at first, so that not all are heard on coming in.) */
  private passing = PASSING.map(() => ({ isHeard: false, leftS: between(QUIET_S) * Math.random() }))

  constructor(
    /** One is heard, from there; `k`: how hard, 0 to 1. */
    private sound: (name: Sound, x: number, y: number, z: number, k?: number) => void,
    private around: (a: Around) => void,
  ) {}

  /** A player's feet this frame. `vy`: how fast they go up. */
  walked(w: Walking, isMoving: boolean, isUp: boolean, vy: number, grid: Grid, white: number) {
    const was = this.feet.get(w)
    // One foot falls each half of a stride; in water, every other one is heard.
    const now = { n: Math.floor(w.stride / Math.PI), isUp, isWet: isWetAt(w.y), vy }
    this.feet.set(w, now)
    if (!was) return
    const { x, y, z } = w
    if (now.isWet && !was.isWet && was.vy < -LAND_V) return this.sound('splash', x, y, z, Math.min(1, -was.vy / LAND_V_MAX + 0.2))
    if (!was.isUp && isUp && vy > JUMP_V_MIN) return this.sound(`jump-${groundAt(grid, { x, y: y - 0.1, z }, white)}`, x, y, z)
    if (was.isUp && !isUp && was.vy < -LAND_V) return this.sound(`land-${groundAt(grid, w, white)}`, x, y, z, Math.min(1, -was.vy / LAND_V_MAX + 0.2))
    if (isMoving && !isUp && now.n !== was.n && !(now.isWet && now.n % 2)) this.sound(`step-${groundAt(grid, w, white)}`, x, y, z)
  }

  /** The rest of it, about the player at `me`. */
  turn(dt: number, me: Place, grid: Grid, machines: readonly MachineNear[], sheep: Iterable<Place>, air: Air) {
    for (const m of machines) {
      if (!m.pieces.some((p) => kindOf(p[3]) === 'leg')) continue
      const n = Math.floor(m.far / LEG_PACE)
      if (m.goingS > 0 && this.legs.has(m) && this.legs.get(m) !== n) this.sound('leg', m.x, m.y, m.z)
      this.legs.set(m, n)
    }
    for (const s of sheep) {
      const left = (this.bleats.get(s) ?? Math.random() * BLEAT_S[1]) - dt
      this.bleats.set(s, left > 0 ? left : between(BLEAT_S))
      if (left <= 0) this.sound('sheep', s.x, s.y, s.z)
    }
    for (const p of this.passing) if ((p.leftS -= dt) <= 0) (p.isHeard = !p.isHeard), (p.leftS = between(p.isHeard ? HEARD_S : QUIET_S))
    if ((this.lookS -= dt) > 0) return
    this.lookS = AROUND_EVERY_S
    const near = (part: 'wheel' | 'propeller') => Math.max(0, ...machines.filter((m) => (m.goingS > 0 || part === 'propeller') && m.pieces.some((p) => kindOf(p[3]) === part)).map((m) => (1 - Math.hypot(m.x - me.x, m.y - me.y, m.z - me.z) / MACHINE_FAR) * (m.goingS > 0 ? 1 : 0.6)))
    const wet = Math.max(air.rain, air.storm, air.snow)
    const calm = Math.max(0, 1 - wet * 1.6)
    const [birds, crickets, wind] = this.passing.map((p) => (p.isHeard ? 1 : 0))
    this.around({
      rain: air.rain,
      birds: birds * air.day * calm * (1 - air.white * 0.6),
      crickets: crickets * (1 - air.day) * calm * (1 - air.white),
      wind: wind * (Math.min(1, air.windV / WIND_V) * 0.8 + air.storm * 0.2),
      water: waterNear(grid, me),
      wheels: near('wheel'),
      propeller: near('propeller'),
    })
  }
}
