// What the page and the world on the server say to each other (worker/weat.ts), as JSON.

import type { TaxiDoes } from './driverless'
import type { Said } from '../i18n/keys'
import type { Gave, Goals } from './alliance'
import type { AttributeKind, Points } from './attributes'
import type { BikeKind } from './bikes'
import type { CarHarm } from './carHarm'
import type { CarInfo } from './cars'
import type { Channel } from './chat'
import type { WearPlace, Worn, WornLeft } from './clothes'
import type { CodexEntry } from './codex'
import type { EffectKind, Effects, Powers, Spans } from './effectKinds'
import type { Errand, ErrandsTaken } from './errands'
import type { Working } from './work'
import type { GearKind, Pack } from './gear'
import type { Gender } from './gender'
import type { Look } from './look'
import type { Operation } from './medical'
import type { Economy } from './economy'
import type { ShopNames } from './shopNames'
import type { CarNameEdits } from './carNames'
import type { GunEdits } from './gunEdits'
import type { NumberEdits } from './numbers'
import type { GunKind } from './guns'
import type { Bag } from './kinds'
import type { Piece } from './machine'
import type { Blow } from './motion'
import type { Mood } from './mutter'
import type { Way } from './passage'
import type { Quality } from './quality'
import type { PaperInfo } from './range'
import type { RoomAt } from './rooms'
import type { Rest } from './spots'
import type { TalkKey } from './talk'
import type { FriendAct, FriendNo, FriendsNow, Whom } from '../shared/friends'
import type { TeamNow } from './teams'
import type { Weather } from './weather'
import type { RobotKind } from './robots'
import type { Rises } from './zones'

/** What in a room someone lies or sits on. */
export type RestsOn = { fixture: string; how: Rest }
/** What everyone is told of a player: in the list of who is in the world, and over their head. `healthMost`: how much health they can have; `city`: where they are (cities.ts); null: in none. */
export type Profile = { level: number; healthMost: number; city: string | null }
export type PlayerInfo = { id: string; name: string; x: number; y: number; z: number; facing: number; health: number; /** Fallen, and not yet up again. */ isDown: boolean; /** What they have in hand. */ holds: HeldKind | null; worn: Worn; /** None: one who chose none (look.ts genderOf, lookOf). */ gender?: Gender; look?: Look; /** One of those out of a car (folk.ts), no player. */ isFolk?: true; /** None: they are on their feet. */ on?: RestsOn; /** (Of a player only.) */ profile?: Profile }
/** What felled a player: a bomb, a powder keg, a machine's cannon or a fall, and whose (null: no one's; a fall is that of the machine that dropped them); a robot, of which kind; another player, with what in hand (none: bare hands); a car, or one that blew up; or what they were under (effectKinds.ts). */
export type Cause = { what: 'bomb' | 'powder' | 'cannon' | 'fall' | 'robot' | 'player' | 'car' | 'carBlast' | 'effect'; by: { id: string; name: string } | null; kind?: RobotKind; gear?: GearKind; effect?: EffectKind; /** The last of it was a critical blow. */ is?: 'critical' }
/** The same without whose doing it was: how a robot was killed. (`player`: by one's own hand.) */
export type Means = Omit<Cause, 'by'>
/** A player's life so far: how long (s, while in the world), and what they dug, put down, whom they felled, how many robots, and what those brought in. */
export type Life = { s: number; dug: number; put: number; felled: number; slain: number; coins: number }
export type RobotInfoNow = { id: number; kind: RobotKind; level: number; x: number; y: number; z: number; facing: number; health: number; /** Its siren is on (`robotCalls`). */ isCalling?: true }
export type DropKind = GearKind | 'coins'
/** What is seen in someone's hands: what they have in hand, or a crate they are moving (work.ts). */
export type HeldKind = GearKind | 'crate'
/** Something lying on the ground. `of`: whoever it was on as they fell. */
export type Drop = { id: number; kind: DropKind; n: number; q?: Quality; x: number; y: number; z: number; of?: string; /** When it is gone (ms, the earth's own). */ goesAt: number }
/** A code stone as everyone sees it: whose, whether its code runs, the rules it sets round it, and its machine. */
export type TabletInfo = {
  id: string
  x: number
  y: number
  z: number
  owner: string
  isOn: boolean
  gravity: number
  speed: number
  body: { x: number; y: number; z: number; pieces: Piece[] } | null
}

export type Uses = { t: 'uses'; id: string; kind: GearKind; slot: number; s: number; goneS?: number }

/** Something that happened, told to everyone, in order. */
export type News =
  /** Cells changed: where (grid.ts indexOf) and what they hold now. */
  | { t: 'cells'; cells: [number, number][] }
  /** What explosions have left on the ground of these squares, as it is now (scar.ts), packed. */
  | { t: 'scars'; scars: [c: number, scar: string][] }
  /** A cell struck, or a machine's piece, and not yet out. */
  | { t: 'struck'; x: number; y: number; z: number; cell: number }
  | { t: 'blast'; x: number; y: number; z: number; r: number }
  /** A bomb thrown `from` there comes to rest here. */
  | { t: 'bomb'; id: string; x: number; y: number; z: number; fuse: number; from: [number, number, number] }
  | { t: 'shell'; from: [number, number, number]; to: [number, number, number]; s: number }
  | { t: 'say'; id: string; text: string }
  /** Someone goes through one of the land's doors (`door`: which of them, doors.ts), or through a room's (`slot`), from there (passage.ts). */
  | { t: 'passes'; id: string; way: Way; door?: number; slot?: number; from: [x: number, z: number] }
  | { t: 'came'; player: PlayerInfo }
  | { t: 'went'; id: string }
  /** A player, oneself too, is of another level now, can have more or less health, or is in another city. */
  | { t: 'profile'; id: string; profile: Profile }
  /** A player lost so much health, here (`by`: struck by that player); and, with none left, fell here. */
  | { t: 'hurt'; id: string; x: number; y: number; z: number; damage: number; by?: string; is?: 'critical' }
  | { t: 'died'; id: string; x: number; y: number; z: number; cause: Cause }
  /** They are up again, where they came in; `isFirst`: or in the world for the first time. */
  | { t: 'rose'; id: string; x: number; y: number; z: number; isFirst?: boolean }
  | { t: 'tablet'; tablet: TabletInfo }
  | { t: 'tabletGone'; id: string }
  | { t: 'sheep'; id: string; isHere: boolean; x: number; y: number; z: number }
  | { t: 'weather'; weather: Weather }
  /** Lightning comes down here. */
  | { t: 'bolt'; x: number; y: number; z: number }
  /** A player swings what is in their hand; or has something else in it. */
  | { t: 'swing'; id: string; facing: number; /** Coming down from a jump. */ isLeap?: true }
  /** What came of such a one: it struck something, or its swinger staggers (`SWING.leapStaggerS`). */
  | { t: 'leapt'; id: string; facing: number; isHit: boolean }
  | { t: 'holds'; id: string; kind: HeldKind | null }
  /** A player begins to eat, or put to use, what is in that place of their pack: it takes `s`, `goneS` of it gone already. And it is over: done, or broken off and nothing used up. */
  | Uses
  | { t: 'used'; id: string; isDone: boolean }
  /** A player fires their gun: where each of its pellets ends (x, y, z), and whether its clip flies out, empty (`isClipOut`); or begins to fill the one in that place of their pack, for so long. */
  | { t: 'shoots'; id: string; kind: GunKind; facing: number; ends: [number, number, number][]; /** Its recoil (J), where what is on it makes that another than its kind's. */ recoil?: number; isClipOut?: true }
  | { t: 'reloads'; id: string; slot: number; s: number; /** So many rounds go in; and whether there was none in it. */ n: number; isEmpty?: true }
  /** The guns' numbers have been edited (gunEdits.ts). */
  | { t: 'guns'; guns: GunEdits }
  /** The numbers the functions go by have been edited (numbers.ts). */
  | { t: 'numbers'; numbers: NumberEdits }
  /** A price has changed, or a shop's terms (economy.ts): all of them, as they are now. */
  | { t: 'economy'; economy: Economy }
  /** How far the alliance's goals have come (alliance.ts), and what the model is called. */
  | { t: 'goals'; goals: Goals }
  /** A shop was given another name (shopNames.ts): those of all that have one. */
  | { t: 'shopNames'; names: ShopNames }
  /** The cars' names have been edited (carNames.ts). */
  | { t: 'carNames'; carNames: CarNameEdits }
  | { t: 'wears'; id: string; worn: Worn }
  /** Someone lies down on that thing of the room they are in, or sits down on it; or, null, is up again. */
  | { t: 'settles'; id: string; on: RestsOn | null }
  /** A player is of the other gender now. */
  | { t: 'gender'; id: string; gender: Gender }
  /** A robot comes; is gone (let go, far from all); begins its blow, which lands in `s`; is struck; dies. */
  | { t: 'robot'; robot: RobotInfoNow }
  | { t: 'robotGone'; id: number }
  | { t: 'robotBlow'; id: number; what: Blow; s: number }
  /** A gun of the wall's has fired one shot, which ends there. */
  | { t: 'robotShot'; id: number; to: [number, number, number] }
  /** Its siren is on, for as long as it is after someone; or off. */
  | { t: 'robotCalls'; id: number; is: boolean }
  /** (`is`: struck twice as hard; or it only bleeds, from a blow before. `isStunned`: it stands still for a moment.) */
  | { t: 'robotHurt'; id: number; damage: number; health: number; by: string | null; is?: 'critical' | 'bleeding'; isStunned?: true; isLeap?: true }
  | { t: 'robotDied'; id: number; by: string | null; /** Of one someone killed: how. */ means?: Means }
  /** The papers of a range (range.ts) that are now otherwise: in the room at that place. */
  | { t: 'papers'; slot: number; papers: PaperInfo[] }
  /** One who works in a room holds their gun on someone, for so long (s); or says something to them (staff.ts). */
  | { t: 'aims'; id: string; s: number }
  | { t: 'says'; id: string; what: 'putAway' | 'thanks' | 'getOut' }
  /** One who may be talked to in that room (rooms.ts `giver`) says something to a player, in that tone; `said`: what, if it is there to be read (mutter.ts). */
  | { t: 'talks'; slot: number; fixture: string; to: string; mood: Mood; said?: TalkKey }
  /** The zones (zones.ts) that are up now, all of them. */
  | { t: 'rises'; rises: Rises }
  | { t: 'spray'; from: [number, number, number]; to: [number, number, number]; s: number }
  | { t: 'burst'; x: number; y: number; z: number; r: number }
  | { t: 'drop'; drop: Drop }
  | { t: 'dropGone'; id: number; /** Who has it now. */ by?: string }
  /** A car comes along a road; is gone, far from all; sounds its horn; runs into someone or something here, so fast. */
  | { t: 'car'; car: CarInfo }
  | { t: 'carGone'; id: number }
  | { t: 'honk'; id: number; isLong: boolean }
  /** What a taxi of the machines does now about whoever it is after (driverless.ts). */
  | { t: 'taxi'; id: number; does: TaxiDoes }
  | { t: 'ram'; car: number; x: number; y: number; z: number; v: number }
  /** A car is struck here, and is now so. */
  | { t: 'carHarm'; id: number; harm: CarHarm; x: number; y: number; z: number }
  /** A player (a name) or a robot (a number) is knocked off their feet and thrown, this fast: up again in `s`. */
  | { t: 'knocked'; id: string | number; x: number; z: number; s: number }
  /** They are dragged along under a car; or, `car` null, lie where they are again: up in `s`. */
  | { t: 'under'; id: string | number; car: number | null; s: number }
  /** A player is thrown, this fast; `isLow`: pushed along the ground, by a blow. */
  | { t: 'thrown'; id: string; x: number; z: number; isLow?: boolean }

/** Where everything that moves is: [id, x, y, z, …]. Only what has moved since the last. */
export type Moves = {
  players: [id: string, x: number, y: number, z: number, facing: number, isMoving: 0 | 1, health: number][]
  sheep: [id: string, x: number, y: number, z: number, facing: number][]
  bodies: [id: string, x: number, y: number, z: number][]
  robots: [id: number, x: number, y: number, z: number, facing: number][]
  cars: [id: number, x: number, y: number, z: number, facing: number, tilt: number, v: number][]
}

/** What a player has: only they are told. */
export type Own = /** The work they are on (work.ts). */ Working & { /** Null: not yet chosen, and until then they are not in the world. */ gender: Gender | null; look: Look | null; bag: Bag; bombs: number; health: number; heldBy: string | null; pack: Pack; /** The place in the pack that is in hand. */ hand: number; coins: number; /** The errand they are on, and those taken in a half hour (errands.ts). */ errand: Errand | null; errandsTaken?: ErrandsTaken; /** What they have added to the alliance's goals. */ gave?: Gave; effects: Effects; /** What they are operated on for: till then they do nothing. */ surgery: Operation | null; spans: Spans; powers: Powers; /** The dev panel's: nothing they carry weighs on them. */ hasEndlessLoad?: boolean; worn: Worn; wornLeft?: WornLeft; /** Where they last fell; null: they have not, or have been back there since. */ fellAt: { x: number; z: number } | null; /** The place they have marked on the map, until they come there. */ mark: { x: number; z: number } | null; /** The building they have their home in; null: none yet. */ flat: string | null; /** Their experience, all of it, and the points they have put on their attributes. */ xp: number; points: Points }

/** What a player's own screen tells of how they are (components/WeatPlayer.tsx). */
export type Sheet = Pick<Own, 'health' | 'pack' | 'hand' | 'effects' | 'spans' | 'powers' | 'hasEndlessLoad' | 'worn' | 'wornLeft' | 'xp' | 'points'> & { kg?: number }
/** The same of a mate: of their pack only what is in their hand, and what all of it weighs. */
export type Mate = Sheet & { id: string }

/** The room a player is in, and where on the land its door is; null: they are on the land. */
export type Inside = { room: (RoomAt & { out: { x: number; z: number }; /** Of its range, the papers that are not as they were at first. */ papers?: PaperInfo[] }) | null }

export type FromWorld =
  | { t: 'hello'; you: PlayerInfo; inside: Inside['room']; /** Never here before: at the birthplace. */ isNew: boolean; own: Own; /** All they have met. */ codex: CodexEntry[]; /** Which land it is, and the squares of it (grid.ts chunkOf) that are no longer as it began. */ land: string; changed: number[]; time: number; /** The time on the earth (ms). */ now: number; weather: Weather; players: PlayerInfo[]; tablets: TabletInfo[]; sheep: Moves['sheep']; robots: RobotInfoNow[]; rises: Rises; drops: Drop[]; cars: CarInfo[]; uses: Uses[]; /** The guns' numbers, as edited (gunEdits.ts). */ guns: GunEdits; /** The numbers the functions go by, as edited (numbers.ts). */ numbers?: NumberEdits; /** What all costs (economy.ts). */ economy: Economy; /** How far the alliance's goals have come. */ goals: Goals; /** What the shops are called that were given a name (shopNames.ts). */ shopNames: ShopNames; /** The cars' names, as edited (carNames.ts). */ carNames?: CarNameEdits }
  | ({ t: 'tick'; time: number; news: News[] } & Moves)
  /** Squares asked for (`look`), as they are now, packed; one not among them is as the land began. */
  | { t: 'land'; chunks: [c: number, cells: string, scar?: string][] }
  | ({ t: 'own' } & Own)
  /** What is in the tank of the car they drive, of a full one. */
  | { t: 'fuel'; left: number }
  /** That car is put back where the world has it. */
  | { t: 'carBack'; x: number; y: number; z: number; facing: number; tilt: number }
  /** Met for the first time (codex.ts). */
  | { t: 'met'; entries: CodexEntry[] }
  | { t: 'stamina'; left: number; /** As much as there can be for now. */ most: number; /** And rested. */ full: number; isTired: boolean }
  /** So many coins, or so much of a thing, have come to the player, from there. */
  | { t: 'got'; coins?: number; /** For one of the alliance's goals. */ points?: number; kind?: GearKind; q?: Quality; n?: number; x: number; y: number; z: number }
  /** The player has fallen: how, and the life it ended; and where they will be up again, which is when they ask (`rise`), once their page has that place. */
  | { t: 'fell'; cause: Cause; life: Life; at: { x: number; y: number; z: number } }
  /** The player is put back where the world has them. */
  | { t: 'back'; x: number; y: number; z: number }
  /** The player is in a room now, or, null, out on the land again; and where. */
  | ({ t: 'room'; x: number; y: number; z: number; facing: number } & Inside)
  /** What the thing they use in a room has to show (`act`), for its panel. */
  | { t: 'shows'; fixture: string; what: unknown }
  /** The player lies down in that thing, to sleep or for surgery, or sits down on it; or comes to in it, who will get up at `at`; and is up again: slept until they were rested, or before. */
  | { t: 'rests'; fixture: string; how: Rest; at?: { x: number; z: number } }
  | { t: 'gotUp'; isRested: boolean }
  /** A code stone's code, opened; and again after it is run (`isRun`), with what went wrong. */
  | { t: 'code'; id: string; code: string; owner: string; isOn: boolean; error: string | null; log: string[]; isRun: boolean }
  | { t: 'no'; said: Said }
  /** Said by a player; only those who hear it are sent it. */
  | { t: 'chat'; channel: Channel; id: string; name: string; text: string }
  /** Told in a channel, by no one. */
  | { t: 'note'; channel: Channel; said: Said }
  | ({ t: 'team' } & TeamNow)
  /** The player's friends, as they now are; and what became of asking one (`ask`: as the page numbered it). */
  | ({ t: 'friends' } & FriendsNow)
  | { t: 'befriended'; ask: number; no: FriendNo | null }
  /** One of the player's team is so now: told as it changes, and as either comes into the team. */
  | ({ t: 'mate' } & Mate)
  /** A `ping` answered, with the time it was asked at. */
  | { t: 'pong'; at: number }
  | ({ t: 'error' } & PutOut)

/** Why the world has them no more: they are on another page, an admin has put them out, or banned them (`until`: ms; null: for good). */
export type PutOut = { code: 'replaced' | 'kicked' } | { code: 'banned'; reason: string; until: number | null }

/** What the dev panel asks: heard on a dev machine's server only (worker/weat.ts). */
export type DevAsk =
  /** To stand there, on top of whatever is there. */
  | { do: 'go'; x: number; z: number }
  /** To be well, with all there is to build with; or, where nothing is built, with the best of each sort of gear (bestKit.ts). */
  | { do: 'fill' }
  /** To be hurt by nothing, never tired, never short of rounds, weighed down by nothing, and to walk so many times as fast. */
  | { do: 'be'; isSafe: boolean; isTireless?: boolean; hasEndlessRounds?: boolean; hasEndlessLoad?: boolean; speed: number }
  /** An explosion a few steps ahead, of such a reach. */
  | { do: 'blast'; r: number }
  /** To come under an effect for so long (s), or to be rid of it (null). */
  | { do: 'effect'; effect: EffectKind; s: number | null }
  /** What is in hand made so good. */
  | { do: 'quality'; q: Quality }
  /** To be at the beginning of a level, with all its points to put somewhere. */
  | { do: 'level'; level: number }
  /** A robot of a kind, close by. */
  | { do: 'robot'; kind: RobotKind }
  /** A taxi that drives itself, on a lane near by: the tall one, or the golden one for two. */
  | { do: 'taxi'; isGolden?: boolean }
  /** One on two wheels, a few steps ahead. */
  | { do: 'bike'; kind: BikeKind }

export type CarAim = { car: number; along: number; across: number; high: number; /** How far aside of it the barrel points as it goes off (rad), and up, for each metre. */ aside?: number; lift?: number }

export type ToWorld =
  /** `v`: how fast they go over the ground, evened (m/s). */
  | { t: 'me'; x: number; y: number; z: number; facing: number; isMoving: boolean; isRunning?: boolean; v?: number }
  /** To see squares, those that have changed. */
  | { t: 'look'; chunks: number[] }
  /** A place marked on their map, instead of the one before; null: none. */
  | { t: 'mark'; at: { x: number; z: number } | null }
  /** The errand they are on, or their work, given up. */
  | { t: 'quit'; what: 'errand' | 'work' }
  | { t: 'dig'; x: number; y: number; z: number; body?: string }
  | { t: 'put'; x: number; y: number; z: number; cell: number }
  /** A bomb thrown at a point. */
  | { t: 'bomb'; x: number; y: number; z: number }
  | { t: 'free' }
  /** To come in at one of the roads' places (land.ts `roads`), and again there after each fall. */
  | { t: 'arrive'; road: number }
  | { t: 'rise' }
  /** Stuck where they are: to be put somewhere safe close by. */
  | { t: 'unstick' }
  /** To end their own life: as any other death. */
  | { t: 'endLife' }
  /** Who one is, chosen once (gender.ts, look.ts); the gender of one who has theirs already stays. */
  | { t: 'character'; gender: Gender; look: Look }
  /** The page has loaded what is round the player: they are in the world from now on. */
  | { t: 'here' }
  /** What is in hand swung that way; another place of the pack in hand; one of what is in a place eaten or put to use, which takes its time, and that broken off; moved to another; or laid down. */
  | { t: 'swing'; facing: number }
  /** The gun in hand fired that way; or filled from the pack. */
  | { t: 'shoot'; facing: number; /** The trigger is still held from the shot before. */ isHeld?: true; /** At that place of a car: so far to its front and its left from its middle, and so high. */ aim?: CarAim; /** Up by so much for each metre. */ rise?: number }
  /** Where they look along the gun in hand, far off: what is there is to be here; null: no longer. */
  | { t: 'eye'; at: { x: number; z: number } | null }
  | { t: 'reload' }
  /** The gun in hand held on whoever drives a car, from now on; or on no one (null). */
  | { t: 'aim'; car: number | null }
  /** The car they drive is there, going so fast; and has run into something, that hard, and into that car. `isTrodden`: on two wheels, they tread the pedals, or push. */
  | { t: 'drive'; x: number; y: number; z: number; facing: number; tilt: number; v: number; isTrodden?: true; hit?: { v: number; car: number | null } }
  | { t: 'alight' }
  | { t: 'hand'; slot: number }
  | { t: 'use'; slot: number }
  | { t: 'useStop' }
  /** To get up, from a sleep or a seat. */
  | { t: 'getUp' }
  | { t: 'move'; from: number; to: number }
  | { t: 'discard'; slot: number }
  /** What is in a place of the pack put on; what is worn in a place taken off. */
  | { t: 'wear'; slot: number }
  | { t: 'undress'; place: WearPlace; /** Where in the pack it goes; none, or taken: the first empty place. */ slot?: number }
  /** A point put on an attribute; or, at home, all of them taken back, for coins. */
  | { t: 'improve'; attribute: AttributeKind }
  | { t: 'resetPoints' }
  /** In at the door they are at, or out of the room by its own. */
  | { t: 'enter' }
  /** To live in the flats whose door they are at, and in. */
  | { t: 'claim' }
  | { t: 'leave' }
  /** Something done with the thing in the room they are at (roomActs.ts). */
  | { t: 'act'; fixture: string; ask?: Record<string, unknown> }
  | { t: 'open'; id: string }
  | { t: 'run'; id: string; code: string }
  | { t: 'stop'; id: string }
  | { t: 'raze'; id: string }
  | { t: 'chat'; channel: Channel; text: string }
  /** To ask a player into one's team; to answer whoever has asked; to be out of it. */
  | { t: 'invite'; id: string }
  | { t: 'answer'; id: string; isYes: boolean }
  | { t: 'quitTeam' }
  /** To ask one to be friends, numbered by the page; what else is done with a friend, or with one who has asked or been asked. Heard by worker/weat.ts, not by the world. */
  | { t: 'befriend'; ask: number; whom: Whom }
  | { t: 'friend'; id: string; act: FriendAct }
  /** To be answered at once, for how long the way there and back takes: `at`, the page's own time (ms). Heard by worker/weat.ts, not by the world. */
  | { t: 'ping'; at: number }
  | ({ t: 'dev' } & DevAsk)
