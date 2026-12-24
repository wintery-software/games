// The page's side of the world: the link to the server, the player's own walking (moved here at once, checked
// there), everyone and everything else brought smoothly to where the server says, and what a tap on the world does.
// It draws with the stage; the controls round it are React's (components/Weat.tsx), told what they show by `on`.

import { acousticsOf, veilBetween, type Acoustics } from './acoustics'
import type { Point } from './aimLine'
import { type Key, onLocale, t, textOf } from '@/i18n'
import { keptAside } from './aside'
import { groundOf } from './fine'
import { BACK_FROM, goneFar, pushOf, within } from './farLook'
import { dailyMost, type Goals, NO_POINTS, poweredAt, stageAt } from './alliance'
import { grownBy, levelOf, type AttributeKind } from './attributes'
import { AUTO_STEPS, AutoPicture, type PictureQuality } from './autoPicture'
import { type BikeKind, bikeOf, goesByLegs, rideEffort, RIDES } from './bikes'
import { type CarHarm, EYE_MEANT, healthOf, isDriven, paneOf, PANES, spotOf, type PaneState } from './carHarm'
import { drive, DRIVE_ZOOM, powerOf, RIDE_ZOOM, ridePowerOf, RIDER_H, STICK_STEER_HELD, stickWheel, type Driven, type Wheel } from './driving'
import type { Server } from './bust'
import { CAR_L, CAR_PART, type CarInfo, DRAG_AT, DRAG_K, hasEngine, HOLD_UP_R, inCar, isRidden, makeOf, ofCar, outOfCar, partAt, partPlace, sizeOf } from './cars'
import type { Gender } from './gender'
import type { As, Look } from './look'
import { isIdle, WORK, nextOf } from './work'
import type { Camera } from '../shared/settings'
import type { CarAim, Cause, DevAsk, Drop, FromWorld, HeldKind, Inside, Life, Mate, Means, News, Own, PlayerInfo, Profile, PutOut, RestsOn, TabletInfo, ToWorld, Uses, RobotInfoNow } from './net'
import type { Channel } from './chat'
import { comeIntoRoom, comeOut, gateOf, goIn, leaveRoom, roomGate, type Way } from './passage'
import { ARRIVAL, OPEN_REACH, RULE_R, RULES, THROW_LIFT, THROW_REACH } from './day'
import { doingsOf, offeredOf, type Doing } from './doings'
import { type Clearing, Edge } from './edge'
import { giverOf, isDue } from './errands'
import type { WearPlace, Worn } from './clothes'
import type { CodexEntry } from './codex'
import { isByCordon } from './cordon'
import { GUARD } from './cordonGuns'
import { beforeOf, doorAt, doorsOf, isAbout, outOf, type Door } from './doors'
import { EFFECT_KINDS, effectOf, isProof, type EffectKind, withWire } from './effectKinds'
import { type Driven as DrivenHere, Footing, type Stood } from './footing'
import { stepOn } from './gait'
import { AIM_TURN, swingingOf, SWING_SIDE } from './motion'
import { isWomans, lengthOf, voiceOf, type Mood } from './mutter'
import { isInBase } from './allianceBase'
import { isStaff, isTied } from './staffModel'
import { Navigation, type Leading, type Word } from './navigation'
import { countOf, gearIn, gearOf, gunAt, HAND_SLOTS, NO_SLOT, isBlade, isFists, isRemedy, isSwallowed, move, placeFor, stackOf, SWING, swingCost, CONSUMING, weaponAt, type GearKind, type Stack } from './gear'
import { isLandscapePhone } from '@/components/layout'
import { Bathing } from './bathing'
import { BULLET_ICON } from './bulletIcon'
import { bodyOf, DOWN_S, Falling, lands, poseOf, TOLD_S, type Body } from './falling'
import { besideOf, sideOf, turnRound, type Side } from './filling'
import { CLIP_OUT_S, FALLS_R, FALLS_S, fellOn, fillingOf, firedOf, GUN_SOUNDS, gunSoundsOf, passOf, struckOf, type Due } from './gunSounds'
import { type Economy, setEconomy } from './economy'
import { isOpenAt } from './hours'
import { givenName, setShopNames, type ShopNames } from './shopNames'
import { type CarNameEdits, setCarNames } from './carNames'
import { type GunEdits, setGunEdits } from './gunEdits'
import { type NumberEdits, setNumbers } from './numbers'
import { mostAside, type Gun, GUNS } from './guns'
import { CUES, heardAt, LEAVE_S, OPENING_SOUNDS, tracksAt } from './opening'
import { OpeningScene } from './openingScene'
import { dropSound, holdSound, isHeavyBlow, restSound, shownSound, storeSound, wearSound } from './doneSounds'
import { asideCut, ASIDES, Ears, groundAt, SILENT, stuffOf, type Around, type Sound } from './hear'
import type { Ear, Place } from './mixer'
import { actLong, nextPickup, type CarHeard, type How, type Muttered, type RowHeard } from './sound'
import { ROLL_V, STILL as QUIET, TYRES_FAR, tyresOf } from './tyres'
import type { Size } from './echo'
import { Fingers } from './fingers'
import { Following } from './following'
import { CHUNK, chunkOf, CHUNK_CELLS, cornerOf, FIRST_AREA, fromText, Grid, HEIGHT, type Hit, inChunk, isAmongRooms, isInside, placeOf, isLand, LAND_PARTS, PART_SIZE, partAt as landPartAt, SQUARES, unpackChunk } from './grid'
import type { Block, Item } from './hotbar'
import { cellName, costOf, FACINGS, isMaterial, kindOf, lackOf, cellOf, bagText, heightOf, isGrowth, isTree, treeOf, type Facing, type Shape } from './kinds'
import { counted, LAND_URL, landFrom, PICTURES, WHOLE_PICTURE, type Land } from './land'
import { type Kill, isTold, killOf, type Who } from './kills'
import { isLyingSeen, PICK_R } from './lying'
import { solidsOf } from './solids'
import { LandMap, NORTH_TURN } from './map'
import { upClear } from './names'
import { type LatLon, toLatLon, toWorld } from './geo'
import { canReach } from './reach'
import { climbOf, shakeOf } from './recoil'
import { clearOf, NAME_UP_PX, Overhead, OVERHEAD_R } from './overhead'
import { homeFloorOf, Ride } from './ride'
import { Film, turnFor, type Shot } from './replay'
import { isGoing, type Ring, RING_GONE_MS, ringIn, type Timed } from './ring'
import { shineOn, type Shine } from './risingLight'
import { LOOKS } from './roomModel'
import type { Clear } from './roomView'
import { holeOf, laneAt, LANES, newPaper, PAPER, paperAt, RANGE_M, wayToPaper, type Paper, type PaperInfo } from './range'
import { entryOf, exitOf, facingTo, farFromThing, fixtureNear, FLOOR_Y, healsIn, isInReach, isInUse, isServed, originOf, roomChunk, slotAt, wayToThing, roomZoneAt, type Fixture, type RoomPlan, type RoomZoneId } from './rooms'
import { PLACES, placeOfId, planOf } from './rooms/all'
import { spotsOf, type Rest, type Spot } from './spots'
import { isSurgery, TREATMENT, type Treatment } from './medical'
import type { SearchShown } from './siteActs'
import { raised, readS, type Told } from './rows'
import { unpackScar, withPits, type Scar } from './scar'
import { wayDowntown } from './downtown'
import { wayIn } from './spot'
import { NO_TEAM, type TeamNow } from './teams'
import { type Friend, type FriendAct, type FriendNo, type FriendsNow, type Whom } from '@/shared/friends'
import { sightIn } from './sight'
import { SwingDoors } from './swing'
import { shadowsOf, Stage, type CarModel, type MachineModel, type PersonModel, type RobotModel } from './stage'
import { survivorsLand } from './shut'
import { cursorOf, holdPointer, type Pointer } from './pointers'
import { GROUND, KEY, LABEL, NO_OFFER, OFFER, REACH } from './style'
import { exert, rested, sitOn, sleepOn, spend, strain, type Gait, type Stamina } from './stamina'
import { eyesOf, isGone, lossOf, meantHigh } from './taxiEyes'
import { carInWay, MUZZLE_H, muzzleAt, riseTo, type Target, wayOfShot, wayToCar } from './shot'
import { bodyTimes, effort, healing, pace, type Part, rest, runStops, type Stat, stepEffort, strayNow, swinging } from './stats'
import { Through } from './through'
import { CHEST_H, FALLS_V, floorAt, freeNear, isBlockedAt, isInWire, isWetAt, PLAYER_H, PLAYER_R, SWIM_K, WALK, walk, type Boxes, type Walker } from './walk'
import { dayAt, minutesAt, sunAt, timeAt } from './sun'
import { trunkNear } from './trunks'
import { weatTuning } from './tuning'
import { DRAG_RAD, FIRST_WAY } from './turning'
import { doingNames, folkName, gearName, hoursAtDoor, namePartsOf, robotName, thingName } from './say'
import { SHOPS } from './shops'
import { hasSight } from './weaponAffixes'
import { sampleOf, type Weather, type WeatherKind } from './weather'
import { robotOf, type RobotKind, SENTRY_MUZZLE } from './robots'
import { chipsOf, isOut } from './robotShell'
import { RobotVoices } from './robotVoices'
import { isHard, type Rises } from './zones'
import { seenFrom } from './zoom'
import { newCode } from '@/shared/codes'
import { Link } from '@/shared/online'
import { wholePixel } from '@/shared/pixelText'
import type * as T from 'three'

export type Opened = Extract<FromWorld, { t: 'code' }>
/** A room, who in it is the player, and its robots, for its map. */
export type RoomNow = { plan: RoomPlan; slot: number; /** Of no use to the player now: `Play.isIdle`. */ isIdle: (f: Fixture) => boolean; /** The thing they are led to. */ to: Fixture | null; me: { x: number; z: number; facing: number }; robots: { x: number; z: number }[] }
/** What the controls show. */
export type Shown = { /** How each of their team is who is here, by their id. */ mates: ReadonlyMap<string, Mate>; /** Never here before. */ isNew: boolean; /** The paper of the lane they stand at (range.ts). */ paper: Paper | null; own: Own; /** What they have met. */ codex: readonly CodexEntry[]; isUp: boolean; isReady: boolean; count: number; held: boolean; weather: Weather | null; using: Using | null; isAsleep: boolean; /** What takes its time at a thing: a box searched, or what they are treated for. */ timed: TimedThing | null; /** The thing in the room, or the door, they may use now. */ near: Fixture | null; /** The one whose menu is open (doings.ts). */ menu: Fixture | null; /** The car they drive: what is left of it and in its tank, of a whole and a full one; null: none. `bike`: it is one of those on two wheels. */ drives: { bike?: BikeKind; health: number; fuel: number; /** How its windows are, as PANES go. */ panes: PaneState[] } | null; /** How they are led to the place marked, at the wheel; null: they are not. */ leads: Leading | null; /** The flats at whose door they are, with no home yet: their place's id. */ claims: string | null; /** What each thing they used here has to show, by its id. */ shows: Record<string, unknown>; /** Their team, and who has asked whom. */ team: TeamNow; friends: FriendsNow; /** How finely the world is drawn now. */ picture: PictureQuality; /** Who is in the world, oneself first. */ people: Listed[] }
/** One in the list of who is in the world. */
export type Listed = { id: string; name: string } & Partial<Profile>
/** What the keys pressed in are its own, not the game's: a field, a dialog that holds the page, a menu. */
const NOT_PLAYED = 'input:not([type=range]), textarea, [contenteditable], [role=dialog]:not([data-beside]), [role=alertdialog]:not([data-beside]), [role=menu], [role=listbox]'
/** What a control come to with Tab, in a window beside the game (`data-beside`), has for itself: all else is the game's there too. */
const CONTROL_KEYS = ['Space', 'Enter', 'NumpadEnter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
/** Whether a key pressed is the game's. */
export function isPlayed(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null
  if (!el?.closest) return true
  if (el.closest(NOT_PLAYED)) return false
  const beside = el.closest('[data-beside]')
  return !beside || beside === el || !CONTROL_KEYS.includes(e.code)
}
type Speech = { word: HTMLElement; leftS: number; row: Row }
/** A line of the chat: what someone said, or what befell the team. */
export type ChatLine = Omit<Extract<FromWorld, { t: 'chat' }>, 't'> | Omit<Extract<FromWorld, { t: 'note' }>, 't'>
/** What a picture of the game beside the game itself has in place of the server (preview/local.ts): the land, what is said and heard, and where keys are for it: while that has the focus. */
export type Host = {
  land: Land
  link: (hear: (m: FromWorld) => void, onLink: (isUp: boolean) => void) => { send(m: ToWorld): void; close(): void; again?(): void }
  keys: HTMLElement
}
/** What keeps the player out of the world. */
export type Trouble = 'weat.world.landFailed' | 'weat.world.outdated'
/** What the player is eating or putting to use, or was the last time (`isDone`): from which place of the pack. */
export type Using = Timed & { slot: number }
/** What takes its time at a thing, by the thing's id. */
export type TimedThing = Timed & { thing: string } & ({ does: 'search' } | { does: 'treat'; what: Treatment })
export type Hearing = {
  shown: (s: Partial<Shown>) => void
  opened: (o: Opened) => void
  said: (text: string) => void
  /** Someone was killed that the player is told of (kills.ts). */
  killed: (kill: Kill) => void
  /** A message in one of the channels, the player's own too. */
  chat: (m: ChatLine) => void
  /** Who hears: where they are, and how the picture is turned. Every frame, before all that is heard in it. */
  ear: (now: Ear) => void
  /** One is heard from there; null: in the ear, wherever they are. */
  sound: (name: Sound, at: Place | null, how?: How) => void
  /** Of what is heard, all of these are gone so soon (s). */
  breakOff: (of: RegExp, s: number) => void
  /** Someone who is no player says something: who, so far off, and how (sound.ts `mutter`). */
  mutter: (who: string, how: Muttered) => void
  /** They say no more; none: no one does. */
  hush: (who?: string) => void
  /** How each zone of the room they are in is heard now, every frame, and which echo; null: it has none, or they are in none. */
  acoustics: (now: { heard: Acoustics; echoes: ReadonlyMap<RoomZoneId, Size> } | null) => void
  /** What goes on round the player now. */
  around: (a: Around) => void
  /** Said by the voice that leads a driver. */
  say: (words: Word[]) => void
  /** The cars about the player that are heard, every frame: their engines and their tyres. */
  cars: (now: readonly CarHeard[]) => void
  /** What goes on piece by piece now, every frame: a robot's wheels, a taxi that comes at someone. */
  rows: (now: readonly RowHeard[]) => void
  /** The player is somewhere else at once: it is dark (`isDark`; in so long, ms), until that is there to be seen; `isBack`: come back after the link dropped. */
  moved: (isDark: boolean, how?: { inMs?: number; isBack?: boolean }) => void
  /** Before they are in the world: how much of what they will see is there (0 to 1), and what has gone wrong, if anything has. */
  loading: (share: number, trouble: Trouble | null) => void
  /** They are in the world, and see it. */
  entered: () => void
  /** Up again after a fall: the loading screen is before everything (`loading` tells how far it is), until they are. */
  rising: (isRising: boolean) => void
  /** The page is of another land than the server's: only a refresh gets them in. */
  outdated: () => void
  /** The world has the player no more, on this page (`why`), which stands still until they are back on it (null). */
  putOut: (why: PutOut | null) => void
  /** The opening is shown in place of the world (`is`), or is over; how far it is, `opening` says. */
  openingShown: (is: boolean) => void
  /** They ride a lift: it is all that is seen (`on`), goes (`out`), and they are out of it (null). */
  riding: (ride: 'on' | 'out' | null) => void
  /** A thing is put to use; null: they are away from the one whose window is open. */
  using: (thing: Fixture | null) => void
  /** The player is struck: how much health it took. */
  hurt: (damage: number) => void
  /** The player's stamina, as it changes. */
  stamina: (s: Stamina) => void
  /** The player has fallen, and seen it: how, and the life it ended; null as they are up again. */
  fell: (f: Fallen | null) => void
  /** How they fell is being seen again, or no more. */
  replaying: (is: boolean) => void
  /** The player falls: the world slows about them, until they are up again. */
  falling: (isFalling: boolean) => void
  /** What the camera keeps straight up from now on, on foot or at the wheel: by the compass, or as they turned it by hand. */
  camera: (mode: keyof Cameras, camera: Camera) => void
  /** They zoom. */
  zoomed: () => void
}
/** The camera on foot, and at the wheel. */
export type Cameras = Record<'walking' | 'driving', Camera>
/** `isKept`: how it went is there to be seen again. */
export type Fallen = { id: string; cause: Cause; life: Life; isKept: boolean }

/** `t…`: where they are by the last word of the server, and how long they still take to get there (s). */
type Mover = Stood & { x: number; y: number; z: number; tx: number; ty: number; tz: number; facing: number; tf: number; leftS: number; stride: number; step: number; leap?: number; isMoving: boolean; under?: Under | null }
/** Dragged along under a car, there in it. */
type Under = { car: number; along: number; across: number }
/** Where someone sits or lies: `isBack`, on their back; how far they are in it, 0 to 1, and whether they stay. */
type Settled = Spot & { isBack: boolean; k: number; isIn: boolean }
type Person = Mover & { id: string; worn: Worn; gender?: Gender; look?: Look; /** What they rest on, and where on it. */ on?: RestsOn; spot?: Settled | null; holds: HeldKind | null; name: string; isFolk?: true; profile?: Profile; health: number; /** Shining, just up again. */ shine?: Shine | null; model: PersonModel; /** Their name; and under it, near, their level and their health. */ label: HTMLElement; bar: Overhead | null; isMate: boolean; /** What they have just said, over their name. */ speech: Speech | null; redS: number; isDown: boolean; /** On their way through a door. */ passing?: Through | null; /** Theirs, seen to fall. */ body: Body | null; /** What they wear once they are up again. */ wornNext?: Worn | null; /** Just up again: nothing hurts them for so long yet (s). */ proofS: number }
/** What someone is eating or putting to use; `end`: ends its ring, and is null once it is over, `overS` ago (s). */
type UseHere = { kind: GearKind; slot: number; ring: HTMLElement; end: Ring['end'] | null; overS: number }
/** The player's gun being filled, or with nothing left to fill it (`isNone`), in that place of the pack, `until` then (ms); `round`: how far round them its ring is (filling.ts); `end`, `overS`: as of what is used. */
type FillHere = Omit<UseHere, 'kind'> & { kind: GearKind | undefined; until: number; isNone: boolean; side: Side | null; round: number }
type RobotHere = Mover & { id: number; kind: RobotKind; level: number; health: number; /** Its siren is on. */ isCalling?: boolean; model: RobotModel; redS: number; /** How far its arms are out for someone, 0 to 1. */ isAfter: number; /** Until its blow has landed (s). */ blowS: number; /** Over it: its level and its health; `barS`: hurt just now, and told from farther off. */ bar: Overhead | null; barS: number; /** Dead: for how long (s). */ deadS: number | null }
type DropHere = Drop & { model: T.Group; label: HTMLElement; t: number; /** On its way out of whoever fell: from where, and for how long (s). */ hop: { x: number; y: number; z: number; s: number; isDown?: boolean } | null; /** How long it has lain (s). */ lainS: number; /** Who has it now, when it sets out for them (ms), and, once it has, from where. */ taken?: { by: string; at: number; from?: T.Vector3 }; /** They stand by it with no room for it, and have been shown. */ isRefused?: boolean }
/** `t…`: where it is by the last word of the server, driven on since. */
type CarHere = CarInfo & Pick<DrivenHere, 'lift'> & { tx: number; ty: number; tz: number; tf: number; tt: number; model: CarModel; /** A taxi of the machines that goes for someone now: heard to, for as long. */ isCharging?: boolean; /** When it was last heard to stop and back. */ backedAt?: number; bar: Overhead | null; barS: number; fumeS: number; /** Until sparks come next out of what it saw with (s). */ sparkS: number }
/** A level and health over someone, there on the page (px). */
type ToldHere = { bar: Overhead; x: number; y: number; far: number; isFirst: boolean }
type SheepHere = Mover & { model: T.Mesh }
type Machine = { x: number; y: number; z: number; tx: number; ty: number; tz: number; dx: number; dy: number; dz: number; far: number; pieces: NonNullable<TabletInfo['body']>['pieces']; model: MachineModel; goingS: number }
type TabletHere = TabletInfo & { machine: Machine | null; label: HTMLElement; bubble: HTMLElement; bubbleS: number }
type BombHere = { model: T.Mesh; at: number; x: number; y: number; z: number; /** Where it is thrown from, how long it flies and has flown (s). */ from: [number, number, number]; flightS: number; flownS: number }
type Aim = { x: number; y: number; z: number; nx: number; ny: number; nz: number; far: number; body?: string; cell: number; /** Seen through what is before it. */ isBehind?: boolean }

/** On their way through a door, and the server says nothing of it for so long: they never went (s). In by it, and nothing comes of that: the same. */
const UNSURE_S = 1.2
const NOWHERE_S = 4
/** One who has struck, been struck, or had one of them after them is fighting, for so long after (ms). */
const FIGHT_MS = 10_000
/** The camera as it was, kept in the tab over a refresh. */
const VIEW_KEPT = 'games:weat-view'
/** Which page this is, kept in the tab over a refresh. */
const PAGE_KEPT = 'games:weat-page'
/** The step of the picture left to the game (autoPicture.ts), kept for the next time on this device. */
const PICTURE_KEY = 'games:weat-picture'

/** One who drives sees so far ahead of the car for each m/s (m). */
const AHEAD_S = 0.42
/** It runs into something so hard (m/s) that it is told; and so many of these are a whole jolt. */
const CRASH_V = 2.5
/** A shot that ends so near someone, or a car's middle, is on them (m); two of its pellets so near each other are heard as one; and of the cases out of a gun at once so many are heard to fall. */
const ON_BODY_R = 0.75
const ON_CAR_R = 2.7
/** The wall round the land is told of so far before its guns fire (m); again, once they have been away from it for so long (s). */
const CORDON_SAID_M = 14
const CORDON_SAID_AGAIN_S = 60
/** The bullets of the guns on the wall round the land fly as this one's. */
const SENTRY_FLIES = 'ak47'
/** It stops and backs with a sound of its own that goes on for so long (ms): not begun again before. */
const BACKED_MS = 1800
/** A gun's step is told to be heard so much before its time (s): two frames of a screen that draws sixty a second. */
const ACTS_AHEAD_S = 0.034
const SIDE_BY_SIDE_R = 1.6
const CASES_MOST = 6
/** A car's door is shut again so long after it is opened; and one with an empty tank is heard to be tried so often at the most (ms). */
const DOOR_SHUTS_MS = 620
const CRANK_EVERY_MS = 4500
const CRASH_JOLT_V = 18
/** From here on a crash is heard as a heavy one (m/s). */
const HEAVY_CRASH_V = 8
/** So near where a car runs into something, a robot is what it ran into (m). */
const RAMMED_R = 1.1
/** Someone run into slows it so. */
const RAM_K = 0.82
/** A `ping` unanswered for so long is asked again (ms). */
const PING_LOST_MS = 5000
const SEND_EVERY_MS = 100
const DIG_EVERY_MS = 170
const PUT_EVERY_MS = 230
/** How long a finger rests before a tap turns into a held one (ms). */
const HOLD_MS = 260
/** Things are begun to be used no sooner than this after one another (ms): a little over what the server lets by (USE_EVERY_S, game.ts). */
const USE_AGAIN_MS = 350
const BUBBLE_S = 4
/** What a player says stays over them so long, and longer for each character of it, up to so long (s). */
const SPEECH_S = 4
const SPEECH_EACH_S = 0.08
const SPEECH_MOST_S = 10
/** And lies so far over their name's foot; over the player's own head, which has no name, its point just clear of it (px). */
const SPEECH_OVER_NAME_PX = 34
const SPEECH_OVER_HEAD_PX = 6
/** How far its point comes out of it (px). */
const SPEECH_POINT_PX = 6
const STUCK_S = 0.5
/** What struck someone is the nearest of them, so near (m). */
const STRUCK_R = 3
/** How long someone struck is red (s), and the number of what they lost is shown. */
const RED_S = 0.22
/** Whom nothing hurts for now is seen and unseen in turn, each for so long (ms). */
const LOSS_S = 1
/** Where something a taxi saw with was shot off, sparks come out again and again, so long after one another (s). */
const SPARKS_S = [0.12, 1.5] as const
/** How long the sparks of a critical blow are seen (s): their film (styles/pixel.css), and a little more. */
const SPARK_S = 0.42
/** How long any word told over the world takes to go, at its end (s). */
const FADE_S = 0.33
/** A word told among others: its size, and how far up out of their way it is. And how fast it goes there. */
type Row = Pick<Told, 'w' | 'h' | 'up'>
type Raised = { row: Row; x: number; y: number; word: HTMLElement }
const ROW_UP_K = 14
/** The pointer so far off a paper is still meant for it (m); and what is kept beside the paper of one's own lane is pinned to (`pin`). */
const PAPER_SLACK = 0.12
const NO_EDGES: Clear = { left: 0, top: 0, right: 0, bottom: 0 }
export const PAPER_PIN = 'paper'
/** How long one faces the way it went, at the least and the most (ms); and how near the pointer a robot is meant (px). */
const FACE_MS = 320
const FACE_MAX_MS = 900
/** A gun is held out so long after a shot (s); aimed with no pointer, at the nearest within so much of its range; and asked to be filled so often at most (ms). */
const SHOT_S = 0.6
/** Shots of one gun that come at once: the least from one to the next (ms), so much of the time it takes between them, and none later than so long (ms). */
const SHOTS_APART_MS = 44
const SHOTS_APART_K = 0.9
const SHOT_LATE_MS = 160
/** A shot fired within so long of when it was due is counted from then (ms). */
const SHOT_DUE_MS = 40
/** A pull of the trigger so much too soon is kept, and fires as soon as the gun can (ms). */
const PULL_KEPT_MS = 200
const AIM_FAR = 0.7
const AIM_FAR_M = 24
/** Looking far off with no mouse, the gun is aimed at whoever is this near the middle of the picture (px). */
const FAR_MEANT_PX = 70
/** The server is told where they look so often (ms), and as it has moved so far (m); and the camera goes up and down with the ground there so fast (1/s). */
const EYE_EVERY_MS = 100
const EYE_STEP = 1
const FAR_RISE_K = 4
const RELOAD_ASK_MS = 600
/** How far a shot may stray is shown by so many ways it may go, side by side; and as that changes, so soon (1/s). One who stands turns to where they aim this fast (1/s). */
const STRAY_WAYS = 9
const STRAY_K = 14
const AIM_TURN_K = 14
/** How fast they go is evened so soon (1/s); brought somewhere at once, no one goes faster than this (m/s). */
const SPEED_K = 12
const SPEED_MOST = 20
/** A gun is raised or lowered so soon to what its shot would strike (1/s). */
const AIM_RISE_K = 20
/** Aimed at something farther round than the first of these, whoever walks goes backward; and forward again within the other (rad). */
const BACKWARD = [1.85, 1.3] as const
const MEANT_PX = 44
/** With no way pointed, the nearest within so much more than the weapon's reach is struck at (m). */
const MEANT_R = 1.6
/** A dead one falls, lies, and is gone, all in so long (s); how long its health is shown after a blow. */
const DEAD_S = 3
/** Its wreck smokes for so long (s). */
const SMOKES_S = 2.4
const SINK_S = 0.6
const BAR_S = 3
/** With so much of its health gone smoke comes from under a car's hood. */
const FUMES_AT = 0.5
/** With no pointer, a gun is on whoever drives a car this straight before them; and it is held up anew so often (ms). */
const HOLD_UP_COS = 0.88
const HOLD_UP_EVERY_MS = 250
/** The pointer this near one who stands by a car means them, not the car (px). */
const MEANT_BY_CAR_PX = 16
/** Its arms are out for someone so near (m). */
const AFTER_R = 12
/** So near one of them, one gets on so much more slowly. */
const HELD_R = 0.75
const HELD_K = 0.6
/** What one does that slows one, by its name. */
const [CRATE, USING] = ['weat.fact.crate', 'weat.fact.using'] as const
/** So long in something solid, with no step getting out of it, they are put beside it (s). */
const WEDGED_S = 0.3
/** The name of what lies there, the nearest of it, is shown so near (m). */
const DROP_NAME_R = 5
/** A thing picked up is with who has it in so long (ms). */
const TAKEN_MS = 180
/** The page's own count of stamina, off by more than this, is set to the server's at once. */
const STAMINA_OFF = 6
/** How long lying down takes, sitting down, and getting up (s); and how high they step over the edge of the bed (m). */
const LIE_S = 1.1
const SIT_S = 0.7
const UP_S = 0.6
const STEP_UP = 0.22
/** What moves them, by the keyboard. */
const GO_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']
/** (Under the knife they are not to get up.) */
type OwnRest = Exclude<Rest, 'surgery'>
const GET_UP: Record<OwnRest, Doing> = { sleep: { name: 'weat.do.getUp' }, lie: { name: 'weat.do.getUp' }, sit: { name: 'weat.do.standUp' } }
/** Someone else is seen on what they rest on only from so near it (m): another room has things by the same names. */
const ON_IT_R = 4
/** How high over a head the ring of what is eaten is (m): over the name, where there is one; and how long it takes to go (s). */
const RING_UP = 0.3
const RING_OVER_NAME = 0.72
const RING_OVER_S = 0.6
/** That there is nothing left to fill a gun with is shown for so long after it was last tried (ms). */
const NONE_MS = 1200
/** How large it is, and how far from it what stands beside it (px). */
const RING_PX = 40
const BY_RING_PX = 10
/** On a seat a head is so much lower (m). */
const SEATED_DOWN = 0.36
/** A fallen player is drawn so large: from head to foot, such a share of the picture's shorter side; but no less than so many times as large as before. */
const FALLEN_SHARE = 0.34
const FALLEN_TIMES_MIN = 1.4
/** What of the page is clear for the pin that leads the way is looked at anew so often (ms). */
const CLEARING_EVERY_MS = 200
/** The picture makes room for the words by such a share of its height, or, on a phone held sideways, of its width. */
const FALLEN_UP = 0.27
const FALLEN_LEFT = 0.32
/** Where the words begin (of the picture's height: WeatFell.tsx); the largest of the shots needs so much over them (of its shorter side). */
const WORDS_TOP = 0.37
const WORDS_ROOM = 0.6
/** How much of the colour stays gone while the fall is seen again. */
const SEEN_AGAIN_DRAIN = 0.55
/** One who stands less than this beside the line to the camera is before what it shows (m). */
const OTHER_SIDE = 0.75
/** Seen again in a room, it is from no lower than this (rad). */
const ROOM_RAISED_MIN = Math.PI / 6
/** Whether a camera sees them is looked at from so far before them, step by step, and so far to either side of them (m). */
const SIGHT_FROM = 1.5
const SIGHT_STEP = 0.6
const SIGHT_SIDE = 0.9
/** A room moves so fast to what is clear of the page as that changes (1/s). */
const CLEAR_K = 8
/** Someone who falls goes on as they went, so much of their speed; and from one of them so near (m), or from what threw them faster than this (m/s). */
const FALLEN_KEEP = 0.7
const FELLED_R = 3.5
const FELLED_V = 3
/** Of what the server says while the world is slow, so much waits to be seen at the most. */
const LATER_MAX = 600
/** What someone had on them flies out as they fall: for so long after (s), from so near (m), up so fast (m/s), pulled down (m/s²), and there so soon (1/s). */
const SPILL_S = 0.5
const SPILL_R = 4
const HOP_V = 2.4
const HOP_G = 12
const HOP_K = 4.5
/** Which doors are about is looked at again so often (ms); and one that is drawn no higher is outlined so high (m). */
const DOORS_EVERY_MS = 300
/** Shops open and shut on the minute. */
const SHOPS_EVERY_MS = 60_000
const DOOR_LEAST_H = 2.1
/** The land's doors, as things there is something to do with: each by its place among them. */
const DOOR_ID = /^door:(\d+)$/
const doorThing = (d: Door, i: number): Fixture => ({ id: `door:${i}`, kind: 'door', x: d.x, z: d.z, w: 0, d: 0, faces: 'south', place: d.place, does: 'enter' })
/** Neither day birds nor owls are heard in a room: the light between day and night (hear.ts). */
const INDOOR_DAY = 0.45
/** Thrown by a car, one slows so soon (1/s), is off the ground so fast (m/s), and has no way of their own while faster than this (m/s). */
const THROWN_K = 3.2
const THROWN_UP_V = 2.6
/** A blow coming down from a jump: so many times a body's dust where it strikes, and so hard a jolt; and how hard one stumbles whose blow struck nothing. */
const LEAP_DUST = 2.2
const LEAP_JOLT = 0.3
const STUMBLE = 0.6
const THROWN_V_MIN = 1.5
/** After one driver's horn no other's is heard for so long (ms): the street is never loud with them. One about to run into the player is heard sooner. What one driver presses again within so long is all one; each press is a little quieter. */
const HORN_EVERY_MS = 20_000
const HORN_NEAR_EVERY_MS = 6000
const HORN_NEAR_R = 24
const HORN_AGAIN_MS = 3500
const HORN_AGAIN_K = 0.8
/** The blow is heard just after the blast that dealt it (ms). */
const HURT_LATE_MS = 90
/** What someone is struck by is from a jump, so soon after they came down on them from one (ms). */
const LEAPS_MS = 600
/** After a finger's tap, how long the cell it did something to stays framed (ms): the finger was over it. */
const TAPPED_MS = 900
/** How fast a thrown bomb flies (units/s). */
const THROW_V = 15
/** How far off thunder is for each second it is late (units; nearer than the real one, for so small a world). */
const THUNDER_V = 40
/** How far down the picture's line of sight is followed: from over the highest thing to the lowest, aslant. */
const SIGHT = 170
/** Squares farther than this from the player are forgotten, once so many are held; and a square asked for is asked for again after so long (ms). */
const FORGET_FAR = 260
const HELD_MAX = 700
const ASK_AGAIN_MS = 4000
const ASK_MAX = 64
/** What has changed is asked for to be on the map, too, so far round the player (units), or as far as the small map is seen, or everywhere while the whole map is open: so often (ms). The map is drawn for so long at most in a frame (ms). */
const MAP_NEAR = 110
const MAP_ASK_EVERY_MS = 250
/** The sun moves on in the picture so often (ms). */
const SUN_EVERY_MS = 5000
const MAP_DRAW_MS = 2
/** A part's picture is kept so long after a map last showed it (ms). */
const PICTURE_KEPT_MS = 30_000
/** How fast a step up is risen to, and the pose of a jump taken (1/s). */
const RISE_K = 14
const LEAP_K = 18

/** The mouse's buttons that turn the camera and move it as they are dragged, the right and the middle one (`PointerEvent.buttons`). */
const TURN_BUTTON = 2
const MOVE_BUTTON = 4
/** A press that moves no farther than this is one on what is under it, not a drag (px): the mouse's, and a finger's; and a finger beside a thing by so much means it. */
const CLICK_PX = 5
const TAP_PX = 14
const THING_SLACK_PX = 26
/** A thing's menu and its panel keep so far in from the edges of the screen (px). */
const PIN_IN_PX = 10
/** A point on the way to a thing is come to within this (m). */
const CAME_R = 0.25
/** And so near the last of them they are at it, whether or not the thing is then at hand (m). */
const THERE_R = 0.1
/** How soon the camera, moved aside, is back at the player once they go on (1/s): a spring that does not swing. */
const BACK_K = 9
/** So long after a blow or a shot at a point of the picture they still aim there (ms): from one click to the next, the camera that follows them keeps still. */
const AIMS_MS = 350
/** Turned so far by hand (rad), the camera is theirs; and so near north it is at north. */
const BY_HAND = (2 * Math.PI) / 180
const AT_NORTH = Math.PI / 180

/** The shapes with no front: a material's facing is its look (tiles.ts), the first as it is put down. */
const UNTURNED: Shape[] = ['block', 'slab', 'pillar']
/** Put down farther than this from where they were (units), a player comes out of the dark there: once it is there to be seen, or after so long (ms). */
const FAR_OFF = 20
const DARK_MOST_MS = 6000
/** Up again after a fall, the loading screen stays for so long at least (ms; the user's wish, 2026-12-24), however soon all is there: there is something to read on it. */
const RISE_LEAST_MS = 3000
/** Meanwhile more is made than what is seen at first: all round them, whichever way they turn, which is waited for no longer than this (ms); and of the map so much with each frame (ms). */
const RISE_ROUND_MOST_MS = 7000
const RISE_MAP_MS = 12
/** How full its bar gets by the time alone, before what is round them is there. */
const RISE_WAITS_AT = 0.95

/**
 * What each part of the loading is of all of it, about as long as each takes: the land's file, the squares round the
 * player, the shaders and the models, and the first pictures drawn, unseen.
 */
const LOADS = { land: 0.3, squares: 0.25, shaders: 0.15, models: 0.05, rehearsal: 0.2 }
/** How long the models are made for in a frame (ms), so many of them; how long all is drawn for, unseen; and the map near the player, before it is seen. */
const MODELS_MS = 6
const MODELS_N = 192
const REHEARSE_MS = 12
const FIRST_MAP_MS = 40
/** The player is let in once so many pictures one after another each took no longer than this (ms), or after so many. */
const SMOOTH_MS = 40
const SMOOTH_N = 3
const SMOOTH_MOST_N = 40
/** However little has come, no one waits longer than this once the world has answered (ms). */
const LOAD_MOST_MS = 25_000
const LAND_AGAIN_MS = 3000
/** Nor for the server to put them where they come in (ms). */
const PUT_MOST_MS = 3000

type Speed = { vx: number; vy: number; vz: number }
const STILL: Speed = { vx: 0, vy: 0, vz: 0 }
/** So many of their mutterings are followed by a sigh or the like, so long after they begin (s). */
const ASIDE_SHARE = 0.4
const ASIDE_IN_S = 2.4
const speedOf = (at: { x: number; y: number; z: number }, x: number, y: number, z: number, dt: number): Speed => (dt ? { vx: (at.x - x) / dt, vy: (at.y - y) / dt, vz: (at.z - z) / dt } : STILL)
/** From one word of the server to the next takes so long, and a little (s): whoever it tells of goes evenly from place to place meanwhile, not in jerks. */
const GLIDE_S = 0.12
function glide(m: Mover, dt: number) {
  const k = m.leftS > dt ? dt / m.leftS : 1
  m.x += (m.tx - m.x) * k
  m.y += (m.ty - m.y) * k
  m.z += (m.tz - m.z) * k
  m.leftS = Math.max(0, m.leftS - dt)
}
/** One dragged under a car is where the car as it is drawn has them. */
function drawnUnder(m: Mover, at: { x: number; y: number; z: number; facing: number } | null) {
  if (at) Object.assign(m, at, { tx: at.x, ty: at.y, tz: at.z, tf: at.facing, leftS: 0 })
}
/** How tall one is that a gun is aimed at (m). */
const tallOf = (who: object) => ('kind' in who && 'level' in who ? robotOf(who.kind as RobotKind, who.level as number).h : PLAYER_H)
/** How hard a blow of so much damage throws a body about (1: a good one). */
const joltOf = (damage: number) => Math.min(1.5, 0.35 + damage / 45)

const toward = (a: number, b: number, k: number) => a + (b - a) * k
const turnTo = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k
/** `facing` turned no more than a swing that way needs: until the arms reach it from there. */
const besides = (facing: number, way: number) => {
  const off = Math.atan2(Math.sin(way - facing), Math.cos(way - facing))
  return facing + Math.sign(off) * Math.max(0, Math.abs(off) - SWING_SIDE)
}

export class Play {
  readonly stage: Stage
  paused = false
  /** A step up is jumped for the player as they come to it (their setting). */
  isAutoJump = true
  /** What the camera has straight up, on foot and at the wheel: north; the way they go, which it turns after (following.ts); or whatever they turned it to by hand. */
  private cameras: Cameras = { walking: 'free', driving: 'free' }
  /** How far they have turned it by hand while it was to turn after them (rad). */
  private byHand = 0
  private following = new Following()
  /** How far it was turned on foot, when they got into the car. */
  private turnOnFoot = 0
  /** What is in hand: what a tap on the world uses. */
  hand: Item = { what: 'pickaxe' }
  land: Land | null = null
  private landing: Promise<Land>
  private grid = new Grid(() => null)
  /** The area from above, as it is known, each part of the land on a canvas a pixel to a cell; under it, once it has come, the part's picture as it was made. */
  readonly mapSheets = LAND_PARTS.map(([x, z]) => ({ x, z, canvas: document.createElement('canvas'), picture: null as HTMLImageElement | null, asked: null as HTMLImageElement | null, seenAt: 0 }))
  /** All of the land in one picture, a quarter as fine: what the map shows from farther off. */
  private mapWhole: HTMLImageElement | null = null
  readonly map: LandMap
  /** How far the land's zones are up (zones.ts). */
  rises: Rises = {}
  /** How far the alliance's goals have come (alliance.ts), and what the model is called. */
  goals: Goals = { points: NO_POINTS, model: '' }
  /** The whole of it is looked at. */
  isMapOpen = false
  /** So far round the player the small map is seen (m). */
  mapSeenR = 0
  /** Where on the land they were last. */
  private outside: { x: number; z: number } | null = null
  private mapAskedAt = 0
  /** The squares that are not as the land began: null until what they are now has come. When each was asked for (ms), and those to ask for. */
  private changed = new Map<number, Uint8Array | null>()
  /** The ways into the buildings with a room, and the room the player is in. */
  private doors: Door[] = []
  private doorThings: Fixture[] = []
  /** Those of them that are about, as the stage has them; and when that was last looked at (ms). */
  private doorsNear: Fixture[] = []
  private aboutAt = -Infinity
  private room: (NonNullable<Inside['room']> & { plan: RoomPlan }) | null = null
  private near: Fixture | null = null
  /** The one under the mouse, whether near or not; the one that is lit and named, and its name; and the one whose menu is open. */
  private pointed: Fixture | null = null
  /** The mouse's pointer over the world; null: the plain one. */
  private pointer: Pointer | null = null
  /** The one put to use last, and what was pointed at then: it stays the one at hand till they walk, or point at another. */
  private used: { thing: Fixture; pointed: Fixture | null } | null = null
  private lit: Fixture | null = null
  private litName: HTMLElement | null = null
  /** What there is to do with it, after its name; and what that says. */
  private litOffer: HTMLElement | null = null
  private litSays = ''
  /** Which shops are shut, as their doors are lit; and when that was last looked at (the earth's ms). */
  private doorsNow = ''
  private shopsAt = 0
  private menu: Fixture | null = null
  /** What stands on the page at a thing in the room, and where it was put last (px). */
  private pins = new Map<HTMLElement, { thing: string; x: number; y: number }>()
  /** What stands beside the ring of what the player eats or puts to use. */
  private ringPin: HTMLElement | null = null
  /** What leads them to the place marked while they drive. */
  private navigation: Navigation
  private wayHeard: ((way: { x: number; y: number; far: number } | null) => void) | null = null
  /** What of the page is clear for the pin that leads there, as last looked at, and when; and the pin. */
  private clearingOf: ((far: number) => Clearing) | null = null
  private clearing: (Clearing & { at: number }) | null = null
  private edge = new Edge()
  private wayOut: HTMLElement | null = null
  private endLocale: () => void
  private keysAt: EventTarget
  /** What explosions have left on the squares' ground (scar.ts): of one that is not at hand, as it was last known. */
  private scars = new Map<number, Scar>()
  private askedAt = new Map<number, number>()
  private wanted = new Set<number>()
  private ears: Ears
  private voices: RobotVoices
  private link: ReturnType<Host['link']>
  private me: (Walker & Stood & { id: string; name: string; facing: number; stride: number; step: number; model: PersonModel | null; shine?: Shine | null }) | null = null
  private own: Own = NOTHING
  private team = NO_TEAM
  /** (None: not told of them yet.) */
  private friends: FriendsNow | null = null
  /** Those asked to be friends, by the number of the asking, whose answer has not come. */
  private asks = new Map<number, (no: FriendNo | null) => void>()
  private asked = 0
  private mates: ReadonlyMap<string, Mate> = new Map()
  private myProfile: Profile | undefined
  /** What the player has just said, over their head. */
  private speech: Speech | null = null
  private codex: readonly CodexEntry[] = []
  private players = new Map<string, Person>()
  private sheep = new Map<string, SheepHere>()
  private tablets = new Map<string, TabletHere>()
  private bombs = new Map<string, BombHere>()
  private robots = new Map<number, RobotHere>()
  /** Who is eating or putting something to use, the player too. */
  private uses = new Map<string, UseHere>()
  /** What the player sleeps in or sits on, and for how long (s); and where they are in it, how far, 0 to 1, and whether they stay. */
  private resting: { thing: Fixture; how: OwnRest; s: number } | null = null
  private spot: Settled | null = null
  private dead: RobotHere[] = []
  private drops = new Map<number, DropHere>()
  private cars = new Map<number, CarHere>()
  /** How fast the player is thrown. */
  private thrown = { x: 0, z: 0 }
  /** Knocked off their feet: for so long yet (s); and dragged under a car. */
  private downS = 0
  private under: Under | null = null
  /** For how long they have pressed on with something solid in them, and got nowhere (s). */
  private wedgedS = 0
  /** The car they drive, as this page moves it on; what is in its tank; and whether the button that stops it is held. */
  private wheel: (Driven & { id: number }) | null = null
  private fuel = 1
  private isBraking = false
  /** The horn heard last: whose, when, and how loud it was. */
  private horn = { id: -1, at: -Infinity, k: 1 }
  /** The attack button is held; when the last swing was (ms), and until when one faces its way. */
  private isAttacking = false
  private swungAt = -Infinity
  /** When a weapon was last used at a point of the picture (ms). */
  private aimedAt = -Infinity
  /** A blow on the way down from a jump struck nothing: until when they stagger (ms). */
  private staggersUntil = -Infinity
  /** The trigger pulled, and not fired yet: when (ms), and at what point of the page (null: at the nearest). */
  private pull: { at: number; point: { x: number; y: number } | null } | null = null
  /** Food and medicine are used only for as long as what began it is held (the settings). */
  isHeldToUse = false
  /** What was pressed to use something is still held: which place of the pack, and when the server is to be asked for it (ms; Infinity: it has been). Nothing else is done by it until it is let go. */
  private useHeld: { slot: number; askAt: number } | null = null
  private useAskedAt = -Infinity
  /** The pack's own button for it is held. */
  private isUseButton = false
  /** When they were last struck, or had one of them near and after them (ms). */
  private beset = -Infinity
  /** The swing the ground has jolted for (its `swungAt`). */
  private joltedFor = -Infinity
  private facedUntil = 0
  /** The way of the last swing (rad): the body turns only as far as the arms cannot reach it; null: they face all the way there, as with a gun. */
  private swungTo: number | null = null
  private time = 60
  /** How far the server's clock is ahead of this device's (ms). */
  private aheadMs = 0
  private raf = 0
  /**
   * Whether each picture is drawn after the page's own is done, not before it, and seen with the next: while a window is
   * dragged. What the page moves is then on the screen a picture sooner, and as many pictures of the game are drawn.
   */
  isDrawnAfterPage = false
  private afterPage = new MessageChannel()
  private last = 0
  private sentAt = 0
  private wasMoving = false
  private wasRunning = false
  /** In the air a frame ago. */
  private wasUp = false
  private way = { x: 0, y: 0 }
  /** The keys held down, whatever lies over the world. */
  private keys = new Set<string>()
  /** Something lies over the world (the bag, a dialog): no key moves them. */
  private isCovered = false
  private isJump = false
  /** The stick is pushed right out. */
  private isPushed = false
  private stamina = rested()
  /** How far the player is still drawn under where they stand, just stepped up (they rise to it, not at once), and how much they are in the air. */
  private rise = 0
  /** The same, stepped up in one go on what is not ground; and whether they jumped, and are not down yet. */
  private climbed = 0
  private isAloft = false
  private footing: Footing | null = null
  /** How high someone is drawn: on the ground as it slopes (footing.ts). */
  private standOf = (p: Stood, dt: number, isUp?: boolean) => {
    if (this.footing && !this.room) return this.footing.stand(p, dt, isUp)
    p.drawnY = undefined
    return p.y
  }
  private leap = 0
  private pointers = new Map<number, { x: number; y: number }>()
  private press: { id: number; x: number; y: number; at: number; isHeld: boolean; isTouch: boolean; hand: Item; doneAt: number } | null = null
  /** Two fingers on the world; or the mouse dragging it: where it was last. */
  private fingers: Fingers | null = null
  private drag: { x: number; y: number; isMove: boolean } | null = null
  /** A press on the world that is, unless it moves, one on the thing in the room under it. */
  private click: { x: number; y: number; isTouch: boolean; isStop?: boolean } | null = null
  /** How far from the player the camera has been moved to look elsewhere; whether it is on its way back. */
  private aside = { x: 0, z: 0 }
  private isBack = false
  /** They look far off along the gun in hand (Z, or the pad's button): since when it is pushed on (s), what the server was last told, and how much higher the ground is there. */
  private isFarAsked = false
  private far: { pushedS: number; told: { x: number; z: number } | null; at: number } | null = null
  private farUp = 0
  private asideV = { x: 0, z: 0 }
  /** What a finger's tap has just done, still framed. */
  private tapped: { frame: NonNullable<Parameters<Stage['frame']>[0]>; until: number } | null = null
  private hover: { x: number; y: number } | null = null
  private isPointerOut = false
  /** Whether the mouse was moved since they last walked by the keys or went through a door: one left lying points at nothing. */
  private isPointing = false
  private zoom = 1
  /** The zoom out on the land, kept while in a room. */
  private zoomOut = 1
  /** The zoom a room was given; one the player chooses is kept. */
  private roomZoom = 0
  /** What of the page is kept clear of in a room; and as it is now, on its way there. */
  private clear: Clear = { left: 0, top: 0, right: 0, bottom: 0 }
  private clearNow: Clear | null = null
  /** What windows leave of the page, for the player to be seen in the middle of; the last there was, on its way to that; and how far they are on the way there, 0 to 1. */
  private beside: Clear | null = null
  private besideLast: Clear = { left: 0, top: 0, right: 0, bottom: 0 }
  private besideK = 0
  /** The thing whose window was opened last, and is used for as long as they stay by it (`isInUse`). */
  private opened: Fixture | null = null
  /** The thing whose window opens once the server tells what is in it. */
  private awaited: Fixture | null = null
  /** Who of those who are no players last said something to them (`voiceOf`), until they are gone from them. */
  private talking: string | null = null
  /** The door they are asked at whether to live there. */
  private claimAt: Fixture | null = null
  /** Whether a window has this key for itself now. */
  isKeyTaken: (code: string) => boolean = () => false
  /** The window of the thing they put to use is open (`opened`): F shuts it. */
  isAtWindow = false
  /** The bath they are in: how far from where they stand they are drawn (units), and how fast they go there. */
  private bath: { id: string; bathing: Bathing; x: number; z: number; went: { x: number; z: number } } | null = null
  /** A code stone too far off to open, or a thing in the room something is to be done with: walked to first. */
  private errand: { aim: Aim; hand: Item; stuckS: number } | { thing: Fixture; doing: Doing; way: { x: number; z: number }[]; stuckS: number } | null = null
  /** How large the world is on the page (px): kept, for to ask the page while things on it change makes it lay itself out at once, for every word. */
  private page = { w: 0, h: 0 }
  /** They are in the world, and see it; until then it is made ready (`load`). */
  isIn = false
  private landShare = 0
  private isCompiled = false
  private models: Iterator<void> | null
  private modelsMade = 0
  private rehearsal: Iterator<number, void> | null = null
  /** How much of it is done (0 to 1). */
  private rehearsed = 0
  private saidAt = 0
  private smooth = { n: 0, all: 0 }
  private trouble: Trouble | null = null
  private share = 0
  /** Since when it is dark, somewhere else (ms); null: it is not. */
  private darkAt: number | null = null
  /** How the crisis began, while it is shown: nothing else is seen, and the world goes on. */
  opening: OpeningScene | null = null
  /** It is to be shown before they choose who they are: the page's, for one who has not seen it. */
  isOpeningDue = false
  /** What goes on being heard of it. */
  /** The lift they ride, since when (ms), and how many pictures of what is at its other end were drawn unseen, one after another each in good time, and in all. */
  private lift: { ride: Ride; at: number; smooth: number; all: number } | null = null
  /** They are on their way through a door; and the doors that anyone has opened, till they are shut again. */
  private passing: Through | null = null
  private throughs = new Set<Through>()
  private redS = 0
  /** Fallen: seen as falling.ts says, until they are up again; from what zoom, and turned how far. */
  private fallen: Falling | null = null
  private before = { zoom: 1, turn: 0, round: 0 }
  /** What went on about the player, kept to be seen again once they have fallen; and how far round the camera has gone in the shot it is at, and which way round each is taken. */
  private film = new Film()
  private shotRound = 0
  private shotTurns = new Map<Shot, number>()
  /** What flies about, kept with it. */
  private readonly effects: Stage['effects']
  /** What the server has let go of since and the film still shows, unseen but in it. */
  private kept = new Set<T.Object3D>()
  /** The fall is seen again now, once through; with what the player held as that began. */
  private isSeenAgain = false
  private heldBefore: HeldKind | null = null
  private body: Body | null = null
  private fellBy: (Pick<Fallen, 'cause' | 'life'> & { at?: { x: number; y: number; z: number } }) | null = null
  /** On their way up again, behind the loading screen: since when (ms), and whether the server has been asked for it, and has them up. Until then they are down in the world, where nothing harms them. */
  private gettingUp: { from: number; isAsked: boolean; isUp: boolean } | null = null
  /** What the server has said since, and when (s after the fall): it is seen as the slowed world comes to it. */
  private later: { at: number; m: Extract<FromWorld, { t: 'tick' }> }[] = []
  /** All of it is gone through at once, unseen and unheard. */
  private isCatchingUp = false
  /** How fast the player goes now (m/s). */
  private going = { x: 0, z: 0 }
  /** How fast they go over the ground, evened (m/s): a shot strays by it (stats.ts). */
  private speed = 0
  private losses: { x: number; y: number; z: number; s: number; word: HTMLElement; row?: Row; lastsS: number; /** Stays where it is. */ isStill?: true }[] = []
  private seen = { x: 0, y: 0, z: 0 }
  /** What the camera looks at before it is moved aside: the player, or the room they are in. */
  private lookedAt = { x: 0, z: 0 }
  /** The weather there is, and one looked at instead of it (the dev panel's). */
  private weather: Weather | null = null
  private tried: WeatherKind | null = null
  /** The dev panel's, on this page alone: somewhere else to look at, and a time kept to (minutes into the day there). */
  look: { x: number; z: number; y?: number } | null = null
  clock: number | null = null
  /** How long the server's last answer to a `ping` took, there and back (ms); null: none yet on this link. */
  latencyMs: number | null = null
  /** When the `ping` not yet answered was asked. */
  private pingAt: number | null = null
  /** The dev panel's, told to the server: hurt by nothing, never short of rounds, weighed down by nothing, and so many times as fast; and, for this page to see to, never tired. */
  private being = { isSafe: false, isTireless: false, hasEndlessRounds: false, hasEndlessLoad: false, speed: 1 }

  constructor(
    canvas: HTMLCanvasElement,
    /** Over the canvas: names, and what is said. */
    private words: HTMLElement,
    private hears: Hearing,
    area: string = FIRST_AREA,
    private host?: Host,
  ) {
    this.stage = new Stage(canvas, this.grid)
    this.effects = this.film.through(this.stage.effects)
    // (A part's canvas takes its room only once something is drawn on it.)
    for (const { canvas } of this.mapSheets) canvas.width = canvas.height = 0
    this.map = new LandMap(this.cellsKnown, (c) => this.land?.linesOf(c) ?? [], (pixels, part, x, z) => {
      const { canvas } = this.mapSheets[part]
      if (!canvas.width) canvas.width = canvas.height = PART_SIZE
      canvas.getContext('2d')!.putImageData(new ImageData(pixels, CHUNK, CHUNK), x, z)
    }, (part) => !host && (this.mapSheets[part].asked === null || !!this.mapSheets[part].picture))
    this.stage.isCovered = true
    this.models = host ? null : this.stage.models()
    void this.stage.compile().catch(() => {}).then(() => (this.isCompiled = true))
    this.landing = this.askForLand()
    this.navigation = new Navigation({ shown: (leads) => hears.shown({ leads }), say: hears.say })
    this.ears = new Ears((name, x, y, z, k) => this.sound(name, x, y, z, k), hears.around)
    this.voices = new RobotVoices((name, { id, x, y, z }) => this.sound(name, x, y, z, 1, `${id}`, this.robots.get(id)))
    const onLink = (isUp: boolean) => {
      this.latencyMs = this.pingAt = null
      hears.shown({ isUp })
    }
    if (host) this.link = host.link((m) => void this.heard(m), onLink)
    else {
      this.comeBack()
      this.link = new Link<FromWorld, ToWorld>('/api/weat', area, (m) => void this.heard(m), onLink, () => `?page=${this.pageId}${this.isHad ? '&back=1' : ''}`)
      addEventListener('pagehide', this.keepPage)
    }
    this.endLocale = onLocale(this.reword)
    this.keysAt = host?.keys ?? window
    this.keysAt.addEventListener('keydown', this.onKey as EventListener)
    this.keysAt.addEventListener('keyup', this.onKey as EventListener)
    this.keysAt.addEventListener('blur', this.letGo)
  }

  private pictureFrom(url: string, came: (picture: HTMLImageElement) => void) {
    const picture = new Image()
    picture.onload = () => (came(picture), this.map.version++)
    picture.src = url
    return picture
  }
  /** The picture of all the land, once it has come: asked for as it is first wanted. */
  get wholePicture() {
    if (!this.host) this.mapWhole ??= this.pictureFrom(WHOLE_PICTURE, () => {})
    return this.mapWhole?.complete && this.mapWhole.naturalWidth ? this.mapWhole : null
  }
  /** A part's own, the same; those no map has shown for long go again. */
  partPicture(i: number) {
    const now = performance.now()
    const sheet = this.mapSheets[i]
    sheet.seenAt = now
    if (!this.host && !sheet.asked) {
      sheet.asked = this.pictureFrom(PICTURES[i], (picture) => (sheet.picture = picture))
      for (const other of this.mapSheets) if (other.picture && now - other.seenAt > PICTURE_KEPT_MS) other.picture = other.asked = null
    }
    return sheet.picture
  }

  /** Asks the server how far it is: `latencyMs`, once it has answered. One question at a time. */
  ping() {
    const now = performance.now()
    if (this.pingAt !== null && now - this.pingAt < PING_LOST_MS) return
    this.pingAt = now
    this.link.send({ t: 'ping', at: now })
  }

  /** In a fight, fallen in one, at a wheel, or in a lift: not to be disturbed. */
  get isBusy() {
    return !!this.fallen || !!this.wheel || !!this.lift || !!this.passing || !!this.gettingUp || performance.now() - Math.max(this.swungAt, this.beset) < FIGHT_MS
  }
  /** The page is about to be refreshed: out of the world, which keeps their place; the picture stays as it is, and the camera is as it was when they are back. */
  leave() {
    cancelAnimationFrame(this.raf)
    this.link.close()
    try {
      sessionStorage.setItem(VIEW_KEPT, JSON.stringify({ zoom: this.room ? this.zoomOut : this.zoom, turn: this.stage.turning.at }))
    } catch {}
  }
  /** The camera as it was before a refresh. */
  private viewAgain() {
    try {
      const { zoom, turn } = JSON.parse(sessionStorage.getItem(VIEW_KEPT) ?? '{}')
      sessionStorage.removeItem(VIEW_KEPT)
      if (!Number.isFinite(zoom) || !Number.isFinite(turn)) return
      this.zoomTo(zoom)
      this.stage.settle(this.zoom, turn)
    } catch {}
  }

  // ── One page at a time (worker/weatPages.ts) ──

  /** Which page this is, for the server to tell it from the player's others. */
  private pageId: string = newCode() + newCode()
  /** The player has been on this page: its link comes back only if they are on no other since. */
  private isHad = false
  private outBy: PutOut | null = null
  /** Refreshed: the same page still. */
  private comeBack() {
    try {
      const kept = sessionStorage.getItem(PAGE_KEPT)
      sessionStorage.removeItem(PAGE_KEPT)
      const [how] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
      if (kept && how?.type === 'reload') (this.pageId = kept), (this.isHad = true)
    } catch {}
  }
  private keepPage = () => {
    try {
      if (this.isHad && !this.outBy) sessionStorage.setItem(PAGE_KEPT, this.pageId)
    } catch {}
  }
  /** Here again, from wherever the player is now. */
  takeOver() {
    this.isHad = false
    this.link.again?.()
  }

  start() {
    this.last = performance.now()
    /** The picture put off till after the page's own; null: none is. */
    let due: number | null = null
    const turn = (now: number) => {
      this.raf = requestAnimationFrame(turn)
      if (this.isDrawnAfterPage && !this.isEnded) {
        due = now
        this.afterPage.port2.postMessage(null)
        return
      }
      due = null
      step(now)
    }
    this.afterPage.port1.onmessage = () => {
      if (due === null || this.isEnded) return
      const now = due
      due = null
      step(now)
    }
    const step = (now: number) => {
      // (Never back in time: the first picture may have been begun before `last`.)
      const s = Math.max(0, now - this.last) / 1000
      const dt = Math.min(0.1, s)
      this.last = now
      if (this.outBy) return this.opening?.end()
      if (this.opening) this.turnOpening(dt, now)
      else if (!this.isIn) this.load(dt, now)
      else if (this.me && !this.paused) {
        this.turn(dt, now)
        // (Under a panel or a ride of the lift the picture is not what it is in play.)
        if (!this.isCovered && !this.stage.isCovered && !this.lift && this.auto?.drew(s)) {
          localStorage.setItem(PICTURE_KEY, `${this.auto.step}`)
          this.showPicture(this.auto.picture)
        }
      }
    }
    this.raf = requestAnimationFrame(turn)
  }
  end() {
    this.isEnded = true
    this.afterPage.port1.close()
    this.endLocale()
    cancelAnimationFrame(this.raf)
    this.keysAt.removeEventListener('keydown', this.onKey as EventListener)
    this.keysAt.removeEventListener('keyup', this.onKey as EventListener)
    this.keysAt.removeEventListener('blur', this.letGo)
    removeEventListener('pagehide', this.keepPage)
    this.link.close()
    clearTimeout(this.timedNext)
    this.stage.end()
    this.words.replaceChildren()
  }
  /** How finely the world is drawn: as the player has chosen, or, left to the game (null), as finely as is smooth, from where that was the last time. */
  setPicture(chosen: PictureQuality | null) {
    const kept = localStorage.getItem(PICTURE_KEY)
    this.auto = chosen ? null : new AutoPicture(kept === null ? AUTO_STEPS.findIndex((p) => p.sharpness === 'medium' && p.shadows === shadowsOf(null)) : +kept || 0)
    this.showPicture(chosen ?? this.auto!.picture)
  }
  private auto: AutoPicture | null = null
  private showPicture(picture: PictureQuality) {
    this.stage.setPicture(picture)
    this.hears.shown({ picture })
  }
  resize(w: number, h: number) {
    this.page = { w, h }
    this.stage.resize(w, h)
    // (Its canvas is empty at another size.)
    if (this.outBy && this.isIn) this.turn(0.001, performance.now()), this.hears.putOut(this.outBy)
  }

  // ── What the server says ──

  private isEnded = false
  private askForLand = () => (this.host ? Promise.resolve(this.host.land) : landed((share) => (this.landShare = share)))
  /** What keeps them out: in the place of the world, if they are not in it yet. */
  private fail(why: Trouble) {
    if (this.isIn) this.hears.said(t(why))
    else this.trouble = why
  }
  private queue: FromWorld[] | null = null
  /** (ms.) */
  private heldUntil = 0
  /** How many times they have been let in, or taken from here. */
  private greeted = 0
  private async heard(m: FromWorld) {
    if (m.t === 'error') {
      this.greeted++
      this.queue = null
      this.outBy = m
      this.letGo()
      return this.hears.putOut(m)
    }
    if (m.t === 'pong') {
      if (m.at === this.pingAt) this.pingAt = null
      this.latencyMs = performance.now() - m.at
      return
    }
    if (m.t === 'hello') {
      // (What comes while the land is on its way waits for it.)
      this.queue = []
      this.isHad = true
      const greeted = ++this.greeted
      while (!this.land) {
        const { landing } = this
        try {
          this.land = await landing
          this.trouble = null
        } catch {
          this.trouble = 'weat.world.landFailed'
          await new Promise((r) => setTimeout(r, LAND_AGAIN_MS))
          if (this.isEnded || this.greeted !== greeted) return
          if (this.landing === landing) this.landing = this.askForLand()
        }
      }
      if (this.isEnded || this.greeted !== greeted) return
      if (this.outBy) (this.outBy = null), this.hears.putOut(null)
      if (m.land !== this.land.id) return this.hears.outdated(), this.fail('weat.world.outdated')
      this.hello(m, this.land)
      const queue = this.queue ?? []
      this.queue = null
      for (const q of queue) this.take(q)
      return
    }
    if (this.queue) this.queue.push(m)
    else this.take(m)
  }

  /** From now on the page goes by these, as the server does. A world that runs in the page itself (`host`) shares them with it, and tells of none that are not so there already: what it does not know of, a page beside it does (what all costs, on the admin's). */
  private goBy({ guns, numbers, economy, names, carNames }: { guns?: GunEdits; numbers?: NumberEdits; economy?: Economy; names?: ShopNames; carNames?: CarNameEdits }) {
    if (this.host) return
    if (guns) setGunEdits(guns)
    if (numbers) setNumbers(numbers)
    if (economy) setEconomy(economy)
    if (names) setShopNames(names)
    if (carNames) setCarNames(carNames)
  }

  private hello(m: Extract<FromWorld, { t: 'hello' }>, land: Land) {
    // Come back after the link dropped: all of it anew.
    for (const id of [...this.uses.keys()]) this.over(id, false)
    this.uses.clear()
    this.stopFilling()
    for (const p of this.players.values()) this.stage.remove(p.model), p.label.remove(), p.bar?.remove(), p.speech?.word.remove()
    for (const s of this.sheep.values()) this.stage.remove(s.model)
    for (const id of [...this.tablets.keys()]) this.dropTablet(id)
    for (const z of [...this.robots.values(), ...this.dead]) this.stage.remove(z.model), z.bar?.remove()
    for (const id of [...this.drops.keys()]) this.dropGone(id)
    for (const id of [...this.cars.keys()]) this.carGone(id)
    this.robots.clear()
    this.dead = []
    this.players.clear()
    this.sheep.clear()
    this.changed = new Map(m.changed.map((c) => [c, null]))
    this.askedAt.clear()
    this.wanted.clear()
    this.doors = doorsOf(land, PLACES)
    this.doorThings = this.doors.map(doorThing)
    this.grid = new Grid((c) => {
      if (c >= SQUARES) return this.roomSquare(c)
      if (land.parts?.isReady(c) === false) return null
      if (!this.changed.has(c)) return withPits(land, c)
      const packed = this.changed.get(c)
      if (packed) return unpackChunk(packed)
      this.wanted.add(c)
      return null
    }, solidsOf(land))
    this.scars.clear()
    this.navigation.stop()
    this.navigation.forget()
    const scarOf = (c: number) => this.scars.get(c) ?? land.pitsOf?.(c) ?? null
    this.stage.setGrid(this.grid, land, scarOf)
    this.footing = new Footing(this.grid, land, scarOf)
    this.lightDoors()
    this.later = []
    this.getUp()
    if (!this.me && !this.host) this.viewAgain()
    this.alight()
    this.passing = null
    this.throughs.clear()
    this.goIn(m.inside)
    this.map.touchAll(m.you.x, m.you.z)
    this.time = m.time
    this.aheadMs = m.now - Date.now()
    this.setWeather(m.weather, true)
    const model = this.me?.model ?? this.stage.person(m.you.id, undefined, undefined, true)
    this.me = { id: m.you.id, name: m.you.name, x: m.you.x, y: m.you.y, z: m.you.z, vy: 0, isGrounded: true, on: null, facing: m.you.facing, stride: 0, step: 0, model }
    this.myProfile = m.you.profile
    this.seen = { x: m.you.x, y: m.you.y, z: m.you.z }
    this.goBy({ guns: m.guns, numbers: m.numbers ?? {}, economy: m.economy, names: m.shopNames ?? {}, carNames: m.carNames ?? {} })
    this.zoomAgain()
    this.turnShops()
    this.own = m.own
    this.dressMe(m.own)
    for (const p of m.players) this.addPlayer(p)
    for (const t of m.tablets) this.setTablet(t)
    for (const s of m.sheep) this.addSheep(...s)
    for (const z of m.robots) this.addRobot(z)
    this.rises = m.rises ?? {}
    this.goals = m.goals
    this.turnLamps()
    for (const d of m.drops) this.addDrop(d)
    for (const c of m.cars) this.addCar(c)
    this.leaveWheel()
    this.stage.hold(model, this.inHand)
    for (const u of m.uses) this.begun(u)
    if (this.being.isSafe || this.being.isTireless || this.being.hasEndlessRounds || this.being.hasEndlessLoad || this.being.speed !== 1) this.ask({ do: 'be', ...this.being })
    this.hears.shown({ own: this.own, codex: (this.codex = m.codex), isNew: m.isNew, isReady: true, isUp: true, count: this.countPlayers(), people: this.people(), held: !!this.own.heldBy })
    this.saidAt ||= performance.now()
    // (Come back, the land is drawn anew.)
    if (this.isIn && !this.gettingUp) this.link.send({ t: 'here' })
    // (Whoever comes back is up: they are there once the loading screen goes.)
    if (this.gettingUp) this.gettingUp.isUp = true
    if (this.isIn) this.cover(true)
  }

  // ── Before they are in it ──

  /** A frame of the loading: what is round the player is drawn, and all else that will be needed at once made, for as long as a frame has; and with all of it there, they are in the world. */
  private load(dt: number, now: number) {
    const { me } = this
    for (const from = performance.now(); this.models && performance.now() - from < MODELS_MS; this.modelsMade++) if (this.models.next().done) this.models = null
    let squares = 0
    if (me) {
      this.seen = { x: me.x, y: me.y, z: me.z }
      squares = this.stage.prepare(me.x, me.y + CHEST_H, me.z, this.sun())
      this.askLand(now)
    }
    const compiled = this.stage.compiled
    const isCompiled = this.isCompiled && compiled === 1
    const isLate = !!this.saidAt && performance.now() - this.saidAt > LOAD_MOST_MS
    if (me && this.rehearsed < 1 && (isLate || (isCompiled && !this.models))) {
      this.rehearsal ??= this.stage.rehearse()
      for (const from = performance.now(); this.rehearsed < 1 && performance.now() - from < REHEARSE_MS; ) this.rehearsed = this.rehearsal.next().value ?? 1
      if (this.rehearsed === 1) this.map.renew(FIRST_MAP_MS)
    }
    const share = LOADS.land * (this.land ? 1 : this.landShare * 0.95) + LOADS.squares * squares + LOADS.shaders * (isCompiled ? 1 : compiled * 0.95) + LOADS.models * (this.models ? Math.min(1, this.modelsMade / MODELS_N) : 1) + LOADS.rehearsal * this.rehearsed
    // (Put down somewhere else meanwhile, there is more to do; the logo only waits, as full as it is.)
    this.share = Math.max(this.share, share)
    this.hears.loading(this.share, this.trouble)
    if (me && this.rehearsed === 1 && this.isOpeningDue && !this.own.gender) return void this.playOpening()
    if (!me || this.rehearsed < 1 || (squares < 1 && !isLate)) return
    this.turn(dt, now)
    this.smooth = { n: dt * 1000 < SMOOTH_MS ? this.smooth.n + 1 : 0, all: this.smooth.all + 1 }
    if (this.smooth.n < SMOOTH_N && this.smooth.all < SMOOTH_MOST_N) return
    // (Nor before they have chosen who they are.)
    if (now < this.heldUntil || !this.own.gender || !this.own.look) return
    this.isIn = true
    this.stage.isCovered = false
    this.link.send({ t: 'here' })
    this.hears.loading(1, null)
    // (Each time they come it is at north, unless they left it otherwise on this page.)
    if (!this.wheel && this.camera === 'north') this.keepCamera('north')
    this.hears.entered()
  }
  /** How the crisis began (opening.ts), in place of the world, from its beginning; whether it is, for nothing is in its way. */
  playOpening() {
    if (this.opening || !this.land || !this.me || (this.isIn && this.isBusy)) return false
    this.isOpeningDue = false
    this.letPointersGo()
    this.stage.isCovered = false
    this.opening = new OpeningScene(
      { stage: this.stage, land: this.land, grid: () => this.grid, footing: () => this.footing, isUpright: () => this.page.h > this.page.w, moving: () => this.moving(), isStill: matchMedia('(prefers-reduced-motion: reduce)').matches },
      this.zoom,
    )
    this.hears.cars([])
    this.hears.rows([])
    this.hears.acoustics(null)
    this.hears.hush()
    this.hears.breakOff(/./, LEAVE_S)
    this.hears.openingShown(true)
    return true
  }
  private turnOpening(dt: number, now: number) {
    const opening = this.opening!
    const was = opening.s
    const wasLeaving = opening.leaving
    // (Harmed, or fallen, they are back in the world at once.)
    if (this.isIn && this.isBusy) opening.end()
    else {
      opening.turn(dt)
      this.stage.turnSignals(this.earthNow)
    }
    if (opening.isOver) return this.endOpening()
    if (opening.leaving && !wasLeaving) this.hushOpening()
    // (Told every time: what goes on begins only once its recording is there.)
    this.hears.around(opening.leaving ? SILENT : { ...SILENT, ...heardAt(opening.s) })
    this.look = opening.place
    this.seen = { ...this.look, y: 0 }
    // (Heard from the middle of the picture, and each so far into it.)
    const right = this.stage.right
    this.hears.ear({ ...this.seen, right })
    const into = (far: number) => (far ? { x: this.look!.x + right.z * far, y: 0, z: this.look!.z - right.x * far } : null)
    for (const { at, name, far, ...how } of CUES) if (was < at && opening.s >= at) this.hears.sound(name, into(far), how)
    const tracks = tracksAt(opening.s)
    this.hears.rows(tracks ? [{ name: 'robot-tracks', who: 'opening', at: into(tracks)! }] : [])
    this.askLand(now)
  }
  private hushOpening() {
    this.hears.breakOff(OPENING_SOUNDS, LEAVE_S)
    this.hears.around(SILENT)
  }
  private endOpening() {
    this.opening = this.look = null
    this.hushOpening()
    this.hears.rows([])
    if (this.tried) this.showWeather(sampleOf(this.tried), true)
    else if (this.weather) this.showWeather(this.weather, true)
    if (this.me) this.seen = { x: this.me.x, y: this.me.y, z: this.me.z }
    // (What is round them may have been forgotten meanwhile.)
    this.stage.isCovered = true
    this.saidAt = performance.now()
    this.hears.openingShown(false)
    if (this.isIn && !this.fallen) this.cover()
    else if (this.isIn) this.stage.isCovered = false
  }
  /** They are somewhere else: dark, until that is there to be seen. */
  private cover(isBack = false) {
    if (!this.isIn) return
    this.forget()
    this.darkAt = performance.now()
    this.stage.isCovered = true
    this.hears.moved(true, { isBack })
  }

  /** Into the lift: up to their home, or down from it. */
  private board(isUp: boolean) {
    const me = this.me!
    this.letPointersGo()
    this.lift = { ride: new Ride(isUp, homeFloorOf(me.id), (name) => this.hears.sound(name, null)), at: performance.now(), smooth: 0, all: 0 }
    this.stage.board(this.lift.ride, { id: me.id, worn: this.own.worn, gender: this.own.gender, look: this.own.look, held: this.inHand })
    this.hears.riding('on')
  }
  /** Out of the lift: they are in the world again. */
  private alight() {
    if (!this.lift) return
    this.lift = null
    this.stage.leaveLift()
    this.link.send({ t: 'here' })
    this.hears.riding(null)
  }
  /** The ride on by `dt`: it stops once what is at its other end is there, and has been drawn without a jerk. */
  private turnLift(dt: number) {
    const { lift, stage } = this
    if (!lift) return
    const { ride } = lift
    if (stage.isWarming) (lift.smooth = dt * 1000 < SMOOTH_MS ? lift.smooth + 1 : 0), lift.all++
    const isReady = lift.smooth >= SMOOTH_N || lift.all >= SMOOTH_MOST_N || performance.now() - lift.at > DARK_MOST_MS
    stage.isWarming = ride.isShut && stage.isWhole && !isReady
    const wasOut = ride.isOut
    ride.step(dt, isReady)
    if (ride.isOut && !wasOut) this.hears.riding('out')
    stage.moveRider(ride, dt)
    if (ride.isOver) this.alight()
  }

  private take(m: FromWorld) {
    if (m.t === 'tick' && this.fallen) {
      if (!m.news.some((n) => n.t === 'rose' && n.id === this.me?.id)) {
        this.later.push({ at: this.fallen.s, m })
        if (this.later.length > LATER_MAX) this.see(this.later.shift()!.m)
        return
      }
      this.getUp()
    }
    if (m.t === 'tick') this.see(m)
    else this.told(m)
  }
  private see(m: Extract<FromWorld, { t: 'tick' }>) {
    this.time = m.time
    for (const n of m.news) this.happened(n)
    for (const [id, x, y, z, f, isMoving, health] of m.players) {
      const p = this.players.get(id)
      // (Where one who is down will be up again is no one's to see.)
      if (p?.isDown) p.health = health
      else if (p) Object.assign(p, { tx: x, ty: y, tz: z, tf: f, leftS: GLIDE_S, isMoving: !!isMoving, health })
      else if (id === this.me?.id && this.own.heldBy) Object.assign(this.me, { x, y, z, vy: 0 })
    }
    for (const [id, x, y, z, f] of m.sheep) {
      const s = this.sheep.get(id)
      if (s) Object.assign(s, { tx: x, ty: y, tz: z, tf: f, isMoving: true })
    }
    for (const [id, x, y, z] of m.bodies) {
      const b = this.tablets.get(id)?.machine
      if (b) Object.assign(b, { tx: x, ty: y, tz: z })
    }
    for (const [id, x, y, z, f] of m.robots) {
      const one = this.robots.get(id)
      if (one) Object.assign(one, { tx: x, ty: y, tz: z, tf: f, leftS: GLIDE_S })
    }
    for (const [id, x, y, z, f, tilt, v] of m.cars) {
      const c = this.cars.get(id)
      if (c) Object.assign(c, { tx: x, ty: y, tz: z, tf: f, tt: tilt, v })
    }
  }
  private told(m: Exclude<FromWorld, { t: 'tick' }>) {
    if (m.t === 'land') {
      for (const [c, cells, scar] of m.chunks) {
        this.changed.set(c, fromText(cells))
        this.setScar(c, scar)
        this.askedAt.delete(c)
        this.map.touchSquare(c)
      }
    } else if (m.t === 'own') {
      const { t: _t, ...own } = m
      const { level } = levelOf(own.xp)
      if (this.me && level > levelOf(this.own.xp).level) this.rose(this.me, levelOf(this.own.xp).level, level)
      const isStruck = this.redS > 0
      const dressed = own.health > 0 && !isStruck && wearSound(this.own.worn, own.worn)
      if (dressed) this.soundHere(dressed)
      this.own = own
      // (What the fallen wore lies on the ground by now, but they are seen in it until they are up.)
      if (own.health > 0) this.dressMe(own)
      if (this.me?.model) this.stage.hold(this.me.model, this.myHand)
      this.hears.shown({ own, held: !!own.heldBy })
    } else if (m.t === 'met') this.hears.shown({ codex: (this.codex = [...this.codex, ...m.entries]) })
    else if (m.t === 'stamina') {
      const { left, most, full, isTired } = m
      const isOff = Math.abs(left - this.stamina.left) > STAMINA_OFF || isTired !== this.stamina.isTired
      this.stamina = { ...this.stamina, left: isOff ? left : Math.min(most, (left + this.stamina.left) / 2), most, full, isTired }
      this.hears.stamina(this.stamina)
    } else if (m.t === 'got') {
      if (m.points) this.gain(this.word(LEVEL, t('weat.alliance.points', { n: m.points })), m.x, m.y + 2.9, m.z)
      else this.gainOf(m.coins ? { kind: 'coins', n: m.coins } : { kind: m.kind!, q: m.q, n: m.n! }, m.x, m.y + (m.coins ? 2.9 : 1.3), m.z)
      this.sound(m.coins ? 'coins' : 'pick', m.x, m.y, m.z)
      if (m.kind) this.me?.model?.userData.motion.pickUp()
    } else if (m.t === 'fuel') {
      if (!m.left && this.fuel && this.wheel && hasEngine(this.cars.get(this.wheel.id)?.look ?? 0)) this.sound('engine-stop', this.wheel.x, this.wheel.y, this.wheel.z)
      this.fuel = m.left
      this.tellWheel()
    } else if (m.t === 'carBack') {
      if (this.wheel) Object.assign(this.wheel, { x: m.x, y: m.y, z: m.z, facing: m.facing, tilt: m.tilt, v: 0, floors: undefined })
    } else if (m.t === 'back') {
      this.passing = null
      this.heldUntil = 0
      // (Out of a car, they stand beside it.)
      this.leaveWheel()
      if (this.me) {
        if (Math.hypot(m.x - this.me.x, m.z - this.me.z) > FAR_OFF) this.cover()
        Object.assign(this.me, { x: m.x, y: m.y, z: m.z, vy: 0 })
      }
      this.errand = null
    } else if (m.t === 'room') {
      // (One who has fallen in a room is up again out of it.)
      const isUp = !this.fallen
      const from = this.room?.plan
      const way = this.passing?.passage.way
      this.passing = null
      this.getUp()
      this.leaveWheel()
      this.goIn(m.room)
      // (A home is up in its building, a lift away from the door.)
      if (isUp && this.isIn && (from ?? this.room?.plan)?.isPrivate) this.board(!!this.room)
      else {
        this.alight()
        // (Up again out of the room they fell in, they are there already: `askRise`.)
        if (from || way || m.room || !isUp) this.cover()
      }
      if (this.me) Object.assign(this.me, { x: m.x, y: m.y, z: m.z, facing: m.facing, vy: 0 })
      this.errand = null
      if (isUp && this.isIn && (way === 'in' || way === 'leave')) this.waitBehind(m.room ? 'arrive' : 'out')
      // (Out by no door known here, they are there at once.)
      if (!m.room && !this.passing) this.link.send({ t: 'here' })
    } else if (m.t === 'rests') {
      // (Under the knife there is nothing of it to be seen: WeatSurgery.tsx.)
      if (this.me && m.at) Object.assign(this.me, m.at)
      if (m.how !== 'surgery') this.settleIn(m.fixture, m.how)
    } else if (m.t === 'gotUp') {
      this.arise()
      if (m.isRested) this.hears.said(t('weat.world.rested'))
    } else if (m.t === 'shows') {
      this.shows = { ...this.shows, [m.fixture]: m.what }
      this.hears.shown({ shows: this.shows })
      if (this.awaited?.id === m.fixture) this.openWindow(this.awaited)
      this.turnSearch(m.fixture, m.what as SearchShown | undefined)
      const done = shownSound(this.room?.plan.fixtures.find((f) => f.id === m.fixture)?.does, m.what ?? {})
      if (done) this.soundHere(done)
    }
    else if (m.t === 'code') this.hears.opened(m)
    else if (m.t === 'fell') this.fellBy = { cause: m.cause, life: m.life, at: m.at }
    // (That something they wore is broken is no refusal.)
    else if (m.t === 'no') m.said[0] === 'weat.no.broken' ? this.hears.said(textOf(m.said)) : this.refused(textOf(m.said))
    else if (m.t === 'chat') {
      this.hears.chat(m)
      this.speak(m.id, m.text)
      if (m.id !== this.me?.id) this.soundHere('message')
    } else if (m.t === 'note') this.hears.chat(m)
    else if (m.t === 'mate') {
      const { t: _t, ...mate } = m
      this.mates = new Map(this.mates).set(mate.id, mate)
      this.hears.shown({ mates: this.mates })
    }
    else if (m.t === 'team') {
      const { t: _t, ...team } = m
      if (team.invites.some(({ id }) => !this.team.invites.some((o) => o.id === id))) this.soundHere('message')
      this.team = team
      for (const id of this.players.keys()) this.nameMate(id)
      this.mates = new Map([...this.mates].filter(([id]) => team.members.some((o) => o.id === id && o.isHere)))
      this.hears.shown({ team, mates: this.mates })
    }
    else if (m.t === 'friends') {
      const { t: _t, ...friends } = m
      const was = this.friends
      const isIn = (all: Friend[], { id }: Friend) => all.some((o) => o.id === id)
      const asking = was ? friends.asking.filter((o) => !isIn(was.asking, o)) : []
      const made = was ? friends.friends.filter((o) => isIn(was.asked, o)) : []
      for (const { name } of asking) this.said(t('weat.friend.asks', { name }))
      for (const { name } of made) this.said(t('weat.friend.made', { name }))
      if (asking.length || made.length) this.soundHere('message')
      this.friends = friends
      this.hears.shown({ friends })
    }
    else if (m.t === 'befriended') this.asks.get(m.ask)?.(m.no)
  }

  private setScar(c: number, scar?: string) {
    if (scar) this.scars.set(c, unpackScar(fromText(scar)))
    else this.scars.delete(c)
    this.navigation.forget()
    this.stage.touchSquare(c)
  }

  private happened(n: News) {
    if (n.t === 'cells') {
      for (const [i, cell] of n.cells) {
        const [x, y, z] = placeOf(i)
        const c = chunkOf(x, z)
        // (Of a square not at hand, only that it has changed: what it is comes when it is asked for.)
        if (!this.grid.has(c)) {
          this.changed.set(c, null)
          continue
        }
        const was = this.grid.get(x, y, z)
        this.grid.set(x, y, z, cell)
        this.navigation.forget()
        this.changed.set(c, null)
        this.stage.touch(x, z)
        this.map.touch(x, z)
        if (was && !cell && n.cells.length < 6) this.effects.break(was, x + 0.5, y + 0.2, z + 0.5, 12), this.sound(`break-${stuffOf(was)}`, x, y, z)
        else if (cell && !isGrowth(kindOf(cell)) && (!was || isGrowth(kindOf(was)))) this.sound(`put-${stuffOf(cell)}`, x, y, z)
      }
    } else if (n.t === 'scars') {
      // (Asked for again with its cells, once it is let go of; or now, if it is not at hand.)
      for (const [c, scar] of n.scars) this.changed.set(c, null), this.setScar(c, scar)
    } else if (n.t === 'struck') {
      this.effects.break(n.cell, n.x + 0.5, n.y + 0.4, n.z + 0.5, 5, 1.7)
      this.sound(`hit-${stuffOf(n.cell)}`, n.x, n.y, n.z)
    } else if (n.t === 'blast') {
      this.effects.blast(n.x, n.y, n.z, n.r)
      const far = this.me ? Math.hypot(this.me.x - n.x, this.me.z - n.z) : 99
      if (far < 18) this.stage.jolt((n.r / 3.4) * (1 - far / 18))
      this.sound('blast', n.x, n.y, n.z)
    } else if (n.t === 'bomb') {
      const model = this.stage.bomb()
      model.position.set(...n.from)
      this.bombs.set(n.id, { model, at: this.time + n.fuse, x: n.x, y: n.y, z: n.z, from: n.from, flightS: Math.hypot(n.x - n.from[0], n.y - n.from[1], n.z - n.from[2]) / THROW_V, flownS: 0 })
      this.sound('fuse', n.x, n.y, n.z)
    } else if (n.t === 'shell') {
      this.effects.shell(n.from, n.to, n.s)
      this.sound('shot', ...n.from)
    } else if (n.t === 'say') {
      const t = this.tablets.get(n.id)
      if (t) (t.bubble.textContent = n.text), (t.bubble.hidden = false), (t.bubbleS = BUBBLE_S), this.sound('say', t.machine?.x ?? t.x, t.machine?.y ?? t.y, t.machine?.z ?? t.z)
    } else if (n.t === 'came') {
      if (n.player.id !== this.me?.id && !this.players.has(n.player.id)) this.addPlayer(n.player), n.player.isFolk || this.said(t('weat.world.came', { name: n.player.name }))
      this.hears.shown({ count: this.countPlayers(), people: this.people() })
    } else if (n.t === 'went') {
      const p = this.players.get(n.id)
      this.over(n.id, false)
      if (p) this.takeOff(p.model), p.label.remove(), p.bar?.remove(), p.speech?.word.remove(), this.players.delete(n.id)
      this.hears.shown({ count: this.countPlayers(), people: this.people() })
    } else if (n.t === 'profile') {
      const p = this.players.get(n.id)
      if (p) p.profile = n.profile
      else if (n.id === this.me?.id) this.myProfile = n.profile
      this.hears.shown({ people: this.people() })
    } else if (n.t === 'hurt') this.hurt(n)
    else if (n.t === 'swing') {
      const p = this.players.get(n.id)
      if (n.isLeap) this.leaps.set(n.id, performance.now())
      if (p) (p.proofS = 0), this.swept(p, p.model, strikesWith(p.model), n.facing, n.isLeap)
    } else if (n.t === 'leapt') this.leapt(n)
    else if (n.t === 'shoots') this.shotDue(n)
    else if (n.t === 'reloads') this.reloading(n)
    else if (n.t === 'aims') this.players.get(n.id)?.model.userData.motion.shoot(n.s, 0)
    else if (n.t === 'says') {
      const [text, p] = [t(`weat.staff.${n.what}`), this.players.get(n.id)]
      this.speak(n.id, text)
      if (p) this.mutter(n.id, p, n.what === 'thanks' ? 'thanks' : 'refuses', text, true)
    } else if (n.t === 'talks') this.talks(n)
    else if (n.t === 'papers') n.slot === this.room?.slot && (this.carried(n.papers), this.setPapers(n.papers))
    else if (n.t === 'guns' || n.t === 'numbers' || n.t === 'carNames') this.goBy(n)
    else if (n.t === 'economy') this.goBy(n), this.turnShops(), this.turnLamps(), this.zoomAgain()
    else if (n.t === 'goals') (this.goals = n.goals), this.turnLamps(), this.hears.shown({ own: this.own })
    else if (n.t === 'shopNames') this.goBy(n), this.turnShops()
    else if (n.t === 'holds') {
      const p = this.players.get(n.id)
      const drawn = p && holdSound(p.holds, n.kind)
      if (drawn) this.sound(drawn, p.x, p.y, p.z)
      if (p) (p.holds = n.kind), this.stage.hold(p.model, this.usedBy(n.id) ?? n.kind)
    } else if (n.t === 'wears') {
      const p = this.players.get(n.id)
      const dressed = p && !p.body && p.redS <= 0 && wearSound(p.worn, n.worn)
      if (dressed) this.sound(dressed, p.x, p.y, p.z)
      if (p?.body) p.wornNext = n.worn
      else if (p) this.stage.dress(p.model, n.id, (p.worn = n.worn), p)
    } else if (n.t === 'gender') {
      const p = this.players.get(n.id)
      if (p) (p.gender = n.gender), this.stage.dress(p.model, n.id, p.worn, p)
      else if (n.id === this.me?.id) this.said(t('weat.gender.done'))
    } else if (n.t === 'settles') {
      const p = this.players.get(n.id)
      // (Who comes to in a bed lay in it already.)
      if (p && n.on && n.on.how !== 'lie') this.sound(restSound(n.on.how), p.x, p.y, p.z)
      if (p) p.on = n.on ?? undefined
      // (From the table to the bed they come to in: at once.)
      if (p && n.on) p.spot = null
    } else if (n.t === 'uses') this.begun(n)
    else if (n.t === 'passes') this.passes(n)
    else if (n.t === 'used') this.over(n.id, n.isDone)
    else if (n.t === 'robot') this.addRobot(n.robot)
    else if (n.t === 'robotGone') {
      const z = this.robots.get(n.id)
      if (z) this.robotGone(z)
    } else if (n.t === 'robotBlow') {
      const z = this.robots.get(n.id)
      if (z) (z.blowS = n.s), z.model.userData.motion.blow(n.what, n.s), this.voices.blow(n.what, z, n.s)
    } else if (n.t === 'robotCalls') {
      const z = this.robots.get(n.id)
      if (z) z.isCalling = n.is
    } else if (n.t === 'robotShot') this.robotShot(n)
    else if (n.t === 'robotHurt') this.robotHurt(n)
    else if (n.t === 'robotDied') {
      const z = this.robots.get(n.id)
      if (!z) return
      this.robots.delete(n.id)
      this.voices.gone(n.id)
      z.bar?.remove()
      z.bar = null
      z.deadS = 0
      z.model.userData.motion.stop()
      const by = n.by === this.me?.id ? this.me : n.by ? this.players.get(n.by) : null
      if (by) this.thrownBack(z.model, by, z, 1)
      if (n.by && n.means) this.tellKill({ id: n.by, name: '' }, { id: `${n.id}`, name: robotName(z.kind), side: 'none', robot: z.kind }, n.means)
      this.dead.push(z)
      const { h, burst } = robotOf(z.kind, z.level)
      if (!burst) this.effects.wreck(z.x, z.y, z.z, h, chipsOf(z.kind, z.id, z.level)), this.sound('robot-death', z.x, z.y, z.z, 1, `${z.id}`)
    } else if (n.t === 'rises') this.rises = n.rises
    else if (n.t === 'spray') this.effects.spray(n.from, n.to, n.s), this.sound('robot-spray', ...n.from)
    else if (n.t === 'burst') {
      this.effects.burst(n.x, n.y, n.z, n.r)
      const far = this.me ? Math.hypot(this.me.x - n.x, this.me.z - n.z) : 99
      if (far < 14) this.stage.jolt(0.7 * (1 - far / 14))
      this.sound('robot-burst', n.x, n.y, n.z)
      // (What is left of it.)
      for (const z of this.dead) if (z.deadS! < 0.1 && robotOf(z.kind, z.level).burst && Math.hypot(z.x - n.x, z.z - n.z) < 1) z.model.visible = false
    } else if (n.t === 'drop') {
      const { kind, id, x, y, z } = n.drop
      const isNew = !this.drops.has(id)
      this.addDrop(n.drop)
      // (Those out of whoever fell are heard as they land. One told anew under its own number lay there already.)
      if (isNew && id !== this.lastGone && !this.drops.get(id)?.hop) this.sound(dropSound(kind), x, y, z)
    } else if (n.t === 'dropGone') (this.lastGone = n.id), this.dropGone(n.id, n.by)
    else if (n.t === 'car') this.addCar(n.car)
    else if (n.t === 'carGone') this.carGone(n.id)
    else if (n.t === 'honk') {
      const c = this.cars.get(n.id)
      if (c) this.honked(c, n.isLong)
    } else if (n.t === 'taxi') this.taxiDoes(n)
    else if (n.t === 'carHarm') this.carHarmed(n)
    else if (n.t === 'ram') {
      const isRobot = [...this.robots.values(), ...this.dead].some((z) => Math.hypot(z.x - n.x, z.z - n.z) < RAMMED_R)
      this.sound(isRobot ? 'ram-metal' : 'ram', n.x, n.y, n.z, Math.min(1, 0.3 + n.v / 16))
      if (n.car === this.wheel?.id) (this.wheel.v *= RAM_K), this.stage.jolt(n.v / CRASH_JOLT_V / 2)
    }
    else if (n.t === 'knocked') this.knocked(n)
    else if (n.t === 'under') this.caught(n)
    else if (n.t === 'thrown') {
      if (n.id === this.me?.id) {
        this.thrown = { x: n.x, z: n.z }
        // (Only pushed, they go on to where they were going, as one does who walks by hand: `shoved`.)
        if (!n.isLow) Object.assign(this.me, { vy: THROWN_UP_V, isGrounded: false }), (this.errand = null)
      }
    }
    else if (n.t === 'died') this.died(n)
    else if (n.t === 'rose') {
      const p = this.players.get(n.id)
      if (p?.wornNext) this.stage.dress(p.model, n.id, (p.worn = p.wornNext), p), (p.wornNext = null)
      if (p) this.stage.lay(p.model, null), p.model.userData.motion.stand(), Object.assign(p, { isDown: false, body: null, proofS: ARRIVAL.proofS, x: n.x, y: n.y, z: n.z, tx: n.x, ty: n.y, tz: n.z }), this.shineOver(p, n)
      else if (this.me?.id === n.id) {
        // (For the first time, their loading screen has just gone, and they may be on their way.)
        if (n.isFirst) this.shineOver(this.me, this.me)
        else Object.assign(this.me, { x: n.x, y: n.y, z: n.z, vy: 0 })
        if (this.gettingUp) this.gettingUp.isUp = true
      }
    } else if (n.t === 'weather') this.setWeather(n.weather, false)
    else if (n.t === 'bolt') this.bolt(n.x, n.y, n.z)
    else if (n.t === 'tablet') {
      if (n.tablet.isOn && !this.tablets.get(n.tablet.id)?.isOn) this.sound('start', n.tablet.x, n.tablet.y, n.tablet.z)
      this.setTablet(n.tablet)
    }
    else if (n.t === 'tabletGone') this.dropTablet(n.id)
    else if (n.t === 'sheep') {
      const s = this.sheep.get(n.id)
      if (n.isHere && !s) this.addSheep(n.id, n.x, n.y, n.z, 0)
      else if (!n.isHere && s) this.takeOff(s.model), this.sheep.delete(n.id), this.sound('sheep', n.x, n.y, n.z)
    }
  }
  /** One run into: thrown, and off their feet for a while. */
  private knocked({ id, x, z, s }: Extract<News, { t: 'knocked' }>) {
    const v = Math.hypot(x, z)
    if (id === this.me?.id) {
      this.thrown = { x, z }
      this.errand = null
      if (v) Object.assign(this.me, { vy: THROWN_UP_V, isGrounded: false })
      if (s) this.floor(s)
    }
    // (Who goes up into the air by themselves is not thrown up once more.)
    const motion = this.motionOf(id)
    if (s) motion?.knock(x, z, s, typeof id === 'number' ? Math.min(1, v / 9) : 0)
    else if (v) motion?.strike(x / v, z / v, 1)
  }
  /** One dragged under a car; or let go of. */
  private caught({ id, car, s }: Extract<News, { t: 'under' }>) {
    const isMe = id === this.me?.id
    const who = isMe ? this.me : typeof id === 'number' ? this.robots.get(id) : this.players.get(id)
    const c = car === null ? null : this.cars.get(car)
    if (!who) return
    const under = c ? { car: c.id, ...ofCar(c, who) } : null
    if (isMe) (this.under = under), (this.thrown = { x: 0, z: 0 }), this.floor(s)
    else (who as Mover).under = under
    const motion = this.motionOf(id)
    if (under) motion?.isFloored || motion?.knock(Math.sin(c!.facing), Math.cos(c!.facing), 2), motion?.pin()
    else motion?.free(s)
  }
  private motionOf = (id: string | number) => (id === this.me?.id ? this.me?.model : typeof id === 'number' ? this.robots.get(id)?.model : this.players.get(id)?.model)?.userData.motion
  /** The player is off their feet, and at nothing. */
  private floor(s: number) {
    this.downS = Math.max(this.downS, s)
    this.stopFilling()
  }
  private get isFloored() {
    return this.downS > 0 || !!this.under
  }
  /** Where one is who is dragged under a car, `dt` on; null: it is gone. */
  private dragged(u: Under, model: PersonModel | RobotModel | null, dt: number) {
    const c = this.cars.get(u.car)
    if (!c) return null
    u.along = toward(u.along, DRAG_AT, 1 - Math.exp(-dt * DRAG_K))
    const at = inCar(c, u.along, u.across)
    // (Their feet under it, and the rest after it.)
    return { ...at, y: this.grid.floorUnder(at.x, at.z, c.y + 1.1), facing: c.facing + (model?.userData.motion.lying.isOnFace ? Math.PI : 0) }
  }
  /** One knocked down meets the ground. */
  private comeDown(model: PersonModel | RobotModel) {
    const { motion } = model.userData
    if (!motion.lands()) return
    const { x, y, z } = model.position
    const way = motion.yaw + (motion.lying.isOnFace ? 0 : Math.PI)
    this.effects.thud(x + Math.sin(way) * PLAYER_H * 0.5, y, z + Math.cos(way) * PLAYER_H * 0.5)
    this.sound('fall', x, y, z, 0.6)
  }
  /** Whoever that is, as a line of what happened tells of them. `name`: theirs, should they be here no more. */
  private whoIs(id: string, name: string): Who {
    const isMe = id === this.me?.id
    const folk = folkName(id)
    return { id, name: folk ?? (isMe ? this.me!.name : (this.players.get(id)?.name ?? name)), side: isMe ? 'me' : folk ? 'none' : this.team.members.some((m) => m.id === id) ? 'mate' : 'player' }
  }
  private tellKill(by: Cause['by'], of: Kill['of'], means: Means) {
    const kill = killOf(by && this.whoIs(by.id, by.name), of, means)
    if (isTold(kill)) this.hears.killed(kill)
  }
  /** Someone falls, driven from what did it. */
  private died({ id, x, y, z, cause }: Extract<News, { t: 'died' }>) {
    this.effects.fall(x, y, z)
    const p = this.players.get(id)
    if (p) {
      Object.assign(p, { isDown: true, tx: x, ty: y, tz: z, under: null, body: this.laid(this.bodyAt({ x, y, z, facing: p.facing }, cause, null), p.model) })
    }
    this.tellKill(cause.by, this.whoIs(id, ''), cause)
    const { me } = this
    if (id !== me?.id) return
    this.leaveWheel()
    const car = this.under && this.cars.get(this.under.car)
    if (car) this.thrown = { x: Math.sin(car.facing) * car.v * FALLEN_KEEP, z: Math.cos(car.facing) * car.v * FALLEN_KEEP }
    this.under = null
    this.downS = 0
    const v = Math.hypot(this.thrown.x, this.thrown.z)
    if (!v) this.thrown = { x: this.going.x * FALLEN_KEEP, z: this.going.z * FALLEN_KEEP }
    this.body = this.laid(this.bodyAt(me, cause, v > FELLED_V ? this.thrown : null), me.model)
    this.fallen = new Falling()
    this.film.falls()
    this.shotTurns.clear()
    this.before = { zoom: this.zoom, turn: this.stage.turning.goal, round: 0 }
    this.later = []
    this.errand = this.press = this.fingers = this.drag = null
    this.turnBack()
    this.endBath()
    this.isBack = true
    this.leaveSpot()
    // Nothing is at hand any more, no door is asked of, no gun is being filled.
    this.leaveThings()
    this.hears.shown({ claims: null })
    this.stopFilling()
    this.sound('death', me.x, me.y, me.z)
    this.hears.falling(true)
  }
  /** The body of someone falling there: away from the one of them that is nearest, or the way they are thrown; else on their back. */
  private bodyAt(at: { x: number; y: number; z: number; facing: number }, { what, by }: Cause, thrown: { x: number; z: number } | null) {
    const from = what === 'robot' ? [...this.robots.values(), ...this.dead].map((q) => ({ q, far: Math.hypot(q.x - at.x, q.z - at.z) })).sort((a, b) => a.far - b.far)[0] : undefined
    // (Felled by a player, from wherever they are.)
    const striker = what === 'player' ? (by!.id === this.me?.id ? this.me : this.players.get(by!.id)) : from && from.far < FELLED_R ? from.q : undefined
    const away = thrown ? Math.atan2(thrown.x, thrown.z) : striker ? Math.atan2(at.x - striker.x, at.z - striker.z) : at.facing + Math.PI
    const isFree = (way: number) => [0.6, 1.1, 1.6].every((far) => {
      const [x, z] = [at.x + Math.sin(way) * far, at.z + Math.cos(way) * far]
      return !this.grid.isBlocked(x - 0.15, at.y + 0.2, z - 0.15, x + 0.15, at.y + 0.6, z + 0.15)
    })
    return bodyOf(at.facing, away, isFree)
  }
  /** One who was off their feet already stays as they lie. */
  private laid(b: Body, model: PersonModel | null): Body {
    const motion = model?.userData.motion
    if (!motion?.isFloored) return b
    motion.pin()
    return { ...b, isLaid: true, s: motion.lying.over > 0.9 ? DOWN_S : 0 }
  }
  /** A falling body on by `dt`, drawn; how far its middle is from its feet (m, along x and z). */
  private fallOn(model: PersonModel, b: Body, dt: number) {
    b.s += dt
    const pose = poseOf(b)
    if (!b.isLaid) this.stage.lay(model, pose)
    const { x, y, z } = model.position
    const { motion } = model.userData
    const way = b.isLaid ? motion.yaw + (motion.lying.isOnFace ? 0 : Math.PI) : pose.facing + (b.isForward ? 0 : Math.PI)
    const far = Math.sin((b.isLaid ? motion.lying.over : pose.down) * (Math.PI / 2)) * PLAYER_H * 0.5
    const middle = { x: Math.sin(way) * far, z: Math.cos(way) * far }
    if (!b.isLaid && lands(b)) this.effects.thud(x + middle.x, y, z + middle.z), this.sound('fall', x, y, z)
    return middle
  }

  // ── The rooms behind the doors ──

  private shows: Record<string, unknown> = {}
  /** The doors within the room that swing (swing.ts); and how large those of its zones are that echo. */
  private swings: SwingDoors | null = null
  private echoes: ReadonlyMap<RoomZoneId, Size> = new Map()
  /** The papers of its range that are not as they were at first, by their lanes. */
  private papers = new Map<number, Paper>()
  /** In a room, or out on the land again (null). */
  private goIn(inside: Inside['room']) {
    this.leaveSpot()
    const plan = inside && planOf(inside.place)
    const wasIn = !!this.room
    this.hears.hush()
    this.room = inside && plan ? { ...inside, plan: { ...plan, fixtures: [...plan.fixtures, exitOf(plan)] } } : null
    this.swings = this.room && new SwingDoors(this.room.plan, this.room.slot)
    this.echoes = new Map((this.room?.plan.zones ?? []).filter((z) => z.echoes).map((z) => [z.id, { w: z.at.w, d: z.at.d, h: this.room!.plan.h }]))
    // All of one's home is seen; any other room, as large as that or as the land was. And out on the land again, the zoom is what it was.
    if (this.room && !wasIn) this.zoomOut = this.zoom
    if (this.room) this.fitRoom()
    else if (wasIn) this.zoomTo(this.zoomOut)
    this.grid.free((c) => c >= SQUARES)
    this.endBath()
    this.stage.setRoom(this.room)
    this.papers.clear()
    this.setPapers(inside?.papers ?? [], true)
    for (const g of this.throughs) if (g.door === 'room') this.throughs.delete(g)
    this.doorsNear = []
    this.aboutAt = -Infinity
    this.errand = null
    this.shows = {}
    this.wayOut?.remove()
    this.wayOut = this.room && this.word(LABEL, t('weat.thing.exit'))
    // (It has no place before they can move: in a lift, only after the ride.)
    if (this.wayOut) this.wayOut.style.visibility = 'hidden'
    this.leaveThings()
    this.hears.shown({ claims: null, shows: this.shows })
  }
  private setPapers(papers: readonly PaperInfo[], isAtOnce = false) {
    for (const [lane, far, holes] of papers) this.papers.set(lane, { far, holes }), this.stage.setPaper(lane, { far, holes }, isAtOnce)
    this.tellPaper()
  }
  private paperOf = (lane: number) => this.papers.get(lane) ?? newPaper(lane)
  /** The lane they stand at; null: at none. */
  private lane: number | null = null
  private laneNow = () => (this.near?.does === 'lane' && this.room && this.me ? laneAt(this.room.slot, this.me) : null)
  private tellPaper() {
    this.lane = this.laneNow()
    this.hears.shown({ paper: this.lane === null ? null : this.paperOf(this.lane) })
  }
  private get isAtRange() {
    return !!this.room && !!this.me && roomZoneAt(this.room.plan, this.room.slot, this.me) === 'range'
  }
  /** They may strike here: in a safe room only with a gun, where there are those who work there armed (staff.ts), or a range. */
  private get canStrike() {
    return !this.room?.plan.isSafe || (!!this.room.plan.staff && !!gunAt(this.own.pack, this.own.hand))
  }
  /** What stops a look or a shot where they are (sight.ts). */
  private get sight() {
    return this.room && this.swings ? sightIn(this.grid, this.room.plan, this.room.slot, this.swings.open) : this.grid
  }
  /** On the range, the place of a paper the pointer is on, or very near; with no pointer, the middle of their lane's. */
  private aimAtPaper(point: { x: number; y: number } | null): Point | null {
    if (!this.isAtRange) return null
    const { slot } = this.room!
    const lane = laneAt(slot, this.me!)
    if (!point) return paperAt(slot, lane, this.paperOf(lane))
    const { o, d } = this.stage.ray(point.x, point.y)
    for (const i of [lane, ...Array.from({ length: LANES }, (_, i) => i)]) {
      const at = paperAt(slot, i, this.paperOf(i))
      const t = (at.z - o.z) / d.z
      const on = { x: o.x + d.x * t, y: o.y + d.y * t, z: at.z }
      if (t > 0 && Math.abs(on.x - at.x) < PAPER.w / 2 + PAPER_SLACK && Math.abs(on.y - at.y) < PAPER.h / 2 + PAPER_SLACK) return on
    }
    return null
  }
  private fitRoom() {
    const { plan } = this.room!
    const whole = this.stage.zoomOf(plan, this.clear)
    this.zoomTo(plan.isPrivate ? whole : Math.max(this.zoomOut, whole))
    this.roomZoom = this.zoom
  }
  /** What the windows cover of the page, at each side of the room in whose middle the player is to be seen; null: they are seen as ever. */
  setBeside(beside: Clear | null) {
    this.beside = beside
  }
  /** What of the page is clear, for a room to lie in. */
  setClear(clear: Clear) {
    this.clear = clear
    if (this.room && this.zoom === this.roomZoom) this.fitRoom()
  }
  private roomSquare(c: number) {
    const [x, z] = cornerOf(c)
    return this.room && isAmongRooms(x, z) && slotAt(x, z) === this.room.slot ? roomChunk(this.room.plan, this.room.slot, c, LOOKS[this.room.plan.look].laid === 'boards' ? cellOf('wood') : undefined) : null
  }
  private setNear(near: Fixture | null) {
    if (this.near === near) return
    this.near = near
    // (Gone from the box, the search is broken off.)
    if (this.timed && this.timed.thing !== near?.id) this.endTimed(false)
    this.hears.shown({ near })
    this.tellPaper()
  }
  private leaveThings() {
    this.leaveOpened()
    this.claimAt = null
    this.setNear(null)
    this.setMenu(null)
    this.setLit(null)
    this.pointed = this.click = this.used = null
    this.isPointing = false
  }
  private point(x: number, y: number) {
    if (x !== this.hover?.x || y !== this.hover.y) this.isPointing = true
    this.hover = { x, y }
    this.isPointerOut = false
  }
  private setMenu(menu: Fixture | null) {
    if (this.menu === menu) return
    this.menu = menu
    this.hears.shown({ menu })
  }
  /** Whether one was open. */
  closeMenu() {
    const { isMenuOpen } = this
    this.setMenu(null)
    return isMenuOpen
  }
  get isMenuOpen() {
    return !!this.menu
  }
  private leaveOpened() {
    this.awaited = null
    if (!this.opened) return
    this.opened = null
    this.hears.using(null)
    this.hushTalk()
  }
  /** The window of whoever they talk to is shut, or they are gone from them: they are told no more. */
  hushTalk() {
    if (this.talking) this.hears.hush(this.talking)
    this.talking = null
  }
  /** One who may be talked to says something to someone in the room: whoever of its staff is nearest to them, or the one who always stands there. */
  private talks({ slot, fixture, to, mood, said }: Extract<News, { t: 'talks' }>) {
    const { room } = this
    const thing = room?.slot === slot && room.plan.fixtures.find((f) => f.id === fixture)
    if (!thing) return
    const at = this.midThing(slot, thing)
    const isToMe = to === this.me?.id
    const them = (isToMe ? this.me : this.players.get(to)) ?? at
    const near = this.staffBy(them)
    const who = near?.id ?? thing.engineer ?? room.place
    // (No one is left to say it.)
    if (room.plan.staff && !near) return
    if (isToMe) this.talking = who
    this.mutter(who, near ?? at, mood, said && t(said), isToMe)
  }
  private midThing(slot: number, thing: Fixture): Place {
    const { x, z } = originOf(slot)
    return { x: x + thing.x + thing.w / 2, y: FLOOR_Y, z: z + thing.z + thing.d / 2 }
  }
  /** Whoever of a room's staff is nearest. */
  private staffBy({ x, z }: { x: number; z: number }) {
    const farOf = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z)
    return this.room?.plan.staff ? [...this.players.values()].filter((p) => isStaff(p.id) && !p.isDown).sort((a, b) => farOf(a) - farOf(b))[0] : undefined
  }
  /** Whoever serves them at a thing in the room; null: no one does. */
  servedBy({ kind, does, engineer }: Fixture): Server | null {
    const { room, me } = this
    if (!room || !me || !isServed(does)) return null
    if (room.plan.staff) {
      const near = this.staffBy(me)
      return near ? { role: 'guns', id: near.id } : null
    }
    if (engineer) return { role: engineer, id: engineer }
    if (kind === 'issue') return { role: 'soldier', id: `${room.place}-issue` }
    const giver = room.plan.fixtures.find((f) => f.giver)
    return giver ? { role: giver.kind === 'doctor' ? 'doctor' : 'clerk', id: room.place } : null
  }
  /** They mutter something to themselves at that thing, heard by no one else. */
  grumble({ id }: Server, thing: Fixture, text: string) {
    if (!this.room) return
    this.talking = id
    const at = this.players.get(id) ?? this.midThing(this.room.slot, thing)
    this.mutter(id, at, 'grumbles', text, true)
    if (Math.random() >= ASIDE_SHARE) return
    const aside = ASIDES[Math.floor(Math.random() * ASIDES.length)]
    this.sound(`npc-${aside}`, at.x, at.y, at.z, undefined, id, undefined, ASIDE_IN_S, asideCut(aside, isWomans(this.voiceOf(id))))
  }
  /** Their pictures at a window (bust.ts). */
  bustOf(server: Server) {
    if (this.bust?.id !== server.id) this.bust = { id: server.id, images: this.stage.bust(server) }
    return this.bust.images
  }
  private bust: { id: string; images: ImageData[] } | null = null
  private voiceOf = (who: string) => voiceOf(who, isStaff(who) && isTied(who))
  private mutter(who: string, { x, y, z }: Place, mood: Mood, text: string | undefined, isToMe: boolean) {
    const { me, room } = this
    if (!me || !room || !this.isIn || this.isCatchingUp || this.opening) return
    this.hears.mutter(who, { voice: this.voiceOf(who), mood, n: lengthOf(mood, text), at: { x, y, z }, isToMe, zone: roomZoneAt(room.plan, room.slot, { x, z }) })
  }
  /** Which thing is lit and named: the one whose menu is open, or they are on their way to, or point at; else the one at hand. */
  private light() {
    const { hover } = this
    if (Math.floor(this.earthNow / SHOPS_EVERY_MS) !== Math.floor(this.shopsAt / SHOPS_EVERY_MS)) this.turnShops()
    this.pointed = hover && this.isPointing && !this.drag ? this.pick(hover.x, hover.y) : null
    const errand = this.errand && 'thing' in this.errand ? this.errand.thing : null
    this.setLit(this.bath || this.isAway || this.isLying ? null : (this.menu ?? errand ?? this.pointed ?? (this.resting ? null : this.near)))
    this.sayOffer()
    const at = this.lit && this.thingOnPage(this.lit.id)
    if (at && this.litName) this.putWord(this.litName, at.x, at.top - NAME_OVER_PX)
    if (this.wayOut && this.lit?.does === 'leave') this.wayOut.style.visibility = 'hidden'
    for (const [e, pin] of this.pins) this.putPin(e, pin)
  }
  /** What the mouse's pointer is, by what a press would do where it is. */
  private turnPointer() {
    const { hover, pointed } = this
    let pointer: Pointer | null = null
    if (this.drag && !this.click) pointer = 'shut'
    else if (hover && this.me && !this.fallen && !this.lift && !RULES.isBuildable) {
      const { pack, hand } = this.own
      // (At the wheel they have no hand free for a weapon.)
      const canStrike = this.canStrike && !this.wheel
      const strike = gunAt(pack, hand) ? 'sight' : 'attack'
      const foe = !canStrike ? null : this.meant(hover, weaponAt(pack, hand).reach)
      const isFirst = !!foe && ('kind' in foe || !!this.room?.plan.isSafe)
      if (isFirst || (canStrike && this.aimAtPaper(hover))) pointer = strike
      else if (pointed) pointer = 'use'
      else if (canStrike && (foe || strike === 'sight')) pointer = strike
    }
    if (pointer === this.pointer) return
    // (A drag of the camera may pass over the controls.)
    if (pointer === 'shut' || this.pointer === 'shut') holdPointer(pointer === 'shut' ? pointer : null)
    this.pointer = pointer
    // (On what the picture lies in, not on the picture: that has hold of the mouse while a button is down, and the browser then shows the pointer of nothing else.)
    this.stage.canvas.parentElement!.style.cursor = cursorOf(pointer)
  }
  /** The thing at a point of the page, or the door: not one seen from behind, through its wall, unless it is at hand. */
  private pick(x: number, y: number, slackPx = 0): Fixture | null {
    const id = this.stage.thingAt(x, y, slackPx, this.me ?? undefined)
    // (A finger may press its name as well.)
    const named = slackPx ? this.namedAt(x, y) : null
    const thing = named ?? (id && (this.room ? this.room.plan.fixtures : [...this.doorsNear, ...(this.near ? [this.near] : [])]).find((f) => f.id === id))
    if (!thing || this.isIdle(thing)) return null
    const door = this.doorOf(thing)
    return !door || thing === this.near || door.nx * this.stage.toCamera.x + door.nz * this.stage.toCamera.z > 0 ? thing : null
  }
  /** The thing whose name is written there. */
  private namedAt(x: number, y: number): Fixture | null {
    const isOn = (e: HTMLElement | null) => {
      const r = e && e.style.visibility !== 'hidden' && e.getBoundingClientRect()
      return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    }
    return isOn(this.litName) ? this.lit : isOn(this.wayOut) ? (this.room!.plan.fixtures.find((f) => f.does === 'leave') ?? null) : null
  }
  private doorOf(thing: Fixture): Door | null {
    const i = DOOR_ID.exec(thing.id)
    return i && this.doors[+i[1]]
  }
  private setLit(lit: Fixture | null) {
    if (this.lit === lit) return
    this.lit = lit
    this.stage.outlineThing(lit?.id ?? null)
    this.litName?.remove()
    this.litName = this.litOffer = null
    this.litSays = ''
    if (!lit?.name && !lit?.place) return
    this.litName = this.word(PRESSED_LABEL, thingName(lit))
    // (On a touch screen it is pressed itself, and not the world under it.)
    this.litName.onpointerdown = (e) => e.stopPropagation()
    this.litName.onclick = () => this.menu || this.useThing(lit)
    this.litName.append((this.litOffer = document.createElement('span')))
    const hours = lit.does === 'enter' ? hoursAtDoor(lit.place, this.earthNow) : null
    if (hours) this.litName.append(Object.assign(document.createElement('div'), { className: 'text-[12px] font-normal text-muted-foreground', textContent: hours }))
  }
  /** After the name of the thing that is lit, what there is to do with it, as its menu has it, and the key that does it: not while that menu or its window is open, or the key is another window's. */
  private sayOffer() {
    const { lit, litOffer } = this
    if (!lit || !litOffer) return
    const isElsewhere = !!this.menu || (this.isAtWindow && this.opened?.id === lit.id) || this.isKeyTaken('KeyF')
    const offered = isElsewhere ? [] : offeredOf(this.doingsWith(lit))
    const canDo = offered.length > 0 && !offered[0].isOff
    const isKeyed = canDo && lit === this.near
    const says = `${doingNames(offered)}|${canDo}|${isKeyed}`
    if (says === this.litSays) return
    this.litSays = says
    litOffer.className = canDo ? OFFER : NO_OFFER
    litOffer.hidden = !offered.length
    litOffer.replaceChildren(doingNames(offered), ...(isKeyed ? [Object.assign(document.createElement('kbd'), { className: KEY_OF_NAME, textContent: 'F' })] : []))
  }
  /** The lit ways in, as they are now: one into a shop that is shut is dark. */
  private lightDoors() {
    this.stage.setEntrances(this.doors, (d) => !isOpenAt(d.place, this.earthNow))
    this.doorsNow = this.doorsAre()
  }
  /** What the shops' doors and signs are drawn by: whether each is open, and the name it was given. */
  /** The street lamps burn where there is power again. */
  /** How many points one may add to the alliance's goals in a day now. */
  get dailyMost() {
    return dailyMost(stageAt('network', this.goals.points.network).stage)
  }
  private turnLamps() {
    this.stage.powered = poweredAt(stageAt('power', this.goals.points.power).stage)
  }
  private doorsAre = () => JSON.stringify(SHOPS.map((s) => [isOpenAt(s.id, this.earthNow), givenName(s.id)]))
  /** Shops open and shut by the clock, or as they are told to; what their doors say of it is said anew. */
  private turnShops() {
    this.shopsAt = this.earthNow
    if (this.land && this.doorsNow !== this.doorsAre()) this.lightDoors()
    const { lit } = this
    if (lit?.does !== 'enter') return
    this.setLit(null)
    this.setLit(lit)
  }
  /** Keeps something of the page at the middle of a thing in the room, all of it on the screen; until the answer is called. */
  pin(e: HTMLElement, thing: string) {
    const pin = { thing, x: 0, y: 0 }
    this.pins.set(e, pin)
    this.putPin(e, pin)
    return () => void this.pins.delete(e)
  }
  /** Keeps something of the page beside the ring of what the player eats or puts to use, until the answer is called. */
  pinToRing(e: HTMLElement) {
    this.ringPin = e
    return () => void (this.ringPin === e && (this.ringPin = null))
  }
  /** Of what they lie on that is of no other use (a bed they come to in): where they lie. */
  private restOnPage(id: string) {
    if (this.resting?.thing.id !== id || !this.spot || !this.me) return null
    const at = this.stage.toPage(this.spot.x, this.me.y + this.spot.h, this.spot.z)
    return { ...at, top: at.y }
  }
  /** Where a thing is on the page (px), and the top of it: one in the room, or a part of a car. */
  private thingOnPage(id: string) {
    const sheet = id === PAPER_PIN && this.lane !== null && this.stage.paperOf(this.lane)
    if (sheet) return { ...this.stage.toPage(sheet.x, sheet.y, sheet.z), top: this.stage.toPage(sheet.x, sheet.y + PAPER.h / 2, sheet.z).y }
    const [, part, car] = CAR_PART.exec(id) ?? []
    const c = part && this.cars.get(+car)
    if (!c) return this.stage.thingOnPage(id, this.me ?? undefined) ?? this.restOnPage(id)
    const { x, y, z, high } = partPlace(c, part as 'seat' | 'trunk')
    return { ...this.stage.toPage(x, y + high * 0.7, z), top: this.stage.toPage(x, y + high + 0.15, z).y }
  }
  /** What of a car that no one is in they are at. */
  private carThing(): Fixture | null {
    const me = this.me!
    for (const c of this.cars.values()) {
      const part = Math.abs(c.x - me.x) < 4 && Math.abs(c.z - me.z) < 4 && partAt(c, me)
      if (!part) continue
      const id = `${part} ${c.id}`
      const bike = bikeOf(c.look)
      return this.near?.id === id ? this.near : { id, kind: part === 'seat' ? part : 'carTrunk', does: part === 'trunk' ? 'search' : bike ? 'ride' : 'drive', name: part === 'trunk' ? 'weat.thing.trunk' : bike ? `weat.bike.${bike}` : 'weat.thing.car', x: c.x, z: c.z, w: 0, d: 0, faces: 'south' }
    }
    return null
  }
  /** Whether a point of the page is on the car whose part is at hand. */
  private isOnCar(x: number, y: number) {
    const aim = !this.room && this.near && this.carAt({ x, y })
    return !!aim && CAR_PART.exec(this.near!.id)?.[2] === `${aim.car}`
  }
  private putPin(e: HTMLElement, pin: { thing: string; x: number; y: number }) {
    const at = this.thingOnPage(pin.thing)
    if (!at) return
    // (What stands beside the thing keeps clear of its name, however long.)
    e.style.setProperty('--name', `${this.lit?.id === pin.thing && this.litName ? this.litName.offsetWidth / 2 : 0}px`)
    const { clientWidth, clientHeight } = this.words
    // (How far what is in it reaches from it, each way.)
    const parts = [...e.children].map((c) => c.getBoundingClientRect())
    const reach = (k: 'left' | 'top' | 'right' | 'bottom', from: number) => Math.max(0, ...parts.map((p) => (k === 'left' || k === 'top' ? from - p[k] : p[k] - from)))
    const keep = (v: number, low: number, high: number, size: number) => Math.max(low + PIN_IN_PX, Math.min(size - high - PIN_IN_PX, v))
    // (A paper may be far off, where the small map is: the card stays clear of that.)
    const { left, top, right, bottom } = pin.thing === PAPER_PIN ? this.clear : NO_EDGES
    const x = keep(at.x, left + reach('left', pin.x), right + reach('right', pin.x), clientWidth)
    const y = keep(at.y, top + reach('top', pin.y), bottom + reach('bottom', pin.y), clientHeight)
    Object.assign(pin, { x, y })
    e.style.transform = `translate(${wholePixel(x)}px, ${wholePixel(y)}px)`
  }
  /** What there is to do with a thing. */
  doingsWith(thing: Fixture): readonly Doing[] {
    if (this.resting?.thing.id === thing.id) return [GET_UP[this.resting.how]]
    // (Already being searched.)
    if (isGoing(this.timed) && this.timed.thing === thing.id) return []
    return doingsOf(thing, this.room?.plan, this.own, this.isShut(thing))
  }
  /** Whether nothing is to be had of it now: a box they found empty, not yet full again; or a door that is shut. */
  private isShut({ id, does, place }: Fixture) {
    if (does === 'enter') return !isOpenAt(place!, this.earthNow)
    const shows = does === 'search' ? (this.shows[id] as SearchShown | undefined) : undefined
    return !!shows && 'until' in shows && this.earthNow < shows.until!
  }
  /** The thing at hand put to use; or they get out of the car. */
  useNear() {
    if (this.wheel) return this.getOut()
    const thing = this.menu ?? this.resting?.thing ?? this.near
    if (thing) this.useThing(thing)
  }
  /** What its name offers is done, or, of several, picked from its menu; with its menu open, the first of it. */
  private useThing(thing: Fixture) {
    if (this.fallen || this.isFloored || this.isAway) return
    const doings = this.doingsWith(thing)
    if (!doings.length) return
    if (this.menu) return this.do(thing, doings[0])
    const [first, ...more] = offeredOf(doings)
    if (first.isOff && !first.price) return
    // (What is paid for is seen before it is taken.)
    if (more.length || first.price) this.setMenu(thing)
    else this.do(thing, first)
  }
  /** The menu that is open: of what there is to do, that at its place `i`. Whether there was one open. */
  pickDoing(i: number) {
    const { menu } = this
    const doing = menu && this.doingsWith(menu)[i]
    if (doing) this.do(menu, doing)
    return !!menu
  }
  /** Something done with a thing in the room, or a door; from too far off, they walk to it first. */
  do(thing: Fixture, doing: Doing) {
    if (doing.isOff) return
    // (Something else asked for from a seat: up, and to it.)
    if (this.rouse() && Object.values(GET_UP).includes(doing)) return
    this.setMenu(null)
    if (!this.me || this.fallen || this.isAway) return
    if (this.isAtHand(thing) && !this.spot) return this.doNow(thing, doing)
    const way = this.wayToUse(thing)
    if (way) this.errand = { thing, doing, way, stuckS: 0 }
  }
  /** The points to walk to, to use a thing. */
  private wayToUse(thing: Fixture) {
    if (this.isAtHand(thing)) return []
    const door = this.doorOf(thing)
    return door ? [beforeOf(door)] : this.room && wayToThing(this.room.plan, this.room.slot, this.me!, thing)
  }
  private isAtHand = (thing: Fixture) => this.near?.id === thing.id || (!!this.room && isInReach(this.room.plan, this.room.slot, this.me!, thing))
  /** Of what the work moves, and not theirs to touch now: it only stands there (work.ts). */
  private isIdle = (thing: Fixture) => isIdle(thing, this.own, this.room?.place)
  /** What in this room they are led to: who an errand is handed in to; or, at work, the crates, or where the one in hand is wanted. */
  private get leadsTo(): Fixture | null {
    const { room, own } = this
    if (!room) return null
    const { errand } = own
    const taker = errand && !own.isLoaded ? room.plan.fixtures.find((f) => f.giver && isDue(errand, giverOf(room.place, f), own.pack, this.earthNow)) : undefined
    return taker ?? (own.job === room.place ? room.plan.fixtures.find((f) => f.does === nextOf(own)) : undefined) ?? null
  }
  /** Whose room they are in: its place's id. */
  get place() {
    return this.room?.place
  }
  /** Of the things in the room within reach: the one in use, else the one pointed at, else the one they face. */
  private thingAtHand({ plan, slot }: NonNullable<Play['room']>) {
    const { used, pointed } = this
    if (used && (this.isIdle(used.thing) || (pointed && pointed !== used.pointed) || !isInReach(plan, slot, this.me!, used.thing))) this.used = null
    if (this.used) return this.used.thing
    return pointed && isInReach(plan, slot, this.me!, pointed) ? pointed : fixtureNear(plan, slot, this.me!, this.isIdle)
  }
  private doNow(thing: Fixture, { ask }: Doing) {
    const me = this.me!
    me.facing = this.room ? facingTo(thing, this.room.slot, me) : Math.atan2(thing.x + thing.w / 2 - me.x, thing.z + thing.d / 2 - me.z)
    if (thing.does === 'enter' || thing.does === 'leave') return this.goThrough(thing)
    if (this.room) this.used = { thing, pointed: this.pointed }
    this.setNear(thing)
    if (thing.does === 'bathe') return this.bathe(thing)
    // (Talked to, a person has a window of their own.)
    const used = thing.giver && ask?.talks ? { ...thing, does: 'talk', name: thing.giver } : thing
    // (A shop's window is opened by its goods, told anew: whoever is refused has none.)
    this.awaited = this.room && used.does === 'shop' ? used : null
    if (!this.awaited) this.openWindow(used)
    this.askThing(thing.id, ask)
    if (thing.does === 'search') this.sound('search', me.x, me.y, me.z)
  }
  private openWindow(used: Fixture) {
    this.awaited = null
    this.opened = this.room ? used : null
    this.hears.using(used)
  }
  /** Into the bath: only to be seen (bathing.ts). They stand by it all the while, and are drawn in it. */
  private bathe(thing: Fixture) {
    if (this.bath || !this.stage.inBath(thing.id)) return
    this.bath = { id: thing.id, bathing: new Bathing(), x: 0, z: 0, went: { x: 0, z: 0 } }
    this.stage.bath = this.bath
  }
  /** One who bathes, on by `dt`: where they are drawn, and the way they face. */
  private turnBath(bath: NonNullable<Play['bath']>, dt: number) {
    const { me, stage } = this
    const at = stage.inBath(bath.id)
    bath.bathing.step(dt)
    if (!me?.model || !at || bath.bathing.isOver) return this.endBath()
    const { inside, up, isLeaving } = bath.bathing
    const over = Math.atan2(at.x - me.x, at.z - me.z)
    if (!isLeaving) me.facing = inside < 0.6 ? over : at.facing
    else if (!this.wasMoving) me.facing = over + Math.PI
    const [x, z] = [(at.x - me.x) * inside, (at.z - me.z) * inside]
    // (Their legs go with it, from the next frame on.)
    bath.went = dt && !this.wasMoving ? { x: (x - bath.x) / dt, z: (z - bath.z) / dt } : { x: 0, z: 0 }
    Object.assign(bath, { x, z })
    me.model.position.x += x
    me.model.position.z += z
    me.model.position.y += up
    me.model.userData.grip.visible = inside < 0.3
  }
  private endBath() {
    this.bath = this.stage.bath = null
    if (this.me?.model) this.me.model.userData.grip.visible = true
  }
  /** In or out by a door; at flats, with no home yet, they are asked first whether to live there. */
  private goThrough(thing: Fixture) {
    const place = placeOfId(this.doorOf(thing)?.place ?? '')
    if (place && planOf(place.id).isPrivate && !this.own.flat) return (this.claimAt = thing), this.hears.shown({ claims: place.id })
    if (thing.does === 'enter' && place && !isOpenAt(place.id, this.earthNow)) return this.soundHere('door-locked'), this.hears.said(t('weat.no.closed'))
    this.sendMe()
    this.link.send({ t: thing.does as 'enter' | 'leave' })
    // (At once here; the server's word follows.)
    this.setOut(thing.does === 'enter' ? this.throughOf('in', this.doorThings.indexOf(thing), this.me!) : this.throughOf('leave', this.room?.slot, this.me!))
  }

  // ── Through a door ──

  /** Neither here nor there: they do nothing the while. */
  private get isAway() {
    return !!this.lift || !!this.passing || !!this.gettingUp || !!this.own.surgery
  }
  /** Someone at `at` on their way through one of the land's doors, or that of the room in place `of`; null: it is not here. */
  private throughOf(way: Way, of: number | undefined, at: { x: number; y: number; z: number }): Through | null {
    if (way === 'leave' || way === 'arrive') {
      if (!this.room || this.room.slot !== of) return null
      const gate = roomGate(this.room.plan, of)
      return new Through(way === 'leave' ? leaveRoom(gate, at) : comeIntoRoom(gate, at), 'room', FLOOR_Y)
    }
    const door = this.doors[of ?? -1]
    if (!door) return null
    const gate = gateOf(door)
    return new Through(way === 'in' ? goIn(gate, at) : comeOut(gate, at), of!, at.y, this.stage.frameOf(of!)?.y)
  }
  private setOut(through: Through | null) {
    if (!through) return
    this.passing = through
    this.throughs.add(through)
    this.press = this.errand = this.used = null
    this.setMenu(null)
    this.setNear(null)
  }
  /** Come to the other side, behind the door they will come out of. */
  private waitBehind(way: 'arrive' | 'out') {
    const me = this.me!
    const through = this.throughOf(way, way === 'arrive' ? this.room?.slot : this.doors.indexOf(doorAt(this.doors, me)!), me)
    if (!through) return
    through.isWaiting = through.isSure = true
    this.passing = through
    Object.assign(me, through.at, { vy: 0 })
  }
  /** The server tells of someone who goes through a door. */
  private passes({ id, way, door, slot, from: [x, z] }: Extract<News, { t: 'passes' }>) {
    const isOwn = id === this.me?.id
    const one = isOwn ? this.me! : this.players.get(id)
    if (!one || (isOwn && this.fallen)) return
    if (isOwn && this.passing?.passage.way === way) return void (this.passing.isSure = true)
    // (Out on this side of it, their page has them go by itself.)
    if (isOwn && (way === 'out' || way === 'arrive')) return
    const y = way === 'out' && this.doors[door!] ? (outOf(this.grid, this.doors[door!])?.y ?? one.y) : one.y
    const through = this.throughOf(way, door ?? slot, { x, y, z })
    if (!through) return
    through.isSure = true
    if (isOwn) return this.setOut(through)
    this.players.get(id)!.passing = through
    this.throughs.add(through)
  }
  /** Every door on by `dt`, open as far as whoever goes through it has it. */
  private turnDoors(dt: number) {
    const open = new Map<number | 'room', number>()
    for (const g of this.throughs) {
      const sound = g.step(dt)
      const { x, y, z } = g.at
      if (sound) g === this.passing ? this.hears.sound(sound, null) : this.sound(sound, x, y, z)
      if (g.isOver) this.throughs.delete(g)
      open.set(g.door, Math.max(open.get(g.door) ?? 0, g.open))
    }
    this.stage.openDoors(open)
    this.turnSwings(dt)
  }
  /** The doors in the room that swing, on by `dt`: pushed open by who walks against them; and how all is heard through them. */
  private turnSwings(dt: number) {
    const { room, swings, me } = this
    if (!room?.plan.swings || !swings || !me) return this.hears.acoustics(null)
    const there = [me, ...[...this.players.values()].filter((p) => !p.isDown && !p.passing)]
    swings.step(dt, there, (what, { x, z }) => this.sound(what === 'opens' ? 'door-open' : 'door-shut', x, FLOOR_Y + 1, z))
    this.stage.openSwings(swings.doors)
    this.hears.acoustics({ heard: acousticsOf(room.plan, roomZoneAt(room.plan, room.slot, me)!, swings.open), echoes: this.echoes })
  }
  /** The player, on their way through a door. */
  private passOn(g: Through, dt: number) {
    const me = this.me!
    const { passage } = g
    const isIn = !passage.isRest
    if (g.isWaiting) {
      if (this.lift ? !this.lift.ride.isOut : this.darkAt !== null) return
      g.isWaiting = false
      this.throughs.add(g)
      if (passage.way === 'out') this.link.send({ t: 'here' })
    }
    if (isIn && g.t > (g.isSure ? NOWHERE_S : UNSURE_S)) return this.turnBack()
    const { facing, ...at } = g.at
    Object.assign(me, at, { vy: 0, isGrounded: true, facing: turnTo(me.facing, facing, 1 - Math.exp(-dt * 16)) })
    const isByLift = passage.way === 'leave' ? this.room?.plan.isPrivate : typeof g.door === 'number' && planOf(this.doors[g.door].place).isPrivate
    // (Darker as it shuts behind them; the lift does that by itself.)
    if (isIn && !isByLift && !g.isDimmed && g.t >= passage.shuts) (g.isDimmed = true), this.hears.moved(true, { inMs: (passage.takes - passage.shuts) * 1000 })
    if (isIn || !g.isThere) return
    this.passing = null
    this.sendMe()
  }
  /** Not through it after all: where they were before it. */
  private turnBack() {
    const { passing: g, me } = this
    if (!g) return
    this.passing = null
    if (g.isDimmed && this.darkAt === null) this.hears.moved(false)
    if (!g.passage.isRest) Object.assign(me!, g.passage.from, { y: this.grid.floorUnder(g.passage.from.x, g.passage.from.z, me!.y + 1) })
  }
  /** A press on a point of the page that did not move: the menu of the thing there, or through the door there; on none, an open one is shut. */
  /** A tap on something that lies over the world, and has no use for it: it is for the thing under it, if there is one. */
  tapUnder(x: number, y: number) {
    if (this.isLying) return void this.rouse()
    this.pressThing({ x, y, isTouch: true })
  }
  private pressThing({ x, y, isTouch }: { x: number; y: number; isTouch: boolean }) {
    const thing = this.fallen || this.isAway ? null : this.pick(x, y, isTouch ? THING_SLACK_PX : 0)
    if (thing?.does === 'enter' || thing?.does === 'leave') return this.useThing(thing)
    this.setMenu(thing ?? (!this.room && !this.fallen && !this.menu && this.isOnCar(x, y) ? this.near : null))
  }
  /** What is at hand: in the room; or out on the land a door, a car no one is in, or a wreck's trunk. */
  private reachThings(now: number) {
    const me = this.me!
    if (this.room) {
      const { plan, slot } = this.room
      this.setNear(this.thingAtHand(this.room))
      const used = this.awaited ?? this.opened
      if (used && !isInUse(plan, slot, me, used)) this.leaveOpened()
      // (Two lanes are one thing.)
      if (this.lane !== this.laneNow()) this.tellPaper()
      const { x, z, facing } = entryOf(plan, slot)
      if (this.wayOut) this.setWord(this.wayOut, x - Math.sin(facing) * 1.2, FLOOR_Y + 0.5, z - Math.cos(facing) * 1.2)
      return
    }
    if (this.isFloored) return this.setThingOutside(null)
    if (now - this.aboutAt > DOORS_EVERY_MS) this.lookForDoors(now)
    const door = doorAt(this.doors, me)
    const thing = door ? this.doorThings[this.doors.indexOf(door)] : this.carThing()
    this.setThingOutside(thing, thing ? null : trunkNear(this.grid, me))
    if (this.claimAt && this.near?.id !== this.claimAt.id) (this.claimAt = null), this.hears.shown({ claims: null })
  }
  private lookForDoors(now: number) {
    this.aboutAt = now
    const about = this.doorThings.filter((_, i) => isAbout(this.doors[i], this.me!))
    if (about.length === this.doorsNear.length && about.every((d, i) => d === this.doorsNear[i])) return
    this.doorsNear = about
    this.stage.setDoors(about.map((thing) => {
      const d = this.doorOf(thing)!
      return { id: thing.id, x: d.x, y: d.y < 0 ? (outOf(this.grid, d)?.y ?? this.me!.y) : d.y, z: d.z, w: d.w, h: Math.max(DOOR_LEAST_H, d.h ?? 0), turn: Math.atan2(d.nx, d.nz) }
    }))
    this.stage.outlineThing(this.lit?.id ?? null)
  }
  /** Out on the land, what is at hand; else the wreck whose trunk is. */
  private setThingOutside(at: Fixture | null, wreck: ReturnType<typeof trunkNear> = null) {
    const thing = at ?? wreck?.trunk ?? null
    if ((this.near?.id ?? null) === (thing?.id ?? null)) return
    this.setMenu(null)
    this.stage.setWreck(wreck)
    this.setNear(thing)
  }
  /** The flats they are at are their home from now on. */
  claim() {
    this.sendMe()
    this.link.send({ t: 'claim' })
  }
  /** The player lies down in a thing, or sits down on it: where it is nearest them. */
  private settleIn(id: string, how: OwnRest) {
    const thing = this.room?.plan.fixtures.find((f) => f.id === id)
    if (!thing || !this.me) return
    const { me } = this
    const spot = this.spotOn(thing, me)
    if (!spot) return
    this.resting = { thing, how, s: 0 }
    if (how !== 'lie') this.sound(restSound(how), me.x, me.y, me.z)
    this.spot = { ...spot, isBack: how !== 'sit', k: how === 'lie' ? 1 : 0, isIn: true }
    this.endBath()
    this.stopFilling()
    this.errand = this.press = this.tapped = null
    if (me.model) this.stage.hold(me.model, this.myHand)
    this.setMenu(this.isLying ? thing : null)
    this.hears.shown({ isAsleep: how === 'sleep' })
  }
  /** In a bed. */
  private get isLying() {
    return !!this.resting && this.resting.how !== 'sit'
  }
  /** Of where one sits or lies on a thing in the room, the nearest to someone, and how far it is. */
  private spotOn(thing: Fixture, at: { x: number; z: number }) {
    const spots = spotsOf(thing, originOf(this.room!.slot)).map((s) => ({ ...s, far: Math.hypot(s.x - at.x, s.z - at.z) }))
    return spots.length ? spots.reduce((a, b) => (b.far < a.far ? b : a)) : null
  }
  /** The player gets up: at a push of the stick or its keys, or a press; from a sleep, at any key. Whether they were down. */
  private rouse() {
    if (!this.resting) return false
    this.link.send({ t: 'getUp' })
    this.arise()
    return true
  }
  private arise() {
    if (!this.resting) return
    this.resting = null
    if (this.spot) this.spot.isIn = false
    this.setMenu(null)
    if (this.me && this.spot) this.me.facing = this.spot.facing
    if (this.me?.model) this.stage.hold(this.me.model, this.myHand)
    this.hears.shown({ isAsleep: false })
  }
  /** On their way to where they sit or lie, there, or up from it, `at` being where they stand; how far the middle of them is from there (m, along x and z). */
  private settle(model: PersonModel, at: { x: number; y: number; z: number }, spot: Settled, dt: number) {
    spot.k = Math.max(0, Math.min(1, spot.k + (spot.isIn ? dt / (spot.isBack ? LIE_S : SIT_S) : -dt / UP_S)))
    const k = spot.k * spot.k * (3 - 2 * spot.k)
    const middle = { x: (spot.x - at.x) * k, z: (spot.z - at.z) * k }
    model.position.set(at.x + middle.x, at.y + (spot.isBack ? spot.h * k + Math.sin(k * Math.PI) * STEP_UP : 0), at.z + middle.z)
    model.userData.motion.rest = spot.k ? { seatH: spot.isBack ? null : spot.h, k } : null
    return middle
  }
  /** Someone else on what they rest on, in the room one is in too. */
  private settleOther(p: Person, dt: number) {
    if (p.on && !p.spot && this.room) {
      const { on } = p
      const thing = this.room.plan.fixtures.find((f) => f.id === on.fixture)
      const spot = thing && this.spotOn(thing, p)
      if (spot && spot.far < ON_IT_R) p.spot = { ...spot, isBack: on.how !== 'sit', k: 0, isIn: true }
    }
    if (!p.spot) return
    if (!p.on) p.spot.isIn = false
    if (this.room) this.settle(p.model, p, p.spot, dt)
    if (this.room && (p.spot.isIn || p.spot.k)) return
    p.spot = null
    p.model.userData.motion.rest = null
  }
  private leaveSpot() {
    this.arise()
    this.spot = null
    if (this.me?.model) this.me.model.userData.motion.rest = null
  }
  /** What takes its time at a thing now; and what waits for it to be over, or for its ring to go. */
  private timed: TimedThing | null = null
  private timedNext: ReturnType<typeof setTimeout> | undefined
  private beginTimed(timed: TimedThing, over?: () => void) {
    clearTimeout(this.timedNext)
    this.timed = timed
    this.timedNext = over && setTimeout(over, timed.s * 1000)
    this.hears.shown({ timed })
  }
  private endTimed(isDone: boolean) {
    if (!isGoing(this.timed)) return
    clearTimeout(this.timedNext)
    this.timed = { ...this.timed, isDone }
    this.hears.shown({ timed: this.timed })
    this.timedNext = setTimeout(() => this.hears.shown({ timed: (this.timed = null) }), RING_GONE_MS)
  }
  /** What the server says of a search (siteActs.ts): its time over, what is in the box is asked for. */
  private turnSearch(thing: string, what: SearchShown | undefined) {
    if (this.near?.id !== thing || this.near.does !== 'search') return
    if (what?.is === 'begun') this.beginTimed({ thing, does: 'search', s: what.s, from: performance.now() }, () => this.askThing(thing, { isDone: true }))
    else if (this.timed?.does === 'search') this.endTimed(what?.is !== 'stopped')
  }
  /** Treated at a doctor for that: it is done once its time is over, by them; surgery the server has begin at once. */
  treat(thing: string, what: Treatment) {
    this.askThing(thing, { what })
    if (isSurgery(what)) return
    this.beginTimed({ thing, does: 'treat', what, s: TREATMENT.treatS, from: performance.now() }, () => {
      this.askThing(thing, { what, isDone: true })
      this.endTimed(true)
    })
  }
  /** Asks something of a thing in the room (roomActs.ts). */
  askThing(fixture: string, ask?: Record<string, unknown>) {
    this.sendMe()
    this.link.send({ t: 'act', fixture, ask })
  }

  /** Coins change hands, heard where the player is. */
  heardTrade() {
    if (this.me) this.sound('trade', this.me.x, this.me.y, this.me.z)
  }

  /** Up again: the controls are the player's once more, and the world is as it is by now. */
  private getUp() {
    if (!this.fallen) return
    this.fallen = this.body = this.fellBy = null
    this.isCatchingUp = true
    for (const { m } of this.later) this.see(m)
    this.isCatchingUp = false
    this.later = []
    for (const l of this.losses) l.word.remove()
    this.losses = []
    this.thrown = { x: 0, z: 0 }
    this.stage.settle(this.before.zoom, this.before.turn)
    this.forget()
    if (this.me?.model) this.stage.hold(this.me.model, this.myHand)
    if (this.me?.model) this.stage.lay(this.me.model, null), this.me.model.userData.motion.stand()
    this.hears.fell(null)
    this.cover()
    this.hears.falling(false)
    this.hears.stamina((this.stamina = rested()))
  }
  /** The wall round the land is not far off: said as they come near it, and again only once they have been away from it for a while. */
  private cordonAt = -Infinity
  private nearsCordon() {
    const { me } = this
    if (!me || this.room || this.fallen || !isByCordon(me.x, me.z, GUARD.wallM + CORDON_SAID_M)) return
    if (this.time - this.cordonAt > CORDON_SAID_AGAIN_S) this.said(t('weat.world.cordon'))
    this.cordonAt = this.time
  }
  private said(text: string) {
    if (!this.isCatchingUp) this.hears.said(text)
  }
  /** The player asks to be up again: the loading screen, and behind it the place where they will be; the world has them up once that is there (`isUpAgain`). */
  askRise() {
    const { me, fellBy } = this
    if (!me || !this.fallen) return
    this.gettingUp = { from: performance.now(), isAsked: false, isUp: false }
    this.hears.loading(0, null)
    this.hears.rising(true)
    this.getUp()
    if (this.room) this.goIn(null)
    if (fellBy?.at) Object.assign(me, fellBy.at, { vy: 0, on: null })
    this.stage.compileRooms()
  }
  /** Whether they are in the world again, which is there to be seen: once the loading screen has been up long enough, and the server, asked only then, has them up. So nothing harms them for all of the time that begins there. */
  private isUpAgain() {
    const r = this.gettingUp
    if (!r) return true
    if (performance.now() - r.from < RISE_LEAST_MS) return false
    if (!r.isUp && !r.isAsked) (r.isAsked = true), this.link.send({ t: 'rise' })
    if (!r.isUp) return false
    this.gettingUp = null
    // (For the server to know of one who came back meanwhile.)
    this.link.send({ t: 'here' })
    this.hears.rising(false)
    if (this.me) this.shineOver(this.me, this.me)
    return true
  }
  /** The light on someone who gets up again, and its sound, for all about them: from when it is seen, not from when it was. */
  private shineOver(who: { shine?: Shine | null }, { x, y, z }: Point) {
    if (this.isCatchingUp) return
    who.shine = { s: 0, left: 1 }
    if (!this.isSeenAgain) this.stage.risings.add(x, y, z)
    this.sound('rise', x, y, z)
  }
  /** How brightly they shine now. */
  private shineOf(who: { shine?: Shine | null }, isProof: boolean, dt: number) {
    if (!who.shine) return 0
    const k = shineOn(who.shine, isProof, dt)
    if (who.shine.left < 0.02) who.shine = null
    return k
  }
  private hurt(n: Extract<News, { t: 'hurt' }>) {
    this.effects.wound(n.x, n.y, n.z, n.damage)
    // (From over their name.)
    if (n.is) this.spark(n.x, n.y + PLAYER_H * 0.55, n.z)
    this.losses.push({ x: n.x, y: n.y + PLAYER_H + 0.75, z: n.z, s: 0, word: n.is ? this.criticalWord(`-${n.damage}`) : this.word(LOSS, `-${n.damage}`), lastsS: LOSS_S })
    this.sound('hurt', n.x, n.y, n.z, 1, undefined, undefined, HURT_LATE_MS / 1000)
    if (n.is === 'critical') this.sound('critical', n.x, n.y, n.z)
    const p = this.players.get(n.id)
    // (Struck by a player: as a robot is.)
    if (n.by) this.landed(n.by, n, false, performance.now() - (this.leaps.get(n.by) ?? -LEAPS_MS) < LEAPS_MS)
    // (Thrown back by that player, or by the nearest robot.)
    const who = p ?? (n.id === this.me?.id ? this.me : null)
    let [from, near]: [{ x: number; z: number } | null, number] = [null, STRUCK_R]
    if (n.by) from = (n.by === this.me?.id ? this.me : this.players.get(n.by)) ?? null
    else if (who) for (const z of this.robots.values()) if (Math.hypot(z.x - who.x, z.z - who.z) < near) (from = z), (near = Math.hypot(z.x - who.x, z.z - who.z))
    if (who) this.thrownBack(who.model, from ?? { x: who.x + Math.sin(who.facing), z: who.z + Math.cos(who.facing) }, who, joltOf(n.damage * 1.6))
    if (p) p.redS = RED_S
    else if (n.id === this.me?.id) (this.redS = RED_S), (this.beset = performance.now()), this.hurtBy(n.damage / bodyTimes(this.own))
  }
  /** The player is hurt: so much of what health there is at first. */
  private hurtBy(damage: number) {
    this.stage.jolt(0.2 + damage / 200)
    this.hears.hurt(damage)
  }
  /** Someone struck from there: how their body takes it. */
  private thrownBack(model: PersonModel | RobotModel | null, from: { x: number; z: number }, at: { x: number; z: number }, k: number) {
    const far = Math.hypot(at.x - from.x, at.z - from.z) || 1
    model?.userData.motion.strike((at.x - from.x) / far, (at.z - from.z) / far, k)
  }
  /** So many of something to the player's good, up from there; in its quality's colour. */
  private gain(word: HTMLElement, x: number, y: number, z: number) {
    this.losses.push({ x, y, z, s: 0, word, row: { w: word.offsetWidth, h: word.offsetHeight, up: null }, lastsS: LOSS_S })
    // (The more to read, the longer all of them stay, but for one that is going already.)
    const rows = this.losses.filter((l) => l.row)
    for (const l of rows) if (l.lastsS - l.s > FADE_S) l.lastsS = Math.max(l.lastsS, readS(rows.length))
  }
  /** Of a higher level: which, and how much more health and stamina there can be for it. */
  private rose({ x, y, z }: Point, from: number, level: number) {
    this.gain(this.word(LEVEL, t('weat.world.levelUp', { n: level })), x, y + 2.6, z)
    for (const [what, name] of [['health', 'weat.fact.healthMost'], ['stamina', 'weat.fact.staminaMost']] as const) {
      const more = grownBy(what, level) - grownBy(what, from)
      if (more > 0) this.gain(this.word(GROWN, `${t(name)} +${more}`), x, y + 2.6, z)
    }
    this.sound('level', x, y, z)
  }
  private gainOf({ kind, q, n }: Pick<Drop, 'kind' | 'q' | 'n'>, x: number, y: number, z: number) {
    this.gain(kind === 'coins' ? this.word(COINS, `+${n}`) : this.gearWord(GOT, { kind, q, n }), x, y, z)
  }
  /** What a critical blow took: it leaps out, and settles. */
  private criticalWord(text: string) {
    const word = this.word(CRITICAL)
    const e = document.createElement('div')
    e.className = 'critical-number'
    e.textContent = `${text}!`
    word.append(e)
    return word
  }
  /** Where a critical blow struck: its sparks, a film baked beforehand (vfx/weat/spark.py). */
  private spark(x: number, y: number, z: number) {
    this.losses.push({ x, y, z, s: 0, word: this.word('critical-spark'), lastsS: SPARK_S, isStill: true })
  }
  private robotHurt(n: Extract<News, { t: 'robotHurt' }>) {
    const z = this.robots.get(n.id)
    if (!z) return
    const { h, mass, burst } = robotOf(z.kind, z.level)
    const by = n.by === this.me?.id ? this.me : n.by ? this.players.get(n.by) : null
    // (As its blow is broken off: horde.ts.)
    const isWound = n.is === 'bleeding'
    if ((mass < 1.7 || n.isStunned) && !burst && !isWound) z.model.userData.motion.stop(), this.voices.stops(z.id), (z.blowS = 0)
    if (by && !isWound) this.thrownBack(z.model, by, z, joltOf(n.damage) / Math.sqrt(mass))
    z.health = n.health
    z.redS = RED_S * 0.6
    z.barS = BAR_S
    this.effects.dent(z.x, z.y + h * 0.6, z.z, n.damage, chipsOf(z.kind, z.id, z.level))
    // (The player's own blows are counted. A swing through several jolts the ground once.)
    if (n.by === this.me?.id) {
      const isCritical = n.is === 'critical'
      if (isCritical) this.spark(z.x, z.y + h * 0.55, z.z)
      this.losses.push({ x: z.x + (Math.random() - 0.5) * 0.4, y: z.y + h + 0.35, z: z.z, s: 0, word: isCritical ? this.criticalWord(`${n.damage}`) : this.word(isWound ? WOUND : n.isLeap ? LEAPT : BLOW, `${n.damage}`), lastsS: LOSS_S })
      if (!isWound && this.joltedFor !== this.swungAt) this.stage.jolt(0.1 + n.damage / 500), (this.joltedFor = this.swungAt)
    }
    if (!isWound && n.health > 0) this.voices.hurt(z)
    if (isWound) return
    this.landed(n.by, { x: z.x, y: z.y, z: z.z, damage: n.damage }, true, !!n.isLeap)
    if (n.is === 'critical') this.sound('critical', z.x, z.y, z.z)
  }
  /** The sound of a blow that lands, on a robot or on someone, by what whoever struck has in hand. */
  private landed(by: string | null, { x, y, z, damage }: { x: number; y: number; z: number; damage: number }, isRobot: boolean, isLeap: boolean) {
    const other = by && this.players.get(by)
    const held = by === this.me?.id ? this.inHand : other ? strikesWith(other.model) : null
    if (by && isHeavyBlow(held, isLeap)) this.sound(isRobot ? 'strike-heavy-metal' : 'strike-heavy', x, y, z)
    else if (isBlade(held)) this.sound(isRobot ? 'strike-blade-metal' : 'strike-blade', x, y, z)
    else if (held && gearOf(held).is === 'gun') this.sound(isRobot ? 'impact-metal' : 'impact-body', x, y, z)
    else if (by && isFists(held)) this.sound('strike-fist', x, y, z)
    else this.sound(isRobot ? 'strike-metal' : 'strike', x, y, z, Math.min(1, 0.55 + damage / 90))
  }
  private addRobot(z: RobotInfoNow) {
    if (this.robots.has(z.id)) return
    this.robots.set(z.id, { ...z, tx: z.x, ty: z.y, tz: z.z, tf: z.facing, leftS: 0, stride: z.id, step: 0, isMoving: false, model: this.stage.robot(z.kind, z.id, z.level), redS: 0, isAfter: 0, blowS: 0, bar: null, barS: 0, deadS: null })
  }
  private robotGone(z: RobotHere) {
    this.takeOff(z.model)
    z.bar?.remove()
    this.robots.delete(z.id)
    this.voices.gone(z.id)
  }
  private dropWord = (d: Pick<Drop, 'kind' | 'q' | 'n'>) => (d.kind === 'coins' ? this.word(LABEL, t('weat.world.coins', { times: timesText(d.n) })) : this.gearWord(LABEL, { kind: d.kind, q: d.q, n: d.n }))
  /** The words that stay over things, in another language now. */
  private reword = () => {
    const { lit } = this
    this.setLit(null)
    this.setLit(lit)
    if (this.wayOut) this.wayOut.textContent = t('weat.thing.exit')
    for (const d of this.drops.values()) {
      const label = this.dropWord(d)
      label.style.cssText = d.label.style.cssText
      d.label.remove()
      d.label = label
    }
  }
  /** The last thing on the ground that was gone. */
  private lastGone = -1
  private addDrop(d: Drop) {
    if (this.drops.has(d.id)) return
    const label = this.dropWord(d)
    label.style.visibility = 'hidden'
    const model = this.stage.lying(d.kind, d.q)
    const lies = { ...d, y: (!this.room && this.footing?.lying(d.x, d.y, d.z)) || d.y }
    model.position.set(d.x, lies.y + 0.05, d.z)
    // What someone had on them, as they fall.
    const from = [...(this.fallen && this.body ? [{ ...this.me!, body: this.body }] : []), ...this.players.values()].find((p) => p.body && p.body.s < SPILL_S && Math.hypot(p.x - d.x, p.z - d.z) < SPILL_R)
    const hop = from && !this.isCatchingUp ? { x: from.x, y: from.y + CHEST_H, z: from.z, s: 0 } : null
    if (hop) model.position.set(hop.x, hop.y, hop.z)
    this.drops.set(d.id, { ...lies, model, label, t: d.id, hop, lainS: hop ? 0 : Infinity })
  }
  private addCar(c: CarInfo) {
    if (this.cars.has(c.id)) return
    this.cars.set(c.id, { ...c, tx: c.x, ty: c.y, tz: c.z, tf: c.facing, tt: c.tilt, model: this.stage.car(c.look), bar: null, barS: 0, fumeS: 0, sparkS: 0 })
    this.stage.harmCar(this.cars.get(c.id)!.model, c.look, c.id, c.harm)
  }
  /** A car struck: what of it is broken by that is seen and heard. */
  private carHarmed({ id, harm, x, y, z }: Extract<News, { t: 'carHarm' }>) {
    const c = this.cars.get(id)
    if (!c) return
    const was = c.harm
    const isOn = this.isRunning(c)
    c.harm = harm
    this.stage.harmCar(c.model, c.look, id, harm)
    if (harm.who && harm.who === this.me?.id) this.takeWheel(c)
    else if (this.wheel?.id === id) this.leaveWheel()
    if (harm.isWreck || this.isCatchingUp) return void (c.barS = 0)
    if (harm.health < was.health) c.barS = BAR_S
    const { effects } = this
    const off = eyesOf(c.look).filter((_, i) => isGone((harm.eyes ?? 0) & ~(was.eyes ?? 0), i))
    for (const e of off) {
      const at = inCar(c, e.along, e.across)
      this.spark(at.x, c.y + e.high, at.z)
      effects.shatter(at.x, c.y + e.high, at.z)
      effects.sparks(at.x, c.y + e.high, at.z, 90)
      for (let i = 0; i < 3; i++) effects.fume(at.x, c.y + e.high, at.z, 0.6, 0.6)
    }
    if (off.length) this.sound(off.some((e) => e.is === 'radar') ? 'radar-break' : 'camera-break', x, y, z)
    if (harm.glass & ~was.glass) effects.shatter(x, y, z), this.sound('car-glass-break', x, y, z)
    else if (harm.health < was.health) effects.sparks(x, y, z, was.health - harm.health), this.sound((harm.cracked ?? 0) & ~(was.cracked ?? 0) ? 'car-glass-crack' : 'car-hit', x, y, z)
    if (isRidden(c)) return this.bikeHarmed(c, was, isOn)
    if (harm.driver !== was.driver && harm.driver !== 'dead') this.sound('car-door-open', c.x, c.y, c.z, 1, `${c.id}`, c), this.sound('car-door-shut', c.x, c.y, c.z, 1, `${c.id}`, c, DOOR_SHUTS_MS / 1000)
    if (harm.driver !== was.driver && !harm.burnS && hasEngine(c.look) && (harm.driver === 'player' ? harm.who !== this.me?.id || this.fuel > 0 : isOn)) this.sound(harm.driver === 'player' ? `engine-start-${makeOf(c.look)}` : 'engine-stop', c.x, c.y, c.z, 1, `${c.id}`, c)
    if (harm.flat & ~was.flat) effects.dust(x, y - 0.2, z), this.sound('tyre-burst', x, y, z)
    if (was.driver === 'machine' && harm.burnS && !was.burnS) this.sound('taxi-destroyed', c.x, c.y, c.z, 1, `${c.id}`, c)
  }
  /** The same of one on two wheels: got on or off, and fallen over. */
  private bikeHarmed(c: CarHere, was: CarHarm, isOn: boolean) {
    const { harm } = c
    const isHeavy = hasEngine(c.look)
    if (harm.flat & ~was.flat) this.effects.dust(c.x, c.y + 0.2, c.z), this.sound('tyre-burst', c.x, c.y, c.z)
    if (harm.isFallen && !was.isFallen) this.sound(isHeavy ? 'motorcycle-fall' : 'bicycle-fall', c.x, c.y + 0.3, c.z, 1, `${c.id}`, c)
    if (!isHeavy || harm.driver === was.driver || harm.burnS) return
    if (harm.driver === 'player') harm.who === this.me?.id && !this.fuel ? undefined : this.sound('motorcycle-start', c.x, c.y, c.z, 1, `${c.id}`, c)
    else if (isOn) this.sound('engine-stop', c.x, c.y, c.z, 1, `${c.id}`, c)
  }
  // ── At the wheel ──

  private takeWheel(c: CarHere) {
    if (this.wheel?.id !== c.id) {
      const { x, y, z, facing, tilt } = c
      this.wheel = { id: c.id, x, y, z, facing, tilt, v: 0, steer: 0 }
      this.turnOnFoot = this.stage.turning.goal
      this.keepTo(this.cameras.driving)
      this.isAttacking = this.isBraking = false
      this.errand = this.press = null
      this.stopFilling()
      this.leaveThings()
      this.stage.setZoom(this.zoom * this.wheelZoom)
    }
    this.tellWheel()
  }
  /** What they ride; null: nothing, or a car. */
  private get ridden() {
    const c = this.wheel && this.cars.get(this.wheel.id)
    return (c && bikeOf(c.look)) ?? null
  }
  /** (The slower they go, the less far they have to see.) */
  private get wheelZoom() {
    return !this.wheel ? 1 : this.ridden && this.ridden !== 'motorcycle' ? RIDE_ZOOM : DRIVE_ZOOM
  }
  private leaveWheel() {
    if (!this.wheel) return
    this.wheel = null
    this.stage.setZoom(this.zoom)
    // (What was turned for the car alone is turned back for one whose camera on foot stays as it is.)
    if (this.cameras.walking === 'north') this.faceNorth()
    else if (this.cameras.walking === 'free' && this.cameras.driving !== 'free') this.stage.turning.face(this.turnOnFoot)
    this.hears.shown({ drives: null })
  }
  private tellWheel() {
    const c = this.wheel && this.cars.get(this.wheel.id)
    if (c) this.hears.shown({ drives: { bike: bikeOf(c.look), health: c.harm.health / healthOf(c.look), fuel: this.fuel, panes: PANES.map((_, i) => paneOf(c.harm, i)) } })
  }
  getOut() {
    this.link.send({ t: 'alight' })
  }
  /** What the keys, or the stick, ask of a car: the keys turn its wheels, the stick says which way to go, over the ground (x, z). */
  private steered(d: Driven, x: number, z: number): Wheel {
    const key = (...c: string[]) => (c.some((q) => this.keys.has(q)) ? 1 : 0)
    const isBraking = this.isBraking || !!key('Space')
    const push = Math.hypot(this.way.x, this.way.y)
    if (!push) return { gas: key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown'), steer: key('KeyA', 'ArrowLeft') - key('KeyD', 'ArrowRight'), isBraking }
    if (!this.following.isOn) return { ...stickWheel(d, x, z, push), isBraking }
    // (The camera goes after the car: the stick, off the car's own front, is not turned by it.)
    const way = d.facing + Math.atan2(-this.way.x, this.way.y)
    return { ...stickWheel(d, Math.sin(way), Math.cos(way), push, STICK_STEER_HELD), isBraking }
  }
  /** Whether they give gas at the wheel: the engine sounds of it. */
  private isPulling = false
  /** Whether they tread the pedals of what they ride, or push it. */
  private isTreading = false
  /** When it last was tried to start without fuel (ms). */
  private crankedAt = -Infinity
  private driveOn(dt: number, now: number, x: number, z: number, isKnown: boolean) {
    const d = this.wheel!
    const c = this.cars.get(d.id)!
    const wheel = this.steered(d, x, z)
    this.isPulling = !!wheel.gas && !wheel.isBraking && wheel.gas * d.v >= 0
    // (With nothing in its tank it only tries to start.)
    if (wheel.gas && !d.v && this.fuel <= 0 && !c.harm.burnS && hasEngine(c.look) && now - this.crankedAt > CRANK_EVERY_MS) (this.crankedAt = now), this.sound('car-no-fuel', d.x, d.y + 0.6, d.z)
    const bike = bikeOf(c.look)
    this.isTreading = !!bike && this.isPulling && wheel.gas > 0 && RIDES[bike].effort > 0 && (this.fuel <= 0 || RIDES[bike].helped > 0)
    const power = bike ? ridePowerOf(c.look, c.harm, this.fuel, this.paceBy(this.slowing).value, this.stamina.isTired) : powerOf(c.harm, this.fuel, c.look)
    // (Not on before the ground there has come.)
    const hit = isKnown && dt ? drive(d, c.look, wheel, power, dt, this.grid, [...this.cars.values()].filter((o) => o !== c)) : { v: 0, car: null }
    const { y, facing, tilt, v } = d
    Object.assign(c, { x: d.x, y, z: d.z, facing, tilt, v, tx: d.x, ty: y, tz: d.z, tf: facing, tt: tilt })
    this.putCar(c, dt)
    Object.assign(this.me!, { x: d.x, y, z: d.z, facing, vy: 0, isGrounded: true, on: null })
    const isHit = hit.v > CRASH_V
    if (isHit) this.sound(hit.v < HEAVY_CRASH_V ? 'car-crash-light' : 'car-crash-heavy', d.x, y, d.z, Math.min(1, 0.2 + hit.v / 16)), this.stage.jolt(Math.min(0.8, hit.v / CRASH_JOLT_V))
    if (!isHit && now - this.sentAt < SEND_EVERY_MS) return
    this.sentAt = now
    this.link.send({ t: 'drive', x: +d.x.toFixed(3), y: +y.toFixed(3), z: +d.z.toFixed(3), facing: +facing.toFixed(3), tilt: +tilt.toFixed(3), v: +v.toFixed(2), ...(this.isTreading && { isTrodden: true }), ...(isHit && { hit: { v: +hit.v.toFixed(2), car: hit.car } }) })
  }
  private putCar(c: CarHere, dt: number) {
    this.stage.putCar(c.model, this.footing?.drive(c, dt) ?? c, { v: c.v, driver: c.harm.driver, isFallen: c.harm.isFallen, ...(c.id === this.wheel?.id && { steer: this.wheel.steer, isTrodden: this.isPulling }) }, dt)
  }
  /** The car someone drives, as it is drawn. */
  private carOf(id: string) {
    for (const c of this.cars.values()) if (c.harm.who === id) return c
    return null
  }

  /** Whether they sit in one, and are not to be struck themselves. */
  private isInCar(id: string) {
    const c = this.carOf(id)
    return !!c && !isRidden(c)
  }

  /** What hangs over a car, and goes up from it, for the state it is in. */
  private turnHarm(c: CarHere, dt: number) {
    const { harm } = c
    const lost = 1 - harm.health / healthOf(c.look)
    const k = isRidden(c) ? (hasEngine(c.look) ? 0.6 : 0) : 1
    this.stage.burnCar(c.model, !k ? null : harm.isWreck ? 0.35 * k : harm.burnS ? k : null)
    if (k && !harm.isWreck && lost > FUMES_AT && (c.fumeS -= dt) < 0) {
      const much = (lost - FUMES_AT) / (1 - FUMES_AT)
      c.fumeS = 0.22 - 0.14 * much
      const at = inCar(c, isRidden(c) ? 0 : 1.6, 0)
      this.effects.fume(at.x, c.y + (isRidden(c) ? 0.6 : 0.95), at.z, much)
    }
    if (harm.eyes && !harm.isWreck && (c.sparkS -= dt) < 0) {
      c.sparkS = SPARKS_S[0] + (SPARKS_S[1] - SPARKS_S[0]) * Math.random() ** 2
      const off = eyesOf(c.look).filter((_, i) => isGone(harm.eyes!, i))
      const e = off[Math.floor(Math.random() * off.length)]
      const at = inCar(c, e.along, e.across)
      this.effects.sparks(at.x, c.y + e.high - e.h / 2, at.z, 10)
      this.sound('sparks', at.x, c.y + e.high, at.z, 1, `${c.id}`)
      if (e === eyesOf(c.look)[0]) this.effects.fume(at.x, c.y + e.high, at.z, 0.4, 0.5)
    }
    if ((c.barS -= dt) > 0) {
      c.bar ??= new Overhead(this.word(''))
      c.bar.tell({ health: 1 - lost })
      this.setWord(c.bar.at, c.x, c.y + Math.max(sizeOf(c.look).h, ...eyesOf(c.look).map((e) => e.high + e.h)) + 0.3, c.z)
    } else if (c.bar) c.bar.remove(), (c.bar = null)
  }
  /** A taxi of the machines is about something else: heard once; and as long as it goes for someone (turnRows). */
  private taxiDoes({ id, does }: Extract<News, { t: 'taxi' }>) {
    const c = this.cars.get(id)
    if (!c) return
    c.isCharging = does === 'charges'
    const now = performance.now()
    if (does === 'charges' || (does === 'backs' && now - (c.backedAt ?? -Infinity) < BACKED_MS)) return
    if (does === 'backs') c.backedAt = now
    this.sound(({ locks: 'taxi-lock', backs: 'taxi-reverse', rests: 'taxi-rest', lost: 'taxi-astray' } as const)[does], c.x, c.y, c.z, 1, `${id}`, c)
  }
  /** What goes on piece by piece about the player: robots' feet, wheels, tracks, rotors and sirens, and taxis that go for someone. */
  private turnRows() {
    const robots = this.voices.going.map(({ sound, id, x, y, z }): RowHeard => ({ name: sound, who: `${id}`, at: { x, y, z } }))
    const taxis = [...this.cars.values()].filter((c) => c.isCharging && c.harm.driver === 'machine' && this.isRunning(c)).map((c): RowHeard => ({ name: 'taxi-charge', who: `${c.id}`, at: c }))
    this.hears.rows([...robots, ...taxis])
  }
  /** A driver sounds the horn: heard, unless the street has been loud enough for now. */
  private honked(c: CarInfo, isLong: boolean) {
    if (!this.me) return
    const now = performance.now()
    const [dx, dz] = [this.me.x - c.x, this.me.z - c.z]
    const isAgain = c.id === this.horn.id && now - this.horn.at < HORN_AGAIN_MS
    // (Before it, and near.)
    const isAtMe = Math.hypot(dx, dz) < HORN_NEAR_R && dx * Math.sin(c.facing) + dz * Math.cos(c.facing) > Math.hypot(dx, dz) * 0.9
    if (!isAgain && now - this.horn.at < (isAtMe ? HORN_NEAR_EVERY_MS : HORN_EVERY_MS)) return
    this.horn = { id: c.id, at: now, k: isAgain ? this.horn.k * HORN_AGAIN_K : 1 }
    this.sound(`horn-${makeOf(c.look)}${isLong ? '-long' : ''}`, c.x, c.y, c.z, this.horn.k, `${c.id}`, this.cars.get(c.id))
  }
  private carGone(id: number) {
    const c = this.cars.get(id)
    if (c) c.bar?.remove(), this.takeOff(c.model), this.cars.delete(id)
    if (this.wheel?.id === id) this.leaveWheel()
  }
  /** It is gone from there; `by`: to whoever has it now, those of a heap one just after another, each with its sound. */
  private dropGone(id: number, by?: string) {
    const d = this.drops.get(id)
    if (!d) return
    if (by && !this.isCatchingUp) {
      const now = performance.now()
      const last = Math.max(-Infinity, ...[...this.drops.values()].map(({ taken }) => (taken?.by === by ? taken.at : -Infinity)))
      d.taken = { by, at: nextPickup(last, now) }
      if (by === this.me?.id) this.sound(d.kind === 'coins' ? 'coins' : 'pick', d.x, d.y, d.z)
      return
    }
    this.takeOff(d.model)
    d.label.remove()
    this.drops.delete(id)
  }
  /** By them, but their pack is full: it leaps, and falls back; of all that lie there, one says why. */
  private refuse(d: DropHere, isBy: boolean) {
    const { kind } = d
    const isRefused = isBy && kind !== 'coins' && placeFor(this.own.pack, kind) < 0 && !this.own.pack.some((s) => s!.kind === kind && s!.n < stackOf(kind))
    if (isRefused && !d.isRefused) {
      if (![...this.drops.values()].some((o) => o.isRefused)) this.gain(this.word(FULL, t('weat.no.packFull')), d.x, d.y + 1.3, d.z)
      d.hop = { x: d.x, y: d.y + 0.05, z: d.z, s: 0 }
    }
    d.isRefused = isRefused
  }
  /** Picked up: to who has it, faster and faster, once it is its turn. */
  private takenOn(d: DropHere, taken: NonNullable<DropHere['taken']>) {
    const isMine = taken.by === this.me?.id
    const model = isMine ? this.me!.model : this.players.get(taken.by)?.model
    const k = (performance.now() - taken.at) / TAKEN_MS
    if (!model) return this.dropGone(d.id)
    if (k < 0) return
    if (!taken.from) {
      taken.from = d.model.position.clone()
      model.userData.motion.pickUp()
      if (isMine) this.gainOf(d, d.x, d.y + (d.kind === 'coins' ? 2.9 : 1.3), d.z)
    }
    if (k >= 1) return this.dropGone(d.id)
    const { x, y, z } = model.position
    d.model.position.set(x, y + CHEST_H, z).lerp(taken.from, 1 - k * k)
  }
  private setWeather(weather: Weather, isNow: boolean) {
    this.weather = weather
    if (!this.tried) this.showWeather(weather, isNow)
  }
  private showWeather(weather: Weather, isNow: boolean) {
    if (!this.opening) this.stage.sky.set(weather, isNow)
    this.hears.shown({ weather })
  }
  private bolt(x: number, y: number, z: number) {
    this.stage.sky.strike(x, y, z)
    const far = this.me ? Math.hypot(this.me.x - x, this.me.z - z) : 0
    this.sound('thunder', x, y, z, 1, undefined, undefined, far / THUNDER_V)
  }

  // ── The dev panel's (components/WeatDev.tsx) ──

  /** A weather to look at, on this page alone; null: the one there is. */
  tryWeather(kind: WeatherKind | null) {
    this.tried = kind
    if (kind) this.showWeather(sampleOf(kind), true)
    else if (this.weather) this.showWeather(this.weather, true)
    const me = this.me
    if (me && kind === 'storm') this.bolt(me.x + 5, this.grid.floorUnder(me.x + 5, me.z - 2, HEIGHT), me.z - 2)
  }
  ask(what: DevAsk) {
    if (what.do === 'be') what = this.being = { ...this.being, ...what }
    if (what.do === 'go') this.look = null
    this.link.send({ t: 'dev', ...what })
  }
  /** Under these and no others, those new for so long (s). */
  setEffects(kinds: readonly EffectKind[], s: number) {
    for (const effect of EFFECT_KINDS) if (!effectOf(effect).isThere && kinds.includes(effect) !== effect in this.own.effects) this.ask({ do: 'effect', effect, s: kinds.includes(effect) ? s : null })
  }
  setTireless(isTireless: boolean) {
    this.ask({ do: 'be', ...this.being, isTireless })
    if (isTireless) this.hears.stamina((this.stamina = rested()))
  }
  /** The land as it began, once it has come. */
  get whole() {
    return this.land
  }
  /** What the panel shows, as it is now; null before the world is there. */
  state() {
    const me = this.me
    if (!me) return null
    return {
      at: { x: me.x, y: me.y, z: me.z, ...toLatLon(me.x, me.z) },
      others: [...this.players].filter(([, p]) => !p.isFolk).map(([id, { x, z }]) => ({ id, x, z })),
      clock: minutesAt(this.now),
      isClockKept: this.clock !== null,
      weather: this.tried ?? this.weather?.kind ?? null,
      isWeatherTried: !!this.tried,
      look: this.look,
      effects: Object.keys(this.own.effects),
      level: levelOf(this.own.xp).level,
      ...this.being,
      ...this.stage.load,
    }
  }

  /** What the panel tells of a place on its map: as far as it is known here. */
  placeAt(x: number, z: number) {
    const [cx, cz] = [Math.floor(x), Math.floor(z)]
    const c = chunkOf(cx, cz)
    const isChanged = this.changed.has(c)
    const isLoaded = this.grid.has(c)
    const known = this.cellsKnown(c)
    const isKnown = !!known && (isLoaded || !isChanged || !!this.changed.get(c))
    // (What is not known is asked for.)
    if (known && !isKnown) this.wanted.add(c)
    const cells = known ?? new Uint16Array(CHUNK_CELLS)
    const column = inChunk(cx, 0, cz)
    let top = HEIGHT - 1
    while (top > 0 && !cells[column + top]) top--
    let y = top
    while (y > 0 && !heightOf(cells[column + y])) y--
    return { x: cx, z: cz, ...toLatLon(cx + 0.5, cz + 0.5), y: isGrowth(kindOf(cells[column + y])) ? y : y + heightOf(cells[column + y]), top: cells[column + top] ? cellName(cells[column + top]) : null, chunk: c, isDrawn: this.stage.isDrawn(c), isLoaded, isChanged, isKnown }
  }

  /** One is heard from there. `who`: whose it is, where two of a kind at once are two; `of`: what makes it, if it goes along with that; `inS`: only so soon. */
  private sound(name: Sound, x: number, y: number, z: number, k?: number, who?: string, of?: Place, inS?: number, cut?: number) {
    if (this.me && this.isIn && !this.lift && !this.opening && !this.isCatchingUp) this.hears.sound(name, { x, y, z }, { k, who, of, inS, cut, zone: this.room && roomZoneAt(this.room.plan, this.room.slot, { x, z }) })
  }

  /** The same, where the player is. */
  private soundHere(name: Sound) {
    if (this.me) this.sound(name, this.me.x, this.me.y, this.me.z)
  }
  /** What they would do cannot be done: said, and heard. */
  private refused(why: string) {
    this.hears.said(why)
    this.soundHere('refused')
  }
  /** What one of them had in hand; undefined: not looked at yet. */
  private wasInHand: HeldKind | null | undefined
  /** What the player has in hand is another since the last frame. (It changes here at once, by many ways: all are seen here.) */
  private hearHand() {
    const now = this.own.isLoaded ? 'crate' : this.inHand
    const drawn = this.wasInHand !== undefined && holdSound(this.wasInHand, now)
    this.wasInHand = now
    if (drawn && !this.fallen) this.soundHere(drawn)
  }
  /** A thing at home opened to look in, or shut again. */
  heardStore(thing: Fixture, isOpen: boolean) {
    const store = this.room?.plan.isPrivate && storeSound(thing.does, isOpen)
    if (store) this.soundHere(store)
  }
  /** Who last came down on someone from a jump, and when. */
  private leaps = new Map<string, number>()
  /** Papers sent along the range, or new ones put up: heard at their lanes. */
  private carried(papers: readonly PaperInfo[]) {
    for (const [lane, far, holes] of papers) {
      const was = this.paperOf(lane)
      if (far === was.far && holes.length >= was.holes.length) continue
      // (Its motor is at the near end of its rail.)
      const { x, y, z } = paperAt(this.room!.slot, lane, { far: 0 })
      this.sound('target-carrier', x, y, z, undefined, `${lane}`)
    }
  }

  private word(className: string, text = '') {
    const e = document.createElement('div')
    e.className = `absolute top-0 left-0 whitespace-nowrap will-change-transform ${className}`
    e.textContent = text
    this.words.append(e)
    return e
  }
  /** Some of a thing, named: its quality's word alone in the quality's colour. */
  private gearWord(className: string, some: Pick<Stack, 'kind' | 'q' | 'n'>) {
    const [before, quality, after] = namePartsOf(some)
    const e = this.word(className, before)
    if (quality) {
      const word = document.createElement('span')
      if (some.q) word.style.color = `var(--quality-${some.q})`
      word.textContent = quality
      e.append(word)
    }
    e.append(`${after}${timesText(some.n)}`)
    return e
  }
  get myId() {
    return this.me?.id ?? ''
  }
  private countPlayers = () => 1 + [...this.players.values()].filter((p) => !p.isFolk).length
  private people = (): Listed[] => [...(this.me ? [{ id: this.me.id, name: this.me.name, ...this.myProfile }] : []), ...[...this.players].filter(([, p]) => !p.isFolk).map(([id, { name, profile }]) => ({ id, name, ...profile }))]
  /** A mate's name is in the team's colour. */
  private nameMate(id: string) {
    const p = this.players.get(id)!
    p.isMate = this.team.members.some((m) => m.id === id)
    p.label.classList.toggle(MATE, p.isMate)
  }
  /** What a player says, over their head for a while: over their name, in it; in place of what they said before. */
  private speak(id: string, text: string) {
    const p = this.players.get(id)
    const isMe = id === this.me?.id
    if (!p && !isMe) return
    const word = this.word(SPEECH)
    const line = document.createElement('span')
    line.className = SPEECH_TEXT
    line.textContent = text
    word.append(line)
    const speech: Speech = { word, row: { w: word.offsetWidth, h: word.offsetHeight + SPEECH_POINT_PX, up: null }, leftS: Math.min(SPEECH_MOST_S, SPEECH_S + [...text].length * SPEECH_EACH_S) }
    if (isMe) this.speech?.word.remove(), (this.speech = speech)
    else if (p) p.speech?.word.remove(), (p.speech = speech)
  }
  /** Goes on by `dt` s, over that place, so far over it on the page (px); null: they are not to be seen. Gives what is left of it; `said`: those to be placed, clear of one another. */
  private speakOn(speech: Speech | null, at: { x: number; y: number; z: number } | null, up: number, dt: number, said: { speech: Speech; x: number; y: number }[]) {
    if (!speech) return null
    speech.leftS -= dt
    if (speech.leftS <= 0) return speech.word.remove(), null
    if (at) {
      const { x, y } = this.stage.toPage(at.x, at.y, at.z)
      said.push({ speech, x, y: y - up })
    } else speech.word.style.visibility = 'hidden'
    speech.word.style.opacity = String(Math.min(1, speech.leftS / FADE_S))
    return speech
  }
  say(channel: Channel, text: string) {
    this.link.send({ t: 'chat', channel, text })
  }
  invite(id: string) {
    this.link.send({ t: 'invite', id })
  }
  /** Asks one to be friends: why it cannot be, or null, once it is done. */
  befriend(whom: Whom) {
    const ask = ++this.asked
    return new Promise<FriendNo | null>((done) => {
      const over = (no: FriendNo | null) => (clearTimeout(timer), this.asks.delete(ask), done(no))
      const timer = setTimeout(() => over('later'), ASK_WAIT_MS)
      this.asks.set(ask, over)
      this.link.send({ t: 'befriend', ask, whom })
    })
  }
  actOnFriend(id: string, act: FriendAct) {
    this.link.send({ t: 'friend', id, act })
  }
  answer(id: string, isYes: boolean) {
    this.link.send({ t: 'answer', id, isYes })
  }
  /** Stuck: to be put somewhere safe close by, if the server will. */
  unstick() {
    this.link.send({ t: 'unstick' })
  }
  endLife() {
    this.link.send({ t: 'endLife' })
  }
  quitTeam() {
    this.link.send({ t: 'quitTeam' })
  }
  private addPlayer(p: PlayerInfo) {
    this.players.set(p.id, { ...p, body: null, leftS: 0, proofS: 0, tx: p.x, ty: p.y, tz: p.z, tf: p.facing, stride: 0, step: 0, isMoving: false, redS: 0, speech: null, model: this.stage.person(p.id, p.worn, p, !p.isFolk), label: this.word(`${LABEL} empty:hidden`, p.isFolk ? '' : p.name), bar: null, isMate: false })
    this.stage.hold(this.players.get(p.id)!.model, p.holds)
    this.nameMate(p.id)
  }
  private addSheep(id: string, x: number, y: number, z: number, facing: number) {
    this.sheep.set(id, { x, y, z, tx: x, ty: y, tz: z, facing, tf: facing, leftS: 0, stride: 0, step: 0, isMoving: false, model: this.stage.sheep() })
  }
  private setTablet(t: TabletInfo) {
    const was = this.tablets.get(t.id)
    const here: TabletHere = { ...t, machine: was?.machine ?? null, label: was?.label ?? this.word(LABEL), bubble: was?.bubble ?? this.word(BUBBLE), bubbleS: was?.bubbleS ?? 0 }
    if (!was) here.bubble.hidden = true
    here.label.textContent = t.owner
    if (here.machine && JSON.stringify(here.machine.pieces) !== JSON.stringify(t.body?.pieces)) {
      // What it has lost flies off it.
      const left = new Set((t.body?.pieces ?? []).map((p) => p.join()))
      const m = here.machine
      let n = 0
      if (t.body) for (const p of m.pieces) if (!left.has(p.join()) && n++ < 12) this.effects.break(p[3], m.x + p[0] + 0.5, m.y + p[1] + 0.5, m.z + p[2] + 0.5, 6)
      this.stage.remove(m.model)
      here.machine = t.body && { ...m, pieces: t.body.pieces, model: this.stage.machine(t.body.pieces), tx: t.body.x, ty: t.body.y, tz: t.body.z }
    } else if (!here.machine && t.body) here.machine = { x: t.body.x, y: t.body.y, z: t.body.z, tx: t.body.x, ty: t.body.y, tz: t.body.z, dx: 0, dy: 0, dz: 0, far: 0, goingS: 0, pieces: t.body.pieces, model: this.stage.machine(t.body.pieces) }
    this.tablets.set(t.id, here)
  }
  private dropTablet(id: string) {
    const t = this.tablets.get(id)
    if (!t) return
    if (t.machine) this.stage.remove(t.machine.model)
    t.label.remove()
    t.bubble.remove()
    this.tablets.delete(id)
  }

  // ── What the player does ──

  /** The stick: (x, y) as on the screen, y up. */
  setWay(x: number, y: number) {
    this.way = { x, y }
    if (x || y) (this.errand = null), this.rouse()
  }
  /** The stick pushed right out: they run while they have the stamina. (On the keyboard, Shift.) */
  setRun(isPushed: boolean) {
    this.isPushed = isPushed
  }
  /** The attack button, held or let go. */
  setAttack(isDown: boolean) {
    if (isDown && !this.isDining && this.rouse()) return
    this.isAttacking = isDown
    if (isDown) this.wield(performance.now(), null, true)
  }
  /** Another place of the pack in hand. */
  takeInHand(slot: number) {
    if (slot === this.own.hand || slot >= HAND_SLOTS) return
    this.stopFilling()
    this.pull = null
    this.own = { ...this.own, hand: slot }
    this.link.send({ t: 'hand', slot })
    if (this.me?.model) this.stage.hold(this.me.model, this.myHand)
    this.hears.shown({ own: this.own })
  }
  /** On a seat, with something in hand to eat or put to use: they stay on it for that. */
  private get isDining() {
    return this.resting?.how === 'sit' && !!this.inHand && isRemedy(gearOf(this.inHand))
  }
  /** One of what is in a place of the pack, begun to be eaten or put to use. */
  consume(slot: number) {
    const kind = this.own.pack[slot]?.kind
    if (!kind || !this.me) return
    const use = this.uses.get(this.me.id)
    // (By holding it is asked for again even so: it may be broken off already, and not yet heard of.)
    if (use?.end && use.slot === slot && !this.isHeldToUse) return
    this.useAskedAt = performance.now()
    this.link.send({ t: 'use', slot })
  }
  /** And broken off. */
  stopConsuming() {
    this.link.send({ t: 'useStop' })
  }
  /** Begun by something that is held down. */
  private consumeHeld(slot: number, now: number) {
    this.useHeld = { slot, askAt: this.isHeldToUse ? Math.max(now, this.useAskedAt + USE_AGAIN_MS) : now }
    this.keepUsing(now)
  }
  /** Once a frame, and as the page is left: asked for when it is time; and, let go too soon, broken off. */
  private keepUsing(now: number) {
    const held = this.useHeld
    if (!held) return
    if (this.press || this.isAttacking || this.isUseButton) {
      if (now < held.askAt) return
      held.askAt = Infinity
      return this.consume(held.slot)
    }
    this.useHeld = null
    if (this.isHeldToUse && held.askAt === Infinity) this.stopConsuming()
  }
  /** The pack's own button for using what is in a place, held or let go. */
  setUse(slot: number | null) {
    if ((slot !== null) === this.isUseButton) return
    this.isUseButton = slot !== null
    if (slot !== null) this.consumeHeld(slot, performance.now())
    else this.keepUsing(performance.now())
  }
  private begun({ id, kind, slot, s, goneS = 0 }: Uses) {
    const isMe = id === this.me?.id
    const p = isMe ? this.me : this.players.get(id)
    const gear = gearOf(kind)
    if (!p?.model || !isRemedy(gear)) return
    this.over(id, false)
    const ring = this.word('')
    const time = { s, from: performance.now() - goneS * 1000 }
    this.uses.set(id, { kind, slot, ring, end: ringIn(ring, { picture: this.stage.gearPicture(kind), time }).end, overS: 0 })
    this.stage.hold(p.model, kind)
    p.model.userData.motion.use(s - goneS, isSwallowed(gear))
    this.sound(gear.is !== 'food' ? 'treat' : gear.isDrink ? 'drink' : 'eat', p.x, p.y, p.z)
    if (!isMe) return
    // (No gun is filled meanwhile.)
    this.stopFilling()
    this.hears.shown({ using: (this.usingNow = { slot, ...time }) })
  }
  /** The player's own, as it is shown in the pack. */
  private usingNow: Using | null = null
  private over(id: string, isDone: boolean) {
    const u = this.uses.get(id)
    if (!u?.end) return
    u.end(isDone)
    u.end = null
    const p = this.players.get(id)
    ;(p ?? (id === this.me?.id ? this.me : null))?.model?.userData.motion.stopUse()
    if (p) this.stage.hold(p.model, p.holds)
    if (id !== this.me?.id) return
    if (this.me.model) this.stage.hold(this.me.model, this.myHand)
    this.hears.shown({ using: this.usingNow && { ...this.usingNow, isDone } })
  }
  /** What someone is eating or putting to use: it is in their hand meanwhile. */
  private usedBy(id: string) {
    const u = this.uses.get(id)
    return u?.end ? u.kind : null
  }
  /** Someone's ring, kept over their head. */
  private using(id: string, x: number, y: number, z: number, dt: number) {
    const u = this.uses.get(id)
    if (!u) return
    if (!u.end && (u.overS += dt) > RING_OVER_S) return void this.uses.delete(id)
    this.setWord(u.ring, x, y, z)
    if (id === this.me?.id && u.end && this.ringPin) this.putByRing(this.ringPin, this.stage.toPage(x, y, z))
  }
  /** At the right of a ring whose foot is there on the page, or at its left where there is no room. */
  private putByRing(e: HTMLElement, { x, y }: { x: number; y: number }) {
    const off = RING_PX / 2 + BY_RING_PX
    const isRight = x + off + e.offsetWidth + PIN_IN_PX <= this.page.w
    e.style.visibility = 'visible'
    e.style.transform = `translate(${wholePixel(isRight ? x + off : x - off - e.offsetWidth)}px, ${wholePixel(y - RING_PX / 2 - e.offsetHeight / 2)}px)`
  }
  /** Moved here at once, as the server will. */
  moveGear(from: number, to: number) {
    this.link.send({ t: 'move', from, to })
    if (from !== to && [from, to].includes(this.own.hand)) this.stopFilling()
    const pack = structuredClone(this.own.pack)
    move(pack, from, to)
    this.own = { ...this.own, pack }
    if (this.me?.model) this.stage.hold(this.me.model, this.myHand)
    this.hears.shown({ own: this.own })
  }
  discard(slot: number) {
    this.link.send({ t: 'discard', slot })
  }
  /** What is in hand, all of it. (Not while a crate is in their hands, nor lying down.) */
  discardHand() {
    if (this.inHand && !this.own.isLoaded && (!this.resting || this.resting.how === 'sit')) this.discard(this.own.hand)
  }
  /** What is in a place of the pack put on; what is worn in a place taken off. */
  wear(slot: number) {
    this.link.send({ t: 'wear', slot })
  }
  undress(place: WearPlace, slot?: number) {
    this.link.send({ t: 'undress', place, slot })
  }
  improve(attribute: AttributeKind) {
    this.link.send({ t: 'improve', attribute })
  }
  resetPoints() {
    this.link.send({ t: 'resetPoints' })
  }
  /** A player's figure in that: their own, or another's. */
  figureIn = (worn: Worn, id = this.me?.id) => (id === undefined ? undefined : this.stage.personPicture(id, worn, this.asOf(id)))
  private asOf = (id: string): As | undefined => (id === this.me?.id ? this.own : this.players.get(id))
  /** (Undefined: one who has not chosen.) */
  genderOf = (id = this.me?.id) => (id === this.me?.id ? (this.own.gender ?? undefined) : this.players.get(id!)?.gender)
  /** The player as they would be, to choose by, in what they came in; `w` and `h`: its pixels. */
  figureAs = (as: As, w: number, h: number, isBack = false) => (this.me ? this.stage.personPicture(this.me.id, {}, as, w, h, isBack) : undefined)
  /** Chosen once, before they are in the world. */
  chooseLook(gender: Gender, look: Look) {
    this.link.send({ t: 'character', gender, look })
  }
  /** What the player's own figure is drawn in. */
  private dressed = ''
  private dressMe({ worn, gender, look }: Own) {
    const { me } = this
    const as = JSON.stringify([worn, gender, look])
    if (!me?.model || as === this.dressed) return
    this.dressed = as
    this.stage.dress(me.model, me.id, worn, { gender, look })
  }
  private get inHand(): GearKind | null {
    return this.own.pack[this.own.hand]?.kind ?? null
  }
  /** What is in the player's hand now, as it is seen. */
  private get myHand(): HeldKind | null {
    if (this.own.isLoaded) return 'crate'
    return (this.me && this.usedBy(this.me.id)) ?? (this.resting ? null : this.inHand)
  }
  jump() {
    if (this.rouse()) return
    if (this.own.heldBy) this.link.send({ t: 'free' })
    else if (!this.isFloored && !this.wheel && performance.now() >= this.staggersUntil) this.isJump = true
  }
  /** The button that stops the car they drive, held or let go. */
  setBrake(isDown: boolean) {
    this.isBraking = isDown
  }
  /** Into the world by a road near a place on the earth; whether that is on the map. */
  arrive(spot: LatLon) {
    const road = this.land && wayIn(this.land.roads, toWorld(spot))
    return this.comeInBy(road)
  }
  /** Whether the world has downtown (downtown.ts); and into it there, by any of its roads. */
  get hasDowntown() {
    return !!this.land && wayDowntown(this.land.roads) !== null
  }
  arriveDowntown() {
    return this.comeInBy(this.land && wayDowntown(this.land.roads))
  }
  private comeInBy(road: number | null) {
    this.hold(road === null ? 0 : PUT_MOST_MS)
    if (road !== null) this.link.send({ t: 'arrive', road })
    return road !== null
  }
  /** The loading screen stays for so long at most: where they come in is not known yet. */
  hold(ms: number) {
    this.heldUntil = performance.now() + ms
  }
  open(id: string) {
    this.link.send({ t: 'open', id })
  }
  run(id: string, code: string) {
    this.link.send({ t: 'run', id, code })
  }
  stop(id: string) {
    this.link.send({ t: 'stop', id })
  }
  raze(id: string) {
    this.link.send({ t: 'raze', id })
  }
  /** Nearer (over 1) or farther, times what it is. */
  zoomBy(k: number) {
    this.zoomTo(this.zoom * k)
    this.hears.zoomed()
  }
  /** (All of one's home is seen, though it be from farther off.) */
  private get leastZoom() {
    const least = this.stage.zoomSeeing(seenFrom('view/farthest'))
    return this.room?.plan.isPrivate ? Math.min(least, this.stage.zoomOf(this.room.plan, this.clear)) : least
  }
  /** Within what may be seen now, that having been set anew. */
  private zoomAgain() {
    if (this.room && this.zoom === this.roomZoom) this.fitRoom()
    else this.zoomTo(this.zoom)
  }
  private zoomTo(zoom: number) {
    // (Fallen, the camera is not theirs.)
    if (this.fallen) return
    this.zoom = Math.max(this.leastZoom, Math.min(this.stage.zoomSeeing(seenFrom('view/nearest')), zoom))
    this.stage.setZoom(this.zoom * this.wheelZoom)
  }
  /** The camera at once so near that the picture is so wide (m), and turned so; `look`: at that place, on whatever is there unless its `y` is told, or, null, at the player. */
  setView({ wide, turn, look }: { wide: number; turn: number; look: { x: number; z: number; y?: number } | null }) {
    const { w, h } = this.page
    this.zoom = this.stage.zoomFor(wide, w / Math.min(w, h))
    this.look = look
    this.stage.settle(this.zoom, turn)
  }
  /** They are at the wheel of a car. */
  get isDriving() {
    return !!this.wheel
  }
  /** What the camera is to have straight up, on foot and at the wheel, as it was kept. */
  setCameras(cameras: Cameras) {
    const was = this.cameras
    this.cameras = cameras
    if (this.me && cameras[this.mode] !== was[this.mode]) this.keepTo(cameras[this.mode])
  }
  private get mode() {
    return this.wheel ? 'driving' : 'walking'
  }
  private keepTo(camera: Camera) {
    this.byHand = 0
    if (camera === 'north') this.faceNorth()
    else if (camera === 'forward') this.faceForward()
  }
  /** What is straight up now. */
  get camera(): Camera {
    if (this.cameras[this.mode] === 'forward') return 'forward'
    const off = this.stage.turning.goal - NORTH_TURN
    return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < AT_NORTH ? 'north' : 'free'
  }
  /** What the compass turns it to: north, and from there the way they face. */
  get nextCamera() {
    return this.camera === 'north' ? 'forward' : 'north'
  }
  /** The compass is pressed: turned to that, and kept so. What it is now. */
  turnCompass() {
    const camera = this.nextCamera
    this.keepTo(camera)
    this.keepCamera(camera)
    return camera
  }
  private keepCamera(camera: Camera) {
    if (this.cameras[this.mode] === camera) return
    this.cameras = { ...this.cameras, [this.mode]: camera }
    this.hears.camera(this.mode, camera)
  }
  /** They have turned the camera so far by hand: from then on it is as they turn it. */
  private turnedByHand(rad: number) {
    this.byHand += Math.abs(rad)
    if (this.byHand > BY_HAND && !this.fallen) this.keepCamera('free')
  }
  /** Turns the camera at once until the way they face is straight up, unless they are on their way on foot: then it comes after them. */
  private faceForward() {
    if (this.me && !this.fallen && !this.lift && (this.wheel || this.room || !this.wasMoving)) this.stage.turning.face((this.wheel ?? this.me).facing - Math.PI - FIRST_WAY)
  }
  /** Turns the camera until the earth's north is straight up. */
  faceNorth() {
    this.stage.turning.face(NORTH_TURN)
  }
  /** Moves the camera to look elsewhere: the ground goes along with a drag so far (px). */
  private moveCamera(x: number, y: number) {
    if (!x && !y) return
    const by = this.stage.overGround(x, y)
    if (this.far) return
    this.aside = keptAside({ x: this.aside.x - by.x, z: this.aside.z - by.z }, this.lookedAt, this.room)
    this.isBack = false
    this.asideV = { x: 0, z: 0 }
  }
  private turnBy(rad: number) {
    this.stage.turning.by(rad)
    this.turnedByHand(rad)
  }
  private letCameraGo() {
    this.byHand = 0
    this.fingers = this.drag = null
    this.stage.turning.letGo()
  }
  /** The page is left: which keys are let go of meanwhile, it does not hear. */
  letGo = () => {
    this.keys.clear()
    this.letPointersGo()
  }
  /** Something comes over the world, or goes: a key held all the while moves them on after it, for the keyboard does not send it again. */
  setCovered(isCovered: boolean) {
    this.isCovered = isCovered
    if (isCovered) this.letPointersGo()
  }
  private letPointersGo() {
    this.letCameraGo()
    this.press = this.click = this.pull = null
    this.isAttacking = this.isUseButton = this.isFarAsked = false
    this.keepUsing(performance.now())
    this.pointers.clear()
    this.setMenu(null)
  }

  private onKey = (e: KeyboardEvent) => {
    const isDown = e.type === 'keydown'
    if (isDown && (e.ctrlKey || e.metaKey || e.altKey || !isPlayed(e) || this.isKeyTaken(e.code))) return
    const key = e.code
    // (From a bed, at any key; F is the menu's: useNear. G does no more than that then.)
    if (isDown && !e.repeat && key !== 'KeyF' && (this.isLying || GO_KEYS.includes(key)) && this.rouse() && ['Space', 'KeyG'].includes(key)) return e.preventDefault()
    if (GO_KEYS.includes(key) && key !== 'Space') {
      if (isDown) this.keys.add(key), (this.errand = null), (this.isPointing &&= e.repeat)
      else this.keys.delete(key)
      if (isDown) e.preventDefault()
    } else if (['ShiftLeft', 'ShiftRight', 'KeyQ', 'KeyE'].includes(key)) {
      if (isDown) this.keys.add(key)
      else this.keys.delete(key)
    } else if (key === 'KeyZ') {
      if (!e.repeat) this.setFar(isDown)
    } else if (key === 'Space') {
      if (isDown) e.preventDefault()
      if (isDown) this.keys.add(key)
      else this.keys.delete(key)
      if (isDown && !e.repeat) this.jump()
    }
  }

  /** The world was last pointed at with a mouse, not a finger. */
  private isMouse = false
  pointerDown(id: number, x: number, y: number, isTouch: boolean) {
    this.isMouse = !isTouch
    if (this.isLying) return void this.rouse()
    this.pointers.set(id, { x, y })
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]
      this.fingers = new Fingers(a, b)
      this.press = this.click = null
      return
    }
    // On a thing in the room, or a door, a finger presses that, unless one of them stands there; so does the mouse where none ever does. Beside an open menu a press only shuts it.
    // (With a gun in hand where it may be fired, whoever stands there, or a paper, comes before the things.)
    const isAim = !!this.me && (!!this.meant({ x, y }, 0) || (this.canStrike && !!this.aimAtPaper({ x, y })))
    const thing = (isTouch ? !isAim : !!this.room?.plan.isSafe && !(this.canStrike && isAim)) && this.pick(x, y, isTouch ? THING_SLACK_PX : 0)
    // (With food in hand, the mouse on the seat they are on, or the table at it, is for the food.)
    const isThing = !!thing && !(!isTouch && this.isDining && thing.id === this.resting?.thing.id)
    const isCar = isTouch && !this.wheel && this.isOnCar(x, y)
    if (this.menu || isThing || isCar) return void (this.click = { x, y, isTouch })
    // (A finger never fires a gun: it aims it, on someone, a paper or a car; the button fires it.)
    if (isTouch && this.hasGun && !isAim && !this.carAt({ x, y })) return
    this.press = { id, x, y, at: performance.now(), isHeld: !isTouch, isTouch, hand: this.hand, doneAt: 0 }
    this.tapped = null
    if (!isTouch) this.act(performance.now())
  }
  /** Another of the mouse's buttons than the left is pressed; `isRight`: the right one, that means the thing under it unless it is dragged, or, while something is eaten or put to use, that this be broken off. */
  dragFrom(x: number, y: number, isRight: boolean) {
    if (this.fallen) return
    this.drag = { x, y, isMove: !isRight }
    if (isRight) this.click = { x, y, isTouch: false, isStop: !!this.me && !!this.usedBy(this.me.id) }
  }
  /** `buttons`: the mouse's, held. */
  pointerMove(id: number, x: number, y: number, isTouch: boolean, buttons = 0) {
    this.isMouse = !isTouch
    if (this.click) {
      if (!isTouch) this.point(x, y)
      if (Math.hypot(x - this.click.x, y - this.click.y) <= (isTouch ? TAP_PX : CLICK_PX)) return
      this.click = null
      if (this.drag) Object.assign(this.drag, { x, y })
    }
    if (!isTouch) {
      const isMove = !!(buttons & MOVE_BUTTON)
      if (this.drag && isMove) this.moveCamera(x - this.drag.x, y - this.drag.y)
      else if (this.drag && buttons & TURN_BUTTON) this.turnBy((this.drag.x - x) * DRAG_RAD)
      if (buttons & (MOVE_BUTTON | TURN_BUTTON)) this.drag = { x, y, isMove }
      else if (this.drag) this.letCameraGo()
    }
    if (!isTouch) this.point(x, y)
    const p = this.pointers.get(id)
    if (p) Object.assign(p, { x, y })
    if (this.fingers && !this.fallen && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]
      const did = this.fingers.move(a, b)
      if (did.zoom !== 1) this.zoomBy(did.zoom)
      if (did.turn) this.turnBy(did.turn)
      return this.moveCamera(did.x, did.y)
    }
    if (this.press?.id === id) Object.assign(this.press, { x, y })
  }
  pointerUp(id: number, isCancelled = false) {
    this.pointers.delete(id)
    if (this.drag || (this.fingers && this.pointers.size < 2)) this.letCameraGo()
    if (this.click) {
      if (!isCancelled) this.click.isStop ? this.stopConsuming() : this.pressThing(this.click)
      this.click = null
    }
    if (this.press?.id !== id) return
    if (isCancelled) return void (this.press = null)
    // A finger puts or throws a thing where it is lifted, having seen it there; it digs as it rests.
    // (A tap is no use of what is used by holding.)
    const isTooShort = this.isHeldToUse && !!this.inHand && isRemedy(gearOf(this.inHand))
    if ((!this.press.isHeld && !isTooShort) || (this.press.isTouch && this.press.hand.what !== 'pickaxe')) {
      const now = performance.now()
      const frame = RULES.isBuildable ? this.framed(this.press, this.press.hand) : null
      this.act(now)
      if (frame && frame.look !== 'no' && RULES.isBuildable) this.tapped = { frame, until: now + TAPPED_MS }
    }
    this.press = null
  }
  pointerOut() {
    this.isPointerOut = true
    // (Pushed on over what lies on the screen's edge, a look far off goes on.)
    if (!this.far) this.hover = null
  }

  /** What is under a point of the page: a machine's piece, or a cell of the land. */
  private aim(x: number, y: number): Aim | null {
    const { o, d } = this.stage.ray(x, y)
    // A tree is as tall as it is drawn, though it is one cell to the world.
    let best: Aim | null = null
    const hit = this.grid.hit(o.x, o.y, o.z, d.x, d.y, d.z, SIGHT, this.treeUnder)
    if (hit) best = { ...hit, cell: this.grid.get(hit.x, hit.y, hit.z) }
    for (const t of this.tablets.values()) {
      const m = t.machine
      if (!m) continue
      for (const [px, py, pz, cell] of m.pieces) {
        const low = [m.x + px, m.y + py, m.z + pz]
        const [oo, dd] = [[o.x, o.y, o.z], [d.x, d.y, d.z]]
        let [near, far, side] = [-Infinity, Infinity, 1]
        for (let i = 0; i < 3; i++) {
          const [a, b] = [(low[i] - oo[i]) / dd[i], (low[i] + 1 - oo[i]) / dd[i]]
          if (Math.min(a, b) > near) (near = Math.min(a, b)), (side = i)
          far = Math.min(far, Math.max(a, b))
        }
        if (near > far || far < 0 || (best && near >= best.far)) continue
        const n = [0, 0, 0]
        n[side] = dd[side] > 0 ? -1 : 1
        best = { x: px, y: py, z: pz, nx: n[0], ny: n[1], nz: n[2], far: near, body: t.id, cell }
      }
    }
    return best
  }
  /** The foot of the tree that stands in this cell, if one does. */
  private treeUnder = (x: number, y: number, z: number) => {
    // (Only near the player: no other is reached.)
    if (!this.me || Math.abs(x - this.me.x) > 6 || Math.abs(z - this.me.z) > 6) return undefined
    for (let q = y - 1; q >= Math.max(0, y - 12); q--) {
      const cell = this.grid.get(x, q, z)
      if (!cell) continue
      const kind = kindOf(cell)
      return isTree(kind) && y - q < (treeOf(cell).h || 3) ? q : undefined
    }
    return undefined
  }
  /**
   * What a point of the page means to what is in hand: what is under it; or, that being out of reach (the roof over a
   * player indoors), the first thing behind it with an open side in reach.
   */
  private aimWith(x: number, y: number, hand: Item): Aim | null {
    const first = this.aim(x, y)
    if (!first || hand.what === 'bomb' || this.isStone(first) || this.isNear(first, hand)) return first
    const { o, d } = this.stage.ray(x, y)
    const aimOf = (h: Hit): Aim => ({ ...h, cell: this.grid.get(h.x, h.y, h.z), isBehind: true })
    const isMeant = (h: Hit) => heightOf(this.grid.get(h.x + h.nx, h.y + h.ny, h.z + h.nz)) < 1 && this.isNear(aimOf(h), hand)
    const behind = this.grid.hit(o.x, o.y, o.z, d.x, d.y, d.z, SIGHT, this.treeUnder, isMeant)
    return behind ? aimOf(behind) : first
  }
  /** Where an aim's cell is in the world: its corner. */
  private placeOf(a: Aim) {
    const m = a.body ? this.tablets.get(a.body)?.machine : null
    return m ? { x: m.x + a.x, y: m.y + a.y, z: m.z + a.z } : { x: a.x, y: a.y, z: a.z }
  }
  /** A code stone, to be opened. */
  private isStone = (a: Aim) => kindOf(a.cell) === 'tablet' && !a.body
  private isNear(a: Aim, hand: Item) {
    const me = this.me!
    if (hand.what === 'bomb') {
      const p = this.throwAt(a)
      return Math.hypot(me.x - p.x, me.y + CHEST_H - p.y, me.z - p.z) < THROW_REACH
    }
    if (this.isStone(a)) return Math.hypot(me.x - a.x - 0.5, me.y + 0.1 - a.y, me.z - a.z - 0.5) < OPEN_REACH
    const p = hand.what === 'block' && !a.body ? this.besideOf(a) : this.placeOf(a)
    return canReach(this.grid, me, p.x, p.y, p.z)
  }

  /** What is in hand used at the finger, if its time has come. */
  private act(now: number) {
    const p = this.press
    // (Held by a machine, a player may still bomb it.)
    if (!p || !this.me || (this.own.heldBy && p.hand.what !== 'bomb') || this.fallen) return
    if (p.isTouch && this.hasGun) return
    if (!RULES.isBuildable) return this.wield(now, p, !p.doneAt), void (p.doneAt = now)
    if (now - p.doneAt < (p.hand.what === 'pickaxe' ? DIG_EVERY_MS : PUT_EVERY_MS)) return
    const aim = this.aimWith(p.x, p.y, p.hand)
    if (!aim) return
    const isFirst = !p.doneAt
    p.doneAt = now
    // (A bomb is thrown that way, as far as it goes.)
    if (p.hand.what !== 'bomb' && !this.isNear(aim, p.hand)) {
      // Out of reach. To a code stone they walk first (once; a held finger does not lead them about).
      if (isFirst && this.isStone(aim)) this.errand = { aim, hand: p.hand, stuckS: 0 }
      return
    }
    this.errand = null
    this.use(aim, p.hand, isFirst)
  }
  // ── A weapon ──

  /** What is in hand put to use: a weapon swung at a point of the page (null: at whatever is nearest), over and over while it is held; food begun to be eaten, once a press. */
  private wield(now: number, point: { x: number; y: number } | null, isFirst: boolean) {
    // (Held on once something is eaten, a press does not get them up, nor strike with what is then in hand.)
    if ((this.resting || this.useHeld) && !isFirst) return
    if (!this.isDining && this.rouse()) return
    const { me } = this
    if (!me || this.fallen || this.isFloored || this.isAway || now < this.staggersUntil) return
    if (point) this.aimedAt = now
    const { pack, hand } = this.own
    // (At the wheel they have no hand free for a weapon.)
    if (this.wheel && (!pack[hand] || ['gun', 'weapon', 'ammo', 'material'].includes(gearOf(pack[hand].kind).is))) return
    const gear = pack[hand] && gearIn(pack[hand])
    const isUsing = !!this.usedBy(me.id)
    if (gear?.is === 'gun') return isUsing ? undefined : this.shoot(now, point ?? this.press, gear, isFirst)
    if (gear && gear.is !== 'weapon' && gear.is !== 'ammo' && gear.is !== 'material') {
      // (Pressed again while something is eaten, it neither breaks that off nor begins another.)
      return isFirst && (this.isHeldToUse || !isUsing) ? this.consumeHeld(hand, now) : undefined
    }
    // (Nor is a weapon used while something is eaten: their hands are full.)
    if (isUsing) return
    const w = weaponAt(pack, hand)
    if (now - this.swungAt < (w.everyS * 1000) / swinging(this.own, this.stamina.isTired).value) return
    this.swungAt = now
    const facing = this.wayTo(point, w.reach) ?? me.facing
    me.facing = besides(me.facing, facing)
    this.swungTo = facing
    // (Until the next one, if it is to come: no turning to and fro between them.)
    this.facedUntil = now + Math.min(FACE_MAX_MS, Math.max(FACE_MS, w.everyS * 1000 + 80))
    this.sendMe()
    this.link.send({ t: 'swing', facing: +facing.toFixed(3) })
    const isLeap = this.air === 'falls'
    if (!this.being.isTireless) strain(this.stamina, swingCost(w) * (isLeap ? SWING.leapCost : 1) * effort(this.own).value), this.hears.stamina(this.stamina)
    this.swept(me, me.model, this.inHand, facing, isLeap)
  }
  private get hasGun() {
    return !!gunAt(this.own.pack, this.own.hand)
  }
  /** One that is not automatic fires once for each pull (`isFirst`: this is one), however long it is held. */
  private shoot(now: number, point: { x: number; y: number } | null, g: Gun, isFirst: boolean) {
    const me = this.me!
    if (isFirst) this.pull = { at: now, point }
    if (now < this.loadedAt || now - this.swungAt < g.everyS * 1000) return
    const { pack, hand } = this.own
    // (Pressed on nothing, it is heard to be empty.)
    if (!pack[hand]!.loaded && !this.being.hasEndlessRounds) return this.pull && this.sound('gun-empty', me.x, me.y, me.z), (this.pull = null), this.reload()
    const isHeld = !this.pull
    if (isHeld && !g.isAutomatic) return
    this.pull = null
    // (A picture late is made up for by the next: a fast gun keeps its rate whatever the screen's.)
    const due = this.swungAt + g.everyS * 1000
    this.swungAt = now - due < SHOT_DUE_MS ? due : now
    const { facing, rise, aim } = this.aimWithGun(point, g)
    me.facing = facing
    this.swungTo = null
    this.facedUntil = now + FACE_MS * 2
    this.sendMe()
    // (It goes the way the barrel points just then, shaken by all that they do; to where that is seen to end, from where the ground has them.)
    const motion = me.model?.userData.motion
    const { side, up } = motion?.shake ?? { side: 0, up: 0 }
    const held = this.aimed?.held ?? rise
    const goesUp = Math.tan(Math.atan(held) + up)
    this.link.send({
      t: 'shoot',
      facing: +(facing + side).toFixed(4),
      ...(aim ? { aim: { ...aim, aside: +side.toFixed(4), lift: +(goesUp - rise).toFixed(4) } } : { rise: +(goesUp - (this.aimed?.far ? this.rise / this.aimed.far : 0)).toFixed(4) }),
      ...(isHeld && { isHeld }),
    })
    motion?.shoot(SHOT_S, climbOf(g), { way: facing, rise: held })
  }
  /** What a gun is fired at with no point, nor anyone near; null: the way they face. */
  mainAim: { x: number; z: number } | null = null
  private get ahead() {
    const { me, mainAim: at } = this
    return at ? Math.atan2(at.x - me!.x, at.z - me!.z) : me!.facing
  }
  /** Where a shot goes that is fired at a point of the page (null: at the nearest). */
  private aimWithGun(point: { x: number; y: number } | null, g: Gun): { facing: number; rise: number; aim: CarAim | null } {
    const me = this.me!
    // (As they are drawn: where the way of the shot is seen to go by the pointer.)
    const from = { x: me.x, y: me.y - this.rise, z: me.z }
    const paper = this.aimAtPaper(point)
    if (paper) return { aim: null, ...wayToPaper({ ...from, y: from.y + MUZZLE_H }, paper) }
    const reach = this.reachOf(g, point)
    const aim = this.carAt(point) ?? (point || this.far ? null : this.taxiNear(reach))
    if (aim) return { aim, ...wayToCar(from, this.cars.get(aim.car)!, aim) }
    const px = point || !this.far ? MEANT_PX : FAR_MEANT_PX
    const foe = this.meant(this.aimPoint(point), reach, px)
    if (foe) return { aim, facing: Math.atan2(foe.x - me.x, foe.z - me.z), rise: riseTo(from, { ...foe, y: foe.y + tallOf(foe) * 0.65 }) }
    const to = this.placeMeant(point, reach, px, MUZZLE_H - this.rise)
    if (!to) return { aim, facing: this.ahead, rise: 0 }
    const [x, z] = [to.x - me.x, to.z - me.z]
    // (Far off the ground lies higher, or lower.)
    return { aim, facing: Math.atan2(x, z), rise: this.far ? (to.y - me.y) / Math.max(1, Math.hypot(x, z)) : 0 }
  }
  /** How far off someone is aimed at: as far as the gun reaches; with no pointer, no farther than is seen. */
  private reachOf = (g: Gun, point: object | null) => (point || this.far ? g.range : Math.min(AIM_FAR_M, g.range * AIM_FAR))
  /** What the gun in hand is aimed at now: a point of the page, or, as the attack button would have it, the nearest (null); undefined: at nothing, for a press would not fire it. */
  private gunPoint(g: Gun): { x: number; y: number } | null | undefined {
    if (this.fallen || this.isFloored || this.isAway || this.wheel || this.lift || this.resting || this.bath || this.passing || this.under || this.own.heldBy || this.isCovered || this.drag || !this.canStrike || this.usedBy(this.me!.id)) return undefined
    if (this.press) return this.press
    if (this.isAttacking) return null
    if (this.far && !this.isMouse) return null
    if (this.hover) return this.pointer === 'sight' ? this.hover : undefined
    // (With no mouse: whom the button would strike, if there is anyone.)
    return !this.isMouse && (this.isAtRange || this.meant(null, this.reachOf(g, null)) || this.taxiNear(this.reachOf(g, null))) ? null : undefined
  }
  /** How far a shot strays now to either side (rad), as it is shown. */
  private strays = 0
  /**
   * What the gun in hand is held up at: which way, and up by how much for each metre (`rise`), or as far up as whom it
   * would strike there stands (`level`); how far up it is held by now; and how far off its shot is seen to end (0: that is not shown). Null: at nothing.
   */
  private aimed: { facing: number; rise: number; level: number | null; held: number; far: number } | null = null
  /** They go backward, with what they aim at before them. */
  private isBackward = false
  /** The gun in hand held up at what is aimed at; one who stands turns there. */
  private aimGun(now: number, dt: number) {
    const me = this.me!
    const g = gunAt(this.own.pack, this.own.hand)
    const point = g ? this.gunPoint(g) : undefined
    if (!g || point === undefined) return (this.aimed = null), me.model?.userData.motion.aim(null)
    const { facing, rise } = this.aimWithGun(point, g)
    if (point && !this.wasMoving && now >= this.facedUntil) me.facing = turnTo(me.facing, facing, 1 - Math.exp(-dt * AIM_TURN_K))
    const was = this.aimed
    const held = was ? toward(was.held, was.level ?? rise, 1 - Math.exp(-dt * AIM_RISE_K)) : rise
    this.aimed = { facing, rise, level: was?.level ?? null, held, far: was?.far ?? 0 }
    me.model?.userData.motion.aim({ way: facing, rise: held })
  }
  /** Where they face as they go that way: there; or, with a gun held up, so that the trunk can turn to what it is aimed at, going to one side or backward if need be. */
  private facingGoing(way: number) {
    if (!this.aimed) return (this.isBackward = false), way
    const turnOf = (from: number) => Math.atan2(Math.sin(this.aimed!.facing - from), Math.cos(this.aimed!.facing - from))
    this.isBackward = Math.abs(turnOf(way)) > BACKWARD[this.isBackward ? 1 : 0]
    const front = this.isBackward ? way + Math.PI : way
    const off = turnOf(front)
    return front + Math.sign(off) * Math.max(0, Math.abs(off) - AIM_TURN * 0.95)
  }
  /** With a sight on the gun in hand, where a shot of it would go is shown: out of its muzzle, on along its barrel, however that is held just then. */
  private showAim(now: number, dt: number) {
    const me = this.me!
    const { aimed, sight, isAtRange } = this
    const stack = this.own.pack[this.own.hand]
    const g = gunAt(this.own.pack, this.own.hand)
    const barrel = me.model && this.stage.barrelOf(me.model)
    if (!g || !aimed || !barrel || !hasSight(stack!.affixes)) {
      if (aimed) (aimed.level = null), (aimed.far = 0)
      return (this.strays = 0), this.stage.aimLine.show(null)
    }
    const reach = isAtRange ? Math.max(RANGE_M, g.range) : g.range
    const { way: facing, rise } = barrel
    const [fx, fz] = [Math.sin(facing), Math.cos(facing)]
    // (As one who fires that way stands: back along the barrel to beside them. Held up, that is over their middle, where the shot begins.)
    const out = (barrel.x - me.x) * fx + (barrel.z - me.z) * fz
    const from = { x: barrel.x - fx * out, y: barrel.y - rise * out - MUZZLE_H, z: barrel.z - fz * out }
    const along = (way: number, far: number): Point => ({ x: from.x + Math.sin(way) * far, y: from.y + MUZZLE_H + rise * far, z: from.z + Math.cos(way) * far })
    const farOf = (at: { x: number; z: number }) => Math.hypot(at.x - from.x, at.z - from.z)
    const strays = mostAside(g, strayNow(this.own, this.speed), !!this.air)
    this.strays = this.strays ? toward(this.strays, strays, 1 - Math.exp(-dt * STRAY_K)) : strays

    const cars = [...this.cars.values()]
    const carIn = (from: Point, x: number, z: number, up: number, range: number) => carInWay(cars, from, x, z, up, range)?.at ?? null
    const targets = this.targets()
    // (To either side it goes past whoever is there: they are marked, not what ends it.)
    const ways = Array.from({ length: STRAY_WAYS }, (_, i) => facing + this.strays * ((2 * i) / (STRAY_WAYS - 1) - 1)).map((way) => ({ way, ...wayOfShot(sight, from, way, rise, { range: reach, through: Infinity }, targets, carIn) }))
    const shot = g.pellets === 1 ? wayOfShot(sight, from, facing, rise, { ...g, range: reach }, targets, carIn) : null
    const struck = new Set(shot ? shot.struck.map((s) => s.target) : ways.flatMap((w) => w.struck.slice(0, g.through).map((s) => s.target)))
    const marks = [...struck].map(({ at, h }) => ({ at: { x: at.x, y: at.y + h * 0.65, z: at.z }, isFoe: true }))
    // (A sheet it goes through is where it is seen to end.)
    // (Straight on to there, whatever it strikes on the way.)
    const paper = shot && isAtRange ? this.paperInWay(along(facing, 0), along(facing, farOf(shot.end))) : null
    const end = shot && (paper ?? along(facing, farOf(shot.end)))
    if (end && shot.struck.length < g.through) marks.push({ at: end, isFoe: !!paper || shot.car?.part === 'eye' })
    // (Down, or up, to whoever stands lower or higher.)
    const first = shot?.struck[0]?.target ?? ways[STRAY_WAYS >> 1].struck[0]?.target
    aimed.level = first ? riseTo({ ...me, y: me.y - this.rise }, { ...first.at, y: first.at.y + first.h * 0.65 }) : null
    aimed.far = Math.max(1, farOf(end ?? ways[STRAY_WAYS >> 1].end))
    // (And no farther than whoever stops it.)
    const most = end && (paper || shot.struck.length === g.through) ? farOf(end) : Infinity
    const lineOf = (way: number, at: { x: number; z: number }): [Point, Point] => {
      const far = Math.min(most, farOf(at))
      return [along(way, Math.min(out, far)), along(way, far)]
    }
    const fan = ways.map(({ way, end }) => lineOf(way, end))
    this.stage.aimLine.show({ line: end && lineOf(facing, end), fan, marks, isReady: now >= this.loadedAt && !!stack?.loaded })
  }
  /** Where a shot from one point to another goes through the first paper in its way. */
  private paperInWay(from: Point, to: Point): Point | null {
    let best: Point | null = null
    for (let lane = 0; lane < LANES; lane++) {
      const at = paperAt(this.room!.slot, lane, this.paperOf(lane))
      const hole = holeOf(at, from, to)
      if (hole && at.z > (best?.z ?? -Infinity)) best = { x: at.x + hole[0], y: at.y + hole[1], z: at.z }
    }
    return best
  }
  /** In a safe room only those who work there armed are ever struck, never another player; and no one within the combat centre's fences, nor from there (allianceGuards.ts). */
  private isFair = (p: Person) => (this.room ? !this.room.plan.isSafe || !!p.isFolk : ![p, this.me].some((q) => q && isInBase(q.x, q.z)))
  /** Whom a shot of theirs may strike, as the server has it (game.ts): not one's own team, nor who is just up again or on their way through a door. */
  private targets(): Target[] {
    const robots = [...this.robots.values()].map((z) => ({ at: z, h: robotOf(z.kind).h }))
    const mates = new Set(this.team.members.map((m) => m.id))
    const people = [...this.players.values()].filter((p) => this.isFair(p) && !p.isDown && !p.proofS && !p.passing && !mates.has(p.id) && !this.isInCar(p.id)).map((p) => ({ at: p, h: PLAYER_H }))
    return [...robots, ...people]
  }
  /** The car whose driver they have their gun on, and when that was last shown (ms). */
  private aimsAt: { car: number | null; at: number } = { car: null, at: 0 }
  /** A gun in hand is held on whoever drives the car the pointer is on, or, with no pointer, the nearest before them: held out at them, and told. */
  private holdUp(now: number, isMoving: boolean) {
    const me = this.me!
    let on: CarHere | null = null
    if (!this.fallen && !this.isFloored && !this.isAway && !this.room && !this.wheel && now >= this.loadedAt && gunAt(this.own.pack, this.own.hand)) {
      const can = (c: CarHere) => c.harm.driver === 'in' && Math.hypot(c.x - me.x, c.z - me.z) < HOLD_UP_R
      const at = this.press ?? this.hover
      const pointed = this.carAt(at)
      if (at) on = (pointed && this.cars.get(pointed.car)) ?? null
      else
        for (const c of this.cars.values()) {
          const [dx, dz] = [c.x - me.x, c.z - me.z]
          const far = Math.hypot(dx, dz)
          if (dx * Math.sin(me.facing) + dz * Math.cos(me.facing) > far * HOLD_UP_COS && far < (on ? Math.hypot(on.x - me.x, on.z - me.z) : Infinity)) on = c
        }
      if (on && !can(on)) on = null
    }
    const car = on?.id ?? null
    if (car !== this.aimsAt.car) this.link.send({ t: 'aim', car })
    else if (!on || now - this.aimsAt.at < HOLD_UP_EVERY_MS) return void (on && !isMoving && now >= this.facedUntil && this.turnTo(on))
    this.aimsAt = { car, at: now }
    if (on) me.model?.userData.motion.shoot((HOLD_UP_EVERY_MS / 1000) * 1.6, 0)
  }
  private turnTo({ x, z }: { x: number; z: number }) {
    const me = this.me!
    me.facing = turnTo(me.facing, Math.atan2(x - me.x, z - me.z), 0.25)
  }
  /** When the gun in hand is filled again (ms), by this page's clock. */
  private loadedAt = 0
  private reloadAskedAt = -Infinity
  /** What is in hand put away, or, with empty hands, what is in that place of the pack taken in hand. */
  turnHand(slot: number) {
    if (slot !== this.own.hand) this.takeInHand(slot)
    else if (this.own.pack[slot]) this.takeInHand(NO_SLOT)
  }
  /** The thing in hand pressed on the screen: a gun there is something to fill with is filled, all else put away. */
  pressHand() {
    const { pack, hand } = this.own
    const g = gunAt(pack, hand)
    if (g && performance.now() >= this.loadedAt && pack[hand]!.loaded! < g.holds && (this.being.hasEndlessRounds || countOf(pack, g.ammo))) this.reload()
    else this.turnHand(hand)
  }
  /** The gun in hand filled from the pack. */
  reload() {
    const now = performance.now()
    const g = gunAt(this.own.pack, this.own.hand)
    if (!g || this.wheel || now < this.loadedAt || this.own.pack[this.own.hand]!.loaded! >= g.holds) return
    if (!this.being.hasEndlessRounds && !countOf(this.own.pack, g.ammo)) return this.showNone(g, now)
    if (now - this.reloadAskedAt < RELOAD_ASK_MS) return
    this.reloadAskedAt = now
    this.link.send({ t: 'reload' })
  }
  /** When the last shot of whoever it was is seen and heard (ms). */
  private shotsAt = new Map<string, number>()
  /** Shots of a fast gun come from the world several at once: each is seen and heard so long after the one before it as it was fired. */
  private shotDue(n: Extract<News, { t: 'shoots' }>) {
    const now = performance.now()
    const apart = Math.max(SHOTS_APART_MS, (gearOf(n.kind) as Gun).everyS * 1000 * SHOTS_APART_K)
    const late = Math.min(SHOT_LATE_MS, Math.max(0, (this.shotsAt.get(n.id) ?? -Infinity) + apart - now))
    this.shotsAt.set(n.id, now + late)
    if (late) setTimeout(() => this.me && this.shot(n), late)
    else this.shot(n)
  }
  /** A shot, seen and heard: from the gun of whoever fired it to where each pellet ends. */
  private shot(n: Extract<News, { t: 'shoots' }>) {
    const isMe = n.id === this.me?.id
    const p = isMe ? this.me! : this.players.get(n.id)
    if (!p) return
    const g = gearOf(n.kind) as Gun
    const kicks = { recoil: n.recoil ?? g.recoil }
    // (As they are drawn. Held against a wall, its muzzle is no farther out than that.)
    const at = { x: p.x, y: isMe ? p.y - this.rise : ((p as Person).drawnY ?? p.y), z: p.z }
    const [x, y, z] = n.ends[0]
    const rise = n.ends.length === 1 ? riseTo(at, { x, y, z }) : 0
    const most = Math.min(...n.ends.map(([x, , z]) => Math.hypot(x - p.x, z - p.z)))
    if (!isMe) {
      const { motion } = (p as Person).model.userData
      Object.assign(p, { facing: n.facing, tf: n.facing, proofS: 0 })
      motion.shoot(SHOT_S, climbOf(kicks), { way: n.facing - motion.shake.side, rise: Math.tan(Math.atan(rise) - motion.shake.up) })
    }
    const out = this.stage.muzzleOut(n.kind)
    // (The player's own has gone on since it was fired.)
    const from: Point = (isMe && most > out && this.me!.model && this.stage.barrelOf(this.me!.model)) || muzzleAt(at, n.facing, rise, out, most)
    this.effects.shot([from.x, from.y, from.z], n.ends, GUNS[n.kind].muzzleV)
    this.sound(`gun-${n.kind}`, p.x, p.y, p.z, 1, n.id)
    const sounds = GUN_SOUNDS[n.kind]
    const due = firedOf(sounds, g.everyS, actLong).map((d) => ({ ...d, at: this.time + d.at }))
    const was = this.acts.get(n.id)
    // (Of a gun that works by itself, faster than the page draws, each time is heard.)
    this.acts.set(n.id, { kind: n.kind, isFired: true, due: was?.isFired && sounds.cycle ? [...was.due, ...due] : due })
    this.bullets(n, muzzleAt(p, n.facing, rise, out, most), isMe)
    if (n.isClipOut) this.sound('clip-ping', p.x, p.y, p.z, 1, n.id, p, CLIP_OUT_S)
    if (isMe) this.stage.recoil(n.facing, shakeOf(kicks))
  }
  /** One of a gun of the wall's: it is seen and heard as anyone's. */
  private robotShot({ id, to }: Extract<News, { t: 'robotShot' }>) {
    const z = this.robots.get(id)
    if (!z) return
    const way = Math.atan2(to[0] - z.x, to[2] - z.z)
    const from = { x: z.x + Math.sin(way) * SENTRY_MUZZLE.out, y: z.y + SENTRY_MUZZLE.h, z: z.z + Math.cos(way) * SENTRY_MUZZLE.out }
    z.tf = way
    z.blowS = Math.max(z.blowS, 0.8)
    z.model.userData.motion.blow('shot', 0)
    this.effects.shot([from.x, from.y, from.z], [to], GUNS[SENTRY_FLIES].muzzleV)
    this.sound('sentry-shot', from.x, from.y, from.z, 1, `${id}`)
    this.bullets({ id: `${id}`, ends: [to] }, from, false)
  }
  /** How the ground is now: how much of it is white, and how hard it rains. */
  private underfoot = { white: 0, rain: 0 }
  /** Where a shot's bullets go: past the player, if another fired them; and into what they strike, whose own word it is not (someone, or a car, tells of it itself). */
  private bullets({ id, ends }: Pick<Extract<News, { t: 'shoots' }>, 'id' | 'ends'>, from: { x: number; y: number; z: number }, isMe: boolean) {
    const struck: { x: number; y: number; z: number }[] = []
    let hasPassed = isMe
    for (const [x, y, z] of ends) {
      const to = { x, y, z }
      const by = hasPassed ? null : passOf(from, to, { x: this.me!.x, y: this.me!.y + MUZZLE_H, z: this.me!.z })
      if (by) (hasPassed = true), this.sound('bullet-pass', by.x, by.y, by.z, 1, id)
      // (Of a shotgun's, those that strike side by side are one.)
      if (struck.some((o) => Math.hypot(o.x - x, o.y - y, o.z - z) < SIDE_BY_SIDE_R) || this.isOnBody(to)) continue
      const hit = struckOf(this.grid, from, to)
      if (!hit) continue
      struck.push(to)
      this.sound(`impact-${hit.of}`, x, y, z)
      if (hit.isGrazed) this.sound('bullet-ricochet', x, y, z)
    }
  }
  /** Whether that is on someone, or on a car. */
  private isOnBody({ x, z }: { x: number; z: number }) {
    const isBy = (r: number) => (o: { x: number; z: number }) => Math.hypot(o.x - x, o.z - z) < r
    return [this.me!, ...this.players.values(), ...this.robots.values(), ...this.dead].some(isBy(ON_BODY_R)) || [...this.cars.values()].some(isBy(ON_CAR_R))
  }
  /** So many cases out of someone's gun: flung out, and each falling to the ground at their right. (Once out they fall, whatever becomes of who fired.) `lateS`: they come out only so soon. */
  private cases(p: { x: number; y: number; z: number; facing: number }, kind: string, n: number, id: string, lateS: number) {
    const { cycle, hand, isShell } = gunSoundsOf(kind)!
    if (cycle || hand) this.sound('case-eject', p.x, p.y, p.z, 1, id, undefined, lateS)
    const between = ([least, most]: readonly [number, number]) => least + Math.random() * (most - least)
    for (let i = 0; i < Math.min(n, CASES_MOST); i++) {
      const [r, way] = [between(FALLS_R), p.facing + (Math.random() - 0.5)]
      const at = { x: p.x - Math.cos(way) * r, y: p.y, z: p.z + Math.sin(way) * r }
      this.sound(fellOn(groundAt(this.grid, at, this.underfoot.white, this.underfoot.rain), isShell), at.x, at.y, at.z, 1, undefined, undefined, lateS + between(FALLS_S) + i * 0.07)
    }
  }
  /** The guns that are being filled, or have just been fired (`isFired`): by whose, which, and which steps are still to be heard, and when (`time`). */
  private acts = new Map<string, { kind: string; isFired?: true; due: Due[] }>()
  /** What of them is due is heard, unless whoever it was has broken off: told a frame or two ahead, so that it is heard at its own time and not at a frame's. */
  private workGuns() {
    for (const [id, { kind, isFired, due }] of this.acts) {
      const isMe = id === this.me?.id
      const theirs = this.players.get(id)
      const p = isMe ? this.me! : theirs
      const isOver = isMe ? this.fallen || this.inHand !== kind || (!isFired && performance.now() > this.loadedAt) : theirs?.isDown || theirs?.holds !== kind
      if (!p || isOver) {
        this.acts.delete(id)
        continue
      }
      while (due.length && this.time + ACTS_AHEAD_S >= due[0].at) {
        const { act, cases, k, at } = due.shift()!
        const inS = Math.max(0, at - this.time)
        this.sound(`act-${act}`, p.x, p.y, p.z, k, id, p, inS)
        if (cases) this.cases(p, kind, cases, id, inS)
      }
      if (!due.length) this.acts.delete(id)
    }
  }
  private reloading(n: Extract<News, { t: 'reloads' }>) {
    const isMe = n.id === this.me?.id
    const p = isMe ? this.me! : this.players.get(n.id)
    // (Something else is in hand since they asked: the server will hear of it.)
    if (!p || (isMe && n.slot !== this.own.hand)) return
    const kind = isMe ? this.inHand : (p as Person).holds
    const sounds = gunSoundsOf(kind)
    if (sounds) this.acts.set(n.id, { kind: kind!, due: fillingOf(sounds, n.s, { n: n.n, isEmpty: !!n.isEmpty }, actLong).map((d) => ({ ...d, at: this.time + d.at })) })
    p.model?.userData.motion.reload(n.s)
    if (isMe) this.beginFilling(n.slot, n.s)
  }
  /** What is in hand being filled, or just filled. */
  private fillRing: FillHere | null = null
  private beginFilling(slot: number, s: number) {
    this.loadedAt = performance.now() + s * 1000
    this.showFilling(slot, this.loadedAt, t('weat.hud.reloading'), { s, from: performance.now() })
  }
  /** There is nothing left to fill what is in hand with. */
  private showNone(g: Gun, now: number) {
    const f = this.fillRing
    if (f?.isNone && f.end) f.until = now + NONE_MS
    else this.showFilling(this.own.hand, now + NONE_MS, t('weat.no.ammo', { ammo: gearName(g.ammo) }), null)
  }
  private showFilling(slot: number, until: number, label: string, time: Timed | null) {
    this.fillRing?.ring.remove()
    const ring = this.word('')
    this.fillRing = { slot, kind: this.own.pack[slot]?.kind, ring, end: ringIn(ring, { picture: BULLET_ICON, label, time }).end, until, isNone: !time, overS: 0, side: null, round: 0 }
  }
  /** It is broken off. */
  private stopFilling() {
    this.loadedAt = 0
    const f = this.fillRing
    if (!f?.end) return
    this.me?.model?.userData.motion.stopReload()
    f.end(false)
    f.end = null
  }
  /** Its ring kept beside the player, on the side they do not aim to. */
  private fillOn(at: { x: number; y: number; z: number }, now: number, dt: number) {
    const f = this.fillRing
    if (!f) return
    if (f.slot !== this.own.hand || f.kind !== this.own.pack[f.slot]?.kind) this.stopFilling()
    if (f.end && now >= f.until) f.end(true), (f.end = null)
    if (!f.end && (f.overS += dt) > RING_OVER_S) return void (this.fillRing = null)
    const body = this.stage.bodyOnPage(at)
    const { facing } = this.me!
    const point = this.press ?? this.hover
    const to = point ?? this.stage.toPage(at.x + Math.sin(facing), at.y + PLAYER_H / 2, at.z + Math.cos(facing))
    const wasSide = f.side
    f.side = sideOf(to.x - body.x, to.y - body.y, wasSide)
    f.round = turnRound(f.round, f.side, wasSide ? dt : Infinity)
    const middle = besideOf(f.round, body)
    this.putWord(f.ring, middle.x, middle.y + f.ring.offsetHeight / 2)
  }
  /** The robot or the player the pointer is on or by; or, with no point, the nearest robot in reach, or, with none, the nearest player. */
  private meant(point: { x: number; y: number } | null, reach: number, px = MEANT_PX) {
    const me = this.me!
    let best: Point | null = null
    let near = point ? px : reach + MEANT_R
    const look = (z: { x: number; y: number; z: number }, h: number) => {
      const far = Math.hypot(z.x - me.x, z.z - me.z)
      if (far > Math.max(12, reach) || Math.abs(z.y - me.y - this.farUp) > 3) return
      const p = point && this.stage.toPage(z.x, z.y + h * 0.5, z.z)
      const off = p ? Math.hypot(p.x - point.x, p.y - point.y) : far
      if (off < near) (near = off), (best = z)
    }
    for (const z of this.robots.values()) look(z, robotOf(z.kind, z.level).h)
    if ((point || !best) && this.canStrike) for (const p of this.players.values()) if (this.isFair(p) && !p.isDown && !p.proofS) look(p, PLAYER_H)
    return best as Point | null
  }
  /** The place of a car the pointer is on, if it is on one, and no one is meant who stands by it. */
  private carAt(point: { x: number; y: number } | null): CarAim | null {
    if (!point || this.room || this.meant(point, this.far ? Infinity : 0, MEANT_BY_CAR_PX)) return null
    const { o, d } = this.stage.ray(point.x, point.y)
    let best: (CarAim & { far: number }) | null = null
    for (const c of this.cars.values()) {
      if (c.harm.isWreck) continue
      const at = spotOf(c.look, { ...ofCar(c, o), high: o.y - c.y }, { ...ofCar({ x: 0, z: 0, facing: c.facing }, d), high: d.y }, c.harm.eyes, this.isMouse ? EYE_MEANT.mouse : EYE_MEANT.finger)
      if (at && at.far < (best?.far ?? Infinity)) best = { car: c.id, ...at }
    }
    return best && { car: best.car, along: +best.along.toFixed(2), across: +best.across.toFixed(2), high: +best.high.toFixed(2) }
  }
  /** With nothing pointed at: the nearest taxi of the machines in reach, if no robot nor player is nearer, at what it finds its way by, or, that shot off, its middle. */
  private taxiNear(reach: number): CarAim | null {
    if (this.room || !this.canStrike) return null
    const me = this.me!
    const farOf = (p: { x: number; z: number }) => Math.hypot(p.x - me.x, p.z - me.z)
    let near: CarHere | null = null
    for (const c of this.cars.values()) if (c.harm.driver === 'machine' && !c.harm.isWreck && !c.harm.burnS && Math.abs(c.y - me.y) < 3 && farOf(c) < (near ? farOf(near) : reach)) near = c
    if (!near) return null
    const foe = this.meant(null, reach)
    if (foe && farOf(foe) < farOf(near)) return null
    const [e] = eyesOf(near.look)
    return lossOf(near.look, near.harm.eyes) ? { car: near.id, along: 0, across: 0, high: 0.75 } : { car: near.id, along: e.along, across: e.across, high: meantHigh(e) }
  }
  /** The way to strike: at what the pointer is on or by (`meant`), or over the ground it is on; or, with no point, at the nearest in reach. */
  private wayTo(point: { x: number; y: number } | null, reach: number) {
    const me = this.me!
    const to = this.placeMeant(point, reach)
    return to && Math.atan2(to.x - me.x, to.z - me.z)
  }
  /** (Looking far off with no pointer, the middle of the picture is it.) */
  private aimPoint = (point: { x: number; y: number } | null) => point ?? (this.far && { x: this.page.w / 2, y: this.page.h / 2 })
  /** `high`: so high over their feet is the way there that is seen to go by the pointer (m). */
  private placeMeant(point: { x: number; y: number } | null, reach: number, px = MEANT_PX, high = CHEST_H * 0.6): Point | null {
    const me = this.me!
    const isNear = !point && !this.far
    point = this.aimPoint(point)
    const aim = isNear ? this.taxiNear(reach + CAR_L / 2) : this.carAt(point)
    if (aim) return { y: me.y, ...inCar(this.cars.get(aim.car)!, aim.along, aim.across) }
    const best = this.meant(point, reach, px)
    if (best || !point) return best
    const { o, d } = this.stage.ray(point.x, point.y)
    const t = (me.y + this.farUp + high - o.y) / d.y
    return { x: o.x + d.x * t, y: me.y + this.farUp, z: o.z + d.z * t }
  }
  /** A swing begun, seen and heard. */
  private swept(p: { x: number; y: number; z: number }, model: PersonModel | null, held: GearKind | null, facing: number, isLeap = false) {
    // (What another's has besides is not told: it is seen to go as far as a plain one.)
    const w = p === this.me ? weaponAt(this.own.pack, this.own.hand) : weaponAt([held && { kind: held, n: 1 }], 0)
    this.effects.sweep(p.x, p.y + 0.95, p.z, facing, w.reach, (w.arcDeg * Math.PI) / 180)
    if (isBlade(held)) this.sound('swing-blade', p.x, p.y, p.z)
    else if (isFists(held)) this.sound('swing-fist', p.x, p.y, p.z)
    else this.sound('swing', p.x, p.y, p.z, Math.min(1, 0.5 + w.kg / 4))
    const how = swingingOf(held)
    model?.userData.motion.swing(isLeap && how === 'across' ? 'down' : how, w.kg, facing, w.hands === 2)
  }
  /** Whether the player has jumped and is not down yet, as the world has it (game.ts `falls`). */
  private get air() {
    const me = this.me!
    return me.isGrounded || !this.isAloft || isWetAt(this.grid, me.y) ? null : me.vy < -FALLS_V ? 'falls' : 'rises'
  }
  /** What came of a blow on the way down from a jump: the ground gives where it struck; or they stumble on after it. */
  private leapt({ id, facing, isHit }: Extract<News, { t: 'leapt' }>) {
    const isMe = id === this.me?.id
    const p = isMe ? this.me : this.players.get(id)
    if (!p) return
    const [x, z] = [Math.sin(facing), Math.cos(facing)]
    if (isHit) return this.effects.thud(p.x + x, this.grid.floorUnder(p.x, p.z, p.y + 0.1), p.z + z, LEAP_DUST), void (isMe && this.stage.jolt(LEAP_JOLT))
    p.model?.userData.motion.strike(x, z, STUMBLE)
    if (isMe) this.staggersUntil = performance.now() + SWING.leapStaggerS * 1000
  }

  private use(a: Aim, hand: Item, isFirst: boolean) {
    const me = this.me!
    const at = this.placeOf(a)
    me.facing = Math.atan2(at.x + 0.5 - me.x, at.z + 0.5 - me.z)
    if (hand.what === 'bomb') {
      // One a tap.
      this.press = null
      if (this.own.bombs > 0) this.link.send({ t: 'bomb', ...this.throwAt(a) })
      else this.refused(t('weat.world.noBombs'))
      return
    }
    if (this.isStone(a)) {
      const t = [...this.tablets.values()].find((t) => t.x === a.x && t.y === a.y && t.z === a.z)
      if (t && isFirst) this.open(t.id), (this.press = null)
      return
    }
    // (From where they are now: the server goes by it.)
    this.sendMe()
    if (hand.what === 'pickaxe') return this.link.send({ t: 'dig', x: a.x, y: a.y, z: a.z, body: a.body })
    if (a.body) return isFirst ? this.refused(t('weat.world.byCode')) : undefined
    const { kind } = hand
    const lack = lackOf(this.own.bag, costOf(kind))
    if (lack) {
      if (isFirst) this.refused(t('weat.no.lacking', { things: bagText(lack) }))
      this.press = null
      return
    }
    this.link.send({ t: 'put', ...this.putAt(a, hand) })
    // One thing a tap, but for whole blocks, laid in a row by a held finger.
    if (!isMaterial(kind)) this.press = null
  }

  /** The cell a thing goes in, put on what is aimed at: in place of a tuft or of wheat, not on it. */
  private besideOf(a: Aim) {
    const p = this.placeOf(a)
    return isGrowth(kindOf(a.cell)) && !heightOf(a.cell) ? p : { x: p.x + a.nx, y: p.y + a.ny, z: p.z + a.nz }
  }
  /** Where a bomb is thrown to. */
  private throwAt(a: Aim) {
    const p = this.besideOf(a)
    return { x: p.x + 0.5, y: p.y, z: p.z + 0.5 }
  }
  /** Where a block goes, and what the cell then holds. */
  private putAt(a: Aim, { kind, shape }: Block) {
    const me = this.me!
    const { x, y, z } = this.besideOf(a)
    // Its face to the player.
    const [dx, dz] = [me.x - x - 0.5, me.z - z - 0.5]
    const facing = FACINGS.map(([fx, fz], i) => ({ i, k: fx * dx + fz * dz })).sort((p, q) => q.k - p.k)[0].i as Facing
    return { x, y, z, cell: cellOf(kind, isMaterial(kind) ? shape : 'block', isMaterial(kind) && UNTURNED.includes(shape) ? 0 : facing) }
  }
  /** What the server would say no to: taken, out of the world, someone or a machine there, or not enough to make it of. */
  private isRefused(p: { x: number; y: number; z: number; cell: number }, { kind }: Block) {
    if (!isInside(p.x, p.y, p.z) || p.y < 1 || heightOf(this.grid.get(p.x, p.y, p.z)) || lackOf(this.own.bag, costOf(kind))) return true
    const r = 0.5 + PLAYER_R - 0.02
    const isIn = (q: { x: number; y: number; z: number }) => Math.abs(q.x - p.x - 0.5) < r && Math.abs(q.z - p.z - 0.5) < r && q.y < p.y + 1 && q.y + PLAYER_H > p.y
    if (heightOf(p.cell) && (isIn(this.me!) || [...this.players.values()].some(isIn))) return true
    return this.boxesNear(p.x + 0.5, p.y, p.z + 0.5).some((b) => Math.abs(b.x - p.x) < 0.98 && Math.abs(b.y - p.y) < 0.98 && Math.abs(b.z - p.z) < 0.98)
  }
  /** What to frame for a point of the page: the cell that would be dug or bombed, or the one the block would go in, with it. */
  private framed(point: { x: number; y: number }, hand: Item): Parameters<Stage['frame']>[0] {
    const aim = this.aimWith(point.x, point.y, hand)
    const isBehind = aim?.isBehind
    if (!aim) return null
    const look = this.isNear(aim, hand) ? 'here' : 'far'
    if (hand.what === 'bomb') return { ...this.besideOf(aim), look }
    if (hand.what === 'pickaxe' || this.isStone(aim)) return { ...this.placeOf(aim), look, isBehind }
    if (aim.body) return { ...this.placeOf(aim), look: 'no' }
    // (Out of reach, the thing is not shown there: it cannot go there.)
    if (look === 'far') return { ...this.besideOf(aim), look }
    const put = this.putAt(aim, hand)
    return { ...put, isBehind, look: this.isRefused(put, hand) ? 'no' : look }
  }

  private sendMe() {
    const me = this.me!
    this.link.send({ t: 'me', x: +me.x.toFixed(3), y: +me.y.toFixed(3), z: +me.z.toFixed(3), facing: +me.facing.toFixed(2), isMoving: this.wasMoving, isRunning: this.wasRunning, v: +this.speed.toFixed(2) })
  }

  // ── A frame ──

  private boxesNear(x: number, y: number, z: number, reach = 2.5): Boxes {
    const boxes: Boxes = []
    for (const t of this.tablets.values()) {
      const m = t.machine
      if (!m || Math.abs(m.x - x) > 14 || Math.abs(m.z - z) > 14) continue
      for (const [px, py, pz, cell] of m.pieces) {
        const b = { id: t.id, x: m.x + px, y: m.y + py, z: m.z + pz, h: heightOf(cell) || 1 }
        if (Math.abs(b.x + 0.5 - x) < reach && Math.abs(b.z + 0.5 - z) < reach && Math.abs(b.y - y) < reach + 1) boxes.push(b)
      }
    }
    return boxes
  }

  private turn(dt: number, now: number) {
    const me = this.me!
    // (`dt` is the world's from here on: slow for one who has fallen. The camera goes by the clock.)
    const clockDt = dt
    if (this.fallen) dt = this.fallen.step(dt)
    this.stage.pace = clockDt ? dt / clockDt : 1
    this.time += dt
    while (this.fallen && this.later[0]?.at <= this.fallen.worldS) this.see(this.later.shift()!.m)
    this.hears.ear({ x: me.x, y: me.y, z: me.z, right: this.stage.right, veilOf: this.room ? undefined : this.veilOf })
    this.workGuns()
    // The machines first: what they do moves who stands on them.
    const k = 1 - Math.exp(-dt * 10)
    for (const t of this.tablets.values()) {
      const m = t.machine
      if (!m) continue
      const [x, y, z] = [toward(m.x, m.tx, k), toward(m.y, m.ty, k), toward(m.z, m.tz, k)]
      Object.assign(m, { dx: x - m.x, dy: y - m.y, dz: z - m.z, x, y, z })
      const went = Math.hypot(m.dx, m.dz)
      m.far += went
      m.goingS = went > dt * 0.3 ? 0.25 : Math.max(0, m.goingS - dt)
      m.model.position.set(x, y, z)
      this.stage.work(m.model, m.far, m.goingS > 0, now * 0.03)
    }

    this.turnCars(dt)
    this.following.isOn = this.cameras[this.mode] === 'forward'

    const { fallen } = this
    const isFallen = !!fallen
    if (fallen && !fallen.isTold && fallen.s > TOLD_S && this.fellBy) (fallen.isTold = true), this.hears.fell({ id: me.id, cause: this.fellBy.cause, life: this.fellBy.life, isKept: this.film.isKept })
    // (Nor before the ground under them has come.)
    const isKnown = [-2, 2].every((d) => this.grid.isKnown(me.x + d, me.z + d) && this.grid.isKnown(me.x + d, me.z - d))
    const isStill = !!this.own.heldBy || isFallen || !isKnown || !this.isIn || this.isAway || !!this.under || !!this.wheel || !!this.resting
    const isPassing = !!this.passing
    this.downS = Math.max(0, this.downS - dt)
    // (Looking far off, the stick is the camera's.)
    let [sx, sy] = this.far ? [0, 0] : [this.way.x, this.way.y]
    const key = (...c: string[]) => (!this.isCovered && c.some((q) => this.keys.has(q)) ? 1 : 0)
    sx += key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft')
    sy += key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown')
    // As pushed on the screen, over the ground.
    const { x: rightX, z: rightZ } = this.stage.right
    const push = Math.hypot(sx, sy)
    // (Less what the camera has turned for it already, if it follows them.)
    const pushWay = push ? Math.atan2(-sx, sy) : null
    this.following.went(this.stage.turning.led, this.stage.turning.glided)
    const goes = this.following.wayOf(this.wheel ? null : pushWay)
    if (!this.wheel && push && goes !== pushWay) [sx, sy] = [-Math.sin(goes) * push, Math.cos(goes) * push]
    let [dx, dz] = [sx * rightX + sy * rightZ, sx * rightZ - sy * rightX]
    if (push > 1) (dx /= push), (dz /= push)
    if (this.errand && !push) {
      const e = this.errand
      if ('thing' in e) {
        // (The last of it they walk to until the thing is at hand: a little short of there, it may not be.)
        while (e.way.length && Math.hypot(e.way[0].x - me.x, e.way[0].z - me.z) < (e.way.length > 1 || this.isAtHand(e.thing) ? CAME_R : THERE_R)) e.way.shift()
        if (!e.way.length || e.stuckS > STUCK_S) {
          // (Once they are up from where they sat or lay.)
          if (!this.spot) {
            this.errand = null
            if (this.isAtHand(e.thing)) this.doNow(e.thing, e.doing)
          }
        } else {
          const [ex, ez] = [e.way[0].x - me.x, e.way[0].z - me.z]
          const far = Math.hypot(ex, ez)
          ;[dx, dz] = [ex / far, ez / far]
        }
      } else {
        const p = this.placeOf(e.aim)
        const [ex, ez] = [p.x + 0.5 - me.x, p.z + 0.5 - me.z]
        const far = Math.hypot(ex, ez)
        if (this.isNear(e.aim, e.hand)) {
          this.errand = null
          this.use(e.aim, e.hand, true)
        } else if (far < 0.4 || e.stuckS > STUCK_S) this.errand = null
        else [dx, dz] = [ex / far, ez / far]
      }
    }
    if (push) this.setMenu(null), (this.used = null)
    const pushed = { x: dx, z: dz }
    if (this.wheel || this.isFloored || Math.hypot(this.thrown.x, this.thrown.z) > THROWN_V_MIN || (me.isGrounded && now < this.staggersUntil)) (dx = 0), (dz = 0)
    const was = { x: me.x, y: me.y, z: me.z, vy: me.vy, onY: me.on ? (this.tablets.get(me.on)?.machine?.dy ?? 0) : 0 }
    const isMoving = !!(dx || dz)
    if (this.bath && (isMoving || this.isJump || this.isAttacking)) this.bath.bathing.leave()
    const isRunning = isMoving && !isStill && (this.isPushed || !!key('ShiftLeft', 'ShiftRight')) && !this.stopsRunning.length
    this.turnDoors(dt)
    if (this.passing) this.passOn(this.passing, dt)
    if (!isStill) {
      const rules = { gravity: 1, speed: 1 }
      for (const t of this.tablets.values()) if ((t.gravity !== 1 || t.speed !== 1) && Math.hypot(t.x + 0.5 - me.x, t.z + 0.5 - me.z) < RULE_R) (rules.gravity *= t.gravity), (rules.speed *= t.speed)
      rules.gravity = Math.min(3, Math.max(0.1, rules.gravity))
      rules.speed = Math.min(3, Math.max(0.3, rules.speed)) * (isRunning ? WALK.runTimes : 1) * this.being.speed * this.paceBy(this.slowing).value
      const on = me.on ? this.tablets.get(me.on)?.machine : null
      let boxes = this.boxesNear(me.x, me.y, me.z)
      if (on) {
        const [x, y, z] = [me.x + on.dx, me.y + on.dy, me.z + on.dz]
        if (!this.grid.isBlocked(x - PLAYER_R, y + 0.05, z - PLAYER_R, x + PLAYER_R, y + PLAYER_H, z + PLAYER_R)) Object.assign(me, { x, y, z })
      }
      if (isBlockedAt(this.grid, boxes, me.x, me.y + 0.02, me.z)) this.pushOut(boxes)
      boxes = this.boxesNear(me.x, me.y, me.z)
      // (In small steps, so a slow frame walks through nothing.)
      const steps = Math.max(1, Math.ceil((dt / 0.02) * this.being.speed))
      for (let i = 0; i < steps; i++) walk(me, dx, dz, this.isJump && i === 0, this.isAutoJump, dt / steps, this.grid, boxes, rules)
      this.shoved(dt, boxes)
      const isWedged = isMoving && Math.hypot(me.x - was.x, me.z - was.z) < WALK.v * dt * 0.1 && isBlockedAt(this.grid, boxes, me.x, me.y + 0.02, me.z)
      this.wedgedS = isWedged ? this.wedgedS + dt : 0
      if (this.wedgedS > WEDGED_S) Object.assign(me, freeNear(this.grid, boxes, me)), (this.wedgedS = 0)
      if (now < this.facedUntil) {
        this.errand = null
        if (isMoving && this.swungTo !== null) me.facing = turnTo(me.facing, besides(Math.atan2(dx, dz), this.swungTo), 1 - Math.exp(-dt * 16))
      }
      else if (isMoving && !on) me.facing = turnTo(me.facing, this.facingGoing(Math.atan2(dx, dz)), 1 - Math.exp(-dt * 16))
      else if (isMoving) me.facing = Math.atan2(dx, dz)
    } else if (isFallen && isKnown) {
      // Their body goes on as they went, and down to the ground.
      const boxes = this.boxesNear(me.x, me.y, me.z)
      walk(me, 0, 0, false, false, dt, this.grid, boxes, { gravity: 1, speed: 1 })
      this.shoved(dt, boxes)
    } else if (this.wheel) this.driveOn(dt, now, pushed.x, pushed.z, isKnown)
    else if (this.under) Object.assign(me, this.dragged(this.under, me.model, dt), { vy: 0, isGrounded: true })
    this.isJump = false
    this.holdUp(now, isMoving)
    // Up a slab, or lifted by a machine come under them, in one frame: drawn rising to it.
    const up = me.y - was.y - was.onY
    if (up > 0.2 && me.vy <= 0 && up < 2.5) this.climbed += up
    this.climbed *= Math.exp(-dt * RISE_K)
    // (On the ground they are drawn as it slopes, which rises evenly by itself.)
    if (me.vy > 0) this.isAloft = true
    else if (me.isGrounded) this.isAloft = false
    if (this.wheel || this.under || this.room || !this.footing) (this.rise = this.climbed), (me.drawnY = undefined)
    else {
      const stood = this.standOf(me, dt, this.isAloft || !!me.on)
      this.rise = me.y - stood + (me.on ? this.climbed : 0)
    }
    this.leap = toward(this.leap, me.isGrounded || isStill ? 0 : 1, 1 - Math.exp(-dt * LEAP_K))
    const went = Math.hypot(me.x - was.x, me.z - was.z)
    if (dt) this.speed = toward(this.speed, Math.min(went / dt, SPEED_MOST), 1 - Math.exp(-dt * SPEED_K))
    if (!isFallen && dt) this.going = { x: (me.x - was.x) / dt, z: (me.z - was.z) / dt }
    if (this.errand) this.errand.stuckS = went < WALK.v * dt * 0.2 ? this.errand.stuckS + dt : 0
    const drawn = this.bath?.went ?? { x: 0, z: 0 }
    stepOn(me, isStill && !isPassing ? 0 : went + Math.hypot(drawn.x, drawn.z) * dt, dt)
    // (Against a wall, no one runs.)
    this.tire(!isMoving || went <= WALK.v * dt * 0.1 ? 'stand' : isRunning ? 'run' : 'walk', dt)
    const white = this.stage.sky.white.value
    const { rain, snow, storm, wind } = this.stage.sky.now
    const air = this.room ? { day: INDOOR_DAY, rain: 0, snow: 0, storm: 0, white: 0, windV: 0 } : { day: dayAt(this.now), rain, snow, storm, white, windV: wind.length() }
    // (Against a wall, the feet are still.)
    this.underfoot = air
    this.hearHand()
    if (!isStill || isPassing) this.ears.walked(me, went > WALK.v * dt * 0.1 ? went / dt : 0, !me.isGrounded, me.vy, this.grid, air.white, air.rain)

    // (Where they land is told at once: a fall ends there.)
    const isLanded = this.wasUp && me.isGrounded
    this.wasUp = !me.isGrounded
    if (isLanded || (now - this.sentAt > SEND_EVERY_MS && (isMoving || this.wasMoving || !me.isGrounded || me.on || this.downS > 0))) {
      this.sentAt = now
      this.wasMoving = isMoving
      this.wasRunning = isRunning
      if (!isStill) this.sendMe()
    }
    /** From the player to the middle of what is looked at. */
    let middle = { x: 0, z: 0 }
    if (this.wheel) {
      const { v, facing } = this.wheel
      middle = { x: Math.sin(facing) * v * AHEAD_S, z: Math.cos(facing) * v * AHEAD_S }
    }
    if (me.model) {
      me.model.position.set(me.x, me.y - this.rise, me.z)
      if (this.resting) this.resting.s += dt
      if (this.spot) middle = this.settle(me.model, { x: me.x, y: me.y - this.rise, z: me.z }, this.spot, dt)
      if (this.spot && !this.spot.k && !this.spot.isIn) this.spot = null
      const rides = this.ridden && this.cars.get(this.wheel!.id)!.model
      this.stage.mount(me.model, rides)
      this.aimGun(now, dt)
      this.stage.move(me.model, { facing: this.spot?.isIn ? this.spot.facing : me.facing, vx: (dt ? (me.x - was.x) / dt : 0) + drawn.x, vz: (dt ? (me.z - was.z) / dt : 0) + drawn.z, vy: me.vy, stride: me.stride, step: me.step, leap: this.leap }, dt)
      if (this.bath) this.turnBath(this.bath, dt)
      this.comeDown(me.model)
      this.redS = Math.max(0, this.redS - clockDt)
      this.stage.redden(me.model, this.redS > 0, this.shineOf(me, isProof(this.own.effects), dt))
      if (rides) this.stage.carry(me.model, rides)
      me.model.visible = (!this.wheel || !!rides) && !this.passing?.isHidden
      if (this.body) middle = this.fallOn(me.model, this.body, dt)
      const { x, z } = me.model.position
      this.using(me.id, x, me.y - this.rise + PLAYER_H + RING_UP - (me.model.userData.motion.rest?.k ?? 0) * SEATED_DOWN, z, dt)
      this.fillOn({ x, y: me.y - this.rise, z }, now, dt)
      // (In a wall that faces the camera, they are not seen through it; one that faces away stays open till the door in it is shut.)
      const isWalledIn = this.passing?.isInside && (this.passing.isWaiting || this.stage.isFaced(this.passing.passage.gate))
      this.stage.show(isWalledIn ? null : { model: me.model, x, y: me.y, z, isGrounded: me.isGrounded })
    }

    if (!isStill) this.reachThings(now)
    this.navigation.turn(now, dt, this.wheel, this.mark, this.driven)
    if (!isFallen) this.light()
    this.turnPointer()

    // Everyone and everything else.
    const near = 1 - Math.exp(-dt * 12)
    /** What is being said now, and over whom. */
    const said: Parameters<typeof this.speakOn>[4] = []
    const told: ToldHere[] = []
    for (const [id, p] of this.players) {
      const [fromX, fromY, fromZ] = [p.x, p.y, p.z]
      glide(p, dt)
      p.facing = turnTo(p.facing, p.tf, near)
      const isFar = Math.hypot(p.tx - p.x, p.tz - p.z) > 6
      if (isFar) Object.assign(p, { x: p.tx, y: p.ty, z: p.tz })
      // (In by a door, they are not to be seen till they are somewhere else.)
      if (p.passing && (p.isDown || (p.passing.passage.isRest ? p.passing.isThere : isFar && p.passing.isThere))) p.passing = null
      if (p.passing) {
        const { facing, ...at } = p.passing.at
        Object.assign(p, at, { facing: turnTo(p.facing, facing, near) })
      }
      stepOn(p, p.isMoving || p.passing ? Math.min(Math.hypot(p.x - fromX, p.z - fromZ), WALK.v * WALK.runTimes * 3 * dt) : 0, dt)
      if (p.under) drawnUnder(p, this.dragged(p.under, p.model, dt))
      p.model.position.set(p.x, p.under ? p.y : this.standOf(p, dt), p.z)
      const isUp = this.grid.floorUnder(p.x, p.z, p.y + 0.1) < p.y - 0.15 && Math.abs(p.ty - p.y) > 0.06
      p.leap = toward(p.leap ?? 0, isUp ? 1 : 0, 1 - Math.exp(-dt * LEAP_K))
      this.settleOther(p, dt)
      const car = this.carOf(id)
      this.stage.mount(p.model, car && isRidden(car) ? car.model : null)
      this.stage.move(p.model, { facing: p.spot?.isIn ? p.spot.facing : p.facing, ...speedOf(p, fromX, fromY, fromZ, dt), stride: p.stride, step: p.step, leap: p.leap }, dt)
      this.using(p.id, p.x, (p.drawnY ?? p.y) + PLAYER_H + RING_OVER_NAME, p.z, dt)
      this.comeDown(p.model)
      if (!car && !p.isDown && !p.model.userData.motion.isFloored) this.ears.walked(p, p.isMoving || p.passing ? Math.hypot(p.x - fromX, p.z - fromZ) / dt : 0, isUp, (p.y - fromY) / dt, this.grid, air.white, air.rain)
      p.redS = Math.max(0, p.redS - dt)
      this.stage.redden(p.model, p.redS > 0, this.shineOf(p, p.proofS > 0, dt))
      p.proofS = Math.max(0, p.proofS - dt)
      if (p.body) this.fallOn(p.model, p.body, dt)
      p.model.visible = (!p.isDown && !p.passing?.isHidden) || !!p.body
      // (At a wheel, they are seen in the car: carModel.ts.)
      if (car && !isRidden(car)) p.model.visible = false
      this.stage.outline(p.model, !p.isDown && Math.hypot(p.x - me.x, p.z - me.z) < OUTLINE_R ? 'other' : null)
      const over = p.isDown || p.passing?.isHidden ? null : car ? { x: car.x, y: car.y + (isRidden(car) ? RIDER_H + 0.25 : sizeOf(car.look).h + 0.45), z: car.z } : { x: p.x, y: (p.drawnY ?? p.y) + PLAYER_H + 0.25, z: p.z }
      // (Not over what is told of the car they are in.)
      const isTold = !!over && !!p.profile && Math.hypot(p.x - me.x, p.z - me.z) < OVERHEAD_R && !(car && car.barS > 0)
      if (isTold) {
        p.bar ??= new Overhead(this.word(''))
        p.bar.tell({ level: p.profile!.level, health: p.health / p.profile!.healthMost, isHard: !p.isMate && isHard(p.profile!.level, this.level) })
        const { x, y } = this.stage.toPage(over.x, over.y, over.z)
        this.putWord(p.bar.at, x, y)
        told.push({ bar: p.bar, x, y, far: 0, isFirst: true })
      } else if (p.bar) p.bar.remove(), (p.bar = null)
      const nameUp = isTold ? NAME_UP_PX : 0
      if (over) {
        const { x, y } = this.stage.toPage(over.x, over.y, over.z)
        this.putWord(p.label, x, y - nameUp)
      } else p.label.style.visibility = 'hidden'
      p.speech = this.speakOn(p.speech, over, SPEECH_OVER_NAME_PX + nameUp, dt, said)
    }
    const mine = this.carOf(me.id)
    this.speech = this.speakOn(this.speech, mine ? { x: mine.x, y: mine.y + (isRidden(mine) ? RIDER_H : sizeOf(mine.look).h) + 0.1, z: mine.z } : { x: me.x, y: me.y - this.rise + PLAYER_H + 0.1, z: me.z }, SPEECH_OVER_HEAD_PX, dt, said)
    this.rowsUp(said.map(({ speech, x, y }) => ({ row: speech.row, word: speech.word, x, y })), dt)
    this.turnRobots(dt, told)
    this.nearsCordon()
    this.turnRows()
    let named: DropHere | null = null
    let namedR = DROP_NAME_R
    for (const d of this.drops.values()) {
      d.t += dt
      d.model.rotation.y = d.t * 0.8
      d.model.visible = isLyingSeen(d.goesAt - this.earthNow)
      if (d.taken) {
        d.label.style.visibility = 'hidden'
        this.takenOn(d, d.taken)
        continue
      }
      if (d.hop) this.hopOn(d, d.hop, dt)
      else {
        d.lainS += dt
        d.model.position.y = d.y + 0.05 + (0.09 + Math.sin(d.t * 2.2) * 0.05) * (1 - Math.exp(-d.lainS * 2))
      }
      d.label.style.visibility = 'hidden'
      const r = Math.hypot(d.x - me.x, d.z - me.z)
      if (!d.hop && r < namedR) (named = d), (namedR = r)
      this.refuse(d, r < PICK_R && Math.abs(d.y - me.y) < 1.5)
    }
    // (Of a heap, one name alone: more would lie over each other.)
    if (named) this.nameDrop(named)
    for (const s of this.sheep.values()) {
      const slow = 1 - Math.exp(-dt * 8)
      const step = Math.hypot(s.tx - s.x, s.tz - s.z)
      Object.assign(s, { x: toward(s.x, s.tx, slow), y: toward(s.y, s.ty, slow), z: toward(s.z, s.tz, slow), facing: turnTo(s.facing, s.tf, slow) })
      s.stride += dt * 12
      s.model.position.set(s.x, s.y + (step > 0.03 ? Math.abs(Math.sin(s.stride)) * 0.05 : 0), s.z)
      s.model.rotation.y = s.facing
    }
    for (const [id, b] of this.bombs) {
      const left = b.at - this.time
      if (left < 0) {
        this.takeOff(b.model)
        this.bombs.delete(id)
        continue
      }
      const s = 1 + Math.max(0, Math.sin(now * (left < 0.8 ? 0.04 : 0.016))) * 0.18
      b.model.scale.set(s, s, s)
      if (b.flownS >= b.flightS) continue
      b.flownS += dt
      const k = Math.min(1, b.flownS / b.flightS)
      const [x, y, z] = b.from
      b.model.position.set(toward(x, b.x, k), toward(y, b.y, k) + THROW_LIFT * b.flightS * THROW_V * 4 * k * (1 - k), toward(z, b.z, k))
    }
    for (const t of this.tablets.values()) {
      const isClose = Math.hypot(t.x + 0.5 - me.x, t.z + 0.5 - me.z) < OPEN_REACH
      if (isClose) this.setWord(t.label, t.x + 0.5, t.y + 1.95, t.z + 0.5)
      else t.label.style.visibility = 'hidden'
      if (t.bubbleS <= 0) continue
      t.bubbleS -= dt
      if (t.bubbleS <= 0) t.bubble.hidden = true
      const m = t.machine
      const top = m ? Math.max(...m.pieces.map((p) => p[1])) + 1.3 : 2.4
      this.setWord(t.bubble, (m?.x ?? t.x) + 0.5, (m?.y ?? t.y) + top, (m?.z ?? t.z) + 0.5)
    }

    const rows: Raised[] = []
    for (const l of [...this.losses]) {
      l.s += dt
      const k = Math.min(1, l.s / LOSS_S)
      // Up fast, then slower, and gone.
      const y = l.isStill ? l.y : l.y + 1.1 * (1 - (1 - k) ** 3)
      if (l.row) rows.push({ row: l.row, word: l.word, ...this.stage.toPage(l.x, y, l.z) })
      else this.setWord(l.word, l.x, y, l.z)
      l.word.style.opacity = String(Math.min(1, (l.lastsS - l.s) / FADE_S))
      if (l.s >= l.lastsS) l.word.remove(), this.losses.splice(this.losses.indexOf(l), 1)
    }
    // (Many picked up at once are told one over another.)
    this.rowsUp(rows, dt)

    if (this.press) {
      if (!this.press.isHeld && now - this.press.at > HOLD_MS) this.press.isHeld = true
      if (this.press?.isHeld && !(this.press.isTouch && this.press.hand.what !== 'pickaxe')) this.act(now)
    }
    if (this.pull && (now - this.pull.at > PULL_KEPT_MS || !this.hasGun)) this.pull = null
    if (this.isAttacking) this.wield(now, null, false)
    if (this.pull) this.wield(now, this.pull.point, false)
    this.keepUsing(now)
    this.showAim(now, dt)
    const point = this.press ?? this.hover
    if (this.tapped && now > this.tapped.until && !this.errand) this.tapped = null
    this.stage.frame(isStill || !RULES.isBuildable ? null : point ? this.framed(point, this.press?.hand ?? this.hand) : this.tapped && { ...this.tapped.frame, cell: undefined })
    const day = dayAt(this.now)
    const machines = [...this.tablets.values()].flatMap((t) => t.machine ?? [])
    if (this.isIn) this.ears.turn(dt, me, this.grid, machines, this.sheep.values(), { ...air, shower: this.bath?.bathing.water, fire: this.room ? null : this.stage.fireNear(me) }, this.lift?.ride.hum)
    this.turnLift(clockDt)

    // The camera follows them, evenly.
    const eye = 1 - Math.exp(-clockDt * weatTuning.values.follow)
    if (!isFallen && Math.hypot(me.x - this.seen.x, me.z - this.seen.z) > 12) Object.assign(this.seen, { x: me.x, y: me.y, z: me.z }), (this.aside = { x: 0, z: 0 })
    const low = this.body ? poseOf(this.body).down * (CHEST_H - 0.3) : 0
    this.seen = { x: toward(this.seen.x, me.x + middle.x, eye), y: toward(this.seen.y, me.y - (this.wheel ? 0 : this.rise) - low, 1 - Math.exp(-clockDt * 5)), z: toward(this.seen.z, me.z + middle.z, eye) }
    if (this.look) this.seen = { ...this.look, y: this.look.y ?? this.grid.floorUnder(this.look.x, this.look.z, HEIGHT) }
    let by = fallen && !this.isSeenAgain ? this.closeUp(fallen) : { x: 0, z: 0 }
    this.lookedAt = this.middleAt(clockDt, fallen?.near ?? 0)
    this.askForMap(now)
    this.askLand(now)
    const isFar = this.lookFar(now, clockDt)
    // Moved aside, it comes back as they go on; turned the while, too.
    if (isFar) this.isBack = false
    else if (isMoving || isPassing || !me.isGrounded || Math.abs(this.wheel?.v ?? 0) > 1) this.isBack = true
    if (this.isBack && !this.drag?.isMove && !this.fingers) {
      const left = Math.exp(-clockDt * BACK_K)
      for (const k of ['x', 'z'] as const) {
        const pull = this.asideV[k] + BACK_K * this.aside[k]
        this.aside[k] = (this.aside[k] + pull * clockDt) * left
        this.asideV[k] = (this.asideV[k] - BACK_K * pull * clockDt) * left
      }
    }
    this.stage.turnSignals(this.earthNow)
    const spin = isFallen ? 0 : key('KeyQ') - key('KeyE')
    if (spin) this.turnedByHand(BY_HAND * 2)
    this.stage.turning.lead = this.leadCamera(clockDt, now, isMoving && !isStill && !isPassing ? pushWay : null)
    const wasSeenAgain = this.isSeenAgain
    if (!fallen || !wasSeenAgain || !this.seeAgain(fallen, clockDt, day)) {
      // (Over just now: the camera is where it would have been.)
      if (fallen && wasSeenAgain) by = this.closeUp(fallen)
      if (me.model && this.darkAt === null && !this.lift) this.film.write(dt, this.moving(), me, { x: me.x + middle.x, y: me.y - this.rise - low + CHEST_H, z: me.z + middle.z }, me.model.userData.held)
      this.stage.draw(this.lookedAt.x + this.aside.x + by.x, this.seen.y + CHEST_H + this.farUp, this.lookedAt.z + this.aside.z + by.z, day, this.sun(), clockDt, spin)
    }
    // (By the picture just drawn: it stands still on the place however the camera goes.)
    if (!isFallen) this.tellWay()
    const isRoundAsked = !!this.gettingUp && performance.now() - this.gettingUp.from < RISE_ROUND_MOST_MS
    const isThere = this.darkAt === null || (isRoundAsked ? this.stage.isWholeRound : this.stage.isWhole || (performance.now() - this.darkAt > DARK_MOST_MS && this.grid.isKnown(me.x, me.z)))
    if (this.gettingUp) this.hears.loading(Math.min((performance.now() - this.gettingUp.from) / RISE_LEAST_MS, isThere ? 1 : RISE_WAITS_AT), null)
    if (this.darkAt !== null && isThere && this.isUpAgain()) {
      this.darkAt = null
      this.stage.isCovered = false
      this.hears.moved(false)
    }
    if (this.stage.isResting) this.map.renew(this.gettingUp ? RISE_MAP_MS : MAP_DRAW_MS)
  }
  /** How the camera is to turn after them, `push` being the way they are pushed and go on foot; null: not at all. */
  private leadCamera(dt: number, now: number, push: number | null) {
    const { following, wheel, stage, aside } = this
    const isAside = !this.isBack && Math.hypot(aside.x, aside.z) > 1
    const isHeld = stage.turning.isTaken || !!this.drag || !!this.fingers || isAside || this.aims(now)
    // (A room is seen whole, whichever way round; and the fallen have a camera of their own.)
    if (this.room || this.fallen || this.lift || this.look) return following.lead(dt, isHeld, null, null)
    const up = FIRST_WAY + stage.turning.at + Math.PI
    return following.lead(dt, isHeld, push, wheel && { off: wheel.facing - up, v: wheel.v })
  }
  /** Whether they strike at a point of the picture: what is there is to stay under the mouse, or the finger. (The attack button finds whom it strikes by itself, however the picture turns; and a mouse that only moves strikes no one.) */
  private aims(now: number) {
    return !this.wheel && (!!this.press || now - this.aimedAt < AIMS_MS)
  }
  /** Along the gun in hand, if they look there, the camera goes on; whether they do. */
  private lookFar(now: number, dt: number) {
    const me = this.me!
    const g = this.isFarAsked && !this.fallen && !this.isFloored && !this.isAway && !this.room && !this.passing && !this.wheel && !this.resting && !this.under && !this.isCovered ? gunAt(this.own.pack, this.own.hand) : null
    if (!g) {
      this.farUp = toward(this.farUp, 0, 1 - Math.exp(-dt * FAR_RISE_K))
      if (!this.far) return false
      Object.assign(this.stage, { isRushed: false, home: null })
      if (this.far.told) this.link.send({ t: 'eye', at: null })
      this.far = null
      this.isFarAsked = false
      if (this.isPointerOut) this.hover = null
      if (Math.hypot(this.aside.x, this.aside.z) > BACK_FROM) (this.aside = within(this.aside, BACK_FROM)), (this.farUp = 0)
      this.asideV = { x: 0, z: 0 }
      this.isBack = true
      return false
    }
    const far = (this.far ??= { pushedS: 0, told: null, at: 0 })
    const { w, h } = this.page
    const isStill = !!this.press || this.isAttacking || !!this.drag || !!this.fingers
    const point = this.isMouse ? this.hover : null
    const push = this.way.x || this.way.y ? this.way : point && !isStill && !this.meant(point, g.range) ? pushOf(point.x, point.y, w, h) : { x: 0, y: 0 }
    const hard = Math.max(1, Math.hypot(push.x, push.y))
    far.pushedS = push.x || push.y ? far.pushedS + dt : 0
    Object.assign(this.stage, { isRushed: far.pushedS > 0, home: { x: this.lookedAt.x, z: this.lookedAt.z } })
    const { x: rx, z: rz } = this.stage.right
    if (far.pushedS) this.aside = keptAside(goneFar(this.aside, { x: (push.x * rx + push.y * rz) / hard, z: (push.x * rz - push.y * rx) / hard }, far.pushedS, dt, g.range, this.stage.drawn), this.lookedAt, null, g.range)
    const at = { x: this.lookedAt.x + this.aside.x, z: this.lookedAt.z + this.aside.z }
    const ground = this.land && isLand(at.x, at.z) ? groundOf(this.land.fineOf(chunkOf(at.x, at.z))) : 0
    if (ground) this.farUp = toward(this.farUp, ground - me.y, 1 - Math.exp(-dt * FAR_RISE_K))
    if (now - far.at > EYE_EVERY_MS && (!far.told || Math.hypot(at.x - far.told.x, at.z - far.told.z) > EYE_STEP)) {
      Object.assign(far, { told: at, at: now })
      this.link.send({ t: 'eye', at: { x: +at.x.toFixed(1), z: +at.z.toFixed(1) } })
    }
    return true
  }
  /** Looking far off along the gun in hand, begun or done with; or the other of the two. */
  setFar(isFar = !this.isFarAsked) {
    this.isFarAsked = isFar && !!gunAt(this.own.pack, this.own.hand)
  }
  /** In a room the camera shows the room, but for as `near` as it has come to one who falls. */
  private middleAt(dt: number, near: number) {
    const { beside, seen } = this
    const at = this.middleOf(dt, near)
    this.besideK = toward(this.besideK, beside ? 1 : 0, 1 - Math.exp(-dt * CLEAR_K))
    if (this.besideK < 0.001) return at
    for (const side of ['left', 'top', 'right', 'bottom'] as const) if (beside) this.besideLast[side] = this.besideK < 0.05 ? beside[side] : toward(this.besideLast[side], beside[side], 1 - Math.exp(-dt * CLEAR_K))
    // (The player in the middle of what the windows leave; but not one who falls, whose picture is another.)
    const { left, top, right, bottom } = this.besideLast
    const by = this.stage.overGround((right - left) / 2, (bottom - top) / 2)
    const k = this.besideK * (1 - near)
    return { x: toward(at.x, seen.x + by.x, k), z: toward(at.z, seen.z + by.z, k) }
  }
  private middleOf(dt: number, near: number) {
    const { seen, clear } = this
    if (!this.room || this.look) return (this.clearNow = null), { x: seen.x, z: seen.z }
    const k = this.clearNow ? 1 - Math.exp(-dt * CLEAR_K) : 1
    const now = (this.clearNow ??= { ...clear })
    for (const side of ['left', 'top', 'right', 'bottom'] as const) now[side] = toward(now[side], clear[side], k)
    const at = this.stage.lookInto(this.room, { ...seen, y: seen.y + CHEST_H }, now)
    return { x: toward(at.x, seen.x, near), z: toward(at.z, seen.z, near) }
  }
  private sun = () => sunAt(Math.floor(this.now / SUN_EVERY_MS) * SUN_EVERY_MS)

  /** The camera as the fallen see it: in, and round, and the colours going, then off a little, and what goes on there now; how far it looks aside to leave the words room (units over the ground). */
  private closeUp(f: Falling) {
    const { stage, before } = this
    stage.setZoom(this.closeZoom(f))
    stage.turning.by(f.round - before.round)
    before.round = f.round
    stage.drain = f.drain
    return this.besideWords(f.aside)
  }
  private closeZoom(f: Falling) {
    const { zoom } = this.before
    return zoom * Math.max(FALLEN_TIMES_MIN, this.stage.zoomFor(PLAYER_H, FALLEN_SHARE) / zoom) ** f.close
  }
  /** How far the camera looks aside to leave the words room, `k` of the way (units over the ground). */
  private besideWords(k: number) {
    const { w, h } = this.page
    return isLandscapePhone() ? this.stage.overGround(w * FALLEN_LEFT * k, 0) : this.stage.overGround(0, h * FALLEN_UP * k)
  }
  /** So much smaller one is shown who has only the room over the words, where that is little. */
  private besideWordsK() {
    const { w, h } = this.page
    return isLandscapePhone() ? 1 : Math.min(1, (h * WORDS_TOP) / (Math.min(w, h) * WORDS_ROOM))
  }
  /** All that moves and stands about by itself. */
  private *moving() {
    if (this.me?.model) yield this.me.model
    for (const all of [this.players, this.robots, this.cars, this.drops, this.sheep, this.bombs]) for (const { model } of all.values()) yield model
    for (const z of this.dead) yield z.model
    yield* this.kept
  }
  /** Off the land, `model`; but not from the film of the fall that shows it, as long as that is kept. */
  private takeOff(model: T.Object3D) {
    if (!this.fallen || !this.film.shows(model)) return this.stage.remove(model)
    this.stage.remove(model, true)
    this.kept.add(model)
  }
  /** Nothing of a fall is to be seen again. */
  private forget() {
    this.film.clear()
    this.replaying(false)
    for (const m of this.kept) this.stage.remove(m)
    this.kept.clear()
  }
  private replaying(is: boolean) {
    if (is === this.isSeenAgain) return
    this.isSeenAgain = is
    // (What is over people and things is over where they are now.)
    this.words.style.visibility = is ? 'hidden' : ''
    this.hears.replaying(is)
  }
  /** The fallen player asks to see how they fell: once, from each side; and then what goes on there now again. */
  replay() {
    const model = this.me?.model
    if (!model || !this.fallen?.isTold || !this.film.isKept || this.isSeenAgain) return
    this.heldBefore = model.userData.held
    this.film.rewind()
    this.replaying(true)
  }
  /** Behind the words: how they fell, from one side after another (replay.ts), `dt` s of the clock on; false: that is over, and the picture is of now again. */
  private seeAgain(f: Falling, dt: number, day: number) {
    const { stage, film } = this
    const model = this.me!.model!
    const seen = film.play(dt)
    if (!seen) {
      this.replaying(false)
      stage.hold(model, this.heldBefore)
      stage.cut(this.closeZoom(f), this.before.turn + f.round)
      this.before.round = f.round
      return false
    }
    const { shot, isNew, round, pace, me, look, held } = seen
    if (isNew) {
      if (!this.shotTurns.has(shot)) this.shotTurns.set(shot, this.room ? this.before.turn + shot.turn : turnFor(this.before.turn + shot.turn, (turn) => this.sightFrom(look, turn, shot.raised, film.others(model))))
      // (The walls of a room are open to a camera that looks down into it.)
      stage.cut(stage.zoomFor(PLAYER_H, shot.share * this.besideWordsK()), this.shotTurns.get(shot)!, this.room ? Math.max(ROOM_RAISED_MIN, shot.raised) : shot.raised)
      this.shotRound = 0
    }
    stage.turning.by(round - this.shotRound)
    this.shotRound = round
    // (The colours come back a little: it is there to be seen.)
    stage.drain = f.drain * SEEN_AGAIN_DRAIN
    stage.pace = pace
    stage.hold(model, held)
    stage.show({ model, ...me, isGrounded: true })
    const by = this.besideWords(1)
    const back = film.pose(this.moving())
    stage.draw(look.x + by.x, look.y, look.z + by.z, day, this.sun(), dt)
    back()
    return true
  }
  /** How far there is nothing between a point and a camera turned and raised so (m), neither of the land nor of the `others` who stood about; Infinity: nothing at all. */
  private sightFrom(at: { x: number; y: number; z: number }, turn: number, raised: number, others: { x: number; y: number; z: number }[]) {
    const way = FIRST_WAY + turn
    const [dx, dy, dz] = [Math.sin(way) * Math.cos(raised), Math.sin(raised), Math.cos(way) * Math.cos(raised)]
    let near = Infinity
    for (const o of others) {
      const [x, z] = [o.x - at.x, o.z - at.z]
      const [on, aside] = [x * Math.sin(way) + z * Math.cos(way), Math.abs(x * Math.cos(way) - z * Math.sin(way))]
      // (Whoever stands before them, unless the camera looks down over their head.)
      if (on > 0 && aside < OTHER_SIDE && at.y + Math.tan(raised) * on < o.y + PLAYER_H) near = Math.min(near, on)
    }
    if (near < SIGHT_FROM) return near
    for (let far = SIGHT_FROM; at.y + dy * far < HEIGHT; far += SIGHT_STEP)
      for (const side of [0, SIGHT_SIDE, -SIGHT_SIDE]) {
        const [x, y, z] = [at.x + dx * far + Math.cos(way) * side, at.y + dy * far, at.z + dz * far - Math.sin(way) * side]
        if (this.grid.isKnown(x, z) && this.grid.isBlocked(x - 0.1, y, z - 0.1, x + 0.1, y + 0.2, z + 0.1)) return Math.min(near, far)
      }
    return near
  }
  /** Where the player is, the way they face, and how far the camera is turned; null before the world is there. */
  where() {
    const at = this.room?.out ?? this.me
    return this.me && { x: at!.x, z: at!.z, facing: this.me.facing, turn: this.stage.turning.at }
  }
  /** What the player is in: the place, by its id (the alliance's base is one out of doors too), and the car they drive, by its look; null before the world is there. */
  whereabouts() {
    const { room, me } = this
    if (!me) return null
    const { x, z } = room?.out ?? me
    const place = room ? room.place : !RULES.isBuildable && isInBase(x, z) ? 'alliance' : null
    return { x, z, place, isInside: !!room, look: (this.wheel && this.cars.get(this.wheel.id)?.look) ?? null }
  }
  /** The room the player is in, as it is now; null: they are out on the land. */
  roomNow(): RoomNow | null {
    const { room, me } = this
    // (On the way in or out they are not in it, or not any more.)
    if (!room || !me || !isAmongRooms(me.x, me.z) || slotAt(me.x, me.z) !== room.slot) return null
    const robots = [...this.robots.values()].filter((z) => isAmongRooms(z.x, z.z) && slotAt(z.x, z.z) === room.slot).map(({ x, z }) => ({ x, z }))
    return { plan: room.plan, slot: room.slot, isIdle: this.isIdle, to: this.leadsTo, me: { x: me.x, z: me.z, facing: me.facing }, robots }
  }
  /** Where the player last fell; null: they have not, or have been back there since. */
  get fellAt() {
    return this.own.fellAt
  }
  /** The player's own level. */
  get level() {
    return levelOf(this.own.xp).level
  }
  /** The place marked on the map; null: none, or they have come there. */
  get mark() {
    return this.own.mark
  }
  /** The building they have their home in. */
  get flat() {
    return this.own.flat
  }
  /** The errand they are on, or their work, given up. */
  quit(what: 'errand' | 'work') {
    this.link.send({ t: 'quit', what })
  }
  setMark(at: { x: number; z: number } | null) {
    this.own = { ...this.own, mark: at }
    this.link.send({ t: 'mark', at })
  }
  /** Tells, with every picture, where on the page the marked place is, or the way to it, and how far (m); null: none to show. `clearingOf` is asked now and then what of the page is clear for it, so far from there. Until the answer is called. */
  followMark(hear: NonNullable<Play['wayHeard']>, clearingOf: NonNullable<Play['clearingOf']>) {
    this.wayHeard = hear
    this.clearingOf = clearingOf
    return () => void (this.wayHeard = this.clearingOf = this.clearing = null)
  }
  /** The way they are led along, all that is left of it; null: none. */
  get route() {
    return this.navigation.line
  }
  /** Another with each other way. */
  get routeIs() {
    return this.navigation.version
  }
  /** How far it is to the next turn (m). */
  get leftToTurn() {
    return this.navigation.left
  }
  /** The cars that stand about: the way goes round them. */
  private standing = () => [...this.cars.values()].filter((c) => c.id !== this.wheel?.id && !c.harm.isFallen && (c.harm.isWreck || c.harm.driver === 'out' || c.harm.driver === 'dead') && Math.abs(c.v) < 0.5)
  private isAsMade = (x: number, z: number) => {
    const c = chunkOf(x, z)
    return !this.changed.has(c) && !this.scars.has(c)
  }
  private get driven() {
    return { grid: this.grid, wrecks: this.standing, isAsMade: this.isAsMade }
  }
  /** Where the pin that leads the way is: on the place, or, out of sight, at the edge of what of the page is clear, on the way there from the player. */
  private tellWay() {
    if (!this.wayHeard) return
    const to = this.room ? this.wayInRoom() : this.wayToMark()
    const now = performance.now()
    if (to && !(now - (this.clearing?.at ?? -Infinity) < CLEARING_EVERY_MS)) this.clearing = { ...this.clearingOf!(to.far), at: now }
    if (!to) return this.edge.clear(), this.wayHeard(null)
    const { x, z } = this.me!
    const at = this.edge.place(to.of, to, this.stage.toPage(x, this.seen.y, z), this.clearing!, now)
    // (Led along the streets, only the place itself, once it is seen: not towards it over the houses.)
    const isThere = Math.hypot(at.x - to.x, at.y - to.y) < 1
    this.wayHeard(!isThere && !this.room && this.navigation.isOnTheWay ? null : { ...at, far: to.far })
  }
  private wayToMark() {
    const { mark } = this
    const me = this.where()
    return mark && me && { of: `${mark.x} ${mark.z}`, ...this.stage.toPage(mark.x, this.seen.y, mark.z), far: Math.hypot(mark.x - me.x, mark.z - me.z) }
  }
  /** The same of what they are led to in a room: over the thing itself. */
  private wayInRoom() {
    const { leadsTo, room, me } = this
    const at = leadsTo && this.stage.thingOnPage(leadsTo.id)
    // (Lit, it has its name there.)
    if (!at || this.lit?.id === leadsTo.id) return null
    return { of: leadsTo.id, x: at.x, y: at.top, far: farFromThing(leadsTo, room!.slot, me!) }
  }
  /** Where the robots near the player are. */
  robotsNear(r: number) {
    const at = this.where()
    return at ? [...this.robots.values()].filter((z) => Math.hypot(z.x - at.x, z.z - at.z) < r).map(({ x, z }) => ({ x, z })) : []
  }
  /** A square as it is, as far as is known here; as the land began, while what it is now has not come. */
  private cellsKnown = (c: number): Uint16Array | null => {
    if (this.grid.has(c)) return this.grid.chunk(c)!
    if (!this.land || this.land.parts?.isReady(c) === false) return null
    const packed = this.changed.get(c)
    return packed ? unpackChunk(packed) : this.land.chunk(c)
  }
  /** What has changed and is not known, wanted for the map. */
  private askForMap(now: number) {
    if (now - this.mapAskedAt < MAP_ASK_EVERY_MS) return
    this.mapAskedAt = now
    const me = this.me!
    for (const [c, packed] of this.changed) {
      if (packed || this.grid.has(c)) continue
      const [x, z] = cornerOf(c)
      if (this.isMapOpen || Math.hypot(x + CHUNK / 2 - me.x, z + CHUNK / 2 - me.z) < Math.max(MAP_NEAR, this.mapSeenR)) this.wanted.add(c)
    }
  }

  /** The parts of the land about the player come, and others go; in a room, those about the door they went in by stay. */
  private askParts() {
    const { me, land, look } = this
    if (!me || !land?.parts) return
    if (isLand(me.x, me.z)) this.outside = { x: me.x, z: me.z }
    land.parts.tend([me, this.outside ?? me, look ?? me, this.far?.told ?? me], (part) => {
      if (this.land !== land) return
      this.map.touchNew(me.x, me.z)
      if (this.doors.some((d) => landPartAt(d.x, d.z) === part)) this.lightDoors()
    })
  }
  /** Asks for the squares missed, and forgets those far off. */
  private askLand(now: number) {
    this.askParts()
    const ask = [...this.wanted].filter((c) => now - (this.askedAt.get(c) ?? -Infinity) > ASK_AGAIN_MS).slice(0, ASK_MAX)
    this.wanted.clear()
    if (ask.length) this.link.send({ t: 'look', chunks: ask })
    for (const c of ask) this.askedAt.set(c, now)
    if (this.grid.held < HELD_MAX) return
    const me = this.me!
    this.grid.free((c) => {
      const [x, z] = cornerOf(c)
      // (All the way to where they look, too: what stands there may stop a shot.)
      const k = Math.max(0, Math.min(1, ((x - me.x) * this.aside.x + (z - me.z) * this.aside.z) / (this.aside.x ** 2 + this.aside.z ** 2 || 1)))
      const isFar = Math.min(Math.hypot(x - me.x - this.aside.x * k, z - me.z - this.aside.z * k), Math.hypot(x - this.seen.x, z - this.seen.z)) > FORGET_FAR
      if (isFar && this.changed.has(c)) this.changed.set(c, null)
      return isFar
    })
  }

  /** A thing on its way out of whoever fell: up and over to where it lies, slower and slower along the ground. */
  private hopOn(d: DropHere, hop: NonNullable<DropHere['hop']>, dt: number) {
    hop.s += dt
    const left = Math.exp(-hop.s * HOP_K)
    const y = hop.y + HOP_V * hop.s - (HOP_G / 2) * hop.s ** 2
    d.model.position.set(d.x + (hop.x - d.x) * left, Math.max(d.y + 0.05, y), d.z + (hop.z - d.z) * left)
    if (y < d.y && !hop.isDown) (hop.isDown = true), this.sound(dropSound(d.kind), d.x, d.y, d.z)
    if (y < d.y && left < 0.01) (d.hop = null), (d.lainS = 0)
  }
  /** One of them is right against the player. */
  private isBeset(me: { x: number; y: number; z: number }) {
    for (const z of this.robots.values()) if (Math.hypot(z.x - me.x, z.z - me.z) < HELD_R && Math.abs(z.y - me.y) < 1.2) return true
    return false
  }
  /** Carried on by what has thrown them, and out of any car that has come into them, where there is room. */
  private shoved(dt: number, boxes: Boxes) {
    const me = this.me!
    const go = (x: number, z: number) => {
      const n = Math.max(1, Math.ceil(Math.hypot(x, z) / 0.2))
      for (let i = 0; i < n; i++) for (const [mx, mz] of [[x / n, 0], [0, z / n]]) if (!isBlockedAt(this.grid, boxes, me.x + mx, me.y + 0.02, me.z + mz)) (me.x += mx), (me.z += mz)
    }
    const { thrown } = this
    if (thrown.x || thrown.z) {
      go(thrown.x * dt, thrown.z * dt)
      const left = Math.exp(-dt * THROWN_K)
      const isOver = Math.hypot(thrown.x, thrown.z) < 0.3
      this.thrown = isOver ? { x: 0, z: 0 } : { x: thrown.x * left, z: thrown.z * left }
      // (Beside their way now, there may be something between.)
      if (isOver && this.errand && 'thing' in this.errand) Object.assign(this.errand, { way: this.wayToUse(this.errand.thing) ?? [], stuckS: 0 })
    }
    // (It goes over one who lies there.)
    if (this.isFloored || this.fallen) return
    for (const c of this.cars.values()) {
      if (Math.abs(c.x - me.x) > 4 || Math.abs(c.z - me.z) > 4) continue
      const out = outOfCar(me, PLAYER_R, PLAYER_H, c)
      if (out) go(out.x, out.z)
    }
  }
  private turnCars(dt: number) {
    const me = this.me!
    const near = 1 - Math.exp(-dt * 10)
    for (const c of this.cars.values()) {
      // (Their own is moved here: driveOn.)
      if (c.id === this.wheel?.id) {
        this.stage.outline(c.model, 'own')
        this.turnHarm(c, dt)
        continue
      }
      // (Driven on between two words of the server, so it is not always behind where it is.)
      const [onX, onZ] = [Math.sin(c.tf) * c.v * dt, Math.cos(c.tf) * c.v * dt]
      c.tx += onX
      c.tz += onZ
      c.x += onX
      c.z += onZ
      Object.assign(c, { x: toward(c.x, c.tx, near), y: toward(c.y, c.ty, near), z: toward(c.z, c.tz, near), facing: turnTo(c.facing, c.tf, near), tilt: toward(c.tilt, c.tt, near) })
      if (Math.hypot(c.tx - c.x, c.tz - c.z) > 8) Object.assign(c, { x: c.tx, y: c.ty, z: c.tz, facing: c.tf })
      this.putCar(c, dt)
      const rider = isRidden(c) && c.harm.who && this.players.get(c.harm.who)
      if (rider) this.stage.carry(rider.model, c.model)
      this.stage.outline(c.model, !isRidden(c) && this.isRunning(c) && Math.hypot(c.x - me.x, c.z - me.z) < CAR_OUTLINE_R ? 'foe' : null)
      this.turnHarm(c, dt)
    }
    this.hears.cars([...this.cars.values()].flatMap((c): CarHeard[] => {
      const [isOwn, isRunning, far] = [c.id === this.wheel?.id, this.isRunning(c), Math.hypot(c.x - me.x, c.z - me.z)]
      const isRolling = Math.abs(c.v) > ROLL_V[0] && far < TYRES_FAR
      if (!isRunning && !isRolling) return []
      const { id, look, v } = c
      const isBraking = c.model.userData.braking.isLit
      const on = isRolling && groundAt(this.grid, c, this.stage.sky.white.value, this.stage.sky.now.rain)
      const isPulling = isOwn ? this.isPulling : !isBraking && Math.abs(v) > 1
      // (Those the city's people drive brake as they always do, and never skid.)
      const tyres = on ? tyresOf({ v, far, on, isBraking: isBraking && c.harm.driver === 'player', steer: isOwn ? this.wheel!.steer : 0, look, isPulling }) : QUIET
      return [{ id, look, v, at: c, isOwn, isRunning, isPulling, tyres }]
    }))
  }
  /** How much of the city lies between the player and a sound. */
  private veilOf = (at: Place) => veilBetween(this.grid, this.me!, at)
  /** Whether its engine runs: with someone in it, until it burns; the player's own, as long as it has fuel. */
  private isRunning = ({ id, look, harm }: CarHere) => (isDriven(harm) || harm.driver === 'player') && !harm.isWreck && !harm.burnS && !goesByLegs(look) && (id !== this.wheel?.id || this.fuel > 0)
  /** `told`: the players whose level and health are told, whom no robot's lie over. */
  private turnRobots(dt: number, told: ToldHere[]) {
    const isDark = !this.room && dayAt(this.now) < DARK_DAY
    const near = 1 - Math.exp(-dt * 11)
    const people = [...(this.fallen ? [] : [this.me!]), ...[...this.players.values()].filter((p) => !p.isDown)]
    this.voices.pass(dt, this.me!)
    for (const z of this.robots.values()) {
      const [fromX, fromY, fromZ] = [z.x, z.y, z.z]
      glide(z, dt)
      z.facing = turnTo(z.facing, z.tf, near)
      if (Math.hypot(z.tx - z.x, z.tz - z.z) > 6) Object.assign(z, { x: z.tx, y: z.ty, z: z.tz })
      if (z.under) drawnUnder(z, this.dragged(z.under, z.model, dt))
      z.redS = Math.max(0, z.redS - dt)
      stepOn(z, Math.min(Math.hypot(z.x - fromX, z.z - fromZ), 6 * dt), dt)
      const isAfter = !z.model.userData.motion.isFloored && (z.blowS > 0 || people.some((p) => { const [dx, dz] = [p.x - z.x, p.z - z.z]; const far = Math.hypot(dx, dz); return far < AFTER_R && dx * Math.sin(z.facing) + dz * Math.cos(z.facing) > far * 0.6 }))
      z.isAfter = toward(z.isAfter, isAfter ? 1 : 0, 1 - Math.exp(-dt * 6))
      if (isAfter && this.me && Math.hypot(this.me.x - z.x, this.me.z - z.z) < AFTER_R) this.beset = performance.now()
      z.blowS -= dt
      this.voices.turn({ id: z.id, kind: z.kind, x: z.x, y: z.y, z: z.z, v: dt ? Math.hypot(z.x - fromX, z.z - fromZ) / dt : 0, stride: z.stride, isAfter, isCalling: !!z.isCalling }, dt)
      this.poseRobot(z, speedOf(z, fromX, fromY, fromZ, dt), dt)
      this.comeDown(z.model)
      this.stage.outline(z.model, Math.hypot(z.x - this.me!.x, z.z - this.me!.z) < OUTLINE_R ? (isDark ? 'foeInDark' : 'foe') : null)
      z.barS -= dt
      const far = Math.hypot(z.x - this.me!.x, z.z - this.me!.z)
      if (z.barS > 0 || far < OVERHEAD_R) {
        z.bar ??= new Overhead(this.word(''))
        const { h, health } = robotOf(z.kind, z.level)
        z.bar.tell({ level: z.level, health: z.health / health, isHard: isHard(z.level, this.level) })
        const { x, y } = this.stage.toPage(z.x, (z.drawnY ?? z.y) + h + 0.2, z.z)
        this.putWord(z.bar.at, x, y)
        told.push({ bar: z.bar, x, y, far, isFirst: z.barS > 0 })
      } else if (z.bar) z.bar.remove(), (z.bar = null)
    }
    const clear = clearOf(told)
    for (const one of told) one.bar.show(clear.has(one), one.isFirst)
    for (const z of [...this.dead]) {
      z.deadS! += dt
      this.stage.outline(z.model, null)
      z.redS = Math.max(0, z.redS - dt)
      // (Thrown on by the blow that ended it.)
      Object.assign(z, { x: toward(z.x, z.tx, near), z: toward(z.z, z.tz, near) })
      this.poseRobot(z, STILL, dt)
      this.comeDown(z.model)
      const sunk = Math.max(0, z.deadS! - DEAD_S) / SINK_S
      // (Smoke, thinner and thinner, from where it was hit.)
      const { h } = robotOf(z.kind, z.level)
      if (z.model.visible && z.deadS! < SMOKES_S && Math.random() < dt * 5 * (1 - z.deadS! / SMOKES_S)) this.effects.fume(z.x, z.y + 0.35, z.z, 0.6, 0.45)
      z.model.position.y -= sunk * Math.max(0.6, h * 0.75)
      if (sunk < 1) continue
      this.takeOff(z.model)
      this.dead.splice(this.dead.indexOf(z), 1)
    }
  }
  private poseRobot(z: RobotHere, v: Speed, dt: number) {
    z.model.position.set(z.x, z.under ? z.y : this.standOf(z, dt), z.z)
    this.stage.move(z.model, { facing: z.facing, ...v, stride: z.stride, step: z.step, leap: 0, isAfter: z.isAfter, deadS: z.deadS }, dt)
    this.stage.redden(z.model, z.redS > 0, 0, isOut(z.deadS))
  }

  /** What slows the player for the moment, by what they do and what is by them; swimming, which `walk` sees to, apart. */
  private get slowing(): Part[] {
    const { me, own } = this
    return [
      ...(own.isLoaded ? [[CRATE, WORK.pace - 1] as const] : []),
      ...(me && this.usedBy(me.id) ? [[USING, CONSUMING.pace - 1] as const] : []),
      ...(me && this.isBeset(me) ? [['weat.fact.beset', HELD_K - 1] as const] : []),
    ]
  }
  /** (What the world says of the wire comes too late for who runs into it.) */
  private get effectsHere() {
    return withWire(this.own.effects, !!this.me && isInWire(this.grid, this.me))
  }
  /** What keeps the player from running now; nothing: they may. */
  get stopsRunning(): Key[] {
    return [...runStops(this.effectsHere, this.stamina), ...(this.own.isLoaded ? [CRATE] : []), ...(this.me && this.usedBy(this.me.id) ? [USING] : [])]
  }
  /** How many times as fast as of themselves they go now. */
  get paceNow(): Stat {
    const isWet = !!this.me && isWetAt(this.grid, this.me.y)
    return this.paceBy(isWet ? [...this.slowing, ['weat.fact.swimming', SWIM_K - 1]] : this.slowing)
  }
  private paceBy = (now: Part[]) => pace({ ...this.own, effects: this.effectsHere }, this.stamina.left, now)
  /** So much health comes back to them in a second now, or goes. */
  get healingNow(): Stat {
    return healing({ ...this.own, effects: this.effectsHere }, healsIn(this.room?.plan, this.resting?.how))
  }
  /** How many times as fast stamina comes back where the player is. */
  get restsHere() {
    return this.room?.plan.rests ?? 1
  }
  get isHome() {
    return !!this.room?.plan.isPrivate
  }
  private tire(gait: Gait, dt: number) {
    const was = this.stamina.left
    if (this.resting?.how === 'sleep') return sleepOn(this.stamina, this.resting.s, dt), this.hears.stamina(this.stamina)
    if (this.resting?.how === 'sit') sitOn(this.stamina, dt)
    if (this.being.isTireless) return
    const bike = this.isTreading && this.ridden
    if (bike) exert(this.stamina, rideEffort(bike, this.wheel!.v, this.wheel!.tilt, this.fuel) * dt * stepEffort(this.own).value)
    else spend(this.stamina, gait, dt, rest(this.own, this.restsHere).value, stepEffort(this.own).value)
    if (this.stamina.left !== was) this.hears.stamina(this.stamina)
  }

  /** The time on the earth, as the server has it (ms). */
  get earthNow() {
    return Date.now() + this.aheadMs
  }
  /** The time day and night go by (ms). */
  private get now() {
    return this.clock === null ? this.earthNow : timeAt(this.earthNow, this.clock)
  }

  /** A machine has come into them: along with it, or up onto it. */
  private pushOut(boxes: Boxes) {
    const me = this.me!
    for (const b of boxes) {
      const m = this.tablets.get(b.id)!.machine!
      if (!(b.x < me.x + PLAYER_R && b.x + 1 > me.x - PLAYER_R && b.z < me.z + PLAYER_R && b.z + 1 > me.z - PLAYER_R && b.y < me.y + PLAYER_H && b.y + b.h > me.y + 0.02)) continue
      const [x, z] = [me.x + m.dx * 1.2, me.z + m.dz * 1.2]
      if (!isBlockedAt(this.grid, boxes, x, me.y + 0.02, z)) return Object.assign(me, { x, z })
      const top = floorAt(this.grid, boxes, me.x, me.z, me.y + 2.2).y
      if (top > me.y && !isBlockedAt(this.grid, boxes, me.x, top, me.z)) return Object.assign(me, { y: top })
    }
  }

  /** The name of what lies on the ground, over all that is said of the thing at hand where they would meet. */
  private nameDrop(d: DropHere) {
    const { x, y } = this.stage.toPage(d.x, d.y + 0.75, d.z)
    this.putWord(d.label, x, y)
    const said = [this.litName, this.wayOut, ...[...this.pins.keys()].flatMap((e) => [...e.children])].filter((e) => !!e && (e as HTMLElement).style.visibility !== 'hidden')
    if (!said.length || d.label.style.visibility === 'hidden') return
    const up = upClear(d.label.getBoundingClientRect(), said.map((e) => e!.getBoundingClientRect()).filter((b) => b.width), NAMES_APART_PX)
    if (up) this.putWord(d.label, x, y - up)
  }

  /** Words that would lie over each other, one over another. */
  private rowsUp(rows: Raised[], dt: number) {
    raised(rows.map(({ row, x, y }) => ({ ...row, x, y }))).forEach((up, i) => {
      const { row, word, x, y } = rows[i]
      row.up = row.up === null ? up : row.up + (up - row.up) * Math.min(1, dt * ROW_UP_K)
      this.putWord(word, x, y - row.up)
    })
  }
  private setWord(e: HTMLElement, x: number, y: number, z: number) {
    const p = this.stage.toPage(x, y, z)
    this.putWord(e, p.x, p.y)
  }
  /** At a point of the page: over it. */
  private putWord(e: HTMLElement, x: number, y: number) {
    e.style.visibility = x < -80 || y < -40 || x > this.page.w + 80 || y > this.page.h + 40 ? 'hidden' : 'visible'
    e.style.transform = `translate(${wholePixel(x)}px, ${wholePixel(y)}px) translate(-50%, -100%)`
  }

  /** Where the player is, for a report of a problem. */
  about() {
    const me = this.me
    return me ? { at: [me.x, me.y, me.z].map((v) => +v.toFixed(1)).join(' '), players: this.countPlayers(), triangles: this.stage.triangles } : {}
  }
}

/** The land as it is played on; `hears`: how much of its file has come (0 to 1). */
const landed = (hears: (share: number) => void) => fetch(LAND_URL).then((answer) => landFrom(counted(answer, hears), (url) => fetch(url))).then((land) => (RULES.isBuildable ? land : survivorsLand(land)))
/** What someone is seen to strike with. */
const strikesWith = ({ userData: { held } }: PersonModel): GearKind | null => (held === 'crate' ? null : held)
export const NOTHING: Own = { gender: null, look: null, surgery: null, bag: {}, bombs: 0, health: 100, heldBy: null, pack: [], hand: 0, coins: 0, effects: {}, spans: {}, powers: {}, worn: {}, fellAt: null, mark: null, errand: null, job: null, isLoaded: false, flat: null, xp: 0, points: {} }

/** How far over a thing its name is (px); and in it the key that uses it, where there is a keyboard. */
const NAME_OVER_PX = 6
/** And how far apart two names are at the least (px). */
const NAMES_APART_PX = 4
const MATE = '!text-channel-team'
/** How long whoever asks one to be friends waits for the server (ms). */
const ASK_WAIT_MS = 8000
/** Robots and people so near are outlined where a building seen through covers them; and cars on their way, that come faster (m). With less daylight than so much (sun.ts `dayAt`), the robots are wherever they stand. */
const OUTLINE_R = 10
const CAR_OUTLINE_R = 20
const DARK_DAY = 0.3
const PRESSED_LABEL = `${LABEL} ${REACH} pointer-events-auto group-data-keyed/words:pointer-events-none`
const KEY_OF_NAME = `${KEY} ml-1.5 hidden group-data-keyed/words:inline-block`
/** What was lost, over who lost it. */
const LOSS = 'text-[22px] font-bold leading-none tabular-nums text-danger pixel-outline [--outline:var(--harm-edge)]'
/** What a player says: over them, with a point to it, and no longer than four lines (all of it is in the chat). */
const SPEECH = `z-10 w-max max-w-60 !whitespace-normal ${GROUND} pixel-tail px-3 py-1.5 text-[15px] leading-5`
const SPEECH_TEXT = 'line-clamp-4 wrap-anywhere'
const BUBBLE = `max-w-60 !whitespace-normal ${GROUND} px-3 py-1.5 text-[15px] leading-5 w-max`
/** What a blow of the player's takes off one of them; what they gain by it; what they pick up. */
const BLOW = 'text-[17px] font-bold leading-none tabular-nums text-foreground pixel-outline [--outline:var(--word-edge)]'
const timesText = (n: number) => (n > 1 ? ` ×${n}` : '')
/** And one that did twice the harm, before all else that is told; and what a wound goes on doing. */
const CRITICAL = 'z-20 text-[26px] font-bold leading-none tabular-nums text-critical pixel-outline [--outline:var(--critical-edge)]'
/** One struck coming down from a jump. */
const LEAPT = 'text-[24px] font-bold leading-none tabular-nums text-highlight pixel-outline [--outline:var(--word-edge)]'
const WOUND = 'text-[14px] font-bold leading-none tabular-nums text-wound pixel-outline [--outline:var(--harm-edge)]'
const COINS = 'text-[20px] font-bold leading-none tabular-nums text-coins pixel-outline [--outline:var(--coins-edge)]'
const LEVEL = 'text-[20px] font-bold leading-none tabular-nums text-highlight pixel-outline [--outline:var(--word-edge)]'
/** What a new level brings. */
const GROWN = 'text-[15px] font-semibold leading-none tabular-nums text-good pixel-outline [--outline:var(--word-edge)]'
const GOT = 'text-[15px] font-semibold leading-none text-foreground pixel-outline [--outline:var(--word-edge)]'
const FULL = 'text-[15px] font-semibold leading-none text-danger pixel-outline [--outline:var(--word-edge)]'
