// The world as the server runs it (worker/weat.ts), with nothing of the server in it: the land, the players and what
// they carry, the robots (horde.ts), and what explosions leave on the ground (scar.ts); and, where the land may be built on (day.ts RULES), the sheep, the bombs, and the
// code stones with their machines. Everything a player or a script does comes through here and is checked here. It
// keeps no clock of its own: `tick` moves it on.
//
// There is no owning anything: whoever stands near may take what lies there, and dig, blow up, or take over whatever is.

import { said, type Key, type Said, type SaidArgs } from '../i18n/keys'
import { lacking, machineOf, NO_ROOM, NOBODY_NAME, SHEEP_NAME, STOPPED, tooLong, tooMany } from './stoneWords'
import { ARRIVAL, BOMB_BLAST_R, HEALTH_MAX, OPEN_REACH, PACE_MAX, RULE_R, RULES, THROW_LIFT, THROW_REACH, type Rules } from './day'
import { allianceChanges, type Contribution, contributionKey, dailyMost, type Gave, gaveMore, GOAL_IDS, type GoalId, type GoalPoints, type Goals, nearR, NO_POINTS, stageAt, stageSaid } from './alliance'
import { EFFECT_KINDS, effectOf, give, isBiteDue, isLame, isProof, type EffectKind, type Effects, type Powers, type Spans, withWeakness } from './effectKinds'
import { addTo as addToPack, countOf, FISTS, gearIn, gearOf, gunAt, HAND_SLOTS, isFists, isRemedy, NO_SLOT, isSpoiled, load, move, newPack, newStack, PACK_SLOTS, SPOILED, STACKS, SWING, swingCost, takeOne, weaponAt, type GearKind, type Pack, type Stack } from './gear'
import { isGender, type Gender } from './gender'
import { lookFrom, type Look } from './look'
import { freePoints, isAttribute, levelOf, POINTS_MAX, resetCost, xpAt, xpMost, type Points } from './attributes'
import { groundOf } from './fine'
import { bestKit, packWith } from './bestKit'
import { CHUNK, chunkOf, cornerOf, Grid, HEIGHT, inChunk, indexOf, isInside, isLand, LAND_PARTS, packChunk, partAt, SQUARES, toText, unpackChunk } from './grid'
import { addTo, bagText, cellOf, costOf, givesOf, heightOf, hitsOf, isCell, isGrowth, isMaterial, isCar, isPlant, kindOf, lackOf, middleOf, CAR_R, MATERIAL_KEYS, toughOf, type Bag } from './kinds'
import { carry } from './carry'
import { Chat } from './chat'
import { cityOf } from './cities'
import { isByCordon } from './cordon'
import { CordonArmy } from './cordonArmy'
import { CLOTHES, coverOf, isClothing, leftAfter, type WearPlace, type Worn, type WornLeft, WEAR_PLACES } from './clothes'
import { type Economy, setEconomy } from './economy'
import type { Books, ShopNow } from './shopBooks'
import type { ShopNames } from './shopNames'
import type { CarNameEdits } from './carNames'
import { leftAt, type Shop, SHOPS, type Stock, stockNow } from './shops'
import { setGunEdits, type GunEdits } from './gunEdits'
import { GUNS, type GunKind, SHOT } from './guns'
import { powerBounds } from './affixes'
import { farFromBase, isInBase } from './allianceBase'
import { Guards, SHELTER_LOST_S } from './allianceGuards'
import { type Change, changeHeld, COINS_MOST, type Result } from './changes'
import { FIRST_POLICY, isLuckSet, LUCK_EVERY_MS, luckBy, type LuckFacts, type LuckLast, type LuckMade, type LuckPolicy, type LuckSet, stampOf } from './luck'
import { policyFrom } from './luckPolicy'
import { renewKept } from './oldKept'
import type { Counts } from './performance'
import { Folk, packOf, type One } from './folk'
import { laneAt, Papers, RANGE_M } from './range'
import { sightIn, type Sight } from './sight'
import { Staff } from './staff'
import { SwingDoors } from './swing'
import { type CodexEntry, meet, metBy } from './codex'
import { afterKill, afterWay, wayBack } from './errandActs'
import { quitWork } from './workActs'
import { type Errand, type ErrandsTaken, renewErrand } from './errands'
import { newStore, type HomeKept } from './home'
import { outOf } from './doors'
import { bikeOf, BIKES, isBike, type BikeKind, RIDES, rideBurnt, rideEffort, rideNoise } from './bikes'
import { CAR_PART, HOLD_UP_R, inCar, isRidden, outOfCar, partAt as carPartAt, sizeOf, TAXI, TWO_SEATER } from './cars'
import { TAXI_HUNT } from './driverless'
import { CAR_STANDS, SEAT } from './carHarm'
import { burnt, FILL_V, filled, goingOf, isAtPumps, LEAP, leapHarm } from './driving'
import { BLAST, blastAt, gravesOf } from './harm'
import { type NumberEdits, setNumbers } from './numbers'
import { Horde, isRobotKind, type Prey, type Robot } from './horde'
import { GUARDS_MOST, Indoors, type InRoom, type KeptIn, type Passing } from './indoors'
import { beginSurgery, endSurgery, type Operation, type Surgery } from './medical'
import { SITE_ACTS } from './siteActs'
import { Traffic, type Car } from './traffic'
import type { Land } from './land'
import { liesMs, PICK_R } from './lying'
import type { CoinsBy, Note, Noted } from './notes'
import { solidsOf } from './solids'
import { bodiesOf, boundsOf, isClear, LIFT, partsOf, piecesOf, standingY, worthOf, type Piece } from './machine'
import type { Work } from './work'
import type { CarAim, Cause, DevAsk, Drop, HeldKind, Life, Mate, Moves, News, Own, PlayerInfo, Profile, RestsOn, TabletInfo, FromWorld, ToWorld, Uses } from './net'
import { isQuality } from './quality'
import { entryOf, healsIn, originOf, roomZoneAt, type RoomPlan } from './rooms'
import { planOf } from './rooms/all'
import { canReach } from './reach'
import { freeNear, reachableNear, riseNear } from './rising'
import type { Turn } from './sandbox'
import { bedNear, type Rest, spotsOf } from './spots'
import { burstPitOf, deepAt, ease, groundReader, hold, lowered, mark, newScar, packScar, pitOf, soften, squaresOf, unpackScar, withPits, type GroundReader, type Pit, type Scar } from './scar'
import { CODE_MAX, EXAMPLES, type Ask, type PieceAsk, type Point, type Seen, type View } from './script'
import { survivorsLand } from './shut'
import { addStamina, canRun, exert, type Gait, growTo, isRested, rested, resumed, sitOn, sleepOn, spend, type Stamina, strain } from './stamina'
import { bodyTimes, effort, guard, healsHere, healthMost, healthRate, loadOf, melee, might, reloading, rest, staminaMost, stepEffort, strayNow, swinging } from './stats'
import { MUZZLE_H, RISE_MOST, wayToCar } from './shot'
import { clockAt, isNight } from './sun'
import { CHEST_H, fallHarm, floorAt, isInWire, isWetAt, PLAYER_H, PLAYER_R, WALK, type Boxes } from './walk'
import { type Team, Teams } from './teams'
import { hasWayOut, isShutIn, openNear, type Ways } from './wayOut'
import { FAIR, type Weather } from './weather'
import { makeAllFull } from './whole'
import { dropsOf, isCounted, shareOf, xpOf } from './robots'
import { levelIn, zoneAt, type ZoneId, ZoneRises, type ZonesKept } from './zones'

export const BOMBS_MAX = 6
const BOMB_S = 7
const FUSE_S = 2.2
const POWDER_BLAST_R = 3.4
const SHELL_BLAST_R = 1.6
/** The widest explosion the dev panel sets off. */
const DEV_BLAST_MAX = 6
const DIG_EVERY_S = 0.12
/** How long a struck cell remembers its hits (s). */
const HITS_KEPT_S = 4

const SCRIPT_EVERY_S = 0.2
/** One may look so much farther along a gun than it reaches (m), for they walk on meanwhile; and shoot up or down by so much for each metre at what is there. */
const EYE_OVER = 10
const EYE_RISE_MOST = 0.4
/** One who has come so much farther than as fast as their page says they go (m) goes as fast as one runs; so much of it is let pass (m/s), for what they send does not come evenly. */
const UNSAID_MOST = 1.5
const UNSAID_V = 0.5
/** Aimed at a car, a barrel points no farther aside of it than this (rad). */
const ASIDE_MOST = 0.4
/** An explosion leaves no pit so near the combat centre's fences (so many times the pit's radius); and one from before them runs out so far from them (m). */
const PIT_CLEAR_K = 1.5
/** The combat centre's ground, and what the wall round the land stands on, which nothing breaks up. */
const isKeptGround = (x: number, z: number, by: number) => isInBase(x, z, by) || isByCordon(x, z, by + 1)
const PIT_FADE_M = 2
/** How often it is seen whether a player's level or city is another. */
const PROFILE_EVERY_S = 1
/** How often the zones that come down with time are looked at. */
const ZONES_EVERY_S = 60
const ENERGY_MAX = 100
const BATTERY_ENERGY = 100
const ENERGY_A_S = 5
const SOLAR_ENERGY_A_S = 3
const LEG_V = 1.4
const WHEEL_V = 2.3
const FLY_V = 3.4
/** A machine's pieces are never farther than this from its middle; and how far under its riders' feet, as they tell it, one going down is. */
const BODY_FAR = 14
const RIDE_LAG = 0.9
const FALL_V = 7
/** How far a player may have gone since they were last heard of, at most: a link that stops for a second does not put a runner back. */
const BUDGET_MAX = 9
/** How many coins the dev panel fills up to. */
const FILL_COINS = 5000
const SHELL_ENERGY = 15
const SHELL_EVERY_S = 1.5
const SHELL_REACH = 26
const SAY_EVERY_S = 0.8
export const SAY_MAX = 60
const CLAW_REACH = 3.6
const EYE_REACH = 30
const BODIES_EACH_MAX = 3
const TABLETS_MAX = 60
const ERRORS_MAX = 5
const LOG_MAX = 30
/** The most squares a page asks to see at once; and with more than so many held, those no one is at are let go. */
export const LOOK_MAX = 64
const HELD_MAX = 400
/** In a storm, the least and the most time from one lightning to the next (s), and how far from a player it comes down. */
const BOLT_S = [6, 20]
const BOLT_R = 26

/** One whose page is loading is out of all harm, for so long at the most (s): longer than a page takes (LOAD_MOST_MS, play.ts), and no place to hide in. */
const LOADING_MOST_S = 40
/** Moved by an admin, one is let be for so long (s); here for the first time or up again, for `ARRIVAL.proofS`, and up again none of them are nearer than `clearR`. Who comes back to the world is not. */
const SPARED_S = 5
/** A blow throws a player so fast for each metre it is to throw them (1/s): as the page slows them (play.ts THROWN_K). */
const BLOW_V = 3.2
/** The most things that lie on the ground; how near one is picked up (m), and how soon after it was laid down. (For how long they lie: lying.ts.) */
const DROPS_MAX = 600
/** Thrown away, a thing lies so far off (m): out of reach (`PICK_R`), so that a step to it takes it up again. */
const DISCARD_R = 1.6
/** Which way it goes from where they face (rad): the first where there is room. */
const DISCARD_WAYS = [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]
const PICK_AFTER_S = 1.5
/** Come so near to where they last fell (m), a player has been back there: it is no longer marked. */
const BACK_R = 5
/** Where a marked place can be reached is looked for in so many small steps, at most, in a tick for each player (about 20 ms). */
const MARK_STEPS = 600
/** Asleep or on a seat, the page may have them so far from where they are (m), and they still are. */
const STIR_R = 0.3
/** What one does without getting up from a seat. */
const SEATED: ReadonlySet<ToWorld['t']> = new Set(['use', 'useStop', 'hand', 'move', 'discard', 'wear', 'undress', 'improve', 'resetPoints'])
/** From one thing begun to be eaten or put to use to the next (s). */
const USE_EVERY_S = 0.3
/** So far over the ground, and over where they stood, one has jumped; and comes down once so far under the highest they have been (m). */
const ROSE_MIN = 0.02
const FELL_MIN = 0.005
/** A swing may come so much sooner than its time: the page's clock is not the server's. */
const EARLY_K = 0.85
/** A shot may come so much sooner than that (s), for the world goes by in steps and two sent apart may be heard at once; the next then waits as much longer. */
const SHOT_EARLY_S = 0.15
const STAMINA_EVERY_S = 1
/** Not heard of for so long (s), one no longer runs. */
const HEARD_S = 0.5

/** One who has struck or been struck so lately (s) is in a fight; and one a robot is after, who has come farther than this (m) within that time, runs from it. */
const FIGHT_S = 10
const STAYS_R = 3
/** One put free of where they were stuck may ask for it again after so long (ms). */
export const UNSTICK_EVERY_MS = 5 * 60_000
/** And one who has ended their own life may do so again after so long (ms): up again they are elsewhere, and have a new knife. */
export const END_LIFE_EVERY_MS = 5 * 60_000

/** How soon one may come in elsewhere again. */
const ARRIVE_EVERY_S = 10
/** In a pit deeper than this (m), what grew there is gone. */
const UPROOT_DEEP = 0.2
/** What a player comes with. */
const KIT: Bag = { dirt: 20, wood: 80, stone: 40, brick: 40, straw: 30, glass: 12, iron: 50, steel: 6, alloy: 2, crystal: 8, sand: 6 }
/** What does as much harm to a body, as a share of it, however much health there is (stats.ts `bodyTimes`): all but blows and shots. */
const OF_BODY: ReadonlySet<Cause['what']> = new Set(['fall', 'car', 'carBlast', 'bomb', 'powder', 'cannon'])
/** What clothes keep off. */
const WOUNDS: ReadonlySet<EffectKind> = new Set(['bleeding', 'hemorrhage', 'fracture', 'infection'])
/** An explosion throws one off their feet from so much of it on (0 to 1), and so fast (m/s). */
const BLAST_DOWN = 0.2
const BLAST_V = 11
/** A door or the trunk of a car is used from so near (m), of one no faster than this (m/s). */
const CAR_REACH = 2.1
const CAR_STILL_V = 1
/** Among cars: those so near a place count for the ways from it (m); how wide a way someone needs, half of it, a little more than they are; and what can be climbed and stepped down there. */
const WAYS_R = 22
const ROOM_R = PLAYER_R + 0.06
const CLIMB = 1.05
const CLIMBS = [0, 0.5, 1]
const DROP_MOST = 1.2
/** Whoever is so near a car's middle (m) is asked about so often, and freed after being shut in for so long (s). */
const SHUT_R = 4.5
const SHUT_EVERY_S = 0.5
const SHUT_S = 3
/** A running engine is heard so far off, and so much farther for each m/s (m), told of so often (s). */
const ENGINE_R = 12
const ENGINE_V_R = 1.4
const ENGINE_EVERY_S = 1
/** Of what a robot does to a car with someone in it, so much gets to them, once a window is broken. */
const THROUGH_WINDOW = 0.6
/** What one at the wheel may ask for. */
const DRIVER_MAY: ReadonlySet<ToWorld['t']> = new Set(['drive', 'alight', 'hand', 'move', 'open', 'use', 'useStop', 'mark', 'quit', 'improve'])
/** What one off their feet may still ask for. */
const FLOORED_MAY: ReadonlySet<ToWorld['t']> = new Set(['hand', 'move', 'open', 'mark', 'quit', 'improve'])
/** What one may do with a crate in one's hands (work.ts) and keep it. */
const LOADED_MAY: ReadonlySet<ToWorld['t']> = new Set(['act', 'aim', 'move', 'useStop', 'improve', 'resetPoints', 'leave'])
/** Whose the first code stones are. */
export const NOBODY = { id: 'nobody', name: NOBODY_NAME }

export type Player = { id: string; name: string; /** Never in the world yet: kept as they chose who they are, or as it loaded. */ isNew?: boolean; /** Chosen before they are first in the world (gender.ts, look.ts); none: not yet. */ gender?: Gender; look?: Look; /** What they are operated on for, if they are (medical.ts). */ surgery?: Operation | null; x: number; y: number; z: number; facing: number; isMoving: boolean; health: number; bag: Bag; bombs: number; life: Life; pack: Pack; hand: number; coins: number; effects: Effects; spans?: Spans; powers?: Powers; stamina: Stamina; worn: Worn; wornLeft?: WornLeft; /** Where they last fell, until they have been back; in a room, where one comes out of it. */ fellAt?: { x: number; z: number } | null; /** The place they have marked on the map, until they come there. */ mark?: { x: number; z: number } | null; /** The errand they are on, and those taken in a half hour (errands.ts). */ errand?: Errand | null; errandsTaken?: ErrandsTaken; /** What they have added to the alliance's goals (alliance.ts). */ gave?: Gave; /** What they have moved in a half hour (work.ts), and whether they have a crate in their hands (not kept). */ work?: Work; isLoaded?: boolean; /** The place whose crates they have taken on to move. */ job?: string | null; /** The building they have their home in (rooms.ts). */ flat?: string | null; /** When they were last put free of where they were stuck (ms, as `now`). */ freedAt?: number; /** And when they last ended their own life. */ endedAt?: number; /** What they keep there; none: nothing yet. */ store?: HomeKept; /** How good their workbench there is (forge.ts); none: as it came. */ bench?: number; /** What they have met (codex.ts); none: nothing yet. */ codex?: CodexEntry[]; /** Their experience, and the points on their attributes (attributes.ts); none: nothing yet. */ xp?: number; points?: Points; /** Kept: the room they were in; x, y and z are then where they come out of it. */ inRoom?: KeptIn; /** The land they were in: it may have been made again since. */ land?: string }
/** `home`: where they came in (one of the land's `roads`; null: the birthplace), not kept; `arrivedAt`: when; `fallFrom`: the highest they have been since they last stood on something; `droppedBy`: whose machine let them go up there. */
export type Here = Player & { inside: InRoom | null; codex: CodexEntry[]; xp: number; points: Points } & { fallFrom: number; droppedBy: Cause['by']; bombAt: number; dugAt: number; budget: number; heldBy: string | null; freeAt: number; isMoved: boolean; isOwnNew: boolean; isDown: boolean; isNew: boolean; home: number | null; arrivedAt: number; /** As the dev panel has them (`dev`). */ isSafe: boolean; isTireless: boolean; /** What they fire takes no round, and filling a gun neither rounds nor time. */ hasEndlessRounds: boolean; /** What they carry does not weigh on them (stats.ts). */ hasEndlessLoad?: boolean; pace: number; isRunning: boolean; heardAt: number; swungAt: number; /** Their page is still loading: no one meets them until it says they are here. */ isComing: boolean; /** They ride a lift, until then at the latest: no one meets them before they are out of it. */ rideUntil: number; /** On their way through a door (indoors.ts); and how many times more nothing harms them on such a way, as it was then. */ passing: Passing | null; guards: { n: number; at: number }; /** Filling the gun in that place of the pack, until then. */ reload: { slot: number; stack: Stack; at: number } | null; usedAt: number; sparedUntil: number; /** When they last struck or were struck; and since when they have been about one place, which that is. */ foughtAt: number; stays: { x: number; z: number; from: number }; /** Knocked off their feet, until then; and the car they are dragged under. */ flooredUntil: number; under: number | null; /** What of their stamina they were last told. */ toldStamina: number; /** The car whose driver they have a gun on. */ aimsAt: number | null; /** The place far off they look at along their gun (`eyeOf`). */ eye: { x: number; z: number } | null; /** The car they drive; and, on two wheels, whether they tread its pedals, or push. */ drives: number | null; isTreading?: boolean; isFolk: boolean; /** Whether they have jumped, and are not down yet; where they stood last and the highest they have been since (y); and, a blow on the way down having struck nothing, until when they stagger. */ air?: 'rises' | 'falls' | null; leap?: { stoodY: number; topY: number }; staggersUntil?: number; /** How fast they go over the ground (m/s), as their page has it, told when; and how much farther they have come than that (m). */ goes?: { v: number; at: number; unsaid: number } }
/** What someone is eating or putting to use, from where in their pack; begun, and done (s). */
type Use = { slot: number; stack: Stack; from: number; at: number }
/** Laid down: some of one thing, or coins. */
type Laid = Stack | { kind: 'coins'; n: number }
/** `laidAt`: when (ms, as `now`). `by`: whoever threw it away and has not gone from it yet. */
type Lying = Omit<Drop, 'goesAt'> & { stack: Laid; laidAt: number; from: number; by?: string }
/** (One kept before things were gone after so long does not say when it was laid.) */
type LyingKept = Pick<Lying, 'x' | 'y' | 'z' | 'stack' | 'of'> & Partial<Pick<Lying, 'laidAt'>>
type Sheep = { id: string; x: number; y: number; z: number; facing: number; goal: { x: number; z: number } | null; restS: number; heldBy: string | null; backAt: number; isMoved: boolean }
type Bomb = { id: string; x: number; y: number; z: number; vy: number; at: number; r: number; by: string | null; what: Cause['what'] }
type Shell = { x: number; y: number; z: number; vx: number; vy: number; vz: number; at: number; from: string; by: string }
type Body = { x: number; y: number; z: number; pieces: Piece[]; goal: Point | null; isRandom: boolean; mode: 'rest' | 'walk' | 'fly'; holding: string | null; energy: number; firedAt: number; saidAt: number; isMoved: boolean }
export type Tablet = { id: string; x: number; y: number; z: number; code: string; ownerId: string; owner: string; isOn: boolean; error: string | null; log: string[]; gravity: number; speed: number; body: Body | null }
type Live = Tablet & { run: string | null; errors: number; heard: { name: string; by?: Seen }[]; isNew: boolean }

/** Where scripts run (sandbox.ts). */
export type Runner = { start(id: string, code: string, view: View): Turn; step(id: string, view: View): Turn; end(id: string): void }

/** What is kept of a world, by key; a square's cells packed, and only of one that is not as the land began. */
export type Kept = Record<string, unknown>
/** Where what is kept of a world is on the land: what lies about, and, where it `isCarried` over to another make of the land, its squares. */
export const placesOf = (kept: Kept, isCarried: boolean) =>
  Object.entries(kept).flatMap(([key, value]) => {
    const [what, id] = key.split(':')
    if (what === 'drop' || what === 'tablet') return [value as { x: number; z: number }]
    if (!isCarried || (what !== 'chunk' && what !== 'scar') || +id >= SQUARES) return []
    const [x, z] = cornerOf(+id)
    return [{ x, z }]
  })

/** The squares of the land that `placesOf` are in. */
export const squaresKept = (kept: Kept) => placesOf(kept, true).flatMap(({ x, z }) => (isLand(x, z) ? [chunkOf(x, z)] : []))

/** How far off one is put who cannot stand where they were (cells). */
const NEAR_MOST = 12
const OUTDOORS_MOST = 90
/** No one is put nearer to the wall round the land than this (m). */
const WALL_FREE = 6
const newLife = (): Life => ({ s: 0, dug: 0, put: 0, felled: 0, slain: 0, coins: 0 })
const round = (v: number) => Math.round(v * 100) / 100
/** Never kept: who goes and comes back to the world has it no more. */
/** Nothing harms them: they go through a door. */
const isGuarded = (p: Here) => !!p.passing?.isGuarded
const withoutProof = ({ proof: _, ...effects }: Effects): Effects => effects
const isSlot = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < PACK_SLOTS
const dropInfo = ({ id, kind, n, stack, x, y, z, of, laidAt }: Lying): Drop => ({ id, kind, n, q: 'q' in stack ? stack.q : undefined, x, y, z, of, goesAt: laidAt + liesMs() })
const isFiniteAll = (...v: unknown[]) => v.every((x) => typeof x === 'number' && Number.isFinite(x))

export class World {
  time = 60
  weather: Weather = FAIR
  /** The guns' numbers, as edited. */
  private guns: GunEdits = {}
  private numbers: NumberEdits = {}
  /** What all costs, as told to the pages. */
  private economy: Economy = {}
  private shopNames: ShopNames = {}
  private carNames: CarNameEdits = {}
  /** What has been added to the alliance's goals and the database may not have yet (alliance.ts), as it is kept; the server writes it there. */
  readonly given = new Map<string, Contribution>()
  /** How far the goals have come, by the database; null: not known yet. */
  private goalPoints: GoalPoints | null = null
  private model = ''
  /** The stages done by now, and those done since the server last wrote them down. */
  private stages: Record<GoalId, number> | null = null
  readonly completed: { goal: GoalId; stage: number }[] = []
  grid: Grid
  players = new Map<string, Here>()
  /** Who is eating or putting something to use. */
  private uses = new Map<string, Use>()
  /** Who sleeps or sits, and for how long by now (s); `isFull`: rested as they lay down, they sleep till they get up. */
  private resting = new Map<string, RestsOn & { s: number; isFull: boolean }>()
  sheep: Sheep[] = []
  tablets = new Map<string, Live>()
  readonly land: Land
  /** The places on its roads that one gets to. */
  private openRoads: Land['roads']
  readonly horde: Horde
  /** Those that hold the wall round the land. */
  private readonly army: CordonArmy
  readonly indoors: Indoors
  readonly traffic: Traffic
  readonly folk: Folk
  readonly staff: Staff
  readonly guards: Guards
  /** The doors that swing in the rooms someone is in, and the papers of their ranges, by where each room lies. */
  private swings = new Map<number, SwingDoors>()
  private papers = new Papers()
  readonly teams: Teams
  readonly zones: ZoneRises
  /** Whose team has changed since the last time: their mates are told anew how they are. */
  private mateNew = new Set<string>()
  /** Each player's level and city as last told, and when they are looked at next. */
  private profiles = new Map<string, Profile>()
  private profileAt = 0
  readonly chat: Chat<Here>
  drops = new Map<number, Lying>()
  private bombs: Bomb[] = []
  private shells: Shell[] = []
  private hits = new Map<string, { n: number; at: number }>()
  private news: News[] = []
  /** What is to be written down of the players (notes.ts), and not kept yet. */
  private notes: Note[] = []
  /** Whom an admin has silenced, until when (ms; null: for good). */
  readonly mutes = new Map<string, number | null>()
  /** Cells changed and not told yet. */
  private changed = new Map<number, number>()
  /** The squares that are not as the land began, packed; one that has changed since is in `dirty` too. */
  private packed = new Map<number, Uint8Array>()
  /** What explosions have left on the squares' ground (scar.ts), and of which it is not told yet. */
  private scars = new Map<number, Scar>()
  private scarred = new Set<number>()
  /** Whether something has changed the land for good, or someone has fallen, and it is not kept yet: it is to be kept at once. */
  isMarked = false
  /** Who asked to see which squares. */
  private looks: { to: string; chunks: number[] }[] = []
  private toEach: { to: string; msg: FromWorld }[] = []
  private dirty = new Set<string>()
  /** What was kept and is of no use any more. */
  private gone = new Set<string>()
  private scriptAt = 0
  private wasNight = false
  /** Where players have fallen, and the room it was in, until they are up again: they see what goes on there meanwhile, so it goes on. */
  private lying = new Map<string, Point & { slot: number | null }>()
  /** Since when cars have shut someone in. */
  private shutSince = new Map<string, number>()
  private shutAskedAt = 0
  private boltAt = 0
  private ids = 1

  /** As an admin has set it (`luck` of what is kept); null: it goes by the rules (`luckPolicy`). */
  luckSet: LuckSet
  private luckRules: LuckPolicy
  /** What the rules came to when they were last reckoned (luck.ts, `LUCK_EVERY_MS`), and what their formulas did (`luckLast` of what is kept). */
  private luckMade: (LuckMade & { turn: number }) | null = null
  private luckLast: LuckLast
  /** How many robots players have killed today, by the clocks there. */
  private killed: { day: string; n: number }
  get luck() {
    return this.luckSet ?? this.luckByRules().luck
  }
  get luckPolicy() {
    return this.luckRules
  }
  set luckPolicy(policy: LuckPolicy) {
    this.luckRules = policy
    this.luckMade = null
  }
  luckByRules(): LuckMade {
    const turn = Math.floor(this.now() / LUCK_EVERY_MS)
    if (this.luckMade?.turn === turn) return this.luckMade
    const made = luckBy(this.luckRules, this.luckFacts(), this.luckLast)
    if (JSON.stringify(made.last) !== JSON.stringify(this.luckLast)) this.dirty.add('luckLast')
    this.luckLast = made.last
    this.luckMade = { ...made, turn }
    return made
  }
  luckFacts(): LuckFacts {
    return { at: this.now(), weather: this.weather, online: this.players.size, killsToday: this.killed.day === this.today() ? this.killed.n : 0 }
  }
  private today() {
    return stampOf(clockAt(this.now())).slice(0, 10)
  }

  constructor(
    private runner: Runner,
    made: Land,
    kept?: Kept,
    private rnd: () => number = Math.random,
    /** The time on the earth (ms): what day and night go by. (`time` is the world's own, which stands still with no one there.) */
    private now: () => number = Date.now,
    /** The squares of the land `kept` is of, where that is an earlier make of this one. */
    was?: (c: number) => Uint16Array,
    readonly rules: Rules = RULES,
  ) {
    this.luckSet = isLuckSet(kept?.luck) ? kept.luck : null
    this.luckRules = policyFrom(kept?.luckPolicy) ?? FIRST_POLICY
    this.luckLast = (kept?.luckLast as LuckLast | undefined) ?? {}
    this.killed = (kept?.killed as { day: string; n: number } | undefined) ?? { day: '', n: 0 }
    const land = (this.land = rules.isBuildable ? made : survivorsLand(made))
    this.openRoads = land.roads.filter(([x, z]) => !land.isOpen || [-WALL_FREE, WALL_FREE].every((d) => land.isOpen!(x + d, z + d) && land.isOpen!(x + d, z - d)))
    for (const [key, value] of Object.entries(kept ?? {})) if (/^(room|drop):/.test(key)) renewKept(value)
    this.horde = new Horde({
      grid: () => this.grid,
      roads: rules.isBuildable ? land.roads : this.openRoads.filter(([x, z]) => !isInBase(x, z, 2)),
      rnd,
      levelIn: this.levelIn,
      prey: () => this.everyone().filter((p) => !this.indoors.planFor(p)?.isSafe).map(this.preyOf),
      lying: () => [...this.lying.values()],
      eyes: () => [...this.players.values()].flatMap((p) => { const at = this.eyeOf(p); return at ? { ...at, livedS: p.life.s } : [] }),
      // (Not where it is safe, nor just up again; nor one's own team.)
      foes: (by) => this.foesIn(by) ?? this.everyone().filter((p) => p.id !== by && !this.isKept(p) && !this.teams.isMate(by, p.id) && !this.isInCar(p) && !isProof(p.effects) && !isGuarded(p) && !this.indoors.planFor(p)?.isSafe),
      weaponOf: (id) => this.weaponOf(this.someone(id)),
      strike: (id, by, damage, push, is) => this.struck(this.someone(id)!, this.someone(by)!, damage, push, is),
      car: (from, x, z, rise, range) => this.traffic.inWay(from, x, z, rise, range),
      // (What they wear takes off some of it.)
      hurt: (id, damage, cause, from) => { const p = this.someone(id)!; if (this.isSheltered(p)) return false; const k = this.throughCar(p, damage, from); if (k) this.blow(p, damage * k, cause); return k > 0 },
      give: (id, effect, s) => { const p = this.someone(id)!; if (!WOUNDS.has(effect) || rnd() >= coverOf(p.worn)) this.give(p, effect, s) },
      tell: (news) => this.news.push(news),
      slain: (z, by, moreXp) => this.slain(z, by, moreXp),
      burst: (x, y, z, r) => this.scar(x, y, z, burstPitOf(r)),
    })
    this.traffic = new Traffic({
      grid: () => this.grid,
      hasTaxis: () => this.rules.hasRobots === true,
      hasBikes: () => this.rules.hasRobots === true,
      rnd,
      lying: () => [...this.lying.values()],
      // (Cars are on the roads by the time one whose page is loading is here.)
      people: () => [...this.everyone(), ...[...this.players.values()].filter((p) => this.isAway(p) && !p.isDown)].map((p) => ({ id: p.id, x: p.x, y: p.y, z: p.z, isFolk: p.isFolk, isSpared: this.isAway(p) || !!p.passing || this.time < p.sparedUntil || this.isKept(p), isLying: this.time < p.flooredUntil, isUnder: p.under !== null, isDriving: p.drives !== null })),
      robots: () => this.horde.all.values(),
      knock: (z, damage, push, downS, by) => (this.runsInto(by), this.horde.knock(z, damage, push, downS, by)),
      shove: (z, dx, dz) => this.horde.shove(z, dx, dz),
      ram: (id, damage, push, downS, by) => (this.runsInto(by), this.ram(this.someone(id)!, this.isOwnMate(id, by) ? 0 : damage, push, downS, { what: 'car', by: this.nameOf(by) })),
      hurt: (id, damage, by, what) => { const p = this.someone(id); if (p && !this.isOwnMate(id, by)) this.hurt(p, damage, { what, by: this.nameOf(by), ...(what === 'player' && { gear: this.weaponOf(this.someone(by!)) }) }) },
      alight: (id) => this.alight(this.players.get(id)!),
      pin: (who, car, s) => ('kind' in who ? (this.horde.all.has(who.id) && this.horde.pin(who, car, s), true) : this.pin(who.id, car, s)),
      drag: (who, to, facing, damage, by) => ('kind' in who ? this.horde.drag(who, to, facing, damage, by) : this.drag(who.id, to, this.isOwnMate(who.id, by) ? 0 : damage, by)),
      blow: (x, y, z, by) => this.blast(x, y, z, CAR_STANDS.blastR, by, { what: 'carBlast', by: this.nameOf(by) }, { force: CAR_STANDS.blastForce }),
      // (Parts, as a robot that carries nothing else.)
      leaves: (taxi, { x, y, z }, by) => { const p = this.players.get(by); this.learn(p, TAXI_HUNT.xp); if (p) this.met(p, [`robot:${taxi}`]); const zone = zoneAt(x, z); for (const stack of dropsOf('charger', this.now(), rnd, zone ? this.levelIn(zone) : 1)) this.lay(stack, x, y, z) },
      out: (c, mood, by) => this.getOut(c, mood, by),
      tell: (news) => this.news.push(news),
    })
    this.folk = new Folk({
      grid: () => this.grid,
      rnd,
      players: () => this.standing().filter((p) => !p.inside),
      lying: () => [...this.lying.values()],
      robots: () => this.horde.all.values(),
      cars: () => this.traffic.all.values(),
      isFloored: this.isFloored,
      shoot: (p, facing) => this.shoot(p, facing),
      swing: (p, facing) => this.swing(p, facing),
      reload: (p) => this.reload(p),
      gone: (p) => this.news.push({ t: 'went', id: p.id }),
    })
    this.staff = new Staff({
      grid: () => this.grid,
      sight: this.sightOf,
      rnd,
      now: this.now,
      players: () => this.standing().filter((p) => p.inside),
      isSeenByFallen: (slot) => [...this.lying.values()].some((p) => p.slot === slot),
      planOf,
      make: (id, at, inside, own) => this.newFolk(id, at, { ...own, coins: 0, inside: { ...inside, out: at } }),
      shoot: (p, facing) => this.shoot(p, facing),
      reload: (p) => this.reload(p),
      tell: (news) => this.news.push(news),
    })
    this.army = new CordonArmy({
      grid: () => this.grid,
      land,
      rnd,
      whereabouts: () => this.whereabouts(),
      robots: () => this.horde.all,
      add: (...all) => this.horde.add(...all),
      drop: (z) => this.horde.drop(z),
    })
    this.guards = new Guards({
      grid: () => this.grid,
      rnd,
      now: this.now,
      whereabouts: () => this.whereabouts(),
      players: () => this.standing().filter((p) => !p.inside),
      robots: () => this.horde.all,
      make: (id, at, own) => this.newFolk(id, at, { ...own, coins: 0 }),
      shoot: (p, facing, rise) => this.shoot(p, facing, undefined, rise),
      tell: (news) => this.news.push(news),
    })
    this.indoors = new Indoors(land, {
      grid: () => this.grid,
      horde: () => this.horde,
      levelIn: this.levelIn,
      players: this.players,
      drops: this.drops,
      time: () => this.time,
      now: this.now,
      rnd,
      luck: () => this.luck,
      tell: (news) => this.news.push(news),
      place: (p, at, inside) => this.placeAt(p, at, inside),
      no: (p, key, ...values) => this.no(p, key, ...values),
      say: (p, msg) => this.say(p.id, msg),
      packNew: (p) => this.packNew(p),
      ownNew: (p) => this.ownNew(p),
      earn: (p, coins, by) => this.earn(p, coins, by),
      spent: (p, coins, by) => this.note(p, { is: 'coins', coins: -coins, by }),
      contribute: (p, goal, points) => this.contribute(p, goal, points),
      dailyMost: () => this.dailyMost,
      mark: (p, at) => this.mark(p, at),
      tellStamina: (p) => this.tellStamina(p),
      strain: (p, n) => {
        if (!p.isTireless) strain(p.stamina, n * effort(p).value), this.tellStamina(p)
      },
      rest: (p, fixture, how) => this.settleIn(p, fixture, how),
      operate: (p, what) => this.operate(p, what),
      keep: (place) => this.dirty.add(`room:${place}`),
      refuses: (p) => this.staff.refuses(p),
      papersIn: this.papers.infoOf,
      paper: (p, to) => {
        const { slot } = p.inside!
        const lane = laneAt(slot, p)
        this.news.push({ t: 'papers', slot, papers: [this.papers.set(slot, lane, { ...this.papers.of(slot, lane), ...to })] })
      },
      left: (slot) => (this.swings.delete(slot), this.papers.forget(slot)),
    })
    this.zones = new ZoneRises((kept?.zones ?? {}) as ZonesKept, { now, keep: () => this.dirty.add('zones'), tell: (rises) => this.news.push({ t: 'rises', rises }) })
    this.teams = new Teams(Object.entries(kept ?? {}).flatMap(([key, value]) => (key.startsWith('team:') ? [value as Team] : [])), {
      players: this.players,
      time: () => this.time,
      now: this.now,
      newId: () => String(this.ids++),
      say: (to, msg) => this.say(to, msg),
      keep: (id) => {
        this.dirty.add(`team:${id}`)
        // (Those in it now are told how the others are.)
        for (const { id: member } of this.teams.all.get(id)?.members ?? []) this.mateNew.add(member)
      },
    })
    this.chat = new Chat<Here>({ players: this.players, isMate: this.teams.isMate, isMuted: this.isMuted, time: () => this.time, say: (to, msg) => this.say(to, msg), nearR: () => nearR(this.stages?.comms ?? 0) })
    for (const [key, value] of Object.entries(kept ?? {})) if (key.startsWith('given:')) this.given.set(key.slice(6), value as Contribution)
    for (const [key, value] of Object.entries(kept ?? {})) if (key.startsWith('room:')) this.indoors.states.set(key.slice(5), value as Record<string, unknown>)
    this.grid = new Grid((c) => {
      if (c >= SQUARES) return this.indoors.chunk(c)
      if (land.parts?.isReady(c) === false) return null
      const packed = this.packed.get(c)
      return packed ? unpackChunk(packed) : withPits(land, c)
    }, solidsOf(land), land.waterY)
    const meta = kept?.meta as { time: number; ids: number; land?: string; isLeft?: boolean } | undefined
    if (meta) (this.time = meta.time), (this.ids = meta.ids)
    // (Of what was made of the land while players could, nothing is left once they no longer can: only what has happened to it since.)
    const own = rules.isBuildable || meta?.isLeft ? kept : undefined
    const isSame = own && meta?.land === land.id
    // (Of an earlier make of this land: what was made of it is carried over.)
    const carried = own && meta && !isSame && was ? carry(own, was, (c) => withPits(land, c), land.id, NOBODY.id) : null
    for (const [key, value] of Object.entries(own ?? {})) if (key.startsWith('scar:')) this.scars.set(+key.slice(5), unpackScar(value as Uint8Array))
    if (isSame) {
      for (const [key, value] of Object.entries(own)) if (key.startsWith('chunk:')) this.packed.set(+key.slice(6), value as Uint8Array)
      this.sheep = ((own.sheep ?? []) as [number, number, number][]).map((s, i) => this.newSheep(i, ...s))
      for (const [key, value] of Object.entries(own)) if (key.startsWith('tablet:')) this.revive(value as Tablet)
    } else {
      // (Of another land, what was kept is of no use here: it goes.)
      for (const key of Object.keys(kept ?? {})) if ((/^(chunk|tablet):/.test(key) && !carried?.[key]) || (key.startsWith('scar:') && !own)) this.gone.add(key)
      for (const [key, value] of Object.entries(carried ?? {})) {
        if (key.startsWith('chunk:')) this.packed.set(+key.slice(6), value as Uint8Array), this.dirty.add(key)
        else if (key.startsWith('tablet:')) this.revive(value as Tablet), this.dirty.add(key)
      }
      this.sheep = land.sheep.map((s, i) => this.newSheep(i, s.x, this.grid.floorUnder(s.x, s.z, HEIGHT), s.z))
      for (const t of land.tablets) {
        const tablet = this.addTablet(t.x, t.y, t.z, NOBODY)
        tablet.code = EXAMPLES[t.example].code
        const error = this.build(tablet, null)
        if (error) tablet.error = error
      }
      this.rescar()
      this.dirty.add('sheep')
      this.dirty.add('meta')
    }
    for (const [key, value] of Object.entries(kept ?? {})) {
      if (!key.startsWith('drop:')) continue
      // (Nothing is left of some: oldKept.ts.)
      if ((value as LyingKept).stack) this.relay(+key.slice(5), value as LyingKept, meta?.land === land.id)
      else this.gone.add(key)
    }
    // (The oldest first, as they were laid.)
    this.drops = new Map([...this.drops].sort(([a], [b]) => a - b))
    this.wasNight = isNight(this.now())
    this.news = []
    this.changed.clear()
  }

  private newSheep(i: number, x: number, y: number, z: number): Sheep {
    return { id: `s${i}`, x, y, z, facing: this.rnd() * 6, goal: null, restS: this.rnd() * 4, heldBy: null, backAt: 0, isMoved: false }
  }

  // ── Kept ──

  /** A square packed, as it is now; null: as the land began. */
  private packedOf(c: number) {
    if (this.dirty.has(`chunk:${c}`) && this.grid.has(c)) this.packed.set(c, packChunk(this.grid.chunk(c)!))
    return this.packed.get(c) ?? null
  }
  /** The squares no one is at, let go. (Those that have changed are kept packed.) */
  private rest() {
    if (this.grid.held > HELD_MAX) this.grid.free((c) => !this.dirty.has(`chunk:${c}`))
  }

  /** What has changed since the last time it was asked for, to be kept (null: gone). */
  save(): Kept {
    const kept: Kept = Object.fromEntries([...this.gone].map((key) => [key, null]))
    this.gone.clear()
    for (const key of this.dirty) {
      const [what, id] = key.split(':')
      if (what === 'chunk') kept[key] = this.packedOf(+id)
      else if (what === 'scar') kept[key] = packScar(this.scars.get(+id)!)
      else if (what === 'tablet') {
        const t = this.tablets.get(id)
        if (!t) kept[key] = null
        else {
          const { run: _run, errors: _errors, heard: _heard, isNew: _isNew, ...tablet } = t
          kept[key] = tablet
        }
      } else if (what === 'player') {
        const p = this.players.get(id)
        if (p) kept[key] = structuredClone(this.playerKept(p))
      } else if (what === 'room') {
        kept[key] = structuredClone(this.indoors.states.get(id))
      } else if (what === 'team') {
        kept[key] = structuredClone(this.teams.all.get(id)) ?? null
      } else if (what === 'drop') {
        const d = this.drops.get(+id)
        kept[key] = d ? ({ x: d.x, y: d.y, z: d.z, stack: { ...d.stack }, laidAt: d.laidAt, of: d.of } satisfies LyingKept) : null
      } else if (what === 'given') kept[key] = this.given.get(id) ?? null
      else if (what === 'killed') kept.killed = this.killed
      else if (what === 'luckLast') kept.luckLast = this.luckLast
      else if (what === 'zones') kept.zones = structuredClone(this.zones.save())
      else if (what === 'sheep') kept.sheep = this.sheep.map((s) => [round(s.x), round(s.y), round(s.z)])
    }
    this.dirty.clear()
    this.isMarked = false
    this.rest()
    kept.meta = { time: this.time, ids: this.ids, land: this.land.id, isLeft: !this.rules.isBuildable }
    return kept
  }
  playerKept(p: Here): Player {
    const inRoom = this.indoors.keptOf(p)
    const { x, y, z } = inRoom ? p.inside!.out : p
    return { id: p.id, name: p.name, gender: p.gender, look: p.look, surgery: p.surgery, x, y, z, facing: p.facing, flat: p.flat, freedAt: p.freedAt, endedAt: p.endedAt, store: p.store, bench: p.bench, codex: p.codex, xp: p.xp, points: p.points, inRoom, isMoving: false, health: p.health, bag: p.bag, bombs: p.bombs, life: p.life, pack: p.pack, hand: p.hand, coins: p.coins, effects: withoutProof(p.effects), spans: p.spans, powers: p.powers, stamina: p.stamina, worn: p.worn, wornLeft: p.wornLeft, fellAt: p.fellAt, mark: p.mark, errand: p.errand, errandsTaken: p.errandsTaken, gave: p.gave, work: p.work, job: p.job, land: this.land.id, ...(p.isNew && p.isComing && { isNew: true }) }
  }

  private revive(tablet: Tablet) {
    const t: Live = { ...tablet, run: null, errors: 0, heard: [], isNew: false }
    this.tablets.set(t.id, t)
    if (t.body) t.body.holding = null
    if (!t.isOn) return
    // Its code from the start again; what it had built stands already.
    const run = `${t.id}#${this.ids++}`
    const turn = this.runner.start(run, t.code, this.viewOf(t))
    if (turn.error) return this.fail(t, turn)
    t.run = run
    for (const ask of turn.asks) if (ask.do !== 'build') this.ask(t, ask)
  }

  // ── Players ──

  /** A player comes (back): `kept` is what was kept of them; `isComing`: they are in the world only once their page has it (`here`). */
  join(id: string, name: string, kept?: (Omit<Player, 'pack' | 'hand' | 'coins' | 'effects' | 'stamina' | 'worn'> & Partial<Player>) | null, isComing = false) {
    const was = this.players.get(id)
    if (was) {
      was.isNew &&= was.isComing
      // (Who has just come to in a bed is in it still, on the page just opened too.)
      const on = this.resting.get(id)
      if (on?.how === 'lie') this.settleIn(was, on.fixture, 'lie')
      else this.arise(was)
      // (As the dev panel of a page just opened has them: one come back asks for its own again.)
      if (was.isDown) this.rise(was)
      Object.assign(was, { isSafe: false, isTireless: false, hasEndlessRounds: false, hasEndlessLoad: false, pace: 1, isComing, rideUntil: 0, passing: null, isMoving: false, isRunning: false }, isComing && { sparedUntil: this.time + LOADING_MOST_S })
      this.alight(was, 'stands')
      this.teams.came(was)
      return was
    }
    renewKept(kept)
    const own = kept ?? { facing: 0, health: HEALTH_MAX, bag: { ...KIT }, bombs: BOMBS_MAX, life: undefined }
    // (Kept from before they were ever in the world, as they chose who they are, they are new still.)
    const isNew = !kept || !!kept.isNew
    const at = { ...own, ...(kept ? { x: kept.x, y: kept.y, z: kept.z } : this.birthplace()) }
    const p: Here = { aimsAt: null, eye: null, drives: null, isFolk: false, inside: null, flat: kept?.flat ?? null, freedAt: kept?.freedAt, endedAt: kept?.endedAt, foughtAt: -FIGHT_S, stays: { x: at.x, z: at.z, from: this.time }, store: kept?.store ?? newStore(), bench: kept?.bench, codex: kept?.codex ?? [], xp: kept?.xp ?? 0, points: kept?.points ?? {}, id, name, gender: kept?.gender, look: kept?.look, surgery: kept?.surgery, x: at.x, y: at.y, z: at.z, facing: at.facing, isMoving: false, health: at.health, bag: at.bag, bombs: at.bombs, fallFrom: 0, droppedBy: null, bombAt: 0, dugAt: 0, budget: 3, heldBy: null, freeAt: 0, isMoved: true, isOwnNew: false, isDown: false, isNew, isComing, home: null, arrivedAt: -ARRIVE_EVERY_S, isSafe: false, isTireless: false, hasEndlessRounds: false, pace: 1, isRunning: false, heardAt: 0, swungAt: -99, rideUntil: 0, passing: null, guards: { n: GUARDS_MOST, at: 0 }, reload: null, usedAt: -99, sparedUntil: isComing ? this.time + LOADING_MOST_S : isNew ? this.time + ARRIVAL.proofS : 0, flooredUntil: 0, under: null, toldStamina: -1, life: { ...newLife(), ...at.life }, pack: kept?.pack ?? newPack(this.now()), hand: kept?.hand ?? 0, coins: kept?.coins ?? 0, effects: kept?.effects ?? {}, spans: kept?.spans ?? {}, powers: kept?.powers ?? {}, stamina: resumed(kept?.stamina), worn: kept?.worn ?? {}, wornLeft: kept?.wornLeft, fellAt: kept?.land === this.land.id ? kept.fellAt : null, mark: kept?.land === this.land.id ? kept.mark : null, errand: kept?.errand && renewErrand(kept.errand), errandsTaken: kept?.errandsTaken, gave: kept?.gave, work: kept?.work, job: kept?.job }
    // (Built on since, or the land made again: as near to where they were as they can stand.)
    if (!this.grid.isOpen(p.x, p.z)) {
      const { x, z } = this.withinWall(p)
      Object.assign(p, { x, z, y: this.grid.floorUnder(x, z, HEIGHT) })
    }
    if (kept && kept.land !== this.land.id) Object.assign(p, this.outdoors(p))
    if (kept?.land !== this.land.id || this.isIn(p.x, p.y, p.z)) Object.assign(p, this.nearTo(p))
    p.fallFrom = p.y
    // (What they have from before there was a codex, too.)
    meet(p.codex, metBy(p))
    if (!this.isLeftAt(p)) p.fellAt = null
    this.players.set(id, p)
    this.profiles.set(id, this.profileOf(p))
    if (!isNew) this.indoors.back(p, kept?.inRoom)
    // (It went on while they were away.)
    if (p.surgery) this.now() >= p.surgery.until ? this.comeTo(p) : this.layOut(p)
    this.dirty.add(`player:${id}`)
    if (!isComing) this.news.push({ t: 'came', player: this.infoOf(p) })
    this.teams.came(p)
    return p
  }
  /** Where one stands who gets out of a car. */
  private besideOf(c: Car): Point {
    const ways = this.waysBy(c)
    const beside = [1, -1].map((side) => inCar(c, isBike(c.look) ? 0 : SEAT.along, side * (sizeOf(c.look).w / 2 + PLAYER_R + 0.15))).map((at) => ({ ...at, y: this.grid.floorUnder(at.x, at.z, c.y + 1) }))
    return beside.find((q) => ways.isFree(q) && hasWayOut(q, ways)) ?? openNear({ x: c.x, y: c.y, z: c.z }, ways) ?? this.nearTo({ ...beside[0] })
  }
  /** How one walks among the cars around a place. */
  private waysBy(p: Point): Ways {
    const cars = [...this.traffic.all.values()].filter((c) => Math.hypot(c.x - p.x, c.z - p.z) < WAYS_R)
    const isShut = (x: number, y: number, z: number) => this.grid.isBlocked(x - ROOM_R, y, z - ROOM_R, x + ROOM_R, y + PLAYER_H, z + ROOM_R)
    const isInCar = (q: Point) => cars.some((c) => outOfCar(q, ROOM_R, PLAYER_H, c))
    return {
      stand: (x, z, y) => {
        const floor = this.grid.floorUnder(x, z, y + CLIMB)
        // (Before a kerb or a low wall it is the way up it that has to be free.)
        return y - floor > DROP_MOST || CLIMBS.every((up) => isShut(x, floor + up, z)) ? null : { x, y: floor, z }
      },
      isInCar,
      isFree: (q) => !isShut(q.x, q.y, q.z) && !isInCar(q),
    }
  }
  /** Whoever has stood shut in by cars for a while is put at the nearest place they can walk away from. */
  private freeShutIn() {
    if (this.time < this.shutAskedAt) return
    this.shutAskedAt = this.time + SHUT_EVERY_S
    for (const p of this.everyone()) {
      if (this.guards.all.has(p.id)) continue
      const isAmongCars = p.drives === null && p.under === null && !p.inside && [...this.traffic.all.values()].some((c) => Math.hypot(c.x - p.x, c.z - p.z) < SHUT_R)
      const ways = isAmongCars && this.waysBy(p)
      if (!ways || !isShutIn(p, ways)) {
        this.shutSince.delete(p.id)
        continue
      }
      const since = this.shutSince.get(p.id) ?? this.time
      this.shutSince.set(p.id, since)
      const at = this.time - since >= SHUT_S && openNear(p, ways)
      if (at) this.shutSince.delete(p.id), this.putAt(p, at)
    }
    for (const id of this.shutSince.keys()) if (!this.someone(id)) this.shutSince.delete(id)
  }
  /** Stood somewhere else near by, on the land. */
  private putAt(p: Here, at: Point) {
    Object.assign(p, at, { fallFrom: at.y, isMoved: true, budget: BUDGET_MAX })
    if (p.isFolk) return
    this.dirty.add(`player:${p.id}`)
    this.say(p.id, { t: 'back', ...at })
  }
  /** One of the world's own people (the page names them by their id: say.ts `folkName`): with what they have on them, there. */
  private newFolk(id: string, at: Point & { facing: number }, own: Pick<Here, 'health' | 'pack' | 'coins'> & { inside?: InRoom; worn?: Worn }): Here {
    const p: Here = { aimsAt: null, eye: null, drives: null, isFolk: true, inside: null, flat: null, foughtAt: -FIGHT_S, stays: { x: at.x, z: at.z, from: this.time }, store: newStore(), codex: [], xp: 0, points: {}, id, name: '', isMoving: false, bag: {}, bombs: 0, fallFrom: at.y, droppedBy: null, bombAt: 0, dugAt: 0, budget: 0, heldBy: null, freeAt: 0, isMoved: true, isOwnNew: false, isDown: false, isNew: false, isComing: false, home: null, arrivedAt: 0, isSafe: false, isTireless: true, hasEndlessRounds: false, pace: 1, isRunning: false, heardAt: 0, swungAt: -99, rideUntil: 0, passing: null, guards: { n: GUARDS_MOST, at: 0 }, reload: null, usedAt: -99, sparedUntil: 0, flooredUntil: 0, under: null, toldStamina: 0, life: newLife(), hand: 0, effects: {}, spans: {}, powers: {}, stamina: rested(), worn: {}, fellAt: null, ...at, ...own }
    this.news.push({ t: 'came', player: this.infoOf(p) })
    return p
  }
  /** Whoever drove a car gets out of it, on their own side where there is room. */
  private getOut(c: Car, mood: One['mood'], by: string | null) {
    this.folk.add(this.newFolk(`driver ${c.id}`, { ...this.besideOf(c), facing: c.facing + Math.PI / 2 }, { pack: packOf(c.temper, this.now(), this.rnd), coins: 0, health: Math.max(20, c.driverHealth) }), mood, by)
  }
  /** Their page has loaded, or has had its time to: they are in the world from now on, as anyone; let be a while, in the light of who gets up, only the first time. One who has yet to choose who they are is not. */
  private here(p: Here) {
    if (!p.isComing || !p.gender || !p.look) return
    p.isComing = false
    p.sparedUntil = 0
    this.news.push({ t: 'came', player: this.infoOf(p) })
    if (p.isNew) this.shines(p, true)
  }
  /** What to keep of a player who goes. */
  leave(id: string): Player | null {
    const p = this.players.get(id)
    if (!p) return null
    // (Who is away does not sleep: they have what came back until now.)
    this.resting.delete(id)
    this.letGo(id)
    this.alight(p, 'stands')
    this.marking.delete(id)
    this.freeing.delete(id)
    this.players.delete(id)
    this.profiles.delete(id)
    this.uses.delete(id)
    this.dirty.delete(`player:${id}`)
    this.news.push({ t: 'went', id })
    this.teams.went(id)
    this.chat.gone()
    this.lying.delete(id)
    const keep = this.playerKept(p)
    if (p.inside) this.indoors.gone(p, p.inside)
    return keep
  }
  /** The nearest place to `at` where one can stand, on the same floor if there is one; with none about, on top of all that is there. */
  private nearTo({ x, y, z }: Point): Point {
    for (let r = 0; r <= NEAR_MOST; r++)
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
          const [nx, nz] = r ? [Math.floor(x) + dx + 0.5, Math.floor(z) + dz + 0.5] : [x, z]
          for (const up of [0.5, 1, 2, 3]) {
            const floor = this.grid.floorUnder(nx, nz, y + up)
            if (!this.isIn(nx, floor, nz)) return { x: nx, y: floor, z: nz }
          }
        }
    return { x, z, y: this.grid.floorUnder(x, z, HEIGHT) }
  }
  /** For what was somewhere before the land was made again: there, or, where that is in a building now shut (shut.ts), the nearest place on the ground outside. */
  private outdoors({ x, y, z }: Point): Point {
    const isRoofed = (x: number, y: number, z: number) => this.grid.floorUnder(x, z, HEIGHT) > y + PLAYER_H
    if (this.rules.isBuildable || !isRoofed(x, y, z)) return { x, y, z }
    for (let r = 1; r <= OUTDOORS_MOST; r++)
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz += Math.abs(dx) === r ? 1 : 2 * r) {
          const [nx, nz] = [Math.floor(x) + dx + 0.5, Math.floor(z) + dz + 0.5]
          if (![-1, 1].every((d) => isLand(nx + d, nz) && isLand(nx, nz + d))) continue
          const ground = groundOf(this.land.fineOf(chunkOf(nx, nz)))
          const floor = this.grid.floorUnder(nx, nz, HEIGHT)
          if (ground && Math.abs(floor - ground) < 1.5 && !this.isIn(nx, floor, nz)) return { x: nx, y: floor, z: nz }
        }
    return { x, y, z }
  }
  /** A place, or, of one beyond the wall round the land, the nearest on a road within it. */
  private withinWall(at: { x: number; z: number }) {
    if (this.grid.isOpen(at.x, at.z)) return at
    const farOf = ([x, z]: readonly [number, number]) => Math.hypot(x - at.x, z - at.z)
    const [x, z] = this.openRoads.reduce((a, b) => (farOf(b) < farOf(a) ? b : a))
    return { x: x + 0.5, z: z + 0.5 }
  }
  /** Where a player comes in. */
  private homeOf({ home }: Pick<Here, 'home'>) {
    if (home === null) return this.birthplace()
    const { x, z } = this.withinWall({ x: this.land.roads[home][0] + 0.5, z: this.land.roads[home][1] + 0.5 })
    // (Far off by now, and no longer here.)
    if (!this.grid.isKnown(x, z)) return this.birthplace()
    return { x, z, y: this.grid.floorUnder(x, z, HEIGHT) }
  }
  private arrive(p: Here, road: number) {
    if (!Number.isInteger(road) || !this.land.roads[road] || p.heldBy || p.inside) return
    if (this.time - p.arrivedAt < ARRIVE_EVERY_S) return this.no(p, 'weat.no.tooOften')
    p.home = road
    p.arrivedAt = this.time
    this.loseCarried(p)
    this.placeAt(p, this.homeOf(p))
  }
  /** Put somewhere at once: on the land, or in a room (`inside`). */
  private placeAt(p: Here, at: Point & { facing?: number }, inside: InRoom | null = null) {
    const was = p.inside
    this.setDown(p)
    this.arise(p)
    this.alight(p, 'gone')
    if (p.under !== null) this.pin(p.id, null, 0)
    Object.assign(p, at, { droppedBy: null, isMoved: true, inside, flooredUntil: 0, passing: null })
    p.fallFrom = p.y
    this.dirty.add(`player:${p.id}`)
    if (was) this.indoors.gone(p, was)
    if (was || inside) this.say(p.id, { t: 'room', room: this.indoors.infoOf(p), x: round(p.x), y: round(p.y), z: round(p.z), facing: round(p.facing) })
    else this.say(p.id, { t: 'back', x: p.x, y: p.y, z: p.z })
  }
  private birthplace() {
    const x = this.land.birthplace.x + Math.round((this.rnd() - 0.5) * 4)
    const z = this.land.birthplace.z + Math.round((this.rnd() - 0.5) * 4)
    return { x, z, y: this.grid.floorUnder(x, z, HEIGHT) }
  }
  infoOf = (p: Here): PlayerInfo => ({ id: p.id, name: p.name, x: round(p.x), y: round(p.y), z: round(p.z), facing: round(p.facing), health: Math.ceil(p.health), isDown: p.isDown, holds: this.heldOf(p), worn: p.worn, gender: p.gender, look: p.look, ...this.onOf(p.id), ...(p.isFolk ? { isFolk: true } : { profile: this.profileOf(p) }) })
  private onOf(id: string): Pick<PlayerInfo, 'on'> {
    const r = this.resting.get(id)
    return r ? { on: { fixture: r.fixture, how: r.how } } : {}
  }
  /** (In a room, the city is that of its door.) */
  private profileOf({ xp, effects, points, inside, x, z }: Here): Profile {
    const at = inside?.out ?? { x, z }
    return { level: levelOf(xp).level, healthMost: healthMost({ xp, effects, points }).value, city: cityOf(at.x, at.z) }
  }
  private tellProfiles() {
    if (this.time < this.profileAt) return
    this.profileAt = this.time + PROFILE_EVERY_S
    for (const p of this.players.values()) {
      const [was, profile] = [this.profiles.get(p.id), this.profileOf(p)]
      if (was?.level === profile.level && was.healthMost === profile.healthMost && was.city === profile.city) continue
      this.profiles.set(p.id, profile)
      this.news.push({ t: 'profile', id: p.id, profile })
    }
  }
  /** Those who have not fallen, whose page has loaded, and who ride no lift: the rest are nowhere until then. */
  private standing = () => [...this.players.values()].filter((p) => !p.isDown && !this.isAway(p))
  private levelIn = (zone: ZoneId) => levelIn(zone, this.zones.now, this.rnd)
  private isAway = (p: Here) => p.isComing || this.time < p.rideUntil
  /** Those, and the ones out of their cars. */
  private everyone = () => [...this.standing(), ...this.ownPeople().filter((p) => !p.isDown)]
  /** The world's own: those out of their cars, those who work in the rooms, and those who keep the combat centre. */
  private ownPeople = () => [...this.folk.all.values(), ...this.staff.all.values(), ...this.guards.all.values()].map((o) => o.p)
  /** Within the fences of the alliance's combat centre, where people come to no harm by one another (allianceGuards.ts). */
  private isKept = (p: Here) => !this.rules.isBuildable && !p.inside && isInBase(p.x, p.z)
  /** There, and let be by the robots: whoever strikes or fires is not, for a while; those who keep it always are. */
  private isSheltered = (p: Here) => this.isKept(p) && (this.guards.all.has(p.id) || this.time - p.swungAt > SHELTER_LOST_S)
  /** Where no player strikes another, only those who work there do, and are struck (staff.ts); null: anyone is, who is not in such a room. */
  private foesIn(by: string) {
    const p = this.someone(by)
    if (p && this.isKept(p)) return []
    return p && this.indoors.planFor(p)?.isSafe ? this.staff.foesOf(p).filter((q) => !isProof(q.effects) && !isGuarded(q)) : null
  }
  /** What is seen in a room now, and what a shot there goes through. */
  private sightOf = (slot: number, plan: RoomPlan): Sight => sightIn(this.grid, plan, slot, this.swings.get(slot)?.open)
  /** The doors that swing in the rooms, on by `dt`, before whoever is there. */
  private turnSwings(dt: number) {
    const inside = this.everyone().filter((p) => p.inside && !p.passing)
    for (const { slot, place } of new Map(inside.map((p) => [p.inside!.slot, p.inside!])).values()) {
      if (!planOf(place).swings) continue
      if (!this.swings.has(slot)) this.swings.set(slot, new SwingDoors(planOf(place), slot))
      this.swings.get(slot)!.step(dt, inside.filter((p) => p.inside!.slot === slot))
    }
  }
  /** Whether one is of the other's team: a car they drive knocks them over, and does them no harm. */
  private isOwnMate = (id: string, by: string | null) => !!by && by !== id && this.teams.isMate(by, id)
  private someone = (id: string) => this.players.get(id) ?? (this.folk.all.get(id) ?? this.staff.all.get(id) ?? this.guards.all.get(id))?.p
  ownOf = (p: Here): Own => ({ ...(p.hasEndlessLoad && { hasEndlessLoad: true }), gender: p.gender ?? null, look: p.look ?? null, surgery: p.surgery ?? null, bag: p.bag, bombs: p.bombs, health: p.isDown ? 0 : Math.ceil(p.health), heldBy: p.heldBy, pack: p.pack, hand: p.hand, coins: p.coins, worn: p.worn, wornLeft: p.wornLeft, fellAt: p.fellAt ?? null, mark: p.mark ?? null, errand: p.errand ?? null, errandsTaken: p.errandsTaken, gave: p.gave, work: p.work, job: p.job ?? null, isLoaded: !!p.isLoaded, flat: p.flat ?? null, xp: p.xp, points: p.points, spans: p.spans ?? {}, powers: p.powers ?? {}, effects: Object.fromEntries(Object.entries(withWeakness(p.effects)).map(([k, s]) => [k, s === null ? null : round(s)])) })
  /** What their mates are told of them. */
  private mateOf(p: Here): Mate {
    const { health, pack, hand, effects, spans, powers, worn, wornLeft, xp, points } = this.ownOf(p)
    return { id: p.id, health, pack: [pack[hand] ?? null], hand: 0, kg: round(loadOf(p)), effects, spans, powers, worn, wornLeft, xp, points }
  }
  private preyOf = (p: Here): Prey => ({ id: p.id, x: p.x, y: p.y, z: p.z, isMoving: p.isMoving, isRunning: p.isRunning, livedS: p.life.s, isSpared: this.time < p.sparedUntil || isGuarded(p) || this.isSheltered(p), isFolk: p.isFolk, ...(this.isInCar(p) && { car: this.traffic.all.get(p.drives!) }) })
  tabletInfo = (t: Live): TabletInfo => ({ id: t.id, x: t.x, y: t.y, z: t.z, owner: t.owner, isOn: t.isOn, gravity: t.gravity, speed: t.speed, body: t.body && { x: round(t.body.x), y: round(t.body.y), z: round(t.body.z), pieces: t.body.pieces } })

  /** Everything but the land, for a page just come: that it has by itself, and asks to see the squares that are changed. */
  hello(p: Here): Extract<FromWorld, { t: 'hello' }> {
    return {
      t: 'hello',
      land: this.land.id,
      changed: [...new Set([...this.packed.keys(), ...[...this.dirty].filter((k) => k.startsWith('chunk:')).map((k) => +k.slice(6))])],
      you: this.infoOf(p),
      inside: this.indoors.infoOf(p),
      isNew: p.isNew,
      own: this.ownOf(p),
      codex: p.codex,
      time: this.time,
      now: this.now(),
      weather: this.weather,
      players: [...[...this.players.values()].filter((q) => q !== p && !q.isComing), ...this.ownPeople()].map(this.infoOf),
      tablets: [...this.tablets.values()].map(this.tabletInfo),
      sheep: this.sheep.filter((s) => !s.backAt).map((s) => [s.id, round(s.x), round(s.y), round(s.z), round(s.facing)]),
      robots: [...this.horde.all.values()].map(this.horde.infoOf),
      rises: this.zones.now,
      drops: [...this.drops.values()].filter((d) => !this.isOver(d)).map(dropInfo),
      cars: [...this.traffic.all.values()].map(this.traffic.infoOf),
      uses: [...this.uses].map(([id, u]) => this.usesOf(id, u)),
      guns: this.guns,
      numbers: this.numbers,
      economy: this.economy,
      goals: this.goals,
      shopNames: this.shopNames,
      carNames: this.carNames,
    }
  }

  private isIn(x: number, y: number, z: number, slack = 0, isOnFoot = false) {
    const r = PLAYER_R - slack
    return !this.grid.isOpen(x, z) || this.grid.isBlocked(x - r, y + slack, z - r, x + r, y + PLAYER_H - slack, z + r, isOnFoot)
  }
  private say(to: string, msg: FromWorld) {
    this.toEach.push({ to, msg })
  }
  private no<K extends Key>(p: Here, key: K, ...values: SaidArgs<K>) {
    this.say(p.id, { t: 'no', said: said(key, ...values) })
  }
  private near = (p: Player, x: number, y: number, z: number, reach: number) => Math.hypot(p.x - x, p.y + CHEST_H - y, p.z - z) <= reach

  /** Where on the land the players are; one in a room, where its door is: the parts of the land about them are to be here (land.ts Parts). */
  whereabouts(): { x: number; z: number }[] {
    return [...this.players.values()].flatMap((p) => [p.inside?.out ?? p, this.eyeOf(p) ?? []].flat())
  }
  /** How much there is of what takes the server's time and memory (worker/weatMeter.ts). */
  counts(): Counts {
    return { players: this.players.size, robots: this.horde.all.size, cars: this.traffic.all.size, lying: this.drops.size, squares: this.grid.held }
  }
  /** The same on each part of the land (LAND_PARTS); a player in a room is where its door is. */
  countsByPart(): Counts[] {
    const all = LAND_PARTS.map((_, i): Counts => ({ players: 0, robots: 0, cars: 0, lying: 0, squares: this.grid.heldIn(i) }))
    const count = (what: Exclude<keyof Counts, 'squares'>, of: Iterable<{ x: number; z: number }>) => {
      for (const { x, z } of of) {
        const part = partAt(x, z)
        if (part >= 0) all[part][what]++
      }
    }
    count('players', this.playersOut())
    count('robots', this.horde.all.values())
    count('cars', this.traffic.all.values())
    count('lying', this.drops.values())
    return all
  }
  private playersOut = () => [...this.players.values()].map((p) => p.inside?.out ?? p)
  /** The parts of the land with players on them. */
  partsPlayed = () => [...new Set(this.playersOut().map((p) => partAt(p.x, p.z)))].filter((i) => i >= 0)
  /** Where a player looks along the gun in hand, if they do, and it reaches there. */
  private eyeOf(p: Here): { x: number; z: number } | null {
    const g = p.eye && !p.isDown && !p.inside && p.drives === null ? gunAt(p.pack, p.hand) : null
    return g && isLand(p.eye!.x, p.eye!.z) && Math.hypot(p.eye!.x - p.x, p.eye!.z - p.z) <= g.range + EYE_OVER ? p.eye : null
  }
  /** Where a player's word may have them put, that has to be here first; null: nowhere. */
  leadsTo(m: ToWorld): { x: number; z: number } | null {
    if (m?.t === 'dev' && m.do === 'go') return m
    const road = m?.t === 'arrive' ? this.land.roads[m.road] : undefined
    return road ? { x: road[0], z: road[1] } : null
  }

  /** A player's word. */
  hear(id: string, m: ToWorld) {
    const p = this.players.get(id)
    if (!p || !m || typeof m !== 'object') return
    if (m.t === 'look') {
      if (Array.isArray(m.chunks)) this.looks.push({ to: id, chunks: m.chunks.slice(0, LOOK_MAX).filter((c) => Number.isInteger(c) && c >= 0 && c < SQUARES) })
      return
    }
    if (m.t === 'rise') return p.isDown ? this.rise(p) : undefined
    if (m.t === 'chat') return this.chat.hear(p, m.channel, m.text)
    if (m.t === 'invite' || m.t === 'answer' || m.t === 'quitTeam') return this.teams.hear(p, m)
    if (p.isDown) return
    // (Under the knife they are only there.)
    if (p.surgery) return this.here(p)
    if (m.t === 'mark') return this.mark(p, m.at)
    // (Whatever they do, they are up for it, but to say that their page has loaded; and one eats, and sees to one's things, on a seat too.)
    if (m.t === 'me' ? m.isMoving || Math.hypot(m.x - p.x, m.z - p.z) > STIR_R : m.t !== 'here' && !(SEATED.has(m.t) && this.resting.get(p.id)?.how === 'sit')) this.arise(p)
    if (m.t === 'arrive') return this.arrive(p, m.road)
    if (m.t === 'character') return this.chooseLook(p, m.gender, m.look)
    if (this.time < p.rideUntil) {
      // (What was said before they knew of the ride is of where they were.)
      if (m.t === 'here') this.indoors.alight(p)
      return
    }
    // (On their way through a door, they do nothing else.)
    if (!this.indoors.hears(p)) return
    // (Whatever else they do, they do in the world.)
    this.here(p)
    if (p.isComing || m.t === 'here' || m.t === 'getUp') return
    if (m.t === 'me') return this.moved(p, m)
    if (m.t === 'unstick') return this.unstick(p)
    if (m.t === 'endLife') return this.endLife(p)
    // (Off their feet, they do nothing but look through what they have.)
    if (this.isFloored(p) && !FLOORED_MAY.has(m.t)) return
    if (p.drives !== null && !DRIVER_MAY.has(m.t)) return
    if (m.t === 'drive') return this.driven(p, m)
    if (m.t === 'alight') return this.alight(p)
    // (It takes both hands.)
    if (!LOADED_MAY.has(m.t)) this.setDown(p)
    if (m.t === 'quit') return this.quit(p, m.what)
    if (m.t === 'swing') return this.swing(p, m.facing)
    if (m.t === 'shoot') return this.shoot(p, m.facing, m.aim, m.rise, m.isHeld)
    if (m.t === 'eye') return void (p.eye = m.at && isFiniteAll(m.at.x, m.at.z) ? { x: m.at.x, z: m.at.z } : null)
    if (m.t === 'reload') return this.reload(p)
    if (m.t === 'aim') return void (p.aimsAt = typeof m.car === 'number' ? m.car : null)
    if (m.t === 'hand') return this.takeInHand(p, m.slot)
    if (m.t === 'use') return this.use(p, m.slot)
    if (m.t === 'useStop') return this.stopUse(p)
    if (m.t === 'move') {
      if (![m.from, m.to].every(isSlot)) return
      move(p.pack, m.from, m.to)
      return this.packNew(p)
    }
    if (m.t === 'discard') return this.discard(p, m.slot)
    if (m.t === 'wear') return this.wear(p, m.slot)
    if (m.t === 'undress') return this.undress(p, m.place, m.slot)
    if (m.t === 'improve') return this.improve(p, m.attribute)
    if (m.t === 'resetPoints') return this.resetPoints(p)
    if (m.t === 'enter') return this.indoors.enter(p)
    if (m.t === 'leave') return this.indoors.leave(p)
    if (m.t === 'claim') return this.indoors.claim(p)
    if (m.t === 'act' && !p.inside && CAR_PART.test(String(m.fixture))) return this.carAct(p, m.fixture, m.ask)
    if (m.t === 'act') return this.indoors.act(p, m.fixture, m.ask)
    if (!this.rules.isBuildable) return
    if (m.t === 'dig') return this.dig(p, m)
    if (m.t === 'put') return this.put(p, m)
    if (m.t === 'bomb') return this.throwBomb(p, m)
    if (m.t === 'free') {
      if (!p.heldBy) return
      this.letGo(p.id)
      p.droppedBy = null
      p.freeAt = this.time + 4
      return
    }
    if (m.t !== 'open' && m.t !== 'run' && m.t !== 'stop' && m.t !== 'raze') return
    const t = this.tablets.get(String(m.id))
    if (!t) return
    if (!this.near(p, t.x + 0.5, t.y + 0.5, t.z + 0.5, OPEN_REACH + 1)) return this.no(p, 'weat.no.stoneFar')
    if (m.t === 'open') return this.sayCode(p, t, false)
    if (m.t === 'run') {
      if (typeof m.code !== 'string') return
      return this.rewrite(p, t, m.code)
    }
    this.takeApart(t, p)
    if (m.t === 'raze') {
      addTo(p.bag, costOf('tablet'))
      this.setCell(t.x, t.y, t.z, 0)
      this.dropTablet(t)
    } else this.sayCode(p, t, false)
    this.ownNew(p)
  }

  /** The guns' numbers are as edited from now on (gunEdits.ts), here and on every page. */
  setGuns(guns: GunEdits) {
    if (JSON.stringify(guns) === JSON.stringify(this.guns)) return
    this.guns = guns
    setGunEdits(guns)
    if (!this.players.size) return
    this.news.push({ t: 'guns', guns })
    // (What they carry may weigh more or less.)
    for (const p of this.players.values()) this.ownNew(p)
  }

  /** The numbers the functions go by are as edited from now on (numbers.ts), here and on every page. */
  setNumbers(edits: NumberEdits) {
    if (JSON.stringify(edits) === JSON.stringify(this.numbers)) return
    this.numbers = edits
    setNumbers(edits)
    if (!this.players.size) return
    this.news.push({ t: 'numbers', numbers: edits })
    // (What they have, and how strong they are, may come to more or less.)
    for (const p of this.players.values()) (p.health = Math.min(p.health, healthMost(p).value)), (p.isMoved = true), this.ownNew(p)
  }

  /** What all costs, and the shops' terms, are so from now on (economy.ts), here and on every page. */
  setEconomy(economy: Economy) {
    if (JSON.stringify(economy) === JSON.stringify(this.economy)) return
    const changes = allianceChanges(this.economy, economy)
    this.economy = economy
    setEconomy(economy)
    this.news.push({ t: 'economy', economy })
    for (const change of changes) this.announce(change)
    this.stagesNew()
  }

  /** How far the alliance's goals have come, for the pages. */
  private get goals(): Goals {
    return { points: this.goalPoints ?? NO_POINTS, model: this.model }
  }
  /** So far they have come from now on, and so is the model called (worker/weatAlliance.ts), here and on every page. */
  setGoals({ points = this.goalPoints, model = this.model }: { points?: GoalPoints | null; model?: string }) {
    const was = JSON.stringify(this.goals)
    if (this.model && model !== this.model) this.announce(said('weat.alliance.new.model', { name: model }))
    this.goalPoints = points
    this.model = model
    if (JSON.stringify(this.goals) !== was) this.news.push({ t: 'goals', goals: this.goals })
    this.stagesNew()
  }
  private get dailyMost() {
    return dailyMost(this.stages?.network ?? 0)
  }
  /** Tells everyone of each stage that has been done since the last time. */
  private stagesNew() {
    const { goalPoints: points, stages: was } = this
    if (!points || !Object.keys(this.economy).length) return
    const stages = (this.stages = Object.fromEntries(GOAL_IDS.map((goal) => [goal, stageAt(goal, points[goal]).stage])) as Record<GoalId, number>)
    if (!was) return
    for (const goal of GOAL_IDS)
      for (let stage = was[goal] + 1; stage <= stages[goal]; stage++) {
        this.completed.push({ goal, stage })
        this.announce(stageSaid(goal, stage, this.model))
      }
  }
  /** Said to all there are, by the alliance. */
  private announce(what: Said) {
    for (const id of this.players.keys()) this.say(id, { t: 'note', channel: 'city', said: what })
  }
  /** They add so many points to one of the goals: kept with what they have, and in the database soon after. */
  private contribute(p: Here, goal: GoalId, points: number) {
    p.gave = gaveMore(p.gave, goal, points, this.now())
    const contribution = { id: p.id, goal, day: p.gave.day, points: p.gave.today[goal]! }
    const key = contributionKey(contribution)
    this.given.set(key, contribution)
    this.dirty.add(`given:${key}`)
    this.dirty.add(`player:${p.id}`)
    this.isMarked = true
    this.say(p.id, { t: 'got', points, x: round(p.x), y: round(p.y), z: round(p.z) })
    this.ownNew(p)
  }
  /** The database has these by now. */
  written(contributions: readonly Contribution[]) {
    for (const c of contributions) {
      const key = contributionKey(c)
      // (Added to since: not all of it yet.)
      if (this.given.get(key) !== c) continue
      this.given.delete(key)
      this.dirty.add(`given:${key}`)
    }
  }

  /** The shops as they are now, for the admin page (worker/weatShops.ts). */
  shopsNow = (): ShopNow[] =>
    SHOPS.map((shop) => {
      const { stock, books = {} } = (this.indoors.states.get(shop.id) ?? {}) as { stock?: Stock; books?: Books }
      return { id: shop.id, stock: stockNow(shop, stock, this.now()), books, within: [...this.players.values()].filter((p) => p.inside?.place === shop.id).length }
    })
  /** A shop has so many of a thing from now on, until the next truck; how many there were. */
  setStock(shop: Shop, kind: GearKind, n: number): number {
    const state = this.indoors.states.get(shop.id) ?? {}
    this.indoors.states.set(shop.id, state)
    const stock = stockNow(shop, state.stock as Stock | undefined, this.now())
    const was = leftAt(stock, kind)
    state.stock = { ...stock, goods: { ...stock.goods, [kind]: { n, q: stock.goods[kind]?.q ?? 0 } } }
    this.dirty.add(`room:${shop.id}`)
    return was
  }

  /** The shops go by these names from now on (shopNames.ts). */
  setShopNames(names: ShopNames) {
    if (JSON.stringify(names) === JSON.stringify(this.shopNames)) return
    this.shopNames = names
    this.news.push({ t: 'shopNames', names })
  }

  /** The cars go by these names from now on (carNames.ts). */
  setCarNames(names: CarNameEdits) {
    if (JSON.stringify(names) === JSON.stringify(this.carNames)) return
    this.carNames = names
    this.news.push({ t: 'carNames', carNames: names })
  }

  /** Changes something of one who is here (worker/weat.ts, change). */
  change(id: string, change: Change): Result {
    const p = this.players.get(id)!
    if (p.isDown) return 'down'
    const at = { x: round(p.x), y: round(p.y), z: round(p.z) }
    if (change.do === 'move') {
      const to = change.to === null ? (p.inside?.out ?? openNear(p, this.waysBy(p)) ?? this.nearTo(p)) : this.beforeDoor(change.to)
      if (!to) return 'room'
      this.letGo(id)
      this.placeAt(p, to)
      Object.assign(p, { rideUntil: 0, sparedUntil: Math.max(p.sparedUntil, this.time + SPARED_S) })
      this.horde.clear(p, ARRIVAL.clearR)
      return 'ok'
    }
    if (change.do === 'full') {
      const { coins, codex } = p
      if (!makeAllFull(p, this.now(), COINS_MOST)) return 'room'
      this.stopUse(p)
      Object.assign(p, { reload: null, isMoved: true })
      if (p.coins > coins) this.noteChange(id, p.coins - coins)
      this.say(id, { t: 'met', entries: p.codex.filter((e) => !codex.includes(e)) })
      this.wornNew(p)
      return 'ok'
    }
    const result = changeHeld(p, change, this.now())
    if (result !== 'ok') return result
    if (change.do === 'coins') this.noteChange(id, change.n)
    if (change.do === 'take' && change.from === 'worn') this.wornNew(p)
    this.packNew(p)
    this.ownNew(p)
    if (change.do === 'give') for (const { kind, n, q } of change.gifts) this.say(id, { t: 'got', kind, n, q, ...at })
    if (change.do === 'coins' && change.n > 0) this.say(id, { t: 'got', coins: change.n, ...at })
    return 'ok'
  }
  /** An admin has given one, here or not, so many coins, or taken them. */
  noteChange = (id: string, coins: number) => void this.notes.push({ id, at: this.now(), is: 'coins', coins, by: { why: 'admin' } })
  /** Where one stands before the door of a place; null: there is no room, or no such door. */
  beforeDoor(place: string) {
    const door = this.indoors.doors.find((d) => d.place === place)
    return door ? outOf(this.grid, door) : null
  }
  private note(p: Here, noted: Noted) {
    if (!p.isFolk) this.notes.push({ ...noted, id: p.id, at: this.now() })
  }
  /** What is to be written down since the last time it was asked for. */
  takeNotes = () => this.notes.splice(0)
  private isMuted = (id: string) => {
    const until = this.mutes.get(id)
    return until !== undefined && (until === null || until > this.now())
  }

  /** What the dev panel asks (net.ts DevAsk). On a dev machine only: whoever calls this sees to that. */
  dev(id: string, m: DevAsk) {
    const p = this.players.get(id)
    if (!p || p.isDown) return
    if (m.do === 'go') {
      if (!isFiniteAll(m.x, m.z) || !this.grid.isOpen(m.x, m.z)) return
      this.letGo(p.id)
      this.placeAt(p, { x: m.x, z: m.z, y: this.grid.floorUnder(m.x, m.z, HEIGHT) })
    } else if (m.do === 'fill') {
      for (const k of MATERIAL_KEYS) p.bag[k] = Math.max(p.bag[k] ?? 0, STACKS.n)
      this.makeWhole(p)
      Object.assign(p, { bombs: BOMBS_MAX, isMoved: true })
      if (!this.rules.isBuildable) {
        p.coins = Math.max(p.coins, FILL_COINS)
        this.stopUse(p)
        const { stacks, worn } = bestKit(this.now())
        const { pack, left } = packWith(stacks, [...p.pack, ...Object.values(p.worn).filter((k) => !Object.values(worn).includes(k)).map((k) => newStack(k, this.now()))])
        Object.assign(p, { pack, worn, reload: null })
        for (const s of left) this.lay(s, p.x + Math.sin(p.facing) * 0.8, p.y, p.z + Math.cos(p.facing) * 0.8).by = p.id
        return this.wornNew(p)
      }
      this.packNew(p)
    } else if (m.do === 'be' && isFiniteAll(m.speed)) {
      p.isSafe = !!m.isSafe
      p.isTireless = !!m.isTireless
      p.hasEndlessRounds = !!m.hasEndlessRounds
      if (!!p.hasEndlessLoad !== !!m.hasEndlessLoad) (p.hasEndlessLoad = !!m.hasEndlessLoad), this.ownNew(p)
      if (p.isTireless) p.stamina = rested(staminaMost(p).value)
      if (p.isSafe) Object.assign(p, { health: healthMost(p).value, isMoved: true }), this.ownNew(p)
      p.pace = Math.min(PACE_MAX, Math.max(1, m.speed))
    } else if (m.do === 'blast' && isFiniteAll(m.r)) {
      const [x, z] = [p.x + Math.sin(p.facing) * 5, p.z + Math.cos(p.facing) * 5]
      if (isInside(Math.floor(x), 0, Math.floor(z))) this.blast(x, this.grid.floorUnder(x, z, p.y + 3) + 0.3, z, Math.min(DEV_BLAST_MAX, Math.max(1, m.r)), p.id, { what: 'bomb', by: null })
    } else if (m.do === 'effect' && EFFECT_KINDS.includes(m.effect)) {
      delete p.effects[m.effect]
      if (isFiniteAll(m.s)) give(p.effects, m.effect, m.s as number, p.spans, powerBounds(m.effect)?.[1], (p.powers ??= {}))
      this.ownNew(p)
    } else if (m.do === 'quality' && isQuality(m.q)) {
      const s = p.pack[p.hand]
      if (!s) return
      p.pack[p.hand] = newStack(s.kind, this.now(), s.n, m.q)
      this.packNew(p)
    } else if (m.do === 'level' && Number.isInteger(m.level)) {
      Object.assign(p, { xp: xpAt(m.level), points: {}, isMoved: true })
      p.health = Math.min(p.health, healthMost(p).value)
      this.ownNew(p)
    } else if (m.do === 'taxi') this.traffic.callTaxi(p, m.isGolden ? TWO_SEATER : TAXI)
    else if (m.do === 'bike' && Object.hasOwn(BIKES, m.kind)) {
      const [x, z] = [p.x + Math.sin(p.facing) * 2, p.z + Math.cos(p.facing) * 2]
      if (isInside(Math.floor(x), 0, Math.floor(z))) this.traffic.park(m.kind as BikeKind, { x, y: this.grid.floorUnder(x, z, p.y + 1), z, facing: p.facing + Math.PI / 2 }, 1)
    }
    else if (m.do === 'robot' && isRobotKind(m.kind)) {
      const [x, z] = [p.x + Math.sin(p.facing) * 7, p.z + Math.cos(p.facing) * 7]
      if (isInside(Math.floor(x), 0, Math.floor(z))) {
        // (Its zone does not count it.)
        const zone = zoneAt(p.x, p.z)
        this.horde.add(m.kind, x, this.grid.floorUnder(x, z, p.y + 3), z, { level: zone ? this.levelIn(zone) : 1, zone: null })
      }
    }
  }

  // ── In a car ──

  /** What of a robot's blow from there gets to them: all of it; of one in a car, some, where the window on that side is broken, and otherwise nothing. */
  private throughCar(p: Here, damage: number, from: { x: number; z: number }) {
    const c = p.drives === null ? undefined : this.traffic.all.get(p.drives)
    if (!c || isRidden(c)) return 1
    return this.traffic.beaten(c, damage, from) ? THROUGH_WINDOW : 0
  }
  /** Whether they sit in a car, with it round them; not on two wheels, where they are met as on foot. */
  private isInCar = (p: Here) => p.drives !== null && !isRidden(this.traffic.all.get(p.drives))
  private nameOf = (id: string | null) => { const p = id === null ? undefined : this.someone(id); return p ? { id: p.id, name: p.name } : null }
  /** Whoever drives into someone is let be no more. */
  private runsInto(by: string | null) {
    const p = by === null ? undefined : this.players.get(by)
    if (p) this.attacks(p)
  }
  /** At a car that stands and no one is in: its wheel taken, or its trunk searched. */
  private carAct(p: Here, id: unknown, ask: unknown) {
    const [, what, car] = CAR_PART.exec(String(id)) ?? []
    const c = what && this.traffic.all.get(+car)
    if (!c || p.heldBy || c.harm.isWreck || c.harm.burnS || (c.harm.driver !== 'out' && c.harm.driver !== 'dead') || Math.abs(c.v) > CAR_STILL_V) return
    if (isBike(c.look)) return what === 'seat' && carPartAt(c, p) === 'seat' ? this.board(p, c) : undefined
    const { l, w } = sizeOf(c.look)
    const doors = what === 'trunk' ? [inCar(c, -l / 2, 0)] : [1, -1].map((side) => inCar(c, SEAT.along, (side * w) / 2))
    if (Math.abs(p.y - c.y) > 1.5 || !doors.some((d) => Math.hypot(p.x - d.x, p.z - d.z) < CAR_REACH)) return
    if (what === 'seat') return this.board(p, c)
    const fixture = { id: `trunk ${c.id}`, kind: 'carTrunk', does: 'search', x: 0, z: 0, w: 1, d: 1, faces: 'south' as const }
    SITE_ACTS.search(p, ask && typeof ask === 'object' ? (ask as Record<string, unknown>) : {}, {
      time: this.time,
      now: this.now(),
      rnd: this.rnd,
      luck: this.luck,
      place: { id: `car ${c.id}` },
      fixture,
      rest: () => {},
      operate: () => {},
      packNew: () => this.packNew(p),
      ownNew: () => this.ownNew(p),
      earn: (coins, by) => this.earn(p, coins, by),
      spent: () => {},
      contribute: (goal, points) => this.contribute(p, goal, points),
      dailyMost: this.dailyMost,
      mark: (at) => this.mark(p, at),
      tellStamina: () => this.tellStamina(p),
      strain: () => {},
      no: (key, ...values) => this.no(p, key, ...values),
      paper: () => {},
      show: (shown) => this.say(p.id, { t: 'shows', fixture: fixture.id, what: shown }),
      state: c.trunk,
      stateNew: () => {},
    })
  }
  private board(p: Here, c: Car) {
    if (c.harm.driver === 'dead') {
      // (Whoever sat there is laid beside it, with what they had.)
      const pack = packOf(c.temper, this.now(), this.rnd)
      const at = this.besideOf(c)
      for (const s of pack) if (s) this.lay(s, at.x + this.rnd() - 0.5, at.y, at.z + this.rnd() - 0.5)
    }
    Object.assign(p, { drives: c.id, aimsAt: null, reload: null, isMoving: false, isRunning: false, isTreading: false })
    this.traffic.take(c, p.id, p)
    this.seat(p, c)
    this.say(p.id, { t: 'fuel', left: round(c.fuel) })
    const bike = bikeOf(c.look)
    if (bike) this.met(p, [`vehicle:${bike}`])
  }
  /** Where their car is, they are. */
  private seat(p: Here, c: Car) {
    Object.assign(p, { x: c.x, y: c.y, z: c.z, facing: c.facing, fallFrom: c.y, budget: BUDGET_MAX, heardAt: this.time, isMoved: true })
    this.dirty.add(`player:${p.id}`)
  }
  private driven(p: Here, m: Extract<ToWorld, { t: 'drive' }>) {
    const c = p.drives === null ? undefined : this.traffic.all.get(p.drives)
    if (!c || !isFiniteAll(m.x, m.y, m.z, m.facing, m.tilt, m.v)) return
    if (!this.traffic.drivenTo(c, m)) return this.say(p.id, { t: 'carBack', x: c.x, y: c.y, z: c.z, facing: c.facing, tilt: c.tilt })
    p.isTreading = m.isTrodden === true
    this.seat(p, c)
    this.reachMarks(p)
    if (m.hit && isFiniteAll(m.hit.v)) this.traffic.crash(c, Math.min(goingOf(c.look).v * (isBike(c.look) ? 1.5 : 1.1), Math.max(0, m.hit.v)), typeof m.hit.car === 'number' ? m.hit.car : null, p.id)
  }
  /** Out of the car they drive, if any: beside it, thrown down if it goes (`leaps`), or only beside it; or (`gone`) put elsewhere. */
  private alight(p: Here, how: 'leaps' | 'stands' | 'gone' = 'leaps') {
    if (p.drives === null) return
    const c = this.traffic.all.get(p.drives)
    p.drives = null
    if (!c) return
    const went = c.v
    this.traffic.leave(c)
    if (how === 'gone') return
    this.putAt(p, this.besideOf(c))
    const v = Math.abs(went)
    if (how === 'leaps' && v > LEAP.from) this.ram(p, leapHarm(v), { x: Math.sin(c.facing) * went * 0.6, z: Math.cos(c.facing) * went * 0.6 }, 1 + v * 0.06)
  }
  /** What a car they drive does by itself: it burns its fuel, fills up at the pumps, and is heard. */
  private runs(p: Here, dt: number) {
    if (p.drives === null) return
    const c = this.traffic.all.get(p.drives)
    if (!c) return this.alight(p)
    const bike = bikeOf(c.look)
    if (bike) return this.rides(p, c, bike, dt)
    const v = Math.abs(c.v)
    c.fuel = Math.min(1, Math.max(0, c.fuel - burnt(v, dt) + (v < FILL_V && isAtPumps(c) ? filled(dt) : 0)))
    if (Math.floor(this.time / ENGINE_EVERY_S) === Math.floor((this.time - dt) / ENGINE_EVERY_S)) return
    this.say(p.id, { t: 'fuel', left: round(c.fuel) })
    if (c.fuel) this.horde.noise(p, ENGINE_R + v * ENGINE_V_R)
  }
  /** The same on two wheels: its battery is never filled again; and barbed wire takes its rider off it. */
  private rides(p: Here, c: Car, bike: BikeKind, dt: number) {
    const { goesBy } = BIKES[bike]
    if (goesBy !== 'legs') c.fuel = Math.min(1, Math.max(0, c.fuel - rideBurnt(bike, c.v, dt) + (goesBy === 'fuel' && Math.abs(c.v) < FILL_V && isAtPumps(c) ? filled(dt) : 0)))
    if (isInWire(this.grid, p)) return this.alight(p)
    if (Math.floor(this.time / ENGINE_EVERY_S) === Math.floor((this.time - dt) / ENGINE_EVERY_S)) return
    this.say(p.id, { t: 'fuel', left: round(c.fuel) })
    const r = goesBy === 'fuel' && !c.fuel ? 0 : rideNoise(bike, c.v)
    if (r) this.horde.noise(p, r)
  }

  /** Where they fell, or what they marked: it is told of no more once they are there. */
  private reachMarks(p: Here) {
    const at = p.inside?.out ?? p
    for (const k of ['fellAt', 'mark'] as const) {
      const place = p[k]
      if (place && Math.hypot(place.x - at.x, place.z - at.z) < BACK_R) (p[k] = null), this.ownNew(p)
    }
    this.errandNew(p, afterWay(p, at))
  }
  /** Where each player's marked place can be reached, still looked for. */
  private marking = new Map<string, ReturnType<typeof reachableNear>>()
  private mark(p: Here, at: { x: number; z: number } | null) {
    if (at && (!isFiniteAll(at.x, at.z) || !isInside(Math.floor(at.x), 0, Math.floor(at.z)))) return
    p.mark = at && { x: round(at.x), z: round(at.z) }
    this.marking.delete(p.id)
    if (p.mark && this.openRoads.length) this.marking.set(p.id, reachableNear(this.grid, this.openRoads, this.indoors.outsNear, p.mark)), this.moveMark(p)
    this.dirty.add(`player:${p.id}`)
    this.ownNew(p)
  }
  /** A place marked in a building, or where one cannot stand, comes to its door or to the nearest ground there is a way to. */
  private moveMark(p: Here) {
    const steps = this.marking.get(p.id)
    for (let n = 0; steps && p.mark && n < MARK_STEPS; n++) {
      const { done, value } = steps.next()
      if (!done) continue
      this.marking.delete(p.id)
      if (value === p.mark) return
      p.mark = { x: round(value.x), z: round(value.z) }
      this.dirty.add(`player:${p.id}`)
      return this.ownNew(p)
    }
    if (!p.mark) this.marking.delete(p.id)
  }
  /** Where each of those who are stuck can be put, still looked for. */
  private freeing = new Map<string, ReturnType<typeof freeNear>>()
  /** Whether they are in a fight, or run from one: nothing takes them out of it. */
  private isFighting(p: Here) {
    if (this.isFloored(p) || this.time - p.foughtAt < FIGHT_S) return true
    return this.time - p.stays.from < FIGHT_S && [...this.horde.all.values()].some((z) => z.prey === p.id)
  }
  /** Stuck where they are, by their own word: put close by, on the open ground, or in a room by its door. Not out of a fight, and not often. */
  private unstick(p: Here) {
    if (p.heldBy || this.freeing.has(p.id)) return
    if (this.isFighting(p)) return this.no(p, 'weat.no.fighting')
    const minutes = this.minutesTo(p.freedAt, UNSTICK_EVERY_MS)
    if (minutes) return this.no(p, 'weat.no.justFreed', { minutes })
    if (p.inside) {
      const { x, y, z } = entryOf(planOf(p.inside.place), p.inside.slot)
      p.freedAt = this.now()
      return this.putAt(p, { x, y, z })
    }
    this.freeing.set(p.id, freeNear(this.grid, this.openRoads, [...this.horde.all.values()], p))
  }
  /** How long yet until something last done then may be done again (minutes; 0: now). */
  private minutesTo = (at: number | undefined, everyMs: number) => (at === undefined ? 0 : Math.max(0, Math.ceil((at + everyMs - this.now()) / 60_000)))
  /** By their own word: all they have on them is left there, as after any fall. */
  private endLife(p: Here) {
    const minutes = this.minutesTo(p.endedAt, END_LIFE_EVERY_MS)
    if (minutes) return this.no(p, 'weat.no.justEnded', { minutes })
    p.effects = withoutProof(p.effects)
    this.hurt(p, p.health, { what: 'player', by: { id: p.id, name: p.name } })
    if (p.isDown) p.endedAt = this.now()
  }
  private moveFree(p: Here) {
    const steps = this.freeing.get(p.id)
    // (Gone in at a door meanwhile, they are not stuck.)
    if (steps && (p.inside || p.passing)) return void this.freeing.delete(p.id)
    for (let n = 0; steps && n < MARK_STEPS; n++) {
      const { done, value } = steps.next()
      if (!done) continue
      this.freeing.delete(p.id)
      p.freedAt = this.now()
      return this.placeAt(p, value ?? riseNear(this.grid, this.openRoads, [...this.horde.all.values()], p, this.rnd) ?? this.homeOf(p))
    }
  }
  private moved(p: Here, m: Extract<ToWorld, { t: 'me' }>) {
    if (p.heldBy || p.under !== null || p.drives !== null || !isFiniteAll(m.x, m.y, m.z, m.facing)) return
    const far = Math.hypot(m.x - p.x, m.z - p.z)
    if (far > p.budget || m.y - p.y > 6 || this.isIn(m.x, m.y, m.z, 0.12, true)) return this.say(p.id, { t: 'back', x: p.x, y: p.y, z: p.z })
    p.budget -= far
    p.x = m.x
    p.y = m.y
    p.z = m.z
    p.facing = m.facing
    p.isMoving = !!m.isMoving
    p.isRunning = p.isMoving && !!m.isRunning && canRun(p.stamina) && !isLame(p.effects) && !p.isLoaded && !this.uses.has(p.id)
    if (isFiniteAll(m.v)) {
      const v = Math.max(0, m.v!)
      const was = p.goes ?? { v, at: this.time, unsaid: 0 }
      const s = Math.min(1, this.time - was.at)
      p.goes = { v, at: this.time, unsaid: Math.max(0, was.unsaid + far - (Math.max(v, was.v) * 1.1 + UNSAID_V) * s) }
    }
    p.heardAt = this.time
    p.isMoved = true
    if (Math.hypot(p.x - p.stays.x, p.z - p.stays.z) > STAYS_R) p.stays = { x: p.x, z: p.z, from: this.time }
    this.dirty.add(`player:${p.id}`)
    this.reachMarks(p)
    this.falls(p)
  }
  /** How far they have fallen, once they stand on something again: hurt by it, but not in water. */
  private falls(p: Here) {
    p.fallFrom = Math.max(p.fallFrom, p.y)
    const boxes: Boxes = []
    for (const { id, body: b } of this.tablets.values()) if (b && Math.hypot(b.x - p.x, b.z - p.z) < BODY_FAR) for (const [x, y, z, cell] of b.pieces) boxes.push({ id, x: b.x + x, y: b.y + y, z: b.z + z, h: heightOf(cell) || 1 })
    const floor = floorAt(this.grid, boxes, p.x, p.z, p.y + 0.05)
    const isWet = isWetAt(this.grid, p.y)
    const leap = (p.leap ??= { stoodY: p.y, topY: p.y })
    if (isWet || p.y - floor.y <= (floor.on ? RIDE_LAG : ROSE_MIN)) (leap.stoodY = leap.topY = p.y), (p.air = null)
    else (leap.topY = Math.max(leap.topY, p.y)), (p.air = leap.topY - leap.stoodY <= ROSE_MIN ? null : leap.topY - p.y > FELL_MIN ? 'falls' : 'rises')
    // (A machine going down is a little ahead of who rides it.)
    if (!isWet && floor.y < p.y - (floor.on ? RIDE_LAG : 0.1)) return
    const [high, by] = [p.fallFrom - floor.y, p.droppedBy]
    p.fallFrom = p.y
    p.droppedBy = null
    if (isWet) return
    let gravity = 1
    for (const t of this.tablets.values()) if (Math.hypot(t.x + 0.5 - p.x, t.z + 0.5 - p.z) < RULE_R) gravity *= t.gravity
    const harm = Math.round(fallHarm(high, Math.min(3, Math.max(0.1, gravity))))
    this.hurt(p, harm, { what: 'fall', by })
  }

  // ── What a survivor does ──

  /** Their pack, or what is in hand, is another. */
  private packNew(p: Here) {
    this.ownNew(p)
    this.news.push({ t: 'holds', id: p.id, kind: this.heldOf(p) })
  }
  private heldOf = (p: Here): HeldKind | null => (p.isLoaded ? 'crate' : (p.pack[p.hand]?.kind ?? null))
  /** The crate they were moving is left where it was. */
  private setDown(p: Here) {
    if (!p.isLoaded) return
    p.isLoaded = false
    this.packNew(p)
  }
  private takeInHand(p: Here, slot: number) {
    if (slot !== NO_SLOT && (!isSlot(slot) || slot >= HAND_SLOTS)) return
    if (slot !== p.hand) this.stopUse(p), (p.reload = null)
    p.hand = slot
    this.packNew(p)
  }
  /** Whoever attacks is let be no more. */
  private attacks(p: Here) {
    p.sparedUntil = 0
    p.foughtAt = this.time
    if (isProof(p.effects)) (p.effects = withoutProof(p.effects)), this.ownNew(p)
  }
  /** Struck by another player's weapon, and thrown so far (m). */
  private struck(p: Here, by: Here, damage: number, push: { x: number; z: number }, is?: 'critical') {
    // (Those who work in a room stand their ground.)
    if (this.staff.all.has(p.id)) return this.staff.struck(by), this.blow(p, damage, { what: 'player', by: { id: by.id, name: by.name } }, is)
    p.budget = Math.min(BUDGET_MAX * p.pace, p.budget + Math.hypot(push.x, push.z))
    this.news.push({ t: 'thrown', id: p.id, x: round(push.x * BLOW_V), z: round(push.z * BLOW_V), isLow: true })
    this.folk.struck(p.id, by.id, { x: push.x * BLOW_V, z: push.z * BLOW_V })
    if (!p.isFolk && gunAt(by.pack, by.hand)) damage *= SHOT.onPlayers
    this.blow(p, damage, { what: 'player', by: { id: by.id, name: by.name }, gear: this.weaponOf(by) }, is)
  }
  /** What they have in hand to strike with; none: their fists. */
  private weaponOf(p: Here | undefined): GearKind | undefined {
    const held = p?.pack[p.hand]?.kind
    return held && !isFists(held) ? held : undefined
  }
  private isStaggering = (p: Here) => this.time < (p.staggersUntil ?? 0)
  private swing(p: Here, facing: number) {
    if (!isFiniteAll(facing)) return
    const w = weaponAt(p.pack, p.hand)
    const { isTired } = p.stamina
    if (this.isStaggering(p) || this.time - p.swungAt < (w.everyS / swinging(p, isTired).value) * EARLY_K) return
    const isLeap = p.air === 'falls'
    p.swungAt = this.time
    this.stopUse(p)
    this.attacks(p)
    // (Where they face is theirs to tell: a swing goes to one side of it.)
    this.news.push({ t: 'swing', id: p.id, facing: round(facing), ...(isLeap && { isLeap }) })
    if (!p.isTireless) strain(p.stamina, swingCost(w) * (isLeap ? SWING.leapCost : 1) * effort(p).value), this.tellStamina(p)
    const k = melee(p, isTired).value * (isLeap ? 1 + w.leap : 1)
    const isCarStruck = !p.inside && this.traffic.struckBy(p, facing, w, k)
    const isHit = !!this.horde.swing(p, facing, w, k, isLeap) || isCarStruck
    if (isLeap) this.news.push({ t: 'leapt', id: p.id, facing: round(facing), isHit })
    if (isLeap && !isHit) p.staggersUntil = this.time + SWING.leapStaggerS
    if (!isHit || w === FISTS) return
    // A blow that lands wears it.
    const stack = p.pack[p.hand]!
    if (stack.left === undefined || --stack.left > 0) return this.ownNew(p)
    p.pack[p.hand] = null
    this.no(p, 'weat.no.broken', { thing: [`weat.gear.${stack.kind}`] })
    this.packNew(p)
  }
  /** `isHeld`: the trigger is still held from the shot before, and fires an automatic one only. */
  private shoot(p: Here, facing: number, aim?: CarAim, rise?: number, isHeld?: boolean) {
    const g = gunAt(p.pack, p.hand)
    if (!g || (isHeld && !g.isAutomatic) || !isFiniteAll(facing) || p.reload || this.isStaggering(p) || this.time - p.swungAt < g.everyS * EARLY_K - SHOT_EARLY_S) return
    const stack = p.pack[p.hand]!
    if (!stack.loaded && !p.hasEndlessRounds) return this.reload(p)
    p.swungAt = Math.max(this.time, p.swungAt + g.everyS * EARLY_K)
    this.stopUse(p)
    this.attacks(p)
    p.facing = facing
    p.isMoved = true
    if (p.hasEndlessRounds) stack.loaded ||= g.holds
    else stack.loaded!--
    // (At a place of a car, wherever that is by now.)
    const car = aim && isFiniteAll(aim.along, aim.across, aim.high) && !p.inside ? this.traffic.all.get(aim.car) : undefined
    const room = p.inside && planOf(p.inside.place)
    const isAtRange = !!room && roomZoneAt(room, p.inside!.slot, p) === 'range'
    const within = (v: number | undefined, most: number) => (isFiniteAll(v) ? Math.max(-most, Math.min(most, v!)) : 0)
    const way = car ? wayToCar(p, car, aim!) : { facing, rise: within(rise, this.eyeOf(p) ? EYE_RISE_MOST : RISE_MOST) }
    // (Their barrel points a little aside of it: they walk, or it kicks.)
    if (car) (way.facing += within(aim!.aside, ASIDE_MOST)), (way.rise += within(aim!.lift, ASIDE_MOST))
    facing = way.facing
    const ends = this.horde.shoot(p, facing, { ...g, damage: g.damage * might(p).value, ...(isAtRange && { range: Math.max(RANGE_M, g.range) }) }, strayNow(p, this.speedOf(p)), way.rise, room ? this.sightOf(p.inside!.slot, room) : undefined, !!p.air)
    if (isAtRange) {
      const papers = this.papers.shot(p.inside!.slot, { x: p.x, y: p.y + MUZZLE_H, z: p.z }, ends)
      if (papers.length) this.news.push({ t: 'papers', slot: p.inside!.slot, papers })
    }
    this.staff.heard(p)
    this.news.push({ t: 'shoots', id: p.id, kind: stack.kind as GunKind, facing: round(facing), ends: ends.map((e) => [round(e.x), round(e.y), round(e.z)]), ...(g.recoil !== GUNS[stack.kind as GunKind].recoil && { recoil: round(g.recoil) }), ...(g.feed === 'clip' && !stack.loaded && { isClipOut: true }) })
    if (stack.left === undefined || --stack.left > 0) return this.ownNew(p)
    p.pack[p.hand] = null
    this.no(p, 'weat.no.broken', { thing: [`weat.gear.${stack.kind}`] })
    this.packNew(p)
  }
  /** How fast they go over the ground (m/s). */
  private speedOf(p: Here) {
    if (p.goes && p.goes.unsaid < UNSAID_MOST && !p.isFolk) return p.goes.v
    return p.isRunning || p.goes ? WALK.v * WALK.runTimes : p.isMoving ? WALK.v : 0
  }
  /** Whoever drives the car they have a gun on sees it, near enough. */
  private holdUp(p: Here) {
    if (p.aimsAt === null) return
    const c = this.traffic.all.get(p.aimsAt)
    if (!c || p.inside || !gunAt(p.pack, p.hand) || Math.hypot(c.x - p.x, c.z - p.z) > HOLD_UP_R * 1.3) return void (p.aimsAt = null)
    if (this.isFloored(p) || Math.hypot(c.x - p.x, c.z - p.z) > HOLD_UP_R) return
    this.attacks(p)
    this.traffic.aimedAt(c.id, p.id)
  }
  /** Begun; done once its time is up, if they still have it in hand (`live`). */
  private reload(p: Here) {
    const g = gunAt(p.pack, p.hand)
    if (!g || p.reload || p.pack[p.hand]!.loaded! >= g.holds) return
    if (p.hasEndlessRounds) return this.fill(p, p.hand)
    // (With none left the page shows it by itself, play.ts.)
    if (!countOf(p.pack, g.ammo)) return
    this.stopUse(p)
    const s = round(g.reloadS * reloading(p).value)
    p.reload = { slot: p.hand, stack: p.pack[p.hand]!, at: this.time + s }
    const { loaded } = p.pack[p.hand]!
    this.news.push({ t: 'reloads', id: p.id, slot: p.hand, s, n: Math.min(g.holds - loaded!, countOf(p.pack, g.ammo)), ...(!loaded && { isEmpty: true }) })
  }
  private reloaded(p: Here) {
    const { slot, stack, at } = p.reload!
    if (slot !== p.hand || p.pack[slot] !== stack) return void (p.reload = null)
    if (this.time < at) return
    p.reload = null
    this.fill(p, slot)
  }
  private fill(p: Here, slot: number) {
    if (p.hasEndlessRounds) p.pack[slot]!.loaded = gunAt(p.pack, slot)!.holds
    else load(p.pack, slot)
    this.packNew(p)
  }
  /** One of what is in a place of the pack, begun to be eaten or put to use: it takes its time, and only then does it do anything or is it gone. A blow, a swing or something else taken in hand breaks it off. */
  private use(p: Here, slot: number) {
    const s = isSlot(slot) && p.pack[slot]
    if (!s || this.uses.get(p.id)?.stack === s || this.time - p.usedAt < USE_EVERY_S) return
    const gear = gearIn(s)
    if (gear.is === 'clothing') return this.wear(p, slot)
    if (!isRemedy(gear)) return
    // (Medicine is not wasted; one eats and drinks as one likes.)
    if (gear.is === 'medicine' && !gear.gives && !gear.cures?.some((k) => k in p.effects) && !(gear.health && p.health < healthMost(p).value)) return this.no(p, 'weat.no.noNeed', { thing: [`weat.gear.${s.kind}`] })
    this.stopUse(p)
    p.reload = null
    p.usedAt = this.time
    p.isRunning = false
    const use = { slot, stack: s, from: this.time, at: this.time + gear.takesS }
    this.uses.set(p.id, use)
    this.news.push(this.usesOf(p.id, use))
  }
  private usesOf = (id: string, u: Use): Uses => ({ t: 'uses', id, kind: u.stack.kind, slot: u.slot, s: round(u.at - u.from), goneS: round(this.time - u.from) })
  private stopUse(p: Here, isDone = false) {
    if (this.uses.delete(p.id)) this.news.push({ t: 'used', id: p.id, isDone })
  }
  /** Goes on with it; done, it does what it does. (Moved, thrown away or gone, there is nothing to go on with.) */
  private useOn(p: Here) {
    const u = this.uses.get(p.id)
    if (!u) return
    const { slot, stack: s } = u
    const gear = gearIn(s)
    if (p.pack[slot] !== s || !isRemedy(gear)) return this.stopUse(p)
    if (this.time < u.at) return
    const cures = (gear.cures ?? []).filter((k) => k in p.effects)
    const isBad = isSpoiled(s, this.now())
    const k = isBad ? SPOILED.gives : 1
    addStamina(p.stamina, gear.stamina * k)
    if (!isBad) {
      for (const e of cures) delete p.effects[e]
      for (const [e, seconds] of Object.entries(gear.gives ?? {}) as [EffectKind, number][]) give(p.effects, e, seconds, p.spans, gear.powers?.[e], (p.powers ??= {}))
    } else if (this.rnd() < SPOILED.chance) give(p.effects, 'poison', 0, p.spans)
    // (After what it cures: the most health goes by that.)
    p.health = Math.min(healthMost(p).value, p.health + gear.health * k)
    takeOne(p.pack, slot)
    p.isMoved = true
    this.tellStamina(p)
    this.packNew(p)
    this.stopUse(p, true)
  }
  private settleIn(p: Here, fixture: string, how: Rest) {
    this.stopUse(p)
    this.setDown(p)
    Object.assign(p, { reload: null, isMoving: false, isRunning: false })
    this.resting.set(p.id, { fixture, how, s: 0, isFull: isRested(p.stamina) })
    this.say(p.id, { t: 'rests', fixture, how, ...(how === 'lie' && { at: { x: round(p.x), z: round(p.z) } }) })
    this.news.push({ t: 'settles', id: p.id, on: { fixture, how } })
  }
  /** Theirs to choose once. */
  private chooseLook(p: Here, gender: unknown, look: unknown) {
    const chosen = lookFrom(look)
    if (p.look || !chosen || !isGender(gender)) return
    p.gender ??= gender
    p.look = chosen
    this.ownNew(p)
  }
  private becomes(p: Here, gender: Gender) {
    p.gender = gender
    this.ownNew(p)
    if (!p.isComing) this.news.push({ t: 'gender', id: p.id, gender })
  }
  /** Under the knife from now on: they are by the bed they are to come to in. */
  private operate(p: Here, what: Surgery) {
    const coins = beginSurgery(p, what, this.now())
    if (coins === null) return this.no(p, 'weat.no.coins')
    this.note(p, { is: 'coins', coins: -coins, by: isGender(what) ? { why: 'surgery' } : { why: 'treatment', what } })
    const bed = this.bedBy(p)
    if (bed) Object.assign(p, bed.at, { isMoved: true })
    this.ownNew(p)
    this.layOut(p)
  }
  /** On the table, for all to see; or, with someone else on it, in their bed. */
  private layOut(p: Here) {
    const table = this.tableBy(p)
    const isTaken = [...this.resting].some(([id, r]) => id !== p.id && r.fixture === table?.id && this.players.get(id)?.inside?.slot === p.inside?.slot)
    const on = isTaken ? this.bedBy(p) : table
    if (on) this.settleIn(p, on.id, 'surgery')
  }
  private tableBy(p: Here) {
    const table = this.indoors.planFor(p)?.fixtures.find((f) => f.kind === 'surgery')
    return table && { id: table.id, ...spotsOf(table, originOf(p.inside!.slot))[0] }
  }
  private bedBy(p: Here) {
    const plan = this.indoors.planFor(p)
    return plan ? bedNear(plan, p.inside!.slot, p, this.everyone().filter((o) => o !== p)) : null
  }
  /** The surgery is over: they come to in their bed. */
  private comeTo(p: Here) {
    const { what } = p.surgery!
    endSurgery(p)
    this.ownNew(p)
    this.arise(p)
    if (isGender(what)) this.becomes(p, what)
    const bed = this.bedBy(p)
    if (bed) this.settleIn(p, bed.id, 'lie')
  }
  /** From a sleep or a seat, with as much of their stamina as has come back. */
  private arise(p: Here, isRested = false) {
    if (p.surgery || !this.resting.delete(p.id)) return
    this.tellStamina(p)
    this.dirty.add(`player:${p.id}`)
    this.say(p.id, { t: 'gotUp', isRested })
    this.news.push({ t: 'settles', id: p.id, on: null })
  }
  /** What is in a place of the pack put on; what was worn there goes in its stead. */
  private wear(p: Here, slot: number) {
    const s = isSlot(slot) && p.pack[slot]
    if (!s || !isClothing(s.kind)) return
    const { place } = CLOTHES[s.kind]
    const was = this.wornStack(p, place)
    p.worn = { ...p.worn, [place]: s.kind }
    p.wornLeft = { ...p.wornLeft, [place]: s.left }
    p.pack[slot] = was
    this.wornNew(p)
  }
  /** What is worn there taken off, into that place of the pack if it is empty; another thing for the same part of the body there is put on in its stead. */
  private undress(p: Here, place: unknown, slot: unknown) {
    const at = WEAR_PLACES.find((q) => q === place)
    const was = at && this.wornStack(p, at)
    if (!was) return
    const there = isSlot(slot) ? p.pack[slot] : null
    if (there && isClothing(there.kind) && CLOTHES[there.kind].place === at) return this.wear(p, slot as number)
    if (isSlot(slot) && !there) p.pack[slot] = was
    else if (addToPack(p.pack, was)) return this.no(p, 'weat.no.packFull')
    this.unworn(p, [at])
    this.wornNew(p)
  }
  /** What is worn there, as it goes into a pack. */
  private wornStack(p: Here, place: WearPlace): Stack | null {
    const kind = p.worn[place]
    const left = p.wornLeft?.[place]
    return kind ? { ...newStack(kind, this.now()), ...(left !== undefined && { left }) } : null
  }
  /** No longer worn. */
  private unworn(p: Here, places: readonly WearPlace[]) {
    const isOn = ([place]: [string, unknown]) => !places.includes(place as WearPlace)
    p.worn = Object.fromEntries(Object.entries(p.worn).filter(isOn))
    p.wornLeft = Object.fromEntries(Object.entries(p.wornLeft ?? {}).filter(isOn))
  }
  private wornNew(p: Here) {
    this.packNew(p)
    this.news.push({ t: 'wears', id: p.id, worn: p.worn })
  }

  /** One of their points put on an attribute. */
  private improve(p: Here, attribute: unknown) {
    if (!isAttribute(attribute) || freePoints(p.xp, p.points) < 1) return
    const n = p.points[attribute] ?? 0
    if (n >= POINTS_MAX) return
    const was = healthMost(p).value
    p.points = { ...p.points, [attribute]: n + 1 }
    p.health += healthMost(p).value - was
    p.isMoved = true
    this.ownNew(p)
  }
  /** All their points to put somewhere again: at home, for coins. */
  private resetPoints(p: Here) {
    const cost = resetCost(p.points)
    if (!cost || !this.indoors.planFor(p)?.isPrivate) return
    if (p.coins < cost) return this.no(p, 'weat.no.coins')
    p.coins -= cost
    this.note(p, { is: 'coins', coins: -cost, by: { why: 'points' } })
    p.points = {}
    p.health = Math.min(p.health, healthMost(p).value)
    p.isMoved = true
    this.ownNew(p)
  }

  private discard(p: Here, slot: number) {
    const s = isSlot(slot) && p.pack[slot]
    if (!s) return
    p.pack[slot] = null
    const [x, z] = DISCARD_WAYS.map((way) => [p.x + Math.sin(p.facing + way) * DISCARD_R, p.z + Math.cos(p.facing + way) * DISCARD_R]).find(([x, z]) => this.isOpenTo(p, x, z)) ?? [p.x, p.z]
    this.lay(s, x, p.y, z).by = p.id
    this.packNew(p)
  }
  /** Whether a thing let go of there comes to lie at (x, z): not behind a wall nor over an edge. */
  private isOpenTo(at: { x: number; y: number; z: number }, x: number, z: number) {
    if (this.grid.isBlocked(Math.min(x, at.x) - 0.1, at.y + 0.6, Math.min(z, at.z) - 0.1, Math.max(x, at.x) + 0.1, at.y + 1, Math.max(z, at.z) + 0.1)) return false
    return Math.abs(this.grid.floorUnder(x, z, at.y + 1) - this.grid.floorUnder(at.x, at.z, at.y + 1)) < 1
  }
  /** Something laid on the ground at about (x, z). */
  private lay(stack: Laid, x: number, y: number, z: number, of?: string): Lying {
    const lying: Lying = { id: this.ids++, kind: stack.kind, n: stack.n, x: round(x), y: round(this.grid.floorUnder(x, z, y + 1)), z: round(z), stack, laidAt: this.now(), from: this.time + PICK_AFTER_S, of }
    this.drops.set(lying.id, lying)
    this.dirty.add(`drop:${lying.id}`)
    this.news.push({ t: 'drop', drop: dropInfo(lying) })
    if (this.drops.size > DROPS_MAX) this.unlay(this.drops.values().next().value!)
    return lying
  }
  private unlay({ id, of }: Lying, by?: string) {
    this.drops.delete(id)
    this.dirty.add(`drop:${id}`)
    this.news.push({ t: 'dropGone', id, by })
    const p = of && this.players.get(of)
    if (p && p.fellAt && !this.isLeftAt(p)) (p.fellAt = null), this.ownNew(p)
  }
  private isOver = (d: Lying) => this.now() >= d.laidAt + liesMs()
  /** Whether anything of theirs still lies where they last fell: there is nothing to go back for otherwise, and the place is told of no more. */
  private isLeftAt = ({ id, fellAt }: Pick<Player, 'id' | 'fellAt'>) => !!fellAt && [...this.drops.values()].some((d) => d.of === id && !this.isOver(d) && Math.hypot(d.x - fellAt.x, d.z - fellAt.z) < BACK_R)
  /** Something kept, on the ground again where it lay. */
  private relay(id: number, { stack, x, y, z, laidAt, of }: LyingKept, isSameLand: boolean) {
    const at = isSameLand ? { x, y, z } : this.outdoors({ x, y, z })
    this.drops.set(id, { id, kind: stack.kind, n: stack.n, x: round(at.x), y: isSameLand ? y : round(this.grid.floorUnder(at.x, at.z, at.y + 1)), z: round(at.z), stack, laidAt: laidAt ?? this.now(), from: 0, of })
    if (!isSameLand || laidAt === undefined) this.dirty.add(`drop:${id}`)
  }
  /** All that is on someone who falls, what they wear too, on the ground round where they are (in a room, outside its door), for whoever comes for it; they have what one begins with. What they keep at home stays there. */
  private spill(p: Here) {
    const isStaff = this.staff.all.has(p.id)
    const all: Laid[] = [...(isStaff ? this.staff.leaves(p) : p.pack.filter((s) => s !== null)), ...WEAR_PLACES.flatMap((place) => this.wornStack(p, place) ?? [])]
    if (p.coins) all.unshift({ kind: 'coins', n: p.coins })
    // (Fallen in a room, before the door they came in by.)
    const at = (!isStaff && p.inside?.out) || p
    all.forEach((stack, i) => {
      // (Each a little farther round than the last.)
      const r = i && 0.3 + Math.sqrt(i) * 0.3
      const [x, z] = [at.x + Math.cos(i * 2.4) * r, at.z + Math.sin(i * 2.4) * r]
      this.lay(stack, ...(this.isOpenTo(at, x, z) ? ([x, at.y, z] as const) : ([at.x, at.y, at.z] as const)), p.id)
    })
    Object.assign(p, { pack: newPack(this.now()), hand: 0, coins: 0, worn: {}, wornLeft: {}, reload: null })
    this.wornNew(p)
    this.isMarked = true
  }
  /** Takes up what there is room for; how much of it is left. */
  private take(p: Here, stack: Laid) {
    if (stack.kind !== 'coins') return addToPack(p.pack, stack)
    p.coins += stack.n
    this.note(p, { is: 'coins', coins: stack.n, by: { why: 'found' } })
    return 0
  }
  private pickUp() {
    for (const d of [...this.drops.values()]) {
      if (this.isOver(d)) {
        this.unlay(d)
        continue
      }
      const near = this.standing().filter((q) => Math.hypot(q.x - d.x, q.z - d.z) < PICK_R && Math.abs(q.y - d.y) < 1.5)
      // (Whoever threw it away takes it up again only once they have gone from it.)
      if (d.by && !near.some((q) => q.id === d.by)) d.by = undefined
      const p = this.time >= d.from && near.find((q) => q.id !== d.by)
      const left = p ? this.take(p, d.stack) : d.stack.n
      if (!p || left === d.stack.n) continue
      this.packNew(p)
      if (!left) {
        this.unlay(d, p.id)
        continue
      }
      // (No room for all of it: the rest lies on.)
      if (d.kind !== 'coins') this.say(p.id, { t: 'got', kind: d.kind, n: d.stack.n - left, q: dropInfo(d).q, x: d.x, y: d.y, z: d.z })
      d.stack.n = d.n = left
      this.dirty.add(`drop:${d.id}`)
      this.news.push({ t: 'dropGone', id: d.id }, { t: 'drop', drop: dropInfo(d) })
    }
  }
  /** Coins paid them, for an errand done or a thing sold. */
  private earn(p: Here, coins: number, by: CoinsBy) {
    this.note(p, { is: 'coins', coins, by })
    p.coins += coins
    p.life.coins += coins
    this.say(p.id, { t: 'got', coins, x: round(p.x), y: round(p.y), z: round(p.z) })
    this.dirty.add(`player:${p.id}`)
    this.ownNew(p)
  }
  /** The errand they are on is another, or farther on (null: as it was); all of it done, the way back is marked. */
  private errandNew(p: Here, errand: Errand | null) {
    if (!errand) return
    p.errand = errand
    this.dirty.add(`player:${p.id}`)
    this.ownNew(p)
    const back = wayBack(errand, p.pack, this.now())
    if (back) this.mark(p, back)
  }
  private quit(p: Here, what: unknown) {
    if (what === 'work') quitWork(p)
    else if (what === 'errand' && p.errand) (p.errand = null), this.mark(p, null)
    this.dirty.add(`player:${p.id}`)
    this.ownNew(p)
  }
  /** What they take to another place for an errand is lost: they have fallen, or are elsewhere at once. */
  private loseCarried(p: Here) {
    if (p.errand?.is !== 'carry') return
    p.errand = null
    this.mark(p, null)
  }
  /** So much experience more. */
  private learn(p: Here | undefined, xp: number) {
    if (!p) return
    const was = healthMost(p).value
    p.xp = Math.min(xpMost(), p.xp + xp)
    // (What a level adds, they have at once.)
    const more = healthMost(p).value - was
    if (more) (p.health += more), (p.isMoved = true)
    this.ownNew(p)
  }
  /** A robot is dead: what it is worth to whoever did it, with so much more experience, and what it had on it on the ground. */
  private slain(z: Robot, by: string | null, moreXp = 0) {
    // (What the combat centre's guards kill leaves nothing: no one lives off them.)
    if (by && this.guards.all.has(by)) return
    const p = by && this.players.get(by)
    // (Nor do those that hold the wall round the land: there is no end to them.)
    if (z.post) return p ? this.met(p, [`robot:${z.kind}`]) : undefined
    if (p) {
      const day = this.today()
      this.killed = { day, n: this.killed.day === day ? this.killed.n + 1 : 1 }
      this.dirty.add('killed')
      const share = shareOf(levelOf(p.xp).level, z.level)
      this.learn(p, xpOf(z.kind, z.level, levelOf(p.xp).level, moreXp))
      if (z.zone && isCounted(share)) this.zones.count(z.zone, p.id)
      p.life.slain++
      this.ownNew(p)
      this.errandNew(p, afterKill(p, p.inside?.out ?? p))
      this.met(p, [`robot:${z.kind}`])
    }
    for (const [i, stack] of dropsOf(z.kind, this.now(), this.rnd, z.level).entries()) this.lay(stack, z.x + (i % 2) * 0.35, z.y, z.z + (i > 1 ? 0.35 : 0))
  }
  private give(p: Here, effect: EffectKind, s: number) {
    if (p.isSafe || p.isDown || isProof(p.effects) || isGuarded(p)) return
    give(p.effects, effect, s, p.spans)
    this.ownNew(p)
  }
  private tellStamina(p: Here) {
    p.toldStamina = p.stamina.left
    this.say(p.id, { t: 'stamina', left: round(p.stamina.left), most: round(p.stamina.most), full: p.stamina.full, isTired: p.stamina.isTired })
  }
  /** What a second does to someone: their stamina, and what they are under. */
  private live(p: Here, dt: number) {
    if (p.surgery) return this.now() >= p.surgery.until ? this.comeTo(p) : undefined
    this.useOn(p)
    const isHeard = this.time - p.heardAt <= HEARD_S
    if (!isHeard) p.isRunning = false
    const gait: Gait = p.isRunning ? 'run' : p.isMoving && isHeard ? 'walk' : 'stand'
    const plan = this.indoors.planFor(p)
    const resting = this.resting.get(p.id)
    if (growTo(p.stamina, staminaMost(p).value)) this.tellStamina(p)
    if (resting?.how === 'sit') sitOn(p.stamina, dt)
    if (resting?.how === 'sleep') {
      sleepOn(p.stamina, resting.s, dt)
      resting.s += dt
      if (!resting.isFull && isRested(p.stamina)) this.arise(p, true)
    } else if (p.isTreading && p.drives !== null && !p.isTireless) this.treads(p, this.traffic.all.get(p.drives), dt)
    else if (!p.isTireless) spend(p.stamina, gait, dt, rest(p, plan?.rests).value, stepEffort(p).value)
    if (Math.floor(this.time / STAMINA_EVERY_S) !== Math.floor((this.time - dt) / STAMINA_EVERY_S) && Math.abs(p.stamina.left - p.toldStamina) > 0.5) this.tellStamina(p)
    const most = healthMost(p).value
    if (p.health > most) (p.health = most), this.ownNew(p), (p.isMoved = true)
    const heals = healsIn(plan, resting?.how)
    if (heals && p.health < most) {
      const was = Math.ceil(p.health)
      p.health = Math.min(most, p.health + healsHere(p, heals) * dt)
      if (Math.ceil(p.health) !== was) this.ownNew(p), (p.isMoved = true)
    }
    const isCaught = p.drives === null && p.under === null && isInWire(this.grid, p)
    if (isCaught && !('wire' in p.effects)) this.give(p, 'wire', 0)
    else if (!isCaught && 'wire' in p.effects) delete p.effects.wire, this.ownNew(p)
    for (const k of EFFECT_KINDS) {
      const left = p.effects[k]
      if (left === undefined) continue
      const effect = effectOf(k)
      if (effect.everyS) {
        if (isBiteDue(effect, this.time, dt)) this.hurt(p, -healthRate(p, k) * effect.everyS, { what: 'effect', effect: k, by: null })
        if (p.isDown) return
        continue
      }
      const rate = healthRate(p, k)
      const was = Math.ceil(p.health)
      if (rate > 0) p.health = Math.min(most, p.health + rate * dt)
      else if (rate && !p.isSafe) p.health += rate * dt
      if (p.health <= 0) return this.hurt(p, 1, { what: 'effect', effect: k, by: null })
      if (Math.ceil(p.health) !== was) this.ownNew(p), (p.isMoved = true)
      if (left === null) continue
      if (left > (p.spans?.[k] ?? 0)) (p.spans ??= {})[k] = left
      p.effects[k] = left - dt
      if (left > dt) continue
      delete p.effects[k]
      this.ownNew(p)
    }
  }

  /** The pedals trodden, or a scooter pushed. */
  private treads(p: Here, c: Car | undefined, dt: number) {
    const bike = c && bikeOf(c.look)
    if (bike && RIDES[bike].effort) exert(p.stamina, rideEffort(bike, c.v, c.tilt, c.fuel) * dt * stepEffort(p).value)
  }
  private ownNew(p: Here) {
    if (p.isFolk) return
    p.isOwnNew = true
    this.dirty.add(`player:${p.id}`)
    this.met(p, metBy({ ...p, effects: withWeakness(p.effects), store: undefined }))
  }
  private met(p: Here, entries: readonly CodexEntry[]) {
    const fresh = meet(p.codex, entries)
    if (fresh.length) this.say(p.id, { t: 'met', entries: fresh })
  }

  private dig(p: Here, m: Extract<ToWorld, { t: 'dig' }>) {
    if (![m.x, m.y, m.z].every(Number.isInteger) || this.time - p.dugAt < DIG_EVERY_S) return
    const t = m.body === undefined ? null : this.tablets.get(String(m.body))
    if (m.body !== undefined && !t?.body) return
    const [x, y, z] = t ? [t.body!.x + m.x, t.body!.y + m.y, t.body!.z + m.z] : [m.x, m.y, m.z]
    const piece = t?.body!.pieces.find((q) => q[0] === m.x && q[1] === m.y && q[2] === m.z)
    const cell = t ? (piece?.[3] ?? 0) : this.grid.get(m.x, m.y, m.z)
    const kind = kindOf(cell)
    if (!kind || !canReach(this.grid, p, x, y, z) || kind === 'tablet') return
    if (!t && m.y === 0) return this.no(p, 'weat.no.noDigging')
    p.dugAt = this.time
    const key = t ? `${t.id}:${m.x},${m.y},${m.z}` : String(indexOf(m.x, m.y, m.z))
    const was = this.hits.get(key)
    const n = was && this.time - was.at < HITS_KEPT_S ? was.n + 1 : 1
    if (n < hitsOf(kind)) {
      this.hits.set(key, { n, at: this.time })
      this.news.push({ t: 'struck', x: round(x), y: round(y), z: round(z), cell })
      return
    }
    this.hits.delete(key)
    addTo(p.bag, givesOf(kind))
    p.life.dug++
    this.ownNew(p)
    if (t) this.lose(t, new Set([piece!]))
    else this.setCell(m.x, m.y, m.z, 0)
  }

  private put(p: Here, m: Extract<ToWorld, { t: 'put' }>) {
    const { x, y, z, cell } = m
    if (![x, y, z].every(Number.isInteger) || !isInside(x, y, z) || y < 1 || !isCell(cell)) return
    const kind = kindOf(cell)!
    if (isGrowth(kind) || !canReach(this.grid, p, x, y, z)) return
    const there = this.grid.get(x, y, z)
    if (there && heightOf(there)) return
    if (heightOf(cell) && this.standing().some((q) => Math.abs(q.x - x - 0.5) < 0.5 + PLAYER_R - 0.02 && Math.abs(q.z - z - 0.5) < 0.5 + PLAYER_R - 0.02 && q.y < y + 1 && q.y + PLAYER_H > y)) return this.no(p, 'weat.no.someoneHere')
    if (this.bodyAt(x + 0.01, y + 0.01, z + 0.01, x + 0.99, y + 0.99, z + 0.99)) return this.no(p, 'weat.no.machineHere')
    const lack = lackOf(p.bag, costOf(kind))
    if (lack) return this.no(p, 'weat.no.lacking', { things: bagText(lack) })
    if (kind === 'tablet' && this.tablets.size >= TABLETS_MAX) return this.no(p, 'weat.no.stonesFull')
    addTo(p.bag, costOf(kind), -1)
    p.life.put++
    this.ownNew(p)
    this.setCell(x, y, z, cell)
    if (kind === 'tablet') this.addTablet(x, y, z, p)
  }

  private throwBomb(p: Here, m: Extract<ToWorld, { t: 'bomb' }>) {
    if (p.bombs < 1 || !isFiniteAll(m.x, m.y, m.z)) return
    if (p.bombs === BOMBS_MAX) p.bombAt = this.time
    p.bombs--
    this.ownNew(p)
    // To where it is thrown, or as far that way as it goes; and no farther than there is room on its way, a low arc.
    const from = [p.x, p.y + CHEST_H, p.z] as const
    const way = [m.x - from[0], m.y - from[1], m.z - from[2]]
    const asked = Math.hypot(...way)
    const far = Math.min(asked, THROW_REACH)
    const steps = Math.ceil(far / 0.25)
    let [x, y, z] = from as readonly number[]
    for (let i = 1; i <= steps; i++) {
      const [k, s] = [i / steps, ((i / steps) * far) / asked]
      const [nx, ny, nz] = [from[0] + way[0] * s, from[1] + way[1] * s + THROW_LIFT * far * 4 * k * (1 - k), from[2] + way[2] * s]
      if (this.grid.isBlocked(nx - 0.2, ny, nz - 0.2, nx + 0.2, ny + 0.4, nz + 0.2)) break
      ;[x, y, z] = [nx, ny, nz]
    }
    this.addBomb(x, y, z, FUSE_S, BOMB_BLAST_R, p.id, 'bomb', from)
  }
  private addBomb(x: number, y: number, z: number, fuse: number, r: number, by: string | null, what: Cause['what'], from: readonly [number, number, number] = [x, y, z]) {
    const b: Bomb = { id: `b${this.ids++}`, x, y, z, vy: 0, at: this.time + fuse, r, by, what }
    this.bombs.push(b)
    if (fuse > 0.5) this.news.push({ t: 'bomb', id: b.id, x: round(x), y: round(this.grid.floorUnder(x, z, y)), z: round(z), fuse, from: [round(from[0]), round(from[1]), round(from[2])] })
  }

  /** Nothing harms them now. */
  private isSpared = (p: Here) => p.isSafe || !!p.surgery || p.isDown || isProof(p.effects) || isGuarded(p) || this.time < p.rideUntil
  /** Struck from without: what they wear takes off some of it, and armour is the worse for it. */
  private blow(p: Here, damage: number, cause: Cause, is?: 'critical') {
    if (damage <= 0 || this.isSpared(p)) return
    const taken = damage * (1 - guard(p).value)
    this.wearOut(p, damage)
    this.hurt(p, taken, cause, is)
  }
  /** The armour on them stands so much harm less; what has nothing left is broken, and gone. (What the world's own people wear falls to whoever struck them down, all but broken at the worst.) */
  private wearOut(p: Here, damage: number) {
    const left = leftAfter(damage, p.worn, p.wornLeft)
    const places = Object.keys(left) as WearPlace[]
    if (!places.length) return
    if (p.isFolk) for (const place of places) left[place] = Math.max(1, left[place]!)
    p.wornLeft = left
    this.ownNew(p)
    const broken = places.filter((place) => !left[place])
    if (!broken.length) return
    for (const place of broken) this.no(p, 'weat.no.broken', { thing: [`weat.gear.${p.worn[place]!}`] })
    this.unworn(p, broken)
    this.wornNew(p)
  }
  private hurt(p: Here, damage: number, cause: Cause, is?: 'critical') {
    if (damage <= 0 || this.isSpared(p)) return
    const taken = OF_BODY.has(cause.what) ? damage * bodyTimes(p) : damage
    const at = { x: round(p.x), y: round(p.y), z: round(p.z) }
    this.news.push({ t: 'hurt', id: p.id, ...at, damage: Math.ceil(Math.max(1, Math.min(taken, p.health))), ...(cause.what === 'player' && { by: cause.by!.id }), ...(is && { is }) })
    p.health -= taken
    if (cause.what !== 'effect' && cause.what !== 'fall') p.foughtAt = this.time
    // (Bleeding, one can still put on a bandage.)
    if (cause.what !== 'effect' || p.health <= 0) this.stopUse(p), this.arise(p)
    this.ownNew(p)
    p.isMoved = true
    if (p.health > 0) return this.maim(p, damage, cause)
    this.news.push({ t: 'died', id: p.id, ...at, cause: is ? { ...cause, is } : cause })
    this.letGo(p.id)
    this.freeing.delete(p.id)
    const by = cause.by && cause.by.id !== p.id && this.players.get(cause.by.id)
    this.staff.fell(p.id)
    if (by && !p.isFolk) by.life.felled++, this.note(by, { is: 'felled', who: { id: p.id, name: p.name } }), this.dirty.add(`player:${by.id}`)
    const life = { ...p.life, s: Math.floor(p.life.s) }
    this.alight(p, 'stands')
    this.setDown(p)
    if (p.coins) this.note(p, { is: 'coins', coins: -p.coins, by: { why: 'lost' } })
    this.spill(p)
    this.loseCarried(p)
    if (p.isFolk) return void Object.assign(p, { isDown: true, isMoving: false, isRunning: false, under: null, reload: null })
    this.lying.set(p.id, { x: p.x, y: p.y, z: p.z, slot: p.inside?.slot ?? null })
    const from = p.inside?.out ?? p
    p.fellAt = { x: round(from.x), z: round(from.z) }
    this.note(p, { is: 'fell', cause, life, ...p.fellAt })
    if (!this.isLeftAt(p)) p.fellAt = null
    // (Kept as they will be, and where they will be up again; fallen in a room, near its door.)
    const place = riseNear(this.grid, this.openRoads, [...this.horde.all.values()], from, this.rnd) ?? this.homeOf(p)
    this.makeWhole(p)
    Object.assign(p, place, { isMoving: false, isRunning: false, isDown: true, under: null, flooredUntil: 0, life: newLife() })
    // (They stay down, and out of all harm, until their page has the place and asks: `rise`.)
    this.say(p.id, { t: 'fell', cause, life, at: { x: round(p.x), y: round(p.y), z: round(p.z) } })
  }
  /** Nothing ails them, and they have all the health and stamina there is. (The effects first: the most health goes by them.) */
  private makeWhole(p: Here) {
    p.effects = {}
    p.health = healthMost(p).value
    p.stamina = rested(staminaMost(p).value)
  }
  /** What so hard a blow may leave them with, but for what their clothes keep off. */
  private maim(p: Here, damage: number, { what, gear }: Cause) {
    if (p.isFolk) return
    for (const [k, chance] of gravesOf(gear && gearOf(gear).is === 'gun' ? 'gun' : what, damage)) if (this.rnd() < chance * (WOUNDS.has(k) ? 1 - coverOf(p.worn) : 1)) this.give(p, k, 0)
  }
  private isFloored = (p: Here) => p.under !== null || this.time < p.flooredUntil
  /** A car runs into them: thrown, they are farther on at once than they could walk; and off their feet for `downS`. */
  private ram(p: Here, damage: number, push: { x: number; z: number }, downS: number, cause: Cause = { what: 'car', by: null }) {
    // (Off what they ride, first.)
    if (p.drives !== null && !this.isInCar(p)) this.alight(p, 'stands')
    if (isGuarded(p)) return
    p.budget = BUDGET_MAX * p.pace
    if (downS) p.reload = null
    if (downS) p.flooredUntil = Math.max(p.flooredUntil, this.time + downS)
    this.news.push({ t: 'knocked', id: p.id, x: round(push.x), z: round(push.z), s: round(downS) })
    this.folk.struck(p.id, cause.by?.id ?? null, push, true)
    this.hurt(p, damage, cause)
  }
  /** Dragged under a car from now on, or let go of (null) and down for `s` more; whether they are. */
  private pin(id: string, car: number | null, s: number) {
    const p = this.someone(id)
    if (!p || p.isDown || (car !== null && (p.isSafe || p.heldBy || isGuarded(p)))) return false
    p.under = car
    p.flooredUntil = this.time + s
    p.budget = BUDGET_MAX * p.pace
    this.news.push({ t: 'under', id, car, s })
    return true
  }
  private drag(id: string, to: Point, damage: number, by: string | null) {
    const p = this.someone(id)
    if (!p || p.isDown || p.under === null) return false
    Object.assign(p, to, { isMoving: false, isRunning: false, isMoved: true, fallFrom: to.y, heardAt: this.time })
    if (!p.isFolk) this.dirty.add(`player:${id}`)
    this.hurt(p, damage, { what: 'car', by: this.nameOf(by) })
    return !p.isDown
  }
  private rise(p: Here) {
    p.isDown = false
    this.lying.delete(p.id)
    // (Something may have gone off there since.)
    this.placeAt(p, this.nearTo(p))
    this.horde.clear(p, ARRIVAL.clearR)
    this.tellStamina(p)
    this.shines(p)
  }
  /** Let be for a while, and all about them see the light on them. */
  private shines(p: Here, isFirst = false) {
    p.sparedUntil = this.time + ARRIVAL.proofS
    give(p.effects, 'proof', ARRIVAL.proofS, (p.spans ??= {}))
    this.ownNew(p)
    this.news.push({ t: 'rose', id: p.id, x: round(p.x), y: round(p.y), z: round(p.z), ...(isFirst && { isFirst }) })
  }

  // ── The land ──

  setCell(x: number, y: number, z: number, cell: number) {
    if (!isInside(x, y, z)) return
    const was = this.grid.get(x, y, z)
    if (was === cell) return
    this.grid.set(x, y, z, cell)
    this.changed.set(indexOf(x, y, z), cell)
    this.dirty.add(`chunk:${chunkOf(x, z)}`)
    if (cell) return
    // A car goes whole.
    if (isCar(kindOf(was))) {
      const [mx, mz] = middleOf(was)
      const [cx, cz] = [x + mx, z + mz]
      for (let i = cx - CAR_R; i <= cx + CAR_R; i++)
        for (let k = cz - CAR_R; k <= cz + CAR_R; k++) {
          const other = this.grid.get(i, y, k)
          const [dx, dz] = middleOf(other)
          if (isCar(kindOf(other)) && i + dx === cx && k + dz === cz) this.setCell(i, y, k, 0)
        }
    }
    // What grew on it goes with it.
    const above = kindOf(this.grid.get(x, y + 1, z))
    if (isPlant(above)) this.setCell(x, y + 1, z, 0)
  }

  /** The ground as it is now, seen through its scars. */
  private ground = () => groundReader({ chunk: this.land.chunk, fineOf: this.land.fineOf, scarOf: (c) => this.scars.get(c) ?? this.land.pitsOf?.(c) ?? null, get: (x, y, z) => this.grid.get(x, y, z) })
  /** An explosion's pit and dust left on the ground, for good. */
  private scar(x: number, y: number, z: number, pit: Pit) {
    // (A room's floor takes none; nor does the combat centre's ground, which is kept.)
    if (!isInside(x, y, z) || (!this.rules.isBuildable && isKeptGround(x, z, pit.r * PIT_CLEAR_K))) return
    const ground = this.ground()
    const squares = squaresOf(x, z, pit).filter((c) => {
      // (On top of a pit the land was made with.)
      const pits = this.land.pitsOf?.(c)
      const s = this.scars.get(c) ?? (pits ? { deep: pits.deep.slice(), dust: pits.dust.slice() } : newScar())
      if (!mark(s, c, ground, x, y, z, pit)) return false
      this.scars.set(c, s)
      return true
    })
    ease((c) => this.scars.get(c), x, z, pit)
    for (const c of squares) {
      this.scarred.add(c)
      this.dirty.add(`scar:${c}`)
      // (A page asks for the squares that are changed, and is told of both at once.)
      this.dirty.add(`chunk:${c}`)
      this.grid.chunk(c)
      this.lower(c, this.scars.get(c)!, ground)
      this.isMarked = true
    }
    for (const d of this.drops.values()) {
      const y = round(this.grid.floorUnder(d.x, d.z, d.y + 0.1))
      if (y === d.y) continue
      d.y = y
      this.dirty.add(`drop:${d.id}`)
      this.news.push({ t: 'dropGone', id: d.id }, { t: 'drop', drop: dropInfo(d) })
    }
  }
  /** Takes the cells of a square's ground down as low as its scar has it, with what grew there. */
  private lower(c: number, s: Scar, ground: GroundReader) {
    const [x0, z0] = cornerOf(c)
    for (let i = 0; i < CHUNK; i++)
      for (let k = 0; k < CHUNK; k++) {
        const deep = deepAt(s, i + 0.5, k + 0.5)
        const made = deep > 0 && ground.at(x0 + i, z0 + k)
        if (!made) continue
        const cells = lowered(made, deep)
        for (let y = 0; y < cells.length; y++) this.setCell(x0 + i, y, z0 + k, cells[y])
        if (deep > UPROOT_DEEP && isPlant(kindOf(this.grid.get(x0 + i, cells.length, z0 + k)))) this.setCell(x0 + i, cells.length, z0 + k, 0)
      }
  }
  /** The scars of an earlier make of this land, on the ground as it is now made. */
  private rescar() {
    if (!this.scars.size) return
    const ground = groundReader({ chunk: this.land.chunk, fineOf: this.land.fineOf, scarOf: () => null, get: (x, y, z) => this.land.chunk(chunkOf(x, z))[inChunk(x, y, z)] })
    for (const [c, s] of this.scars) {
      // (The combat centre's ground was put right: a pit from before runs out at its fences.)
      if (!this.rules.isBuildable) soften(s, c, (x, z) => Math.min(1, farFromBase(x, z) / PIT_FADE_M))
      hold(s, c, ground)
      this.dirty.add(`scar:${c}`)
      this.dirty.add(`chunk:${c}`)
      this.grid.chunk(c)
      this.lower(c, s, ground)
    }
  }

  /** An explosion: what is blown out of the land is gone for good, and the ground keeps its pit. */
  blast(x: number, y: number, z: number, r: number, by: string | null, cause: Cause, o: { force?: number; spares?: string } = {}) {
    this.news.push({ t: 'blast', x: round(x), y: round(y), z: round(z), r })
    const force = 10 * (o.force ?? 1)
    const strength = (d: number) => force * (1 - d / (r + 0.7))
    const won: Bag = {}
    const ground = this.rules.isBuildable ? null : this.ground()
    for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++)
      for (let k = Math.floor(z - r); k <= Math.floor(z + r); k++)
        for (let j = Math.max(1, Math.floor(y - r)); j <= Math.floor(y + r); j++) {
          const cell = this.grid.get(i, j, k)
          const kind = kindOf(cell)
          if (!kind || (ground && isKeptGround(i + 0.5, k + 0.5, 1))) continue
          // (The ground gets a pit, below.)
          if (ground && j < (ground.at(i, k)?.length ?? 0)) continue
          const d = Math.hypot(i + 0.5 - x, j + 0.5 - y, k + 0.5 - z)
          if (d > r + 0.4 || strength(d) < toughOf(kind)) continue
          this.setCell(i, j, k, 0)
          if (kind === 'powder') this.addBomb(i + 0.5, j + 0.5, k + 0.5, 0.12 + d * 0.05, POWDER_BLAST_R, by, 'powder')
          else if (kind === 'tablet') {
            const t = [...this.tablets.values()].find((t) => t.x === i && t.y === j && t.z === k)
            if (t) this.ruin(t), this.dropTablet(t)
          } else if (!ground && this.rnd() < 0.5) addTo(won, givesOf(kind))
          if (ground) this.isMarked = true
        }
    if (ground) this.scar(x, y, z, pitOf(r * (o.force ?? 1)))
    // What is blown out, half of it, is the bomber's.
    const bomber = by && this.players.get(by)
    if (bomber && Object.keys(won).length) addTo(bomber.bag, won), this.ownNew(bomber)
    for (const p of this.everyone()) {
      // (In a car, what gets to them comes through it.)
      if (this.isInCar(p) || this.isKept(p)) continue
      const d = Math.hypot(p.x - x, p.y + 0.5 - y, p.z - z)
      const k = blastAt(d, r, o.force)
      if (k <= 0) continue
      // (Thrown off their feet, away from it.)
      const far = Math.hypot(p.x - x, p.z - z) || 1
      if (k > BLAST_DOWN && !p.isSafe && !p.inside && !p.passing && this.time >= p.sparedUntil) this.ram(p, BLAST.people * k, { x: ((p.x - x) / far) * BLAST_V * k, z: ((p.z - z) / far) * BLAST_V * k }, 1.4 + k, cause)
      else this.hurt(p, BLAST.people * k, cause)
    }
    this.horde.blast(x, y, z, r, o.force ?? 1, by, { what: cause.what })
    this.traffic.blast(x, y, z, r, o.force ?? 1, by, cause.what)
    for (const s of this.sheep) if (!s.backAt && Math.hypot(s.x - x, s.y + 0.4 - y, s.z - z) < r * 0.9) this.killSheep(s)
    for (const t of [...this.tablets.values()]) {
      if (!t.body || t.id === o.spares) continue
      const b = t.body
      const lost = new Set(b.pieces.filter((q) => { const d = Math.hypot(b.x + q[0] + 0.5 - x, b.y + q[1] + 0.5 - y, b.z + q[2] + 0.5 - z); return d < r + 0.4 && strength(d) >= toughOf(kindOf(q[3])!) }))
      if (!lost.size) continue
      for (const q of lost) if (kindOf(q[3]) === 'powder') this.addBomb(b.x + q[0] + 0.5, b.y + q[1] + 0.5, b.z + q[2] + 0.5, 0.15, POWDER_BLAST_R, by, 'powder')
      t.heard.push({ name: 'hit', by: bomber ? this.seenPlayer(bomber) : undefined })
      this.lose(t, lost)
    }
  }

  // ── Code stones and their machines ──

  private addTablet(x: number, y: number, z: number, owner: { id: string; name: string }) {
    const t: Live = { id: `t${this.ids++}`, x, y, z, code: '', ownerId: owner.id, owner: owner.name, isOn: false, error: null, log: [], gravity: 1, speed: 1, body: null, run: null, errors: 0, heard: [], isNew: true }
    this.tablets.set(t.id, t)
    this.dirty.add(`tablet:${t.id}`)
    return t
  }
  private dropTablet(t: Live) {
    if (t.run) this.runner.end(t.run)
    this.tablets.delete(t.id)
    this.dirty.add(`tablet:${t.id}`)
    this.news.push({ t: 'tabletGone', id: t.id })
  }
  private tabletNew(t: Live) {
    t.isNew = true
    this.dirty.add(`tablet:${t.id}`)
  }
  private sayCode(p: Here, t: Live, isRun: boolean, error = t.error) {
    this.say(p.id, { t: 'code', id: t.id, code: t.code, owner: t.owner, isOn: t.isOn, error, log: t.log, isRun })
  }

  /** The machine taken apart, its materials to `to`; its code stopped. */
  private takeApart(t: Live, to: Here | null) {
    if (t.run) this.runner.end(t.run)
    t.run = null
    t.isOn = false
    t.error = null
    t.gravity = t.speed = 1
    if (t.body) {
      this.letGo(t.body.holding)
      if (to) addTo(to.bag, worthOf(t.body.pieces)), this.ownNew(to)
      t.body = null
    }
    this.tabletNew(t)
  }
  /** Its machine left without its stone: it comes down where it stands, part of the land. */
  private ruin(t: Live) {
    const b = t.body
    if (!b) return
    this.letGo(b.holding)
    t.body = null
    for (const q of [...b.pieces].sort((p, r) => p[1] - r[1])) this.settle(b.x + q[0], b.y + q[1], b.z + q[2], q[3])
  }
  /** A piece come loose at (x, y, z): it falls to the ground under it, and lies there. */
  private settle(x: number, y: number, z: number, cell: number) {
    const [i, k] = [Math.round(x), Math.round(z)]
    let j = Math.min(HEIGHT - 1, Math.max(1, Math.round(y)))
    while (j < HEIGHT && heightOf(this.grid.get(i, j, k))) j++
    while (j > 1 && !heightOf(this.grid.get(i, j - 1, k))) j--
    if (j < HEIGHT) this.setCell(i, j, k, cell)
  }
  /** Pieces gone from a machine: what they held up falls off. */
  private lose(t: Live, lost: Set<Piece>) {
    const b = t.body!
    const [body, ...loose] = bodiesOf(b.pieces.filter((q) => !lost.has(q)))
    b.pieces = body ?? []
    for (const part of loose) for (const q of part) this.settle(b.x + q[0], b.y + q[1], b.z + q[2], q[3])
    if (!body) this.letGo(b.holding), (t.body = null)
    else if (b.holding && !partsOf(b.pieces).claw) this.letGo(b.holding)
    this.tabletNew(t)
  }

  /** A player writes over a stone's code and runs it: it, and what it builds, are theirs from then on. */
  private rewrite(p: Here, t: Live, code: string) {
    if (code.length > CODE_MAX) return this.sayCode(p, t, true, tooLong(CODE_MAX))
    const had = t.code
    t.code = code
    const error = this.build(t, p)
    if (error) {
      t.code = had
      return this.say(p.id, { t: 'code', id: t.id, code, owner: t.owner, isOn: t.isOn, error, log: t.log, isRun: true })
    }
    this.sayCode(p, t, true)
  }

  /**
   * Runs a stone's code from its start and stands what it builds beside it, paid for by `p` (nobody: for nothing).
   * What is wrong, in the player's words, with everything left as it was; or null.
   */
  private build(t: Live, p: Here | null): string | null {
    const run = `${t.id}#${this.ids++}`
    const owner = p ?? NOBODY
    const turn = this.runner.start(run, t.code, { ...this.viewOf(t), owner: { kind: 'player', id: owner.id, name: owner.name }, body: null, near: [] })
    const stop = (why: string) => {
      this.runner.end(run)
      return why
    }
    if (turn.error) return stop(turn.error)
    const asked = turn.asks.flatMap((a) => (a.do === 'build' ? a.pieces : [])) as PieceAsk[]
    const pieces = piecesOf(asked)
    if (typeof pieces === 'string') return stop(pieces)
    const had = t.body ? worthOf(t.body.pieces) : {}
    if (p && pieces.length) {
      const bag = { ...p.bag }
      addTo(bag, had)
      const lack = lackOf(bag, worthOf(pieces))
      if (lack) return stop(lacking(bagText(lack)))
      if ([...this.tablets.values()].filter((q) => q !== t && q.body && q.ownerId === p.id).length >= BODIES_EACH_MAX) return stop(tooMany(BODIES_EACH_MAX))
    }
    const spot = pieces.length ? this.spotFor(t, pieces) : null
    if (pieces.length && !spot) return stop(NO_ROOM)
    this.takeApart(t, p)
    if (p) addTo(p.bag, worthOf(pieces), -1), this.ownNew(p)
    t.body = spot && { ...spot, pieces, goal: null, isRandom: false, mode: 'rest', holding: null, energy: ENERGY_MAX, firedAt: 0, saidAt: 0, isMoved: false }
    t.run = run
    t.isOn = true
    t.errors = 0
    t.log = []
    t.heard = []
    t.ownerId = owner.id
    t.owner = owner.name
    for (const ask of turn.asks) if (ask.do !== 'build') this.ask(t, ask)
    this.tabletNew(t)
    return null
  }

  /** Where a machine fits near its stone: on the ground, clear of everything, as near and as level as can be. */
  private spotFor(t: Live, pieces: Piece[]): Point | null {
    let best: (Point & { far: number }) | null = null
    const b = boundsOf(pieces)
    for (let dx = -10; dx <= 10; dx++)
      for (let dz = -10; dz <= 10; dz++) {
        const x = t.x + dx
        const z = t.z + dz
        // (In front of the stone, on the screen, sooner than behind it.)
        const far0 = Math.hypot(dx + (b.x0 + b.x1 - 1) / 2, dz + (b.z0 + b.z1 - 1) / 2) - (dx + dz) * 0.05
        if (best && far0 >= best.far) continue
        const y = standingY(this.grid, pieces, x, z, t.y + 3)
        const far = far0 + Math.abs(y + b.y0 - t.y) * 1.5 + (y + b.y0 < this.grid.waterY ? 20 : 0)
        if (best && far >= best.far) continue
        if (y + b.y1 > HEIGHT || !isClear(this.grid, pieces, x, y, z)) continue
        const box = [x + b.x0, y + b.y0, z + b.z0, x + b.x1, y + b.y1, z + b.z1] as const
        if (this.bodyAt(...box, t.id) || this.standing().some((p) => p.x + PLAYER_R > box[0] && p.x - PLAYER_R < box[3] && p.z + PLAYER_R > box[2] && p.z - PLAYER_R < box[5] && p.y < box[4] && p.y + PLAYER_H > box[1])) continue
        best = { x, y, z, far }
      }
    return best && { x: best.x, y: best.y, z: best.z }
  }

  /** The machine whose box meets this one. */
  private bodyAt(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, but?: string) {
    for (const t of this.tablets.values()) {
      if (!t.body || t.id === but) continue
      const b = boundsOf(t.body.pieces)
      const { x, y, z } = t.body
      if (x + b.x0 < x1 && x + b.x1 > x0 && y + b.y0 < y1 && y + b.y1 > y0 && z + b.z0 < z1 && z + b.z1 > z0) return t
    }
    return null
  }

  private seenPlayer = (p: Here): Seen => ({ kind: 'player', id: p.id, name: p.name, x: round(p.x), y: round(p.y), z: round(p.z) })
  private seen(id: string | null): Seen | null {
    if (!id) return null
    const p = this.players.get(id)
    if (p) return p.isDown ? null : this.seenPlayer(p)
    const s = this.sheep.find((q) => q.id === id && !q.backAt)
    if (s) return { kind: 'sheep', id: s.id, name: SHEEP_NAME, x: round(s.x), y: round(s.y), z: round(s.z) }
    return null
  }

  private viewOf(t: Live): View {
    const b = t.body
    const parts = b ? partsOf(b.pieces) : {}
    const near: Seen[] = []
    if (b && parts.eye) {
      const [x, y, z] = [b.x + 0.5, b.y, b.z + 0.5]
      const isNear = (q: Point) => Math.hypot(q.x - x, q.y - y, q.z - z) <= EYE_REACH
      for (const p of this.standing()) if (isNear(p)) near.push(this.seenPlayer(p))
      for (const s of this.sheep) if (!s.backAt && isNear(s) && s.heldBy !== t.id) near.push(this.seen(s.id)!)
      for (const o of this.tablets.values()) if (o !== t && o.body && isNear(o.body)) near.push({ kind: 'machine', id: o.id, name: machineOf(o.owner), x: round(o.body.x + 0.5), y: round(o.body.y), z: round(o.body.z + 0.5) })
      near.splice(60)
    }
    const events = t.heard ?? []
    t.heard = []
    return {
      time: round(this.time),
      isNight: isNight(this.now()),
      weather: this.weather.kind,
      tablet: { x: t.x + 0.5, y: t.y, z: t.z + 0.5 },
      owner: { kind: 'player', id: t.ownerId, name: t.owner },
      body: b && { x: round(b.x + 0.5), y: round(b.y), z: round(b.z + 0.5), energy: Math.floor(b.energy), parts: parts as Record<string, number>, holding: this.seen(b.holding) },
      near,
      events,
    }
  }

  private fail(t: Live, turn: Turn) {
    t.error = turn.error ?? null
    if (turn.isStuck || ++t.errors >= ERRORS_MAX || !t.run) {
      if (t.run) this.runner.end(t.run)
      t.run = null
      t.isOn = false
      if (!turn.isStuck) t.error += STOPPED
      if (t.body) t.body.mode = t.body.mode === 'fly' ? 'rest' : t.body.mode, (t.body.goal = null)
    }
    this.tabletNew(t)
  }

  /** One turn of every stone's code. */
  private runScripts() {
    for (const t of [...this.tablets.values()]) {
      if (!t.run || !this.tablets.has(t.id)) continue
      const turn = this.runner.step(t.run, this.viewOf(t))
      for (const ask of turn.asks) this.ask(t, ask)
      if (turn.error) this.fail(t, turn)
      else t.errors = 0
    }
  }

  /** What a script asks for, done if its machine can. */
  private ask(t: Live, a: Ask) {
    const text = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').slice(0, max)
    if (a.do === 'log') {
      t.log.push(text(a.text, 200))
      t.log.splice(0, t.log.length - LOG_MAX)
      return
    }
    if (a.do === 'rule') {
      if (!isFiniteAll(a.value)) return
      if (a.name === 'gravity') t.gravity = Math.min(3, Math.max(0.1, a.value))
      else if (a.name === 'speed') t.speed = Math.min(3, Math.max(0.3, a.value))
      return this.tabletNew(t)
    }
    const b = t.body
    if (!b) return
    const parts = partsOf(b.pieces)
    const spend = (e: number) => b.energy >= e && ((b.energy -= e), true)
    const isPoint = (p: unknown): p is Point => !!p && typeof p === 'object' && isFiniteAll((p as Point).x, (p as Point).y, (p as Point).z)
    const at = (part: string) => {
      const q = b.pieces.find((q) => kindOf(q[3]) === part)!
      return { x: b.x + q[0] + 0.5, y: b.y + q[1] + 0.5, z: b.z + q[2] + 0.5 }
    }
    if (a.do === 'stop') {
      b.goal = null
      b.isRandom = false
      if (b.mode === 'walk') b.mode = 'rest'
    } else if (a.do === 'walk') {
      if (!parts.leg && !parts.wheel) return
      if (a.to === 'random') {
        if (b.mode !== 'walk' || !b.isRandom) b.goal = null
        b.isRandom = true
      } else {
        const way = ({ north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] } as Record<string, number[]>)[String(a.to)]
        if (way) b.goal = { x: b.x + 0.5 + way[0] * 6, y: b.y, z: b.z + 0.5 + way[1] * 6 }
        else if (isPoint(a.to)) b.goal = { x: a.to.x, y: a.to.y, z: a.to.z }
        else return
        b.isRandom = false
      }
      b.mode = 'walk'
    } else if (a.do === 'fly') {
      if (!isPoint(a.to) || (parts.propeller ?? 0) * LIFT < b.pieces.length) return
      b.goal = { x: a.to.x, y: a.to.y, z: a.to.z }
      b.isRandom = false
      b.mode = 'fly'
    } else if (a.do === 'say') {
      if (!parts.horn || this.time - b.saidAt < SAY_EVERY_S) return
      b.saidAt = this.time
      this.news.push({ t: 'say', id: t.id, text: text(a.text, SAY_MAX) })
    } else if (a.do === 'fire') {
      if (!parts.cannon || !isPoint(a.at) || this.time - b.firedAt < SHELL_EVERY_S || !spend(SHELL_ENERGY)) return
      b.firedAt = this.time
      const from = at('cannon')
      const [dx, dy, dz] = [a.at.x - from.x, a.at.y + 0.4 - from.y, a.at.z - from.z]
      const far = Math.hypot(dx, dz)
      if (far > SHELL_REACH) return
      const s = Math.max(0.6, far / 11)
      const g = 12
      this.shells.push({ x: from.x, y: from.y + 0.4, z: from.z, vx: dx / s, vy: dy / s + (g * s) / 2, vz: dz / s, at: this.time + s, from: t.id, by: t.ownerId })
      this.news.push({ t: 'shell', from: [round(from.x), round(from.y + 0.4), round(from.z)], to: [round(a.at.x), round(a.at.y + 0.4), round(a.at.z)], s: round(s) })
    } else if (a.do === 'grab') {
      if (!parts.claw || b.holding || typeof a.id !== 'string') return
      const what = this.seen(a.id)
      const claw = at('claw')
      if (!what || Math.hypot(what.x - claw.x, what.y + 0.4 - claw.y, what.z - claw.z) > CLAW_REACH) return
      const held = this.players.get(a.id) ?? this.sheep.find((s) => s.id === a.id)!
      if (held.heldBy || ('freeAt' in held && held.freeAt > this.time) || !spend(5)) return
      held.heldBy = t.id
      b.holding = a.id
      if ('bag' in held) this.ownNew(held)
    } else if (a.do === 'drop') this.letGo(b.holding)
    else if (a.do === 'dig' || a.do === 'place') {
      if (!parts.claw || !isPoint(a.at)) return
      const [x, y, z] = [Math.floor(a.at.x), Math.floor(a.at.y), Math.floor(a.at.z)]
      const claw = at('claw')
      const owner = this.players.get(t.ownerId)
      if (!owner || y < 1 || !isInside(x, y, z) || Math.hypot(x + 0.5 - claw.x, y + 0.5 - claw.y, z + 0.5 - claw.z) > CLAW_REACH + 1) return
      const there = this.grid.get(x, y, z)
      if (a.do === 'dig') {
        const kind = kindOf(there)
        if (!kind || kind === 'tablet' || !spend(hitsOf(kind) * 2)) return
        this.setCell(x, y, z, 0)
        addTo(owner.bag, givesOf(kind))
      } else {
        if (there || !isMaterial(a.kind) || lackOf(owner.bag, costOf(a.kind)) || this.isOccupied(x, y, z) || !spend(3)) return
        this.setCell(x, y, z, cellOf(a.kind))
        addTo(owner.bag, costOf(a.kind), -1)
      }
      this.ownNew(owner)
    } else if (a.do === 'build') {
      const more = piecesOf(a.pieces, b.pieces)
      const owner = this.players.get(t.ownerId)
      if (typeof more === 'string') return this.fail(t, { asks: [], error: more })
      const cost = worthOf(more)
      addTo(cost, worthOf(b.pieces), -1)
      if (!owner || lackOf(owner.bag, cost) || !isClear(this.grid, more, b.x, b.y, b.z)) return
      addTo(owner.bag, cost, -1)
      this.ownNew(owner)
      b.pieces = more
      this.tabletNew(t)
    }
  }
  private isOccupied(x: number, y: number, z: number) {
    return !!this.bodyAt(x + 0.01, y + 0.01, z + 0.01, x + 0.99, y + 0.99, z + 0.99) || this.standing().some((q) => Math.abs(q.x - x - 0.5) < 0.5 + PLAYER_R && Math.abs(q.z - z - 0.5) < 0.5 + PLAYER_R && q.y < y + 1 && q.y + PLAYER_H > y)
  }

  /** Whatever holds this one lets it go. */
  private letGo(id: string | null) {
    if (!id) return
    const held = this.players.get(id) ?? this.sheep.find((s) => s.id === id)
    if (!held?.heldBy) return
    const t = this.tablets.get(held.heldBy)
    if (t?.body?.holding === id) t.body.holding = null
    held.heldBy = null
    if ('bag' in held) (held.fallFrom = held.y), (held.droppedBy = t ? { id: t.ownerId, name: t.owner } : null), this.ownNew(held), this.say(held.id, { t: 'back', x: held.x, y: held.y, z: held.z })
  }

  private moveBody(t: Live, dt: number) {
    const b = t.body!
    const parts = partsOf(b.pieces)
    const most = ENERGY_MAX + (parts.battery ?? 0) * BATTERY_ENERGY
    b.energy = Math.min(most, b.energy + (ENERGY_A_S + (isNight(this.now()) ? 0 : (parts.solar ?? 0) * SOLAR_ENERGY_A_S)) * dt)
    const was = [b.x, b.y, b.z]
    if (b.mode === 'fly' && ((parts.propeller ?? 0) * LIFT < b.pieces.length || b.energy < 1)) b.mode = 'rest'
    if (b.mode === 'walk' && !parts.leg && !parts.wheel) b.mode = 'rest'
    const isFree = (x: number, y: number, z: number) => {
      const o = boundsOf(b.pieces)
      return !this.bodyAt(x + o.x0, y + o.y0, z + o.z0, x + o.x1, y + o.y1, z + o.z1, t.id)
    }
    if (b.mode === 'fly' && b.goal) {
      b.energy -= 2.5 * dt
      const [dx, dz] = [b.goal.x - 0.5 - b.x, b.goal.z - 0.5 - b.z]
      const far = Math.hypot(dx, dz)
      // High over what lies between, then down.
      const under = standingY(this.grid, b.pieces, b.x, b.z, HEIGHT)
      const high = far > 1.5 ? Math.max(b.goal.y, under) + 3 : b.goal.y
      const most = FLY_V * dt
      const dy = Math.max(-most, Math.min(most, high - b.y))
      const k = far > most ? most / far : 1
      const tries = [
        [dx * k, dy, dz * k],
        [dx * k, 0, dz * k],
        [0, dy, 0],
        [0, most, 0],
      ]
      for (const [x, y, z] of tries)
        if (b.y + y + boundsOf(b.pieces).y1 < HEIGHT + 6 && isClear(this.grid, b.pieces, b.x + x, b.y + y, b.z + z) && isFree(b.x + x, b.y + y, b.z + z)) {
          b.x += x
          b.y += y
          b.z += z
          break
        }
    } else if (b.mode === 'walk' && b.energy > 1) {
      if (!b.goal && b.isRandom) {
        const a = this.rnd() * Math.PI * 2
        const far = 4 + this.rnd() * 8
        b.goal = { x: b.x + 0.5 + Math.cos(a) * far, y: b.y, z: b.z + 0.5 + Math.sin(a) * far }
      }
      if (b.goal) {
        b.energy -= 1.5 * dt
        const [dx, dz] = [b.goal.x - 0.5 - b.x, b.goal.z - 0.5 - b.z]
        const far = Math.hypot(dx, dz)
        const go = (parts.leg ? LEG_V : WHEEL_V) * dt
        const climb = parts.leg ? 2 : 1
        const k = far > go ? go / far : 1
        const isStep = ([x, z]: number[]) => {
          if (!x && !z) return false
          const y = standingY(this.grid, b.pieces, b.x + x, b.z + z, b.y + boundsOf(b.pieces).y0 + climb + 0.01)
          if (y < b.y - 4 || !isClear(this.grid, b.pieces, b.x + x, y, b.z + z, !!parts.leg) || !isFree(b.x + x, y, b.z + z)) return false
          b.x += x
          b.y = y
          b.z += z
          return true
        }
        const isGone = far > 0.1 && [[dx * k, dz * k], [dx * k, 0], [0, dz * k]].some(isStep)
        if (!isGone) {
          b.goal = null
          if (!b.isRandom) b.mode = 'rest'
        } else if (parts.leg) this.fell(b)
      }
    }
    if (b.mode !== 'fly') {
      const floor = standingY(this.grid, b.pieces, b.x, b.z, b.y + boundsOf(b.pieces).y0 + 0.01)
      if (floor < b.y - 0.001) b.y = Math.max(floor, b.y - FALL_V * dt)
    }
    if (b.x !== was[0] || b.y !== was[1] || b.z !== was[2]) {
      b.isMoved = true
      this.dirty.add(`tablet:${t.id}`)
    }
    const held = b.holding && (this.players.get(b.holding) ?? this.sheep.find((s) => s.id === b.holding))
    if (held) {
      const q = b.pieces.find((q) => kindOf(q[3]) === 'claw')!
      Object.assign(held, { x: b.x + q[0] + 0.5, y: b.y + q[1] - 0.75, z: b.z + q[2] + 0.5, isMoved: true })
      held.y = Math.max(held.y, this.grid.floorUnder(held.x, held.z, held.y + 1))
    }
  }
  /** What grows where a machine walks is trodden down. */
  private fell(b: Body) {
    for (const [px, py, pz] of b.pieces)
      for (const x of [Math.floor(b.x + px + 0.01), Math.floor(b.x + px + 0.99)])
        for (const z of [Math.floor(b.z + pz + 0.01), Math.floor(b.z + pz + 0.99)]) {
          const y = Math.floor(b.y + py + 0.01)
          if (isPlant(kindOf(this.grid.get(x, y, z)))) this.setCell(x, y, z, 0)
        }
  }

  private killSheep(s: Sheep) {
    this.letGo(s.id)
    s.backAt = this.time + 45
    this.news.push({ t: 'sheep', id: s.id, isHere: false, x: s.x, y: s.y, z: s.z })
  }
  private moveSheep(s: Sheep, dt: number) {
    if (s.backAt) {
      if (this.time < s.backAt) return
      const { pasture } = this.land
      const x = pasture.x + this.rnd() * pasture.w
      const z = pasture.z + this.rnd() * pasture.d
      const y = this.grid.floorUnder(x, z, HEIGHT)
      if (y < this.grid.waterY) return
      Object.assign(s, { backAt: 0, x, y, z, goal: null })
      this.news.push({ t: 'sheep', id: s.id, isHere: true, x: round(x), y: round(y), z: round(z) })
      return
    }
    if (s.heldBy) return
    const floor = this.grid.floorUnder(s.x, s.z, s.y + 0.6)
    if (s.y > floor) {
      s.y = Math.max(floor, s.y - FALL_V * dt)
      s.isMoved = true
    }
    if ((s.restS -= dt) > 0) return
    if (!s.goal) {
      const a = this.rnd() * Math.PI * 2
      const far = 1.5 + this.rnd() * 4
      s.goal = { x: s.x + Math.sin(a) * far, z: s.z + Math.cos(a) * far }
    }
    const [dx, dz] = [s.goal.x - s.x, s.goal.z - s.z]
    const far = Math.hypot(dx, dz)
    const [x, z] = [s.x + (dx / far) * 0.9 * dt, s.z + (dz / far) * 0.9 * dt]
    const y = this.grid.floorUnder(x, z, s.y + 1.01)
    if (far < 0.15 || y < this.grid.waterY || s.y - y > 1.1 || this.grid.isBlocked(x - 0.3, y, z - 0.3, x + 0.3, y + 0.7, z + 0.3)) {
      s.goal = null
      s.restS = 1 + this.rnd() * 5
      return
    }
    Object.assign(s, { x, y, z, facing: Math.atan2(dx, dz), isMoved: true })
    this.dirty.add('sheep')
  }

  // ── Time and weather ──

  setWeather(weather: Weather) {
    if (weather.kind !== this.weather.kind) for (const t of this.tablets.values()) t.heard.push({ name: 'weather' })
    this.weather = weather
    this.news.push({ t: 'weather', weather })
  }
  /** Lightning, now and then in a storm, near someone. (It is seen and heard, and harms nothing.) */
  private storm() {
    if (this.weather.kind !== 'storm' || this.time < this.boltAt || !this.players.size) return
    this.boltAt = this.time + BOLT_S[0] + this.rnd() * (BOLT_S[1] - BOLT_S[0])
    const p = [...this.players.values()][Math.floor(this.rnd() * this.players.size)]
    const [x, z] = [p.x, p.z].map((v) => v + (this.rnd() - 0.5) * 2 * BOLT_R)
    if (!isLand(x, z)) return
    this.news.push({ t: 'bolt', x: round(x), y: round(this.grid.floorUnder(x, z, HEIGHT)), z: round(z) })
  }

  tick(dt: number) {
    this.time += dt
    const night = isNight(this.now())
    if (night !== this.wasNight) {
      this.wasNight = night
      for (const t of this.tablets.values()) t.heard.push({ name: night ? 'night' : 'day' })
    }
    this.storm()
    // (Never here yet, one has nothing to get away from by waiting: they come when their page has the place.)
    for (const p of this.players.values()) if (p.isComing && !p.isNew && this.time >= p.sparedUntil) this.here(p)
    for (const p of this.players.values()) this.indoors.turn(p)
    for (const p of this.standing()) {
      p.life.s += dt
      this.moveMark(p)
      this.moveFree(p)
      const speed = Math.max(1, ...[...this.tablets.values()].filter((t) => t.speed !== 1 && Math.hypot(t.x - p.x, t.z - p.z) < RULE_R + 2).map((t) => t.speed))
      // (More than a run: what they stand on may carry them.)
      p.budget = Math.min(BUDGET_MAX * p.pace, p.budget + (WALK.v * WALK.runTimes * speed * p.pace * 1.1 + FLY_V) * dt)
      if (p.bombs < BOMBS_MAX && this.time - p.bombAt > BOMB_S) {
        p.bombs++
        p.bombAt = this.time
        this.ownNew(p)
      }
      this.live(p, dt)
      if (p.reload) this.reloaded(p)
      this.holdUp(p)
      this.runs(p, dt)
    }
    if (this.rules.hasRobots === true && this.land.isOpen) this.army.tick(dt)
    if (this.rules.hasRobots) this.horde.tick(dt, night, this.rules.hasRobots === 'placed')
    if (this.rules.hasCars) this.traffic.tick(dt, night), this.folk.tick(dt), this.freeShutIn()
    this.turnSwings(dt)
    this.staff.tick(dt)
    if (!this.rules.isBuildable) this.guards.tick(dt)
    for (const p of this.ownPeople()) if (p.reload && !p.isDown) this.reloaded(p)
    this.pickUp()
    this.teams.tick()
    if (Math.floor(this.time / ZONES_EVERY_S) !== Math.floor((this.time - dt) / ZONES_EVERY_S)) this.zones.turn()
    for (const s of this.sheep) this.moveSheep(s, dt)
    for (const b of [...this.bombs]) {
      const floor = this.grid.floorUnder(b.x, b.z, b.y + 0.01)
      b.vy -= 16 * dt
      b.y = Math.max(floor, b.y + b.vy * dt)
      if (b.y === floor) b.vy = 0
      if (this.time < b.at) continue
      this.bombs.splice(this.bombs.indexOf(b), 1)
      const by = b.by && this.players.get(b.by)
      this.blast(b.x, b.y + 0.3, b.z, b.r, b.by, { what: b.what, by: by ? { id: by.id, name: by.name } : null })
    }
    for (const s of [...this.shells]) {
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.z += s.vz * dt
      s.vy -= 12 * dt
      if (this.time < s.at && !heightOf(this.grid.get(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z)))) continue
      this.shells.splice(this.shells.indexOf(s), 1)
      this.blast(s.x, Math.max(s.y, 0.5), s.z, SHELL_BLAST_R, s.by === NOBODY.id ? null : s.by, { what: 'cannon', by: { id: s.by, name: this.tablets.get(s.from)?.owner ?? NOBODY.name } }, { force: 0.62, spares: s.from })
    }
    for (const t of this.tablets.values()) if (t.body) this.moveBody(t, dt)
    if (this.time >= this.scriptAt) {
      this.scriptAt = this.time + SCRIPT_EVERY_S - dt / 2
      this.runScripts()
    }
    if (this.hits.size > 500) for (const [k, h] of this.hits) if (this.time - h.at > HITS_KEPT_S) this.hits.delete(k)
  }

  /** Everything to be said since the last time: to everyone, and to one alone. */
  drain(): { all: Extract<FromWorld, { t: 'tick' }>; each: { to: string; msg: FromWorld }[] } {
    this.tellProfiles()
    for (const t of this.tablets.values()) if (t.isNew) (t.isNew = false), this.news.push({ t: 'tablet', tablet: this.tabletInfo(t) })
    if (this.scarred.size) this.news.unshift({ t: 'scars', scars: [...this.scarred].map((c) => [c, toText(packScar(this.scars.get(c)!))]) })
    this.scarred.clear()
    if (this.changed.size) this.news.unshift({ t: 'cells', cells: [...this.changed] })
    const moves: Moves = { players: [], sheep: [], bodies: [], robots: [], cars: [] }
    for (const p of [...this.players.values(), ...this.ownPeople()]) {
      // (Out of a lift, they are seen where they are.)
      const isAway = this.time < p.rideUntil
      if (p.isMoved && !isAway) moves.players.push([p.id, round(p.x), round(p.y), round(p.z), round(p.facing), p.isMoving ? 1 : 0, Math.ceil(p.health)])
      if (p.isOwnNew) this.toEach.push({ to: p.id, msg: { t: 'own', ...this.ownOf(p) } })
      const mates = p.isOwnNew || this.mateNew.has(p.id) ? this.teams.matesOf(p.id) : []
      const mate = mates.length ? this.mateOf(p) : null
      for (const to of mates) this.say(to, { t: 'mate', ...mate! })
      p.isMoved &&= isAway
      p.isOwnNew = false
    }
    this.mateNew.clear()
    for (const s of this.sheep) if (s.isMoved && !s.backAt) (s.isMoved = false), moves.sheep.push([s.id, round(s.x), round(s.y), round(s.z), round(s.facing)])
    for (const t of this.tablets.values()) if (t.body?.isMoved) (t.body.isMoved = false), moves.bodies.push([t.id, round(t.body.x), round(t.body.y), round(t.body.z)])
    for (const z of this.horde.all.values()) if (z.isMoved) (z.isMoved = false), moves.robots.push([z.id, round(z.x), round(z.y), round(z.z), round(z.facing)])
    for (const { id, x, y, z, facing, tilt, v } of this.traffic.all.values()) moves.cars.push([id, round(x), round(y), round(z), round(facing), round(tilt), round(v)])
    const all = { t: 'tick' as const, time: round(this.time), news: this.news, ...moves }
    // (Packed now, with all that was changed until now: what changes after is told after.)
    for (const { to, chunks } of this.looks)
      if (this.players.has(to)) this.say(to, { t: 'land', chunks: chunks.flatMap((c) => { const packed = this.packedOf(c); const scar = this.scars.get(c); return packed ? [[c, toText(packed), ...(scar ? [toText(packScar(scar))] : [])] as [number, string, string?]] : [] }) })
    this.looks = []
    const each = this.toEach
    this.news = []
    this.changed.clear()
    this.toEach = []
    return { all, each }
  }
}
