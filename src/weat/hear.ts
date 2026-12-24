// What of the world is heard at this page, and when: a foot as it falls, by what is under it; what is dug and put, by
// what it is of; the machines and the sheep near; and what is round the player: a bird now and then, an owl by
// night, and gusts of wind. It says what is to be heard and how far off; sound.ts plays it.

import type { Make } from './cars'
import type { GunKind } from './guns'
import { HEIGHT, type Grid } from './grid'
import { DRY_GRASS, isGrass, kindOf, plainOf, type Kind } from './kinds'
import type { Piece } from './machine'
import { isWetAt } from './walk'
import type { ZombieSound } from './zombieVoices'

/** What a thing sounds made of; and what a foot can fall on besides. */
export type Stuff = 'plant' | 'earth' | 'sand' | 'stone' | 'wood' | 'metal' | 'glass'
export type Ground = Stuff | 'dry' | 'gravel' | 'asphalt' | 'wet' | 'snow' | 'water'
/** The birds about Santa Clara, by day and by night. (The chaffinch is a European bird, kept as the first one the world had.) */
export const DAY_BIRDS = ['crow', 'pigeon', 'collared-dove', 'mourning-dove', 'finch', 'sparrow', 'jay', 'chaffinch'] as const
export const NIGHT_BIRDS = ['horned-owl', 'screech-owl'] as const
export type Bird = (typeof DAY_BIRDS)[number] | (typeof NIGHT_BIRDS)[number]
export type Sound = `${'step' | 'run' | 'jump' | 'land'}-${Ground}` | `${'hit' | 'break' | 'put'}-${Stuff}` | 'splash' | 'fuse' | 'blast' | 'shot' | 'thunder' | 'hurt' | 'death' | 'fall' | 'rise' | 'leg' | 'sheep' | 'say' | 'start' | `${'swing' | 'strike'}${'' | '-blade' | '-fist'}` | 'slain' | 'spit' | 'burst' | ZombieSound | 'pick' | 'coins' | 'trade' | 'level' | 'press' | 'search' | 'eat' | 'drink' | 'treat' | 'gun-empty' | `reload-pistol${'' | '-drop'}` | `reload-${'rifle' | 'bolt' | 'marksman' | 'heavy' | 'cylinder'}${'' | '-out'}` | `reload-${'cylinder' | 'shell' | 'round'}-round` | 'reload-hunting-out' | 'reload-shell' | 'reload-round' | `reload-${'garand' | 'mosin' | 'kar98k' | 'sks' | 'm1911'}${'' | '-out'}` | `reload-${'mosin' | 'kar98k' | 'sks'}-clip` | 'clip-ping' | `horn-${Make}` | `horn-${Make}-long` | 'lift-shut' | 'lift-ding' | 'lift-open' | `gun-${GunKind}` | `bird-${Bird}` | `engine-start-${Make}` | 'engine-stop' | 'tyre-burst' | `car-${'glass-crack' | 'glass-break' | 'hit' | 'crash-light' | 'crash-heavy' | 'door-open' | 'door-shut' | 'no-fuel'}` | 'ram' | `door-${'open' | 'shut'}` | `shutter-${'up' | 'down'}`
/** What goes on all the time, each from 0 (not heard) to 1. */
export type Around = { rain: number; wind: number; water: number; wheels: number; propeller: number; shower: number; /** The lift one rides. */ lift: number; /** The fire nearest. */ fire: number }
export const SILENT: Around = { rain: 0, wind: 0, water: 0, wheels: 0, propeller: 0, shower: 0, lift: 0, fire: 0 }

/**
 * How a gun is heard to be filled. `out`: at once, what was in it going, or its bolt opened; `each`: then its rounds put
 * in, `n` at the most, the first `from` (s) on; `in`: last, the magazine put in and the slide or the bolt racked, or the
 * cylinder shut. How long each is heard is its recording's own (recordings.ts).
 */
export type Change = { out?: Sound; each?: { of: Sound; n: number; from: number }; in: Sound }
/** How long one is heard (s). */
export type LongOf = (sound: Sound) => number
const change = (of: 'rifle' | 'bolt' | 'marksman' | 'heavy' | 'garand' | 'm1911'): Change => ({ out: `reload-${of}-out`, in: `reload-${of}` })
const MAGAZINE = change('rifle')
const MARKSMAN = change('marksman')
const PISTOL: Change = { out: 'reload-pistol-drop', in: 'reload-pistol' }
/** Every gun's, by how it is filled: a new one goes by one of these, or has its own. */
export const CHANGES: Record<GunKind, Change> = {
  pistol: PISTOL,
  p320: PISTOL,
  pdp: PISTOL,
  glock18: PISTOL,
  staccato: PISTOL,
  rimfireRifle: MAGAZINE,
  mp5: MAGAZINE,
  vector: MAGAZINE,
  ar15: MAGAZINE,
  ddm4: MAGAZINE,
  mcx: MAGAZINE,
  ak47: MAGAZINE,
  sr25: MARKSMAN,
  m14: MARKSMAN,
  svd: MARKSMAN,
  t3x: change('bolt'),
  axmc: change('bolt'),
  m82: change('heavy'),
  // (Its empty cases fall, its six chambers are filled, its cylinder is shut.)
  revolver: { out: 'reload-cylinder-out', each: { of: 'reload-cylinder-round', n: 6, from: 0.95 }, in: 'reload-cylinder' },
  // (Its shells one by one, and it is pumped.)
  shotgun: { each: { of: 'reload-shell-round', n: 5, from: 0 }, in: 'reload-shell' },
  // (Its bolt opened, its rounds pressed in from above, and its bolt shut.)
  huntingRifle: { out: 'reload-hunting-out', each: { of: 'reload-round-round', n: 5, from: 0.75 }, in: 'reload-round' },
  // (The old soldiers': each by itself. What is left in it out, or its bolt opened; all its rounds pressed in at once from a clip; and its bolt shut.)
  garand: change('garand'),
  mosin: { out: 'reload-mosin-out', each: { of: 'reload-mosin-clip', n: 1, from: 0.95 }, in: 'reload-mosin' },
  kar98k: { out: 'reload-kar98k-out', each: { of: 'reload-kar98k-clip', n: 1, from: 0.7 }, in: 'reload-kar98k' },
  sks: { out: 'reload-sks-out', each: { of: 'reload-sks-clip', n: 1, from: 0.75 }, in: 'reload-sks' },
  m1911: change('m1911'),
}
/** How long after a gun's last shot its empty clip is heard to fly out (s). */
export const CLIP_OUT_S = 0.13
export const changeOf = (kind: string | null | undefined): Change | undefined => (CHANGES as Record<string, Change>)[kind ?? '']
/** How soon after it is racked it can be fired (s). */
const SLIDE_REST_S = 0.1
/** No two rounds are put in nearer to each other than this (s): of a gun filled faster, fewer are heard. */
const ROUND_S = 0.25
/** For a gun that is filled in `s`: how long after its magazine is out the next one is put in, so that the slide is heard to go home just before it can be fired. */
export const slideIn = (s: number, longOf: LongOf, change: Change = CHANGES.pistol) => Math.max(0, s - longOf(change.in) - SLIDE_REST_S)
/** All that is heard of a gun filled in `s`, and when (s). */
export function fillingOf(c: Change, s: number, longOf: LongOf): { sound: Sound; at: number }[] {
  const at = slideIn(s, longOf, c)
  const { each } = c
  const room = each ? at - longOf(each.of) - each.from : -1
  const n = each && room >= 0 ? Math.min(each.n, 1 + Math.floor(room / ROUND_S)) : 0
  return [...(c.out ? [{ sound: c.out, at: 0 }] : []), ...Array.from({ length: n }, (_, i) => ({ sound: each!.of, at: each!.from + (n > 1 ? (room * i) / (n - 1) : 0) })), { sound: c.in, at }]
}

type Place = { x: number; y: number; z: number }
type Walking = Place & { stride: number }
type MachineNear = Place & { far: number; goingS: number; pieces: readonly Piece[] }
type Air = { day: number; rain: number; snow: number; storm: number; white: number; windV: number; /** A shower's water, 0 to 1. */ shower?: number; /** The fire nearest, 0 (none in earshot) to 1 (beside it). */ fire?: number }

/** Of the ground, so much is white before a foot falls on snow. */
const SNOW_WHITE = 0.5
/** In rain this hard (0 to 1), what is hard underfoot is wet. */
const WET_RAIN = 0.15
/** Faster than this (units/s), one runs. */
const RUN_V = 3
/** No two steps are as loud as each other: at the least, so much of the loudest. */
const STEP_K_MIN = 0.75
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
const RIDING_EVERY_S = 0.05
/** What is round the player comes only once in some minutes, one thing at a time: a bird calls once, or a sheep near bleats, or the wind blows for so long (s); and then it is quiet for so long, somewhere between (s). Only the rain goes on as long as it falls. */
const WIND_S = [8, 11] as const
const QUIET_S = [180, 360] as const
/** So often it is the wind and not a bird, when there is a wind to hear (m/s). */
const WIND_SHARE = 0.3
const WIND_V_MIN = 3
/** And so often a sheep, when one is so near (units). */
const SHEEP_SHARE = 0.3
const SHEEP_FAR = 16
/** A bird is so far off, somewhere between (units). */
const BIRD_FAR = [5, 22] as const
/** Day birds call in at least so much of the day's light, owls in at most so much; at dusk and dawn, neither. */
const DAY_MIN = 0.5
const NIGHT_MAX = 0.1
/** A machine's leg comes down each time this much of its way is gone (as stage.ts moves them). */
const LEG_PACE = Math.PI / 3.2

const STUFF: Partial<Record<Kind, Stuff>> = {
  dirt: 'earth', sand: 'sand', stone: 'stone', brick: 'stone', tablet: 'stone', glass: 'glass', crystal: 'glass', window: 'glass', asphalt: 'stone', concrete: 'stone', plaster: 'stone', tile: 'stone', gravel: 'sand', wood: 'wood', powder: 'wood', tree: 'wood', pine: 'wood', straw: 'plant', bush: 'plant', wheat: 'plant',
}
/** What a cell sounds made of. (Every part not named is of iron.) */
export const stuffOf = (cell: number): Stuff => STUFF[kindOf(cell) ?? 'dirt'] ?? 'metal'

/** The same, where a foot tells more apart than a pickaxe does. */
const GROUND: Partial<Record<Kind, Ground>> = { asphalt: 'asphalt', gravel: 'gravel' }
const isHard = (g: Ground) => g === 'stone' || g === 'asphalt'

/** What someone standing at `p` stands on. `white`: how much of the ground is under snow; `rain`: how hard it falls, 0 to 1. */
export function groundAt(grid: Grid, p: Place, white: number, rain = 0): Ground {
  if (isWetAt(grid, p.y)) return 'water'
  // (Through a bush, or wheat.)
  const amid = grid.get(Math.floor(p.x), Math.floor(p.y + 0.1), Math.floor(p.z))
  if (amid && stuffOf(amid) === 'plant') return 'plant'
  const under = (dx: number, dz: number) => grid.get(Math.floor(p.x + dx), Math.floor(p.y - 0.12), Math.floor(p.z + dz))
  // (Down to a little under them: they settle onto it. At an edge, what is under the side of the foot.)
  const cell = under(0, 0) || under(0.28, 0) || under(-0.28, 0) || under(0, 0.28) || under(0, -0.28)
  // Nothing of the land there: a machine.
  if (!cell) return 'metal'
  const isOpen = () => grid.floorUnder(p.x, p.z, HEIGHT) <= p.y + 0.1
  if (white > SNOW_WHITE && isOpen()) return 'snow'
  if (isGrass(cell)) return plainOf(cell) === DRY_GRASS ? 'dry' : 'plant'
  const ground = GROUND[kindOf(cell)!] ?? stuffOf(cell)
  return isHard(ground) && rain > WET_RAIN && isOpen() ? 'wet' : ground
}

/** How near water is, 0 (none in earshot) to 1 (beside it). */
export function waterNear(grid: Grid, p: Place) {
  if (!grid.waterY) return 0
  let far = WATER_FAR
  for (let dx = -WATER_FAR; dx <= WATER_FAR; dx += 1.5)
    for (let dz = -WATER_FAR; dz <= WATER_FAR; dz += 1.5) {
      const d = Math.hypot(dx, dz)
      if (d < far && grid.isKnown(p.x + dx, p.z + dz) && grid.floorUnder(p.x + dx, p.z + dz, HEIGHT) < grid.waterY) far = d
    }
  return 1 - far / WATER_FAR
}

const between = ([least, most]: readonly [number, number]) => least + Math.random() * (most - least)

export class Ears {
  private feet = new WeakMap<object, { n: number; isUp: boolean; isWet: boolean; vy: number }>()
  private legs = new WeakMap<object, number>()
  private lookS = 0
  /** How long it is quiet yet, and how long the wind is heard yet (s). (Quiet at first.) */
  private quietS = between(QUIET_S)
  private windS = 0
  private lastBird: Bird | null = null

  constructor(
    /** One is heard, from there; `k`: how hard, 0 to 1. */
    private sound: (name: Sound, x: number, y: number, z: number, k?: number) => void,
    private around: (a: Around) => void,
  ) {}

  /** A player's feet this frame. `v`: how fast they go; `vy`: how fast up. */
  walked(w: Walking, v: number, isUp: boolean, vy: number, grid: Grid, white: number, rain: number) {
    const was = this.feet.get(w)
    // One foot falls each half of a stride; in water, every other one is heard.
    const now = { n: Math.floor(w.stride / Math.PI), isUp, isWet: isWetAt(grid, w.y), vy }
    this.feet.set(w, now)
    if (!was) return
    const { x, y, z } = w
    if (now.isWet && !was.isWet && was.vy < -LAND_V) return this.sound('splash', x, y, z, Math.min(1, -was.vy / LAND_V_MAX + 0.2))
    if (!was.isUp && isUp && vy > JUMP_V_MIN) return this.sound(`jump-${groundAt(grid, { x, y: y - 0.1, z }, white, rain)}`, x, y, z)
    if (was.isUp && !isUp && was.vy < -LAND_V) return this.sound(`land-${groundAt(grid, w, white, rain)}`, x, y, z, Math.min(1, -was.vy / LAND_V_MAX + 0.2))
    if (v && !isUp && now.n !== was.n && !(now.isWet && now.n % 2)) this.sound(`${v > RUN_V ? 'run' : 'step'}-${groundAt(grid, w, white, rain)}`, x, y, z, STEP_K_MIN + Math.random() * (1 - STEP_K_MIN))
  }

  /** The rest of it, about the player at `me`; or, in a lift, which goes so loudly (0 to 1; null: they ride none), that alone. */
  turn(dt: number, me: Place, grid: Grid, machines: readonly MachineNear[], sheep: Iterable<Place>, air: Air, lift: number | null = null) {
    if (lift !== null) {
      if ((this.lookS = Math.min(this.lookS, RIDING_EVERY_S) - dt) > 0) return
      this.lookS = RIDING_EVERY_S
      return this.around({ ...SILENT, lift })
    }
    for (const m of machines) {
      if (!m.pieces.some((p) => kindOf(p[3]) === 'leg')) continue
      const n = Math.floor(m.far / LEG_PACE)
      if (m.goingS > 0 && this.legs.has(m) && this.legs.get(m) !== n) this.sound('leg', m.x, m.y, m.z)
      this.legs.set(m, n)
    }
    this.windS -= dt
    if ((this.quietS -= dt) <= 0) {
      const share = Math.random()
      const isWind = air.windV >= WIND_V_MIN && share < WIND_SHARE
      const near = share > 1 - SHEEP_SHARE ? [...sheep].filter((q) => Math.hypot(q.x - me.x, q.y - me.y, q.z - me.z) < SHEEP_FAR) : []
      this.windS = isWind ? between(WIND_S) : 0
      this.quietS = between(QUIET_S) + this.windS
      const bleater = near[Math.floor(Math.random() * near.length)]
      if (bleater) this.sound('sheep', bleater.x, bleater.y, bleater.z)
      else if (!isWind) this.bird(me, air)
    }
    if ((this.lookS -= dt) > 0) return
    this.lookS = AROUND_EVERY_S
    const near = (part: 'wheel' | 'propeller') => Math.max(0, ...machines.filter((m) => m.goingS > 0 && m.pieces.some((p) => kindOf(p[3]) === part)).map((m) => 1 - Math.hypot(m.x - me.x, m.y - me.y, m.z - me.z) / MACHINE_FAR))
    this.around({
      rain: air.rain,
      wind: this.windS > 0 ? Math.min(1, air.windV / WIND_V) * 0.8 + air.storm * 0.2 : 0,
      water: waterNear(grid, me),
      wheels: near('wheel'),
      propeller: near('propeller'),
      shower: air.shower ?? 0,
      lift: 0,
      fire: air.fire ?? 0,
    })
  }

  /** One bird calls, of those about at this hour, but not the one heard last; in the wet, none. */
  private bird(me: Place, air: Air) {
    const isNight = air.day <= NIGHT_MAX
    const calm = (1 - Math.max(air.rain, air.storm, air.snow) * 1.6) * (1 - air.white * 0.6)
    if (calm <= 0 || (!isNight && air.day < DAY_MIN)) return
    const about = (isNight ? NIGHT_BIRDS : DAY_BIRDS).filter((b) => b !== this.lastBird)
    this.lastBird = about[Math.floor(Math.random() * about.length)]
    const [far, way] = [between(BIRD_FAR), Math.random() * Math.PI * 2]
    this.sound(`bird-${this.lastBird}`, me.x + Math.cos(way) * far, me.y, me.z + Math.sin(way) * far, calm)
  }
}
