// The world's picture: a 3D scene seen as a strategy game's, from high up at 45 degrees with no perspective, drawn
// small and enlarged by whole pixels, in few colours with ink lines round things. The camera moves by whole pixels
// of that small picture (the rest is made up by moving the canvas), so nothing on the land shimmers as it goes by. It
// turns about what it looks at, any way round (turning.ts).
//
// All light and shade are the scene's: a sun (or moon) with its shadow map, the sky, the lamps, and an explosion's
// own light.

import * as T from 'three'

import { devScene } from '@/shared/devFps'
import type { Shadows, Sharpness } from '@/shared/settings'
import type { PictureQuality } from './autoPicture'
import { FITS } from './bikeFit'
import { bikeParts, isBikePart, seenBike } from './bikeModel'
import { BIKE_LOOKS, bikeLook, bikeOf, BIKES, leanOf, type BikeKind } from './bikes'
import { BikeWheels } from './bikeWheels'
import { carParts, harmedParts, isCarPart, seenHarm } from './carModel'
import { RollingWheels } from './carWheels'
import { turned } from './driving'
import { SKIN_PARS, SKIN_VERTEX } from './carSkin'
import carSkins from './carSkins.png?url'
import { BrakeLamps } from './brakeLamps'
import { type CarHarm, type Driver, unharmed } from './carHarm'
import { BODIES, isTaxi, LOADS, type ParkedCar, taxiLook, type TaxiKind } from './cars'
import type { Worn } from './clothes'
import type { Bathing } from './bathing'
import { BathModel, headOf } from './bathModel'
import { buildingChunk, TINT_MAX, type ChunkModel, type Crown, type Lamp, type Tones } from './chunk'
import type { Door } from './doors'
import { AimLine } from './aimLine'
import { Effects } from './effects'
import { Entrances } from './entrances'
import { Fires } from './fires'
import { RisingLights } from './risingLight'
import { groundOf } from './fine'
import { LeafMaterials } from './foliage'
import { type Grain, grained } from './grain'
import { CHUNK, chunkOf, cornerOf, HEIGHT, isInside, isLand, squaresIn, type Grid } from './grid'
import { figureOf, type Bones } from './figure'
import { type Barrel, barrelIn, holdUp, muzzleOutOf } from './gunHold'
import type { GunKind } from './guns'
import type { Pose } from './falling'
import { GEAR, GEAR_KINDS, type GearKind } from './gear'
import type { DropKind, HeldKind } from './net'
import { gearModel, isGun, isLong } from './gearModel'
import type { As } from './look'
import type { Item } from './hotbar'
import { cellOf, kindOf, sinkOf } from './kinds'
import type { Land } from './land'
import { KeptShadows } from './keptShadows'
import { LampLight } from './lampLight'
import { Lift, type Boarding } from './liftModel'
import { Mirror } from './mirror'
import { BLADES_Y, bladesModel, bombModel, buildCell, Builder, idHash, legModel, itemModel, sheepModel, type Pane } from './model'
import { poweredAt, type Power } from './power'
import { holdOf, Motion, type Going } from './motion'
import { STYLES, styleFrom } from './robotShell'
import { boundsOf, type Piece } from './machine'
import { NORTH_TURN } from './map'
import { personGeometry } from './personModel'
import { BUST_H, BUST_VIEW, BUST_W, bustSitters, type Server } from './bust'
import { imagesOf, picturesOf, pictureTarget, posed, type Sitter } from './pictures'
import { FROM_ABOVE, pictureScene } from './pictureScene'
import { Outside } from './outside'
import { HOME_FLOORS, Ride } from './ride'
import { Gate } from './gateModel'
import { buildRoom, DOOR, DOOR_H, WALL_WAYS } from './roomModel'
import { QUALITY_COLORS, type Quality } from './quality'
import { entryOf, FLOOR_Y, originOf, type Fixture, type RoomPlan, type Side } from './rooms'
import { lookInto, sizeOfRoom, type Clear } from './roomView'
import { harmAt, struckAt, type Fire } from './ruin'
import { Thrown } from './recoil'
import type { Scar } from './scar'
import type { Shelter } from './shelter'
import { SOIL_PARS, SOIL_VERTEX, SOILED } from './soil'
import { lightOf, type SignalLight } from './signals'
import type { ZoneId } from './zones'
import { Sky, SNOW_LIES, SNOW_PARS } from './sky'
import { lossOf } from './taxiEyes'
import { moonlightAt, sunlightAt, wayToSun } from './sun'
import { makeTiles, TILE_GRID, TILE_PX } from './tiles'
import { FIRST_WAY, Turning } from './turning'
import { weatTuning } from './tuning'
import { PLAYER_H } from './walk'
import { ROOF_SINKS, ROOF_SINKS_PARS, Veil, veilIn, VEIL_PARS } from './veil'
import type { SwingDoor } from './swing'
import { PaperModel } from './paperModel'
import { pageInk } from './print'
import { printWith } from './signs'
import type { Paper } from './range'
import { SwingModel } from './swingModel'
import { wreck } from './wreckModel'
import { weaponMark } from './weaponMark'
import { heightThatCounts } from './zoom'
import { isShared, LOOKS, robotBody, robotGeometry, type RobotBody } from './robotModel'
import { ROBOT_KINDS, type RobotKind } from './robots'

const TUNED = weatTuning.values

/** How tall one who stands is on the picture (m), seen from as high as the camera is. */
const STANDS_H = 1.57
/** How fast the picture comes to the zoom asked for (1/s); left alone so long (s), it settles on whole small pixels to a unit. */
const ZOOM_K = 13
const ZOOM_REST_S = 0.18
/** How much larger a small pixel is than it is at first (the screen's pixels), as sharp as the player has chosen; and how wide the shadow map is (texels; with no shadows, as small as it goes). */
const SQUARE_MORE: Record<Sharpness, number> = { low: 1, medium: 0, high: -1 }
const SHADOW_MAP: Record<Shadows, number> = { off: 16, low: 2048, high: 4096 }
/** The shadows as the player has chosen, or, before they have, as suits the device. */
export const shadowsOf = (chosen: Shadows | null) => chosen ?? (matchMedia('(pointer: coarse)').matches ? 'low' : 'high')

/** The shadow map's reach goes by steps (units), so the shadows' edges keep still as the picture zooms. */
const SHADOW_STEP = 8
/** So far past the picture they reach (units): until the picture has gone as far, the shadow map stays where it is, and what stands still is not drawn into it again. As it moves, it goes ahead of the picture by such a share of that. */
const SHADOW_AHEAD = 7
const SHADOW_LEAD = 0.7
const SHADOW_R_MAX = 112
/** How long the drawing of squares may take of a frame (ms): while the picture is covered; of those in it; and of those only a turn of the camera, or a walk, would bring into it. */
const COVERED_BUILD_MS = 26
/** While a lift is ridden: it goes evenly. And while the camera goes far off, which waits for them. */
const RIDING_BUILD_MS = 7
const RUSHED_BUILD_MS = 10
const BUILD_MS = 5
const ROUND_BUILD_MS = 2.5
/** The same for the lamps' light (lampLight.ts): a lamp or two. */
const LAMPS_MS = 1.5
/** Squares this far out of the picture (units) are drawn ahead; so far out of it whichever way the camera is turned, while no others wait; and those farther than that are let go. */
const AHEAD = 10
const ROUND_AHEAD = 24
const LEAVE = 56
/** How far a piece of a wall drawn finer than its cells reaches over them (fine.ts). */
const PIECE_REACH = 6
/** The sky knows the land so far round the player each way (units): half of its own COVER, less a square. */
const COVER_R = 112
const RAISED = Math.PI / 6
/** Before its own picture is taken a robot has gone so long, to stand as it does on its way (s). */
const ROBOT_POSED_S = 1
/** Where light comes from that is not the sun's: the moon's, and an item's own picture's. */
/** Where a person is looked at from, for their picture: before them, a little to a side and over them. */
const PERSON_VIEW = new T.Vector3(0.42, 0.24, 1).normalize()
/** The sun is drawn no lower than this (degrees), and shadows are followed no farther (units): as far as they would be are they no more told apart. */
const SUN_LOW_DEG = 3
const SHADOW_L_MAX = 120
/** Nothing in the picture lies lower (y): shadows fall no farther than to here. */
const LOWEST_Y = 8
/** At its best the sun stands so high (its y); lower, it is let shine so many times as bright at most, as an eye would get used to it. */
const SUN_HIGH = 0.8
const SUN_MORE_MAX = 1.15
const LAMPS = 6
/** The street lamps come on once it is no brighter than this (0 to 1). */
const STREETS_DAY = 0.5
/** The light in a room (rooms.ts): from over it, and from all round; its lamps', and what gives light of itself. */
const ROOM_LIGHTS = {
  bright: { sun: 2.1, sunColor: '#fff8ee', air: 1.9, airColor: '#f3f6fb', groundColor: '#a59c90', lamp: 8, glow: 1 },
  warm: { sun: 1.5, sunColor: '#ffe2ba', air: 1.45, airColor: '#ffeeda', groundColor: '#9a8168', lamp: 12, glow: 1.2 },
  dim: { sun: 0.42, sunColor: '#b7c4ee', air: 0.75, airColor: '#7f8db8', groundColor: '#3b3a4e', lamp: 7, glow: 1.6 },
} as const
/** How much light a window lets in: as much as it is open. */
const openingOf = ({ w, h, open }: Pane) => w * h * open
/** A room is as light by its windows as they are large: wholly so with so much of them open for each square unit of floor. */
const PANES_EACH = 0.035
/** Of the light in a room so lit, what is left when none comes in: from over it and from all round; and what its lamps give by day, when little is left to them. */
const NO_DAY = { sun: 0.3, air: 0.42, lamp: 1 }
const DAY_LAMP = 0.2
/** The colour of the day in a room, from over it and from all round. */
const DAY_COLOR = { sun: '#fff6e8', air: '#e6effa' }
/** What comes in by a window, by each square unit of it, on a clear day: by the lights that are the cars' out on the land. */
const PANE_LIGHT = 9
/** No more than one so large (square units) lights the floor before it: by a larger one the same light comes from more of the wall, which one lamp in its middle cannot do. */
const PANE_MOST = 1.6
const PANE_REACH = 9
const PANE_RAD = 1.15
const ROOM_LAMP_COLOR = '#ffd9a0'
const LAMP_COLOR = '#ffab4f'
/** A fire's light for a lamp's, by night and by day; and how often the nearest are chosen (s). */
const FIRE_NIGHT = 1.5
const FIRE_DAY = 0.36
const FIRE_COLOR = '#ff9c48'
/** What burns farther off than this lights nothing (units); and from so far before that on it fades. */
const FIRE_R = 38
const FIRE_FADES = 8
const CHOOSE_EVERY_S = 0.4
const ROOM_LAMP_REACH = 7
const FROM_CEILING = new T.Vector3(-0.42, 1, 0.3).normalize()
/** How high the middle of a body that lies is (units). */
const BODY_T = 0.11
/** Where on the player it is asked whether a cage hides them (m over their feet). */
const CAGED_AT = [0.2, 0.9, 1.6]
/** The outline of a thing there is something to do with, in small pixels. */
const THING_OUTLINE_PX = 1
const NEAR = 1
const FAR = 380
const CAMERA_FAR = 180

/** What is drawn apart: the land, for what of it is seen through; and the player, for their outline. */
const VEIL_LAYER = 1
/** So many cars light the road before them, so far (m), so wide (rad, to either side), and so brightly. */
const BEAMS = 3
const BEAM_REACH = 22
const BEAM_RAD = 0.48
const BEAM = 150
const BEAM_SOFT = 0.6
const BEAM_COLOR = '#ffe6b8'
/** That of a taxi of the machines, red as its lamps. */
const TAXI_BEAM_COLOR = '#ff2a16'
/** The lamps of one that finds its way no more go on and off once in so long (ms). */
const BLINK_MS = 900
const FIGURE_LAYER = 2
/** The things there is something to do with, in a room or the doors out on the land, each by itself: never drawn but for its outline, and met by the pointer. */
const THING_LAYER = 3
/** Who and what else is outlined where a building seen through covers them, and in what colour (linear): the player's own car as they are, what may harm them, and the other people; and a foe in the dark, in plain sight too. */
const OUTLINES = { own: FIGURE_LAYER, foe: 4, other: 5, foeInDark: 6 } as const
export type Outline = keyof typeof OUTLINES
const FOE = [1, 0.13, 0.07] as const
const OUTLINE_COLORS = { own: [0.2, 0.65, 0.97], foe: FOE, other: [0.4, 0.95, 0.3], foeInDark: FOE } as const
type Apart = Outline | 'thing'
const layerOf = (who: Apart) => (who === 'thing' ? THING_LAYER : OUTLINES[who])
/** What tells them apart in the finished picture, by its alpha: a thing is outlined all round; the player, over all others, wherever anything covers them; a foe in the dark, seen or seen through something; the others, where what is seen through covers them. */
const APART_ALPHAS = { thing: 1, own: 0.9, foeInDark: 0.7, foe: 0.5, other: 0.5 } as const satisfies Record<Apart, number>
/** What they are drawn with. (Whoever is before the player leaves them as they are drawn: they come first, and what they are on is marked.) */
const flatOf = (who: Apart) =>
  new T.MeshBasicMaterial({ color: new T.Color(...OUTLINE_COLORS[who === 'thing' ? 'own' : who]), opacity: APART_ALPHAS[who], blending: T.NoBlending, depthTest: who !== 'thing', stencilWrite: true, stencilRef: 1, ...(who === 'own' ? { stencilZPass: T.ReplaceStencilOp } : { stencilFunc: T.NotEqualStencilFunc }) })
/** How far the player reaches from their middle with what they hold, and their car (m). */
const OWN_R = { figure: 2.4, car: 5 }

/**
 * A tile's colour or relief: the pixel of it that is met, or, by `soft`, the middle of the four round it that a small
 * pixel of the picture covers. (A turn brings every pixel to another place among the tile's: they would sparkle.)
 */
const TILED = /* glsl */ `
uniform float soft;
vec4 tiled(sampler2D tiles, vec2 at) {
  vec2 across = dFdx(at) * .5 * soft, up = dFdy(at) * .5 * soft;
  vec4 one = texture2D(tiles, at);
  if (soft < .01) return one;
  const vec2 grid = vec2(${TILE_GRID.map((n) => n.toFixed(1)).join()}), edge = vec2(${(0.5 / TILE_PX).toFixed(6)});
  vec2 tile = floor(at * grid), low = (tile + edge) / grid, high = (tile + 1. - edge) / grid;
  vec4 sum = vec4(0.);
  for (int i = 0; i < 4; i++) {
    vec2 q = vec2(i < 2 ? -.75 : .75, i % 2 == 0 ? -.25 : .75) * (i < 2 ? vec2(1.) : vec2(.33, -1.));
    sum += texture2D(tiles, clamp(at + across * q.x + up * q.y, low, high));
  }
  return vec4(sum.rgb * .25, one.a);
}`
/** The street lamps of a zone in a square of the land: what of them burns, and whether it does. */
type Street = { zone: ZoneId; lit: T.Mesh; lamps: Lamp[]; isLit: boolean }
/** How a set of the opening's is lit (openingScene.ts): from over it, from all round, and by its lamps; and how bright what gives light of itself is. */
export type SetLight = { sun: number; sunColor: string; air: number; airColor: string; groundColor: string; glow: number; reach: number; lamps: readonly { x: number; y: number; z: number; k: number; color: string }[] }

/** How fast the tiles go soft as the camera turns, and crisp again after (1/s). */
const SOFT_K = 24
const CRISP_K = 9

type Point = { x: number; y: number; z: number }
type Swing = { legs: { mesh: T.Mesh; phase: number }[]; blades: T.Mesh[] }
/** Someone's body, on its bones: what the right is of comes first of its legs and arms. `grip`: what the right hand holds, turned about it. */
type Figure = { mesh: T.SkinnedMesh; bones: Bones; legs: T.Object3D[]; arms: T.Object3D[]; motion: Motion; /** Its bones turned as its motion has them now. */ bend: () => void }
/** Where a crate is held, from where the chest turns (m). */
const LOAD_AT = new T.Vector3(0, -0.06, 0.36)
export type PersonModel = T.Group & { userData: Figure & { grip: T.Group; /** What is carried before the chest. */ load: T.Group; held: HeldKind | null; isPlayer: boolean } }
export type RobotModel = T.Group & { userData: RobotBody }
/** On two wheels: standing it leans so far on its stand, its bars turned so; lying, it is this far over, and so much higher than its wheels (rad, m). How soon it leans, and falls; and faster than `MOUNTED_V` (m/s) its rider's feet are up. */
const STANDS_LEAN = 0.09
const STANDS_STEER = 0.32
const LIES_LEAN = 1.4
const LIES_UP = 0.4
const [LEAN_K, FALL_K, MOUNT_K] = [9, 7, 9]
const MOUNTED_V = 0.7
/** `lamps`, lit by night; `brakes`, as it slows; `seen`: how it was last seen harmed (carModel.ts). */
export type CarModel = T.Group & { userData: { body: T.Mesh; /** On two wheels: none of its own. */ lamps?: T.Mesh; brakes: T.Mesh; /** Its windows, where one sees through them. */ glass: T.Mesh | null; /** Those of its wheels that roll. */ wheels: T.Mesh; rolling?: RollingWheels; /** On two wheels, what moves of it instead; how far it leans to its left (rad); and how far whoever rides it is up on it, a foot off the ground (0 to 1). */ bike?: { kind: BikeKind; moves: BikeWheels; lean: number; k: number; /** Its lamp is lit once it is dark. */ isLit: boolean }; braking: BrakeLamps; /** Where it was put last, and which way: from there it rolls. */ was: { x: number; z: number; facing: number } | null; seen: string; isTaxi: boolean; /** A taxi that finds its way no more (taxiEyes.ts). */ isLost: boolean } }
export type MachineModel = T.Group & { userData: Swing & { pieces: Piece[] } }

/** A mesh, or points, or lines: what has a shape and a material. */
const isDrawable = (o: T.Object3D): o is T.Mesh => 'geometry' in o && 'material' in o
/** A door, by the middle of its foot, so wide and so high, facing `turn` (rad). */
export type DoorAt = { x: number; y: number; z: number; w: number; h: number; turn: number }
const DOOR_T = 0.08
/** From where one comes into a room back to its door (m). */
const EXIT_BACK = 1.13
const doorGeometry = ({ x, y, z, w, h, turn }: DoorAt) => new T.BoxGeometry(w, h, DOOR_T).rotateY(turn).translate(x, y + h / 2, z)
/** A thing longer than that is named where one is at it, not at its middle (m). */
const LONG = 3.2
/** Something there is something to do with: its shape, for its outline, and where it is. `hung`: what of it hangs on a wall, seen only with that. */
type Thing = { mesh: T.Mesh; box: T.Box3; /** Of each of its pieces, where it is several. */ parts?: readonly T.Box3[]; hung?: { mesh: T.Mesh; side: Side } }

export class Stage {
  readonly scene = new T.Scene()
  readonly effects: Effects
  readonly risings: RisingLights
  /** Where a shot of the player's own would go. */
  readonly aimLine = new AimLine()
  /** The ways in that lead somewhere, lit. */
  private entrances: Entrances
  /** What burns, of the squares drawn and of those farther off; those near are chosen anew so often. */
  private fires: Fires
  private burning = new Map<number, Fire[]>()
  /** Cars that burn, or did. */
  private alight = new Map<CarModel, Fire>()
  /** How near a fire is to a place, 0 (none in earshot) to 1 (beside it), and how large. */
  fireNear = (p: { x: number; y: number; z: number }) => this.fires.nearTo(p)
  private choseS = 0
  /** (The world is first seen with north up.) */
  readonly turning = new Turning(NORTH_TURN)
  /** From what is looked at to the camera, and the picture's right and up, in the world, as it is turned now. */
  readonly toCamera = new T.Vector3()
  /** How high over the ground the camera stands (rad): always the same, but in what is seen again (`cut`) and where the opening leads it. */
  private raised = RAISED
  readonly right = new T.Vector3()
  private up = new T.Vector3()
  readonly sky = new Sky(this.right)
  private gl: T.WebGLRenderer
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, NEAR, FAR)
  private target: T.WebGLRenderTarget
  /** The lift they ride (ride.ts), null: none; its scene, and its picture. `isWarming`: the world is drawn all the same, under it, so that nothing of it is drawn for the first time as it is seen. */
  private ride: Ride | null = null
  private lift = new Lift(NEAR, FAR)
  private liftTarget: T.WebGLRenderTarget
  isWarming = false
  private post: T.ShaderMaterial
  private quad = new T.Scene()
  private quadCamera = new T.OrthographicCamera()
  /** The sun; by night, the moon. */
  private sun = new T.DirectionalLight('#ffe9c4', 3.4)
  /** The way to it, and how far a shadow falls for each unit of height (along x and z). */
  private toSun = FROM_ABOVE.clone()
  private casts = { x: 0, z: 0 }
  private kept: KeptShadows
  /** The way to it as it last shone, how large a pixel of its shadow map was, and a place where four of them meet. */
  private shone = { toSun: new T.Vector3(), step: 0, from: new T.Vector3() }
  private air = new T.HemisphereLight('#b9d2f2', '#b09a72', 1.5)
  /** A room's lamps; and out on the land what burns, whose light flickers. (The lamps that stand there: lampLight.ts.) */
  private lamps = Array.from({ length: LAMPS }, () => new T.PointLight(LAMP_COLOR, 0, TUNED.lampReach, 1.6))
  private lampLight = new LampLight(LAMP_COLOR, ROOM_LAMP_COLOR)
  /** What the cars nearest light before them by night. */
  private beams = Array.from({ length: BEAMS }, () => new T.SpotLight(BEAM_COLOR, 0, BEAM_REACH, BEAM_RAD, BEAM_SOFT, 1.1))
  private outside = new Outside()
  private cars = new Set<CarModel>()
  private landMaterial: T.MeshLambertMaterial
  private material: T.MeshLambertMaterial
  /** The same, for what stands on the land. */
  private thingsMaterial: T.MeshLambertMaterial
  /** Someone just struck. */
  /** The bodies' (figure.ts), as they are, and red all over; and what their shadows are drawn with. Their own: a material that goes from what has bones to what has none and back is made ready anew each time. */
  private bodyMaterial: T.MeshLambertMaterial
  private hurtMaterial: T.MeshLambertMaterial
  /** A robot's whose lights are out. */
  private outMaterial: T.MeshLambertMaterial
  /** Those of who has just got up again and shines, each as brightly as they do; and those free for the next. */
  private shining = new Map<T.Object3D, T.MeshLambertMaterial>()
  private shiningFree: T.MeshLambertMaterial[] = []
  private bodyShadow = new T.MeshDepthMaterial()
  private landShadow = new T.MeshDepthMaterial({ side: T.DoubleSide })
  private leaves: LeafMaterials
  private glow = { value: 1 }
  /** How brightly the lamps behind the windows burn. */
  private night = { value: 0 }
  private soft = { value: 0 }
  /** Where the picture's grain lies on the land (grain.ts); and on what goes with the picture itself, the bodies: the player's stays in its middle. */
  private grain: Grain = { value: new T.Vector2() }
  private bodyGrain: Grain = { value: new T.Vector2() }
  /** What hides the player, seen through; whether it is what is drawn now; and the player, seen or not. */
  private veil = new Veil(this.toCamera, this.grain, this.lampLight.uniforms)
  /** How high the ground is in the square asked for last. */
  private ground = { c: -1, y: 0 }
  private isVeil = { value: 0 }
  private figure: { model: PersonModel; x: number; y: number; z: number; isGrounded: boolean } | null = null
  private flats = { own: flatOf('own'), thing: flatOf('thing'), foe: flatOf('foe'), other: flatOf('other'), foeInDark: flatOf('foeInDark') }
  /** The robots, people and cars that are outlined now, and as what. */
  private outlined = new Map<T.Object3D, Outline>()
  private veilTarget: T.WebGLRenderTarget
  /** How deep in the picture the way under the ground that is seen into begins (veil.ts). */
  private wayTarget: T.WebGLRenderTarget
  private wayScene = new T.Scene().add(this.veil.outside)
  private figureTarget: T.WebGLRenderTarget
  private chunks = new Map<number, { land: T.Mesh; things: T.Mesh; leaves: T.Mesh | null; lamps: Lamp[]; crowns: Crown[]; shelters: Shelter[]; signals: { crossing: number; way: 0 | 1; lit: Record<SignalLight, T.Mesh> }[]; streets: Street[] }>()
  /** How bright the day was last (0 to 1). */
  private day = 1
  /** The zones whose street lamps burn by night. */
  powered: ReadonlySet<ZoneId> = new Set()
  private stale = new Set<number>()
  /** Those the sky knows the height of. */
  private covered = new Set<number>()
  private inView: number[] = []
  /** The room looked into, instead of the land. */
  private room: { light: RoomPlan['light']; group: T.Group; walls: { mesh: T.Mesh; side: Side }[]; /** Its door, and the wall that is in. */ door: Gate; doorIn: Side; /** Those within it that swing. */ swings: SwingModel[]; /** The papers of its range. */ papers: PaperModel | null; lamps: [number, number, number][]; mirrors: Mirror[]; baths: BathModel[]; /** Those the most light comes in by first; and how much of the room's light is theirs (0 to 1). */ panes: Pane[]; open: number; /** The bars about who serves there, the box they stand about, and whether they are between the player and the camera now. */ cage: { mesh: T.Mesh; box: T.Box3; hides: boolean } | null } | null = null
  /** A set of the opening's, looked at instead of the land (its things are in the scene by themselves). */
  private set: SetLight | null = null
  /** The room the player is in, put by while something else is seen (`leave`). */
  private left: Stage['room'] = null
  private town: Power = null
  /** Its street lamps have theirs wherever they stand, as before the crisis. */
  private hasStreets = false
  /** The camera has been led somewhere since the last picture. */
  private isLed = false
  /** Fires lit for a scene. */
  private kindled: Fire[] = []
  /** What there is something to do with now, by its id: of the room; or on the land the doors near, and the wreck at hand. */
  private things = new Map<string, Thing>()
  private wreckId: string | null = null
  /** Those that would be, were the camera turned, or moved a little. */
  private round: number[] = []
  /** The square being drawn, a little of it at a time. */
  private drawing: { c: number; steps: ReturnType<typeof buildingChunk> } | null = null
  /** One of each thing there may be, in the scene until it is rehearsed. */
  private samples = new T.Group()
  /** Nobody sees the picture now: there is more time in a frame for the squares. */
  isCovered = false
  /** There is nothing left to draw round there. */
  isResting = false
  private viewed = ''
  private land: Land | null = null
  private scarOf: (c: number) => Scar | null = () => null
  private tones: Tones | null = null
  private mark = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.03, 1, 1.03).translate(0, 0.025, 0)), new T.LineBasicMaterial({ color: '#e0f2fe' }))
  private markMaterials = { here: this.mark.material, far: new T.LineBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.35 }), no: new T.LineBasicMaterial({ color: '#f87171' }) }
  /** What is about to be put down, seen through. */
  private ghost: { cell: number; mesh: T.Mesh } | null = null
  private ghostMaterial: T.MeshLambertMaterial
  private glassMaterial: T.MeshLambertMaterial
  /** Clear glass in a room: who is behind it is seen well. */
  private clearMaterial: T.MeshLambertMaterial
  /** What the cars are painted with (carSkin.ts), once it has come. */
  private skins = { value: new T.Texture() }
  private skinned: Promise<void>
  private sheepGeometry = sheepModel()
  private bombGeometry = bombModel()
  private gear = new Map<DropKind | HeldKind, T.BufferGeometry>()
  /** The guns in full, each made as a player first has it in hand (`hold`). */
  private fullGuns = new Map<HeldKind, T.BufferGeometry>()
  private gearPictures = new Map<GearKind, string>()
  private weaponMarks = new Map<GearKind, string[]>()
  private legGeometry: T.BufferGeometry
  private bladesGeometry: T.BufferGeometry
  /** The canvas's size on the page, a small pixel's in the screen's, and small pixels to a unit. */
  private css = { w: 1, h: 1 }
  private scale = 2
  private sharpness: Sharpness = 'medium'
  /** 0 with no shadows, or 1. (The sun goes on casting them: without, every material would be made anew.) */
  private shadowed = 1
  private dpr = 1
  private unit = 22
  /** The zoom now, the one it is on its way to, and since when that has not changed (s). */
  private zoom = 1
  private zoomTo = 1
  private zoomRestS = 0
  private look = new T.Vector3()
  private shake = 0
  /** How far recoil has thrown the picture (shares of its height); and how far the picture drawn is off by all that shakes it (the world's units). */
  private thrown = new Thrown()
  private off = { right: 0, up: 0 }
  /** Where the camera's whole pixels are counted from, across and up (small pixels), and what the canvas was moved by. */
  private base = { u: 0, v: 0 }
  private rest = { u: 0, v: 0 }
  private untune: () => void
  /** How fast what is in the picture goes, times as fast as it does; and how much of the colour is gone, 0 to 1. */
  pace = 1
  drain = 0
  /** Which of the room's baths someone is in. */
  bath: { id: string; bathing: Bathing } | null = null

  constructor(
    readonly canvas: HTMLCanvasElement,
    private grid: Grid,
  ) {
    printWith(pageInk)
    this.orient()
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.gl.setPixelRatio(1)
    this.gl.info.autoReset = false
    // (The lift's landings, seen through its doors alone.)
    this.gl.localClippingEnabled = true
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = T.PCFShadowMap
    const tiles = makeTiles()
    this.skinned = new T.TextureLoader().loadAsync(carSkins).then(
      (t) => {
        Object.assign(t, { flipY: false, colorSpace: T.NoColorSpace, magFilter: T.LinearFilter, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true })
        this.skins.value = t
      },
      () => {},
    )
    this.landMaterial = this.glowing(new T.MeshLambertMaterial({ map: tiles.color, normalMap: tiles.relief, normalScale: new T.Vector2(0.9, 0.9), vertexColors: true, color: new T.Color(TINT_MAX, TINT_MAX, TINT_MAX) }), 'sampledDiffuseColor.a', 'sampledDiffuseColor.rgb', true)
    this.material = this.glowing(new T.MeshLambertMaterial({ vertexColors: true }), 'vColor.a', 'vColor.rgb')
    this.thingsMaterial = this.glowing(new T.MeshLambertMaterial({ vertexColors: true }), 'vColor.a', 'vColor.rgb', true)
    this.ghostMaterial = this.glowing(new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.75 }), 'vColor.a', 'vColor.rgb')
    this.glassMaterial = this.glowing(new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.55 }), 'vColor.a', 'vColor.rgb')
    this.clearMaterial = this.glowing(new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.12, depthWrite: false }), 'vColor.a', 'vColor.rgb')
    this.bodyMaterial = this.glowing(new T.MeshLambertMaterial({ vertexColors: true }), 'vColor.a', 'vColor.rgb', false, this.bodyGrain)
    this.hurtMaterial = this.glowing(new T.MeshLambertMaterial({ vertexColors: true, emissive: '#ff2418', emissiveIntensity: 0.85 }), 'vColor.a', 'vColor.rgb', false, this.bodyGrain)
    this.outMaterial = this.glowing(new T.MeshLambertMaterial({ vertexColors: true }), '1.', 'vColor.rgb', false, this.bodyGrain)
    for (const m of [this.material, this.thingsMaterial, this.bodyMaterial, this.hurtMaterial, this.outMaterial]) m.shadowSide = T.FrontSide
    // (The far walls of a building too: no thread of sun gets through where two pieces of its near ones meet.)
    this.landMaterial.shadowSide = T.DoubleSide
    this.kept = new KeptShadows(this.gl, this.scene, this.sun)
    this.landShadow.onBeforeCompile = (s) => {
      const { veilAt, veilBuilt } = this.veil.uniforms
      Object.assign(s.uniforms, { veilAt, veilBuilt })
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${ROOF_SINKS_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${ROOF_SINKS}`)
    }
    this.leaves = new LeafMaterials({ white: this.sky.white, cover: this.sky.cover }, this.veil, this.isVeil, { pars: SNOW_PARS, lies: SNOW_LIES }, this.grain, this.lampLight.uniforms)
    this.legGeometry = this.geometryOf(legModel)
    this.bladesGeometry = this.geometryOf(bladesModel)
    this.effects = new Effects((m) => (m.onBeforeCompile = (s) => grained(s, this.bodyGrain, this.lampLight.uniforms)))
    this.risings = new RisingLights()

    this.scene.background = new T.Color('#0f1d27')
    this.sun.castShadow = true
    const isCoarse = matchMedia('(pointer: coarse)').matches
    this.entrances = new Entrances(isCoarse)
    this.fires = new Fires(isCoarse)
    this.sun.shadow.mapSize.setScalar(SHADOW_MAP[shadowsOf(null)])
    this.sun.shadow.camera.near = 0
    this.mark.visible = false
    this.mark.renderOrder = 9
    this.scene.add(this.sun, this.sun.target, this.air, ...this.lamps, ...this.beams, ...this.beams.map((l) => l.target), this.mark, this.aimLine.group, this.effects.group, this.risings.mesh, this.fires.group, this.entrances.group, this.sky.group, this.veil.caps)

    const target = (type: T.TextureDataType) => new T.WebGLRenderTarget(2, 2, { type, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthTexture: new T.DepthTexture(2, 2, T.FloatType) })
    this.target = target(T.HalfFloatType)
    this.veilTarget = target(T.HalfFloatType)
    this.wayTarget = target(T.UnsignedByteType)
    this.veil.uniforms.wayZ.value = this.wayTarget.depthTexture
    this.figureTarget = target(T.UnsignedByteType)
    this.figureTarget.stencilBuffer = true
    Object.assign(this.figureTarget.depthTexture!, { type: T.UnsignedInt248Type, format: T.DepthStencilFormat })
    this.liftTarget = target(T.HalfFloatType)
    // (All of them: with others, the land would take shaders of its own there.)
    for (const l of [this.sun, this.air, ...this.lamps, ...this.beams, ...this.effects.lights, ...this.entrances.lights]) l.layers.enable(VEIL_LAYER)
    this.sky.group.traverse((o) => o instanceof T.Light && o.layers.enable(VEIL_LAYER))
    this.post = new T.ShaderMaterial({ uniforms: { t: { value: this.target.texture }, z: { value: this.target.depthTexture }, veil: { value: this.veilTarget.texture }, veilZ: { value: this.veilTarget.depthTexture }, isLaid: { value: 0 }, share: { value: 1 }, figure: { value: this.figureTarget.texture }, figureZ: { value: this.figureTarget.depthTexture }, outline: { value: 0 }, own: { value: 0 }, ownAt: { value: new T.Vector4() }, ownY: { value: 0 }, covered: { value: 0 }, drain: { value: 0 }, grainAt: this.grain, px: { value: new T.Vector2() }, fog: { value: 0 }, fogColor: { value: new T.Color() }, eye: { value: new T.Vector3() }, across: { value: new T.Vector3() }, up: { value: new T.Vector3() }, toCamera: { value: this.toCamera }, drift: { value: new T.Vector2() } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: POST, depthTest: false, transparent: true })
    this.quad.add(new T.Mesh(new T.PlaneGeometry(2, 2), this.post))
    this.untune = weatTuning.on((k) => {
      if (k === 'playerShare') this.fit()
    })
  }

  /** A material that gives off its own colour where its alpha is under a half, and a lamp's light at night where it is under 1 (tiles.ts); that snow lies on; and, the land's, that is seen through where it hides the player. */
  private glowing(m: T.MeshLambertMaterial, alpha: string, color: string, isLands = false, grain = this.grain) {
    const isLand = alpha.startsWith('sampled')
    m.onBeforeCompile = (s) => {
      grained(s, grain, this.lampLight.uniforms)
      Object.assign(s.uniforms, { glow: this.glow, white: this.sky.white, cover: this.sky.cover, night: this.night, soft: this.soft }, isLands && { ...this.veil.uniforms, veilWay: { value: this.toCamera }, isVeil: this.isVeil })
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.)).xyz;')
      if (isLand) (s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SOIL_VERTEX}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoil = soil;')), (s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SOIL_PARS}`).replace('#include <color_fragment>', `#include <color_fragment>\n${SOILED}`))
      // (A car's body is painted with its pictures; what has none, with its colours alone.)
      if (!isLand) {
        s.uniforms.skins = this.skins
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SKIN_VERTEX}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = aSkin;')
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SKIN_PARS}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = skinned(diffuseColor.rgb);')
      }
      if (isLands && !isLand) for (const k of ['vertexShader', 'fragmentShader'] as const) s[k] = s[k].replace('#include <common>', `#include <common>\n${k === 'vertexShader' ? 'attribute vec2 stem;' : ''} varying vec2 vStem;`)
      if (isLands && !isLand) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvStem = stem;')
      if (isLands) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif (isVeil > .5) gl_FragColor.a = veiled;')
      if (isLand) s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${TILED}`).replace('#include <map_fragment>', 'vec4 sampledDiffuseColor = tiled(map, vMapUv); diffuseColor *= sampledDiffuseColor;').replace('#include <normal_fragment_maps>', 'vec3 mapN = tiled(normalMap, vNormalMapUv).xyz * 2. - 1.; mapN.xy *= normalScale; normal = normalize(tbn * mapN);')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float glow, night;\n${SNOW_PARS}\n${isLands ? VEIL_PARS : ''}`).replace('#include <color_fragment>', `#include <color_fragment>\n${isLands ? veilIn(!isLand) : ''}\n${SNOW_LIES}`).replace('#include <emissivemap_fragment>', isLand ? `float lit = 1. - ${alpha}; totalEmissiveRadiance += lit > .5 ? ${color} * lit * 2.55 * glow : vec3(1., .62, .28) * lit * night;` : `totalEmissiveRadiance += ${color} * (1. - ${alpha}) * 2.55 * glow;`)
      if (isLands) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight -= totalEmissiveRadiance * (1. - powered(vPlace.xz));\n#include <opaque_fragment>')
    }
    m.customProgramCacheKey = () => `${alpha} ${isLands}`
    return m
  }

  private geometryOf(make: (b: Builder) => void) {
    const b = new Builder(4)
    make(b)
    return b.geometry()
  }
  private mesh(g: T.BufferGeometry) {
    const m = new T.Mesh(g, this.material)
    m.castShadow = m.receiveShadow = true
    return m
  }

  // ── The land ──

  /** The land to draw, from the start. */
  setGrid(grid: Grid, land: Land, scarOf: (c: number) => Scar | null = () => null) {
    this.grid = grid
    this.land = land
    this.scarOf = scarOf
    this.tones = land.tones.length ? { all: land.tones, trims: land.trims } : null
    for (const c of [...this.chunks.keys()]) this.drop(c)
    this.stale.clear()
    this.drawing = null
    this.ground = { c: -1, y: 0 }
    this.viewed = ''
  }
  /** The land's ways in that lead somewhere: they are lit, and no others; nor one that `isDark`, into what is shut for now. */
  setEntrances(doors: readonly Door[], isDark?: (d: Door) => boolean) {
    if (!this.tones || !this.land) return
    const still = () => this.entrances.gates.flatMap((g) => g.meshes)
    for (const m of still()) this.kept.remove(m)
    this.entrances.set(this.land, doors.map((d) => (isDark?.(d) ? { ...d, isDark: true } : d)), this.thingsMaterial, VEIL_LAYER)
    for (const m of still()) this.kept.add(m)
    this.kept.touch()
  }
  /** Whether what faces so is seen from the front. */
  isFaced = ({ nx, nz }: { nx: number; nz: number }) => nx * this.toCamera.x + nz * this.toCamera.z > 0
  /** What opens in one of those ways in, by its place among them. */
  frameOf = (door: number) => this.entrances.gates[door]?.frame ?? null
  /** How far each door is open now, by its place among the ways in, or the room's own (0 to 1): the rest are shut. */
  openDoors(open: ReadonlyMap<number | 'room', number>) {
    this.entrances.gates.forEach((g, i) => g.open(open.get(i) ?? 0) && this.kept.touch())
    this.room?.door.open(open.get('room') ?? 0)
  }
  /** A cell changed: its square, and any other whose sides it opens or hides, are drawn again. */
  touch(x: number, z: number) {
    this.veil.touch()
    this.sky.column(this.grid, x, z)
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (isLand(x + dx, z + dz)) this.stale.add(chunkOf(x + dx, z + dz))
    // (A piece of a wall lies over cells of more than one.)
    for (const dx of [-PIECE_REACH, 0, PIECE_REACH]) for (const dz of [-PIECE_REACH, 0, PIECE_REACH]) if (isInside(x + dx, 0, z + dz) && this.land?.isFine(chunkOf(x + dx, z + dz))) this.stale.add(chunkOf(x + dx, z + dz))
  }
  /** What is on a square's ground has changed (scar.ts). */
  touchSquare(c: number) {
    this.stale.add(c)
  }
  /** How high the ground is about a place, as the land was made. */
  private groundAt(x: number, z: number) {
    if (!this.land || !isInside(Math.floor(x), 0, Math.floor(z))) return 0
    const c = chunkOf(x, z)
    if (this.ground.c !== c) this.ground = { c, y: groundOf(this.land.fineOf(c)) }
    return this.ground.y
  }
  /** How far out of the picture a square is (units), with all that stands on it and its shadow: 0, in it. */
  private outOf(c: number) {
    const [x, z] = cornerOf(c)
    const top = this.land?.topOf(c) ?? HEIGHT
    const high = Math.min(Math.max(0, top - LOWEST_Y), SHADOW_L_MAX / Math.hypot(this.casts.x, this.casts.z))
    const reach = (v: T.Vector3) => {
      const shadow = (v.x * this.casts.x + v.z * this.casts.z) * high
      return [Math.min(v.x, 0) * CHUNK + Math.min(v.z, 0) * CHUNK + v.x * x + v.z * z + Math.min(shadow, 0), Math.max(v.x, 0) * CHUNK + Math.max(v.z, 0) * CHUNK + v.x * x + v.z * z + Math.max(shadow, 0)]
    }
    const [left, right] = reach(this.right)
    const [foot, head] = reach(this.up)
    const [u, v] = [this.look.dot(this.right), this.look.dot(this.up)]
    // (A plane's wings reach out of the square it stands in.)
    return Math.max(0, Math.max(left - u - this.camera.right, u - this.camera.right - right, foot - v - this.camera.top, v - this.camera.top - head - top * this.up.y) - (this.land?.wideOf?.(c) ?? 0))
  }
  /** The same, whichever way the camera is turned. (The foot of what is in the picture may be the farther off the taller it is.) */
  private outOfRound(c: number, of: { x: number; z: number } = this.look) {
    return Math.max(0, this.farOf(c, of) - CHUNK * Math.SQRT1_2 - Math.hypot(this.camera.right, this.camera.top / Math.sin(this.raised)) - (this.land?.topOf(c) ?? HEIGHT) / Math.tan(this.raised))
  }
  private farOf(c: number, of: { x: number; z: number } = this.look) {
    const [x, z] = cornerOf(c)
    return Math.hypot(x + CHUNK / 2 - of.x, z + CHUNK / 2 - of.z)
  }
  /** Which squares are in the picture, or nearly, the nearest first; those long out of it are let go. */
  private survey() {
    const at = [Math.round(this.look.x / 4), Math.round(this.look.y / 4), Math.round(this.look.z / 4), Math.round(this.camera.right), Math.round(this.camera.top), Math.round(this.turning.at * 30), Math.round(this.raised * 30), Math.round(this.casts.x * 20), Math.round(this.casts.z * 20)].join()
    if (at === this.viewed) return
    this.viewed = at
    this.inView = []
    this.round = []
    const r = Math.max(this.camera.right, this.camera.top * 2) * 1.5 + HEIGHT * 2 + CHUNK
    for (const c of squaresIn(this.look.x - r, this.look.z - r, this.look.x + r, this.look.z + r)) {
      if (this.outOf(c) < AHEAD) this.inView.push(c)
      else if (this.outOfRound(c) < ROUND_AHEAD) this.round.push(c)
    }
    for (const list of [this.inView, this.round]) list.sort((a, b) => this.farOf(a) - this.farOf(b))
    for (const c of [...this.chunks.keys()]) {
      if (this.outOf(c) > LEAVE && this.outOfRound(c) > LEAVE && !(this.home && !this.outOfRound(c, this.home))) this.drop(c)
      else this.cover(c)
    }
  }
  /** A lane's paper in the room's range (range.ts), as it is now; `isAtOnce`: it is there already, and does not run there. */
  setPaper(lane: number, paper: Paper, isAtOnce = false) {
    this.room?.papers?.set(lane, paper, isAtOnce)
  }
  /** Where the middle of it is now. */
  paperOf = (lane: number) => this.room?.papers?.at(lane)
  /** How far the room's swinging doors are open now (swing.ts). */
  openSwings(doors: readonly SwingDoor[]) {
    this.room?.swings.forEach((m, i) => m.open(doors[i]?.at ?? 0))
  }

  /** Tells the sky how high a drawn square stands, while it is near: of those farther off, there only for their shadows, it has no room to know. */
  private cover(c: number) {
    if (this.isNext) return
    const [x, z] = cornerOf(c)
    const isNear = Math.max(Math.abs(x + CHUNK / 2 - this.look.x), Math.abs(z + CHUNK / 2 - this.look.z)) < COVER_R
    if (!isNear) this.covered.delete(c)
    else if (!this.covered.has(c)) this.covered.add(c), this.sky.square(this.grid, c)
  }
  /** Whether a square is to be drawn, or drawn again; and can be: it and the edges of those round it are known. */
  private isWanting = (c: number) => {
    if (this.chunks.has(c) && !this.stale.has(c)) return false
    const [x, z] = cornerOf(c)
    return [[8, 8], [-1, 8], [CHUNK, 8], [8, -1], [8, CHUNK]].every(([dx, dz]) => !isLand(x + dx, z + dz) || this.grid.isKnown(x + dx, z + dz))
  }
  /** Draws the squares come into view, and those that have changed, the nearest first: for so long at most, a part of one if there is no time for more. */
  private renew() {
    this.isResting = false
    const from = performance.now()
    // (Changed since it was begun: begun again.)
    if (this.drawing && this.stale.has(this.drawing.c)) this.drawing = null
    let isRound = !this.inView.some((c) => c === this.drawing?.c || this.isWanting(c))
    while (performance.now() - from < (this.ride ? RIDING_BUILD_MS : this.isRushed ? RUSHED_BUILD_MS : this.isCovered ? COVERED_BUILD_MS : isRound ? ROUND_BUILD_MS : BUILD_MS)) {
      if (!this.drawing) {
        let c = this.inView.find(this.isWanting)
        isRound = c === undefined
        c ??= this.round.find(this.isWanting)
        if (c === undefined) return void (this.isResting = true)
        this.stale.delete(c)
        this.drawing = { c, steps: buildingChunk(this.grid, c, this.land?.linesOf(c), this.land?.fineOf(c), this.tones, this.land && { chunk: this.land.chunk, fineOf: this.land.fineOf, scarOf: this.scarOf }, this.land?.standsOf?.(c), this.land?.grimeOf?.(c)) }
      }
      const { c, steps } = this.drawing
      const step = steps.next()
      if (!step.done) continue
      this.drawing = null
      this.put(c, step.value)
      const fires = this.land?.firesOf?.(c)
      if (fires?.length) this.burning.set(c, fires)
      this.cover(c)
    }
  }
  /** Has the land round (x, y, z) drawn, a frame's worth of it, before it is looked at: how much of what is seen from there, whichever way the camera is turned, there is by now (0 to 1). */
  prepare(x: number, y: number, z: number, sun: { height: number; azimuth: number }) {
    if (this.room) return 1
    this.look.set(x, y, z)
    this.turnSun(sun)
    this.survey()
    this.renew()
    this.lampLight.step(this.look, this.grid, this.gl, COVERED_BUILD_MS / 2)
    const near = [...this.inView, ...this.round.filter((c) => !this.outOfRound(c))]
    return near.length ? near.filter((c) => this.chunks.has(c)).length / near.length : 0
  }
  /** The same of land that is to be seen next, while something else is: how much of what is in the picture there will be. The land looked at now stays drawn. */
  prepareNext({ x, y, z, zoom, turn, raised }: Point & { zoom: number; turn: number; raised: number }, sun: { height: number; azimuth: number }) {
    const { look, zoom: zoomNow, zoomTo, home, inView, round } = this
    this.look = new T.Vector3(x, y, z)
    this.home = this.set || this.left || this.room ? null : { x: look.x, z: look.z }
    this.zoom = zoom
    this.fit()
    this.orient(turn, raised)
    this.turnSun(sun)
    this.isNext = true
    this.survey()
    this.renew()
    this.isNext = false
    const share = this.drawn
    Object.assign(this, { look, zoom: zoomNow, zoomTo, home, inView, round, viewed: '' })
    this.fit()
    this.orient()
    return share
  }
  private isNext = false
  /** The camera goes far off, to land not drawn yet. */
  isRushed = false
  /** Where it comes back to at once: what is round there stays drawn. */
  home: { x: number; z: number } | null = null
  /** How much of what is in the picture is drawn (0 to 1). */
  get drawn() {
    return this.inView.length ? this.inView.filter((c) => this.chunks.has(c)).length / this.inView.length : 1
  }
  /** Whether all that is in the picture is drawn. */
  get isWhole() {
    return !!this.room || this.inView.length > 0 && this.inView.every((c) => this.chunks.has(c) || this.outOf(c) > 0) && this.lampLight.isDone
  }
  /** The same, whichever way the camera is turned. */
  get isWholeRound() {
    return this.isWhole && this.round.every((c) => this.chunks.has(c) || this.outOfRound(c) > 0)
  }
  private put(c: number, model: ChunkModel) {
    const isChanged = this.chunks.has(c)
    this.clear(c)
    const land = new T.Mesh(model.land, this.landMaterial)
    land.castShadow = land.receiveShadow = true
    land.customDepthMaterial = this.landShadow
    const things = this.mesh(model.things)
    things.material = this.thingsMaterial
    const leaves = model.leaves && this.leaves.mesh(model.leaves)
    for (const m of [land, things, leaves]) if (m) (m.matrixAutoUpdate = false), m.layers.enable(VEIL_LAYER), this.scene.add(m), this.kept.add(m, m === leaves)
    this.kept.came(land)
    this.veil.touch()
    const signals = model.signals.map(({ crossing, way, lit }) => {
      const burning = (light: SignalLight) => {
        const m = new T.Mesh(lit[light], this.material)
        m.geometry.computeBoundingSphere()
        m.visible = m.matrixAutoUpdate = false
        this.scene.add(m)
        return m
      }
      return { crossing, way, lit: { red: burning('red'), yellow: burning('yellow'), green: burning('green') } }
    })
    const streets = model.streets.map(({ zone, lit, lamps }) => {
      const m = new T.Mesh(lit, this.material)
      lit.computeBoundingSphere()
      m.visible = m.matrixAutoUpdate = false
      this.scene.add(m)
      return { zone, lit: m, lamps, isLit: this.isStreetLit(zone, lit) }
    })
    this.chunks.set(c, { land, things, leaves, lamps: model.lamps, crowns: model.crowns, shelters: model.shelters, signals, streets })
    this.lampLight.set(c, this.lampsOf(c), isChanged)
  }
  private drop(c: number) {
    this.lampLight.set(c, [])
    this.clear(c)
  }
  private clear(c: number) {
    const was = this.chunks.get(c)
    if (!was) return
    for (const m of [was.land, was.things, was.leaves, ...was.signals.flatMap((s) => Object.values(s.lit)), ...was.streets.map((s) => s.lit)]) if (m) this.scene.remove(m), this.kept.remove(m), m.geometry.dispose()
    this.chunks.delete(c)
    this.burning.delete(c)
    this.covered.delete(c)
  }

  /** The street lamps burn by night where there is power. */
  private isStreetLit(zone: ZoneId, lit: T.BufferGeometry) {
    const { x, z } = lit.boundingSphere!.center
    return this.day < STREETS_DAY && (this.hasStreets || this.powered.has(zone)) && poweredAt(this.town, x, z) > 0.5
  }
  private lightStreets(day: number) {
    this.day = day
    for (const [c, { streets }] of this.chunks) {
      let isChanged = false
      for (const s of streets) {
        const isLit = this.isStreetLit(s.zone, s.lit.geometry)
        if (isLit !== s.isLit) (s.isLit = isLit), (isChanged = true)
        s.lit.visible = isLit && !this.room && !this.set
      }
      if (isChanged) this.lampLight.set(c, this.lampsOf(c))
    }
  }
  /** The lamps in a square of the land that burn. */
  private lampsOf(c: number) {
    const { lamps, streets } = this.chunks.get(c)!
    return [...lamps, ...streets.flatMap((s) => (s.isLit ? s.lamps : []))]
  }
  /** The traffic lights change, as they are at a time (ms). */
  turnSignals(ms: number) {
    for (const { signals } of this.chunks.values()) for (const { crossing, way, lit } of signals) {
      const now = poweredAt(this.town, lit.red.geometry.boundingSphere!.center.x, lit.red.geometry.boundingSphere!.center.z) > 0.5 ? lightOf(crossing, way, ms) : null
      for (const light of ['red', 'yellow', 'green'] as const) lit[light].visible = !this.room && light === now
    }
  }

  /** What of the town has current; `hasStreets`: its street lamps as well, which else have what the alliance has brought back (`powered`). */
  setPower(power: Power, hasStreets = false) {
    this.town = power
    this.hasStreets = hasStreets
    this.lampLight.uniforms.power.value.set(power?.x ?? 0, power?.z ?? 0, power?.r ?? 0, !power ? 0 : power.is === 'coming' ? 1 : -1)
  }
  /** A set of the opening's is what is seen, so lit; null: the land. */
  setSet(set: SetLight | null) {
    if (!!set !== !!this.set) this.sky.hide(!!set), (this.fires.group.visible = !set), this.kept.touch()
    this.set = set
  }
  /** Fires that burn on the land for a scene, besides its own. */
  kindle(fires: Fire[]) {
    this.kindled = fires
    this.choseS = 0
  }
  /** The room the player is in is put by, for the land or a set to be seen (`isLeft`); and is what is seen again. */
  leave(isLeft: boolean) {
    const room = isLeft ? this.room : this.left
    if (room) {
      room.group.visible = !isLeft
      this.sky.hide(!isLeft)
      this.fires.group.visible = isLeft
      for (const l of this.lamps) l.color.set(isLeft ? LAMP_COLOR : ROOM_LAMP_COLOR)
    }
    this.kept.touch()
    if (isLeft) this.left = this.room, (this.room = null)
    else (this.room = this.left), (this.left = null)
  }
  /** Something built for a scene, that stands still in it from now on, until it is taken down. */
  setUp(what: T.BufferGeometry | T.Mesh, { x, y, z }: Point) {
    const m = what instanceof T.Mesh ? what : this.mesh(what)
    m.position.set(x, y, z)
    this.scene.add(m)
    if (what !== m) this.kept.add(m)
    return m
  }
  takeDown(m: T.Mesh) {
    this.kept.remove(m)
    this.scene.remove(m)
    m.geometry.dispose()
    this.kept.touch()
  }
  /** A room to be looked into; null: the land again, which is kept as it was drawn. */
  setRoom(room: { plan: RoomPlan; slot: number } | null) {
    this.kept.touch()
    if (this.room) this.scene.remove(this.room.group), this.room.group.traverse((o) => o instanceof T.Mesh && (this.kept.remove(o), o.geometry.dispose())), this.room.mirrors.forEach((m) => m.end())
    this.room = this.bath = null
    this.setWreck(null)
    this.setDoors([])
    this.sky.hide(!!room)
    this.fires.group.visible = !room
    this.risings.clear()
    for (const l of this.lamps) l.color.set(room ? ROOM_LAMP_COLOR : FIRE_COLOR)
    if (!room) return
    const { inside, clear, cage: caged, walls, lamps, mirrors: hung, baths: places, things: parts, door: frame } = buildRoom(room.plan, room.slot)
    const group = new T.Group()
    const outer = (Object.keys(walls) as Side[]).map((side) => ({ side, mesh: this.mesh(walls[side].geometry()) }))
    // (A wall not seen, being before what it is round, would leave its shadow behind.)
    for (const { mesh } of outer) mesh.castShadow = false
    for (const { side, mesh } of outer) if (walls[side].panes.length) mesh.add(this.outside.mesh(walls[side].panes))
    const panes = [inside, ...Object.values(walls)].flatMap((b) => b.panes).sort((a, b) => openingOf(b) - openingOf(a))
    const open = Math.min(1, panes.reduce((sum, p) => sum + openingOf(p), 0) / (room.plan.w * room.plan.d * PANES_EACH))
    const all = inside.geometry()
    const partOf = (whole: T.BufferGeometry, [from, to]: readonly [number, number]) => {
      const g = new T.BufferGeometry()
      g.setAttribute('position', whole.attributes.position)
      g.setDrawRange(from, to - from)
      const box = new T.Box3()
      for (let i = from; i < to; i++) box.expandByPoint(new T.Vector3().fromBufferAttribute(whole.attributes.position, i))
      g.boundingBox = box
      g.boundingSphere = box.getBoundingSphere(new T.Sphere())
      return g
    }
    for (const [id, { own, parts: pieces, hung }] of parts) {
      const thing = this.addThing(id, partOf(all, own))
      if (pieces.length > 1) thing.parts = pieces.map((points) => partOf(all, points).boundingBox!)
      if (!hung) continue
      const part = this.thingMesh(partOf(outer.find((w) => w.side === hung.side)!.mesh.geometry, hung.own))
      thing.mesh.add(part)
      thing.hung = { mesh: part, side: hung.side }
    }
    const { x, y, z, facing } = entryOf(room.plan, room.slot)
    // (In the wall itself, which may not be seen: its outline is.)
    this.addThing('exit', doorGeometry({ x: x - Math.sin(facing) * EXIT_BACK, y, z: z - Math.cos(facing) * EXIT_BACK, w: room.plan.door.w, h: DOOR_H, turn: facing }))
    if (inside.panes.length) group.add(this.outside.mesh(inside.panes))
    const mirrors = hung.map((m) => new Mirror(m, this.mirrorFrame()))
    const baths = places.map((p) => new BathModel(p, (g) => this.mesh(g)))
    const door = new Gate(frame, { frame: DOOR, boards: DOOR }, (g) => this.mesh(g))
    const swings = (room.plan.swings ?? []).map((s) => new SwingModel(s, room.slot, (g) => this.mesh(g)))
    const papers = room.plan.zones?.some((z) => z.id === 'range') ? new PaperModel(room.slot, (g) => this.mesh(g)) : null
    const still = this.mesh(all)
    this.kept.add(still)
    if (clear.count) group.add(new T.Mesh(clear.geometry(), this.clearMaterial))
    const cage = caged && { mesh: this.mesh(caged.bars.geometry()), box: new T.Box3(new T.Vector3(...caged.from), new T.Vector3(...caged.to)), hides: false }
    if (cage) this.kept.add(cage.mesh), group.add(cage.mesh)
    group.add(still, door.group, ...swings.map((m) => m.group), ...(papers ? [papers.group] : []), ...mirrors.map((m) => m.group), ...baths.map((m) => m.group), ...outer.map((w) => w.mesh))
    this.scene.add(group)
    this.room = { light: room.plan.light, group, walls: outer, door, doorIn: room.plan.door.side, swings, papers, lamps, mirrors, baths, panes, open, cage }
  }
  /** The wreck out on the land whose trunk is at hand (trunks.ts): the whole of it is outlined, its name is over the trunk; null: none. */
  setWreck(at: { trunk: Fixture; car: ParkedCar } | null) {
    if (this.wreckId) this.dropThing(this.wreckId)
    this.wreckId = at && at.trunk.id
    if (!at) return
    const { trunk, car } = at
    const b = new Builder()
    b.in(car.x, car.y, car.z, Math.atan2(car.sin, car.cos), () => wreck(b, car.look % BODIES, harmAt(Math.floor(car.x), Math.floor(car.z))))
    this.addThing(trunk.id, b.geometry()).box = new T.Box3(new T.Vector3(trunk.x, car.y, trunk.z), new T.Vector3(trunk.x + trunk.w, car.y + car.size.hood, trunk.z + trunk.d))
  }
  private dropThing(id: string) {
    const { mesh, hung } = this.things.get(id)!
    this.scene.remove(mesh)
    mesh.geometry.dispose()
    hung?.mesh.geometry.dispose()
    this.things.delete(id)
  }
  /** The doors on the land there is something to do with now, in place of all there was but the wreck. */
  setDoors(doors: readonly ({ id: string } & DoorAt)[]) {
    for (const id of [...this.things.keys()]) if (id !== this.wreckId) this.dropThing(id)
    for (const d of doors) this.addThing(d.id, doorGeometry(d))
  }
  private thingMesh(g: T.BufferGeometry) {
    const mesh = new T.Mesh(g, this.flats.thing)
    mesh.layers.set(THING_LAYER)
    return mesh
  }
  private addThing(id: string, g: T.BufferGeometry) {
    if (!g.boundingBox) g.computeBoundingBox()
    const thing: Thing = { mesh: this.thingMesh(g), box: g.boundingBox! }
    thing.mesh.visible = false
    this.scene.add(thing.mesh)
    this.things.set(id, thing)
    return thing
  }
  /** The thing there is something to do with at a point of the page; or, by a finger, that is not so fine, the nearest no farther off than `slackPx`. */
  thingAt(px: number, py: number, slackPx = 0, by?: { x: number; z: number }): string | null {
    const { o, d } = this.ray(px, py)
    const ray = new T.Raycaster(o, d)
    ray.layers.set(THING_LAYER)
    let [best, least]: [string | null, number] = [null, Infinity]
    for (const [id, { mesh, hung }] of this.things) {
      const far = ray.intersectObjects(hung?.mesh.visible ? [mesh, hung.mesh] : [mesh], false)[0]?.distance ?? Infinity
      if (far < least) [best, least] = [id, far]
    }
    if (best || !slackPx) return best
    least = slackPx
    for (const id of this.things.keys()) {
      const at = this.thingOnPage(id, by)!
      const far = Math.hypot(at.x - px, at.y - py)
      if (far < least) [best, least] = [id, far]
    }
    return best
  }
  /** Where the middle of such a thing is on the page (px), and the top of it: of a long one, or one of several pieces, what of it is before who is at it (`by`). */
  thingOnPage(id: string, by?: { x: number; z: number }) {
    const thing = this.things.get(id)
    if (!thing) return null
    const far = (b: T.Box3) => (by ? Math.hypot(Math.max(b.min.x - by.x, 0, by.x - b.max.x), Math.max(b.min.z - by.z, 0, by.z - b.max.z)) : 0)
    const box = thing.parts?.reduce((a, b) => (far(b) < far(a) ? b : a)) ?? thing.box
    const { x: middleX, y, z: middleZ } = box.getCenter(new T.Vector3())
    const [x, z] = by ? ([['x', middleX], ['z', middleZ]] as const).map(([k, middle]) => (box.max[k] - box.min[k] > LONG ? T.MathUtils.clamp(by[k], box.min[k], box.max[k]) : middle)) : [middleX, middleZ]
    return { ...this.toPage(x, y, z), top: this.toPage(x, box.max.y, z).y }
  }
  /** Where one stands in a bath, under its shower, and the way they face then; null: there is no such bath. */
  inBath(id: string) {
    const bath = this.room?.baths.find((m) => m.place.id === id)
    if (!bath) return null
    const { x, z } = headOf(bath.place)
    const at = bath.group.localToWorld(new T.Vector3(x - 0.12, 0, z))
    return { x: at.x, z: at.z, facing: bath.place.turn + Math.PI / 2 }
  }
  /** The one of them that is outlined. */
  outlineThing(id: string | null) {
    for (const [k, { mesh }] of this.things) mesh.visible = k === id
  }
  /** Those of a room's outer walls that are seen from there, and what hangs on them. */
  private openTo({ walls, door, doorIn }: NonNullable<Stage['room']>, toCamera: T.Vector3) {
    for (const { mesh, side } of walls) mesh.visible = WALL_WAYS[side][0] * toCamera.x + WALL_WAYS[side][1] * toCamera.z > 0
    door.group.visible = walls.find((w) => w.side === doorIn)!.mesh.visible
    for (const { hung } of this.things.values()) if (hung) hung.mesh.visible = walls.find((w) => w.side === hung.side)!.mesh.visible
  }
  private lightSet({ sun, sunColor, air, airColor, groundColor, glow, reach, lamps }: SetLight) {
    this.toSun.copy(FROM_CEILING)
    this.casts = { x: -FROM_CEILING.x / FROM_CEILING.y, z: -FROM_CEILING.z / FROM_CEILING.y }
    this.sun.color.set(sunColor)
    this.sun.intensity = sun
    this.sun.shadow.intensity = 0.7 * this.shadowed
    this.sun.shadow.radius = 1.5
    this.air.color.set(airColor)
    this.air.groundColor.set(groundColor)
    this.air.intensity = air
    this.glow.value = glow
    this.night.value = this.lampLight.uniforms.lampK.value = 0
    this.lamps.forEach((l, i) => {
      l.intensity = lamps[i]?.k ?? 0
      l.distance = reach
      if (lamps[i]) l.position.set(lamps[i].x, lamps[i].y, lamps[i].z), l.color.set(lamps[i].color)
    })
    for (const l of this.beams) l.intensity = 0
  }
  /** The light in a room: its lamps', and what of the day comes in by its windows. */
  private lightRoom({ light, lamps, panes, open }: NonNullable<Stage['room']>) {
    const k = ROOM_LIGHTS[light]
    const { bright } = this.outside
    const lit = (dark: number, day = 1) => 1 + open * (dark + (day - dark) * bright - 1)
    this.toSun.copy(FROM_CEILING)
    this.casts = { x: -FROM_CEILING.x / FROM_CEILING.y, z: -FROM_CEILING.z / FROM_CEILING.y }
    this.sun.color.set(k.sunColor).lerp(new T.Color(DAY_COLOR.sun), open * bright * 0.7)
    this.sun.intensity = k.sun * lit(NO_DAY.sun)
    this.sun.shadow.intensity = 0.7 * this.shadowed
    this.sun.shadow.radius = 1.5
    this.air.color.set(k.airColor).lerp(new T.Color(DAY_COLOR.air), open * bright * 0.7)
    this.air.groundColor.set(k.groundColor)
    this.air.intensity = k.air * lit(NO_DAY.air)
    this.glow.value = k.glow
    this.night.value = this.lampLight.uniforms.lampK.value = 0
    this.lamps.forEach((l, i) => {
      l.intensity = lamps[i] ? k.lamp * lit(NO_DAY.lamp, DAY_LAMP) : 0
      l.distance = ROOM_LAMP_REACH
      if (lamps[i]) l.position.set(...lamps[i])
    })
    this.beams.forEach((l, i) => {
      l.intensity = 0
      Object.assign(l, { distance: PANE_REACH, angle: PANE_RAD, penumbra: 1 })
      if (panes[i]) this.outside.lightBy(l, panes[i], PANE_LIGHT * Math.min(1, PANE_MOST / openingOf(panes[i])))
    })
  }

  // ── What moves ──

  private body(geometry: T.BufferGeometry, motion: Motion, grip: T.Group, gunIn: () => GunKind | null): Figure {
    const { mesh, bones } = figureOf(geometry, this.bodyMaterial)
    mesh.customDepthMaterial = this.bodyShadow
    return { mesh, bones, motion, legs: [bones.legR, bones.legL], arms: [bones.armR, bones.armL], bend: () => (motion.bend(bones, grip), holdUp(bones, grip, gunIn(), motion.held)) }
  }
  /** Someone; `isPlayer`: what they have in hand is made in full. */
  person(id: string, worn?: Worn, as?: As, isPlayer = false): PersonModel {
    const g = new T.Group() as PersonModel
    const [grip, load] = [new T.Group(), new T.Group()]
    g.userData = { ...this.body(personGeometry(id, worn, as), new Motion(null, idHash(id) % 997), grip, () => (isGun(g.userData.held) ? g.userData.held : null)), grip, load, held: null, isPlayer }
    g.userData.bones.foreR.add(grip)
    load.position.copy(LOAD_AT)
    g.userData.bones.chest.add(load)
    g.add(g.userData.mesh)
    this.scene.add(g)
    return g
  }
  /** Someone in what they have on now, and as they look now. */
  dress(p: PersonModel, id: string, worn: Worn, as?: As) {
    p.userData.mesh.geometry.dispose()
    p.userData.mesh.geometry = personGeometry(id, worn, as)
  }
  /** What is in someone's hand; null: nothing. */
  hold(p: PersonModel, kind: HeldKind | null) {
    if (p.userData.held === kind) return
    p.userData.held = kind
    p.userData.motion.holds(holdOf(kind))
    p.userData.grip.clear()
    p.userData.load.clear()
    if (!kind) return
    const m = this.mesh(p.userData.isPlayer && isGun(kind) ? this.fullGun(kind) : this.gearGeometry(kind))
    if (kind !== 'crate' && !isLong(kind)) m.scale.setScalar(0.55)
    // (Seen through walls with whoever holds it.)
    if (p === this.figure?.model) m.layers.enable(FIGURE_LAYER)
    const outline = this.outlined.get(p)
    if (outline) m.layers.enable(OUTLINES[outline])
    p.userData[kind === 'crate' ? 'load' : 'grip'].add(m)
  }
  /** How far a gun goes on from its grip, to its muzzle (m). */
  private endOf(kind: GunKind) {
    const g = this.gearGeometry(kind)
    if (!g.boundingBox) g.computeBoundingBox()
    return g.boundingBox!.max.y
  }
  /** How far before whoever holds a gun up its muzzle is (m). */
  muzzleOut = (kind: GunKind) => muzzleOutOf(this.endOf(kind))
  /** The barrel of the gun in someone's hand, as it is drawn now; null: they hold none. */
  barrelOf(p: PersonModel): Barrel | null {
    const { held, grip } = p.userData
    return isGun(held) ? barrelIn(grip, held, this.endOf(held)) : null
  }
  /** A thing as it lies, is pictured, or is in the hands of who is no player: a gun simply made. */
  private gearGeometry(kind: DropKind | HeldKind) {
    let g = this.gear.get(kind)
    if (!g) this.gear.set(kind, (g = gearModel(kind, true)))
    return g
  }
  private fullGun(kind: HeldKind) {
    let g = this.fullGuns.get(kind)
    if (!g) this.fullGuns.set(kind, (g = gearModel(kind)))
    return g
  }

  robot(kind: RobotKind, id: number, level = 1): RobotModel {
    const g = new T.Group() as RobotModel
    g.userData = robotBody(kind, id, level, this.bodyMaterial)
    g.userData.mesh.customDepthMaterial = this.bodyShadow
    g.add(g.userData.mesh)
    this.scene.add(g)
    return g
  }
  /** Someone's body on by `dt` (motion.ts), as they go now. */
  move(p: PersonModel | RobotModel, going: Going, dt: number) {
    const { motion } = p.userData
    motion.step(dt, going)
    p.userData.bend()
    p.rotation.y = motion.yaw
  }
  /** A thing lying on the ground; one better than plain in a ring of its quality's colour, a mark laid over the world as a name is. */
  lying(kind: DropKind, q: Quality = 0) {
    const g = new T.Group()
    const m = this.mesh(this.gearGeometry(kind))
    if (isLong(kind)) (m.rotation.z = Math.PI / 2 - 0.08), m.position.set(0.3, 0.06, 0)
    g.add(m)
    if (q) g.add(new T.Mesh(new T.RingGeometry(0.34, 0.42, 28).rotateX(-Math.PI / 2), this.ringOf(q)))
    this.scene.add(g)
    return g
  }
  private rings = new Map<Quality, T.MeshBasicMaterial>()
  private ringOf(q: Quality) {
    if (!this.rings.has(q)) this.rings.set(q, new T.MeshBasicMaterial({ color: QUALITY_COLORS[q]!, toneMapped: false }))
    return this.rings.get(q)!
  }
  /** As their body falls and lies, over what it was at (`move`); null: on their feet. */
  lay(p: PersonModel, pose: Pose | null) {
    const { bones: b, arms, legs } = p.userData
    p.rotation.order = 'YXZ'
    if (!pose) return void (p.rotation.x = 0)
    const { down, limp, fling, rest, isForward } = pose
    const mix = T.MathUtils.lerp
    const side = isForward ? 1 : -1
    p.rotation.y += Math.atan2(Math.sin(pose.facing - p.rotation.y), Math.cos(pose.facing - p.rotation.y)) * limp
    p.rotation.x = side * down * (Math.PI / 2)
    p.position.y += down * BODY_T
    // The trunk goes last, bent over the way it is driven, and the head after it, to one side as it lies.
    const bend = side * 0.3 * Math.sin(Math.min(1, down) * Math.PI)
    b.chest.rotation.x = mix(b.chest.rotation.x, bend, limp)
    b.head.rotation.x = mix(b.head.rotation.x, -bend, limp)
    b.head.rotation.y = mix(b.head.rotation.y, 0.6 * rest, limp)
    // The arms are left behind by the fall, before a body that falls back, over the head of one that falls on its face, and come down beside it; one knee is a little up.
    arms.forEach((m, i) => {
      const out = i ? 1 : -1
      m.rotation.x = mix(m.rotation.x, isForward ? mix(-1.1 * fling, -2.75, 0.75 * down ** 3 + 0.25 * rest) : mix(-1.5 * fling, -0.05, rest), limp)
      m.rotation.z = mix(m.rotation.z, out * mix(0.35 * fling, isForward ? 0.35 : i ? 1.25 : 0.8, rest), limp)
    })
    for (const [n, k] of [['foreR', 0.5], ['foreL', 0.7]] as const) b[n].rotation.x = mix(b[n].rotation.x, -k * mix(fling, 0.25, rest), limp)
    legs.forEach((m, i) => {
      m.rotation.x = mix(m.rotation.x, mix((i ? 0.9 : 0.35) * -fling, isForward ? 0 : i ? -0.5 : -0.04, rest), limp)
      m.rotation.z = mix(m.rotation.z, (i ? 0.22 : -0.1) * fling, limp)
    })
    for (const [n, k, lies] of [['shinR', 0.6, 0.06], ['shinL', 1.3, isForward ? 0.35 : 0.95]] as const) b[n].rotation.x = mix(b[n].rotation.x, mix(k * fling, lies, rest), limp)
    for (const n of ['footR', 'footL'] as const) b[n].rotation.x = mix(b[n].rotation.x, isForward ? 0.9 * rest : 0.3, limp)
  }
  /** Red all over; a robot, its lights out; shining, `light` (0 to 1); or as they are. */
  redden(p: PersonModel | RobotModel, isHurt: boolean, light = 0, isOut = false) {
    p.userData.mesh.material = isHurt ? this.hurtMaterial : isOut ? this.outMaterial : light > 0.01 ? this.shiningOf(p, light) : this.bodyMaterial
    if (light <= 0.01) this.dull(p)
  }
  private shiningOf(p: T.Object3D, light: number) {
    let m = this.shining.get(p)
    if (!m) this.shining.set(p, (m = this.shiningFree.pop() ?? this.glowing(new T.MeshLambertMaterial({ vertexColors: true, emissive: '#ffcf80', shadowSide: T.FrontSide }), 'vColor.a', 'vColor.rgb', false, this.bodyGrain)))
    m.emissiveIntensity = light
    return m
  }
  private dull(p: T.Object3D) {
    const m = this.shining.get(p)
    if (m) this.shiningFree.push(m), this.shining.delete(p)
  }
  car(look: number): CarModel {
    const g = new T.Group() as CarModel
    const kind = bikeOf(look)
    if (kind) return this.bike(g, look, kind)
    const { body, lamps, brakes, wheels } = carParts(look)
    const rolling = new RollingWheels(wheels)
    g.userData = { body: this.mesh(body), lamps: this.mesh(lamps), brakes: this.mesh(brakes), glass: null, wheels: this.mesh(rolling.geometry), rolling, braking: new BrakeLamps(), was: null, seen: '', isTaxi: isTaxi(look), isLost: false }
    g.userData.brakes.visible = false
    g.add(g.userData.body, g.userData.lamps!, g.userData.brakes, g.userData.wheels)
    // (Its nose down the way it goes, whichever that is.)
    g.rotation.order = 'YXZ'
    this.scene.add(g)
    this.cars.add(g)
    return g
  }
  private bike(g: CarModel, look: number, kind: BikeKind) {
    const { body, brakes, moving } = bikeParts(look)
    const moves = new BikeWheels(moving)
    g.userData = { body: this.mesh(body), brakes: this.mesh(brakes), wheels: this.mesh(moves.geometry), bike: { kind, moves, lean: STANDS_LEAN, k: 0, isLit: false }, glass: null, braking: new BrakeLamps(), was: null, seen: '', isTaxi: false, isLost: false }
    g.userData.brakes.visible = false
    g.add(g.userData.body, g.userData.brakes, g.userData.wheels)
    g.rotation.order = 'YXZ'
    this.scene.add(g)
    this.cars.add(g)
    return g
  }
  /** One on two wheels where it is: leaning into its bends, on its stand, or on its side. */
  private putBike(g: CarModel, { kind, moves, ...is }: NonNullable<CarModel['userData']['bike']>, { x, y, z, facing, tilt }: { x: number; y: number; z: number; facing: number; tilt: number }, { v, driver, steer, isFallen, isTrodden }: { v: number; driver?: Driver; steer?: number; isFallen?: boolean; isTrodden?: boolean }, dt: number) {
    const { was, braking } = g.userData
    const isRidden = driver === 'player'
    braking.turn(v, driver, dt)
    g.userData.brakes.visible = braking.isLit && isRidden
    if (was) moves.roll((x - was.x) * Math.sin(facing) + (z - was.z) * Math.cos(facing), turned(facing - was.facing), isRidden ? steer : STANDS_STEER, isRidden && (isTrodden ?? !braking.isLit), dt)
    g.userData.was = { x, z, facing }
    const k = isRidden ? T.MathUtils.lerp(is.k, Math.abs(v) > MOUNTED_V ? 1 : 0, 1 - Math.exp(-dt * MOUNT_K)) : 0
    const to = isFallen ? LIES_LEAN : isRidden ? leanOf(kind, v, moves.steer) + (1 - k) * STANDS_LEAN : STANDS_LEAN
    // (Put there, it is as it is at once.)
    const lean = was ? T.MathUtils.lerp(is.lean, to, 1 - Math.exp(-dt * (isFallen ? FALL_K : LEAN_K))) : to
    Object.assign(g.userData.bike!, { k, lean, isLit: isRidden && BIKES[kind].goesBy !== 'legs' })
    g.position.set(x, y + Math.max(0, Math.sin(lean) - 0.7) * LIES_UP, z)
    g.rotation.set(tilt, facing, -lean)
  }
  /** Someone rides one: how they are to sit on it before they are moved (`move`); null: they do not. */
  mount(p: PersonModel, g: CarModel | null) {
    const { motion, grip, load } = p.userData
    const bike = g?.userData.bike
    if (!bike) {
      if (motion.riding) (motion.riding = null), (grip.visible = load.visible = true), p.rotation.set(0, p.rotation.y, 0)
      return
    }
    motion.riding = { fit: FITS[bike.kind], trodden: bike.moves.trodden, steer: bike.moves.steer, k: bike.k }
    grip.visible = load.visible = false
  }
  /** Where what they ride is, once that is put: they lean with it. */
  carry(p: PersonModel, g: CarModel) {
    p.rotation.order = 'YXZ'
    p.position.copy(g.position)
    p.rotation.copy(g.rotation)
  }
  /** A car where it is, going so fast, `dt` on: its wheels rolled on from where it was, its brake lamps lit as it slows; `steer`: how its wheels are held (rad, to its left), where that is known; `isTrodden`: on two wheels, its rider treads the pedals: not told, it is seen from how it goes. */
  putCar(g: CarModel, { x, y, z, facing, tilt }: { x: number; y: number; z: number; facing: number; tilt: number }, { v, driver, steer, isFallen, isTrodden }: { v: number; driver?: Driver; steer?: number; isFallen?: boolean; isTrodden?: boolean }, dt: number) {
    const { was, rolling, braking, bike } = g.userData
    if (bike) return this.putBike(g, bike, { x, y, z, facing, tilt }, { v, driver, steer, isFallen, isTrodden }, dt)
    braking.turn(v, driver, dt)
    g.userData.brakes.visible = braking.isLit
    if (was) rolling!.roll((x - was.x) * Math.sin(facing) + (z - was.z) * Math.cos(facing), turned(facing - was.facing), steer)
    g.userData.was = { x, z, facing }
    g.position.set(x, y, z)
    g.rotation.set(tilt, facing, 0)
  }
  /** A car as it is, harmed so. */
  harmCar(g: CarModel, look: number, id: number, harm: CarHarm) {
    const { bike } = g.userData
    g.userData.isLost = !harm.isWreck && !!lossOf(look, harm.eyes)
    const seen = bike ? seenBike(harm) : seenHarm(harm, look)
    if (seen === g.userData.seen) return
    g.userData.seen = seen
    if (bike) {
      const { body, brakes, moving } = bikeParts(look, harm)
      g.userData.body.geometry = body
      g.userData.brakes.geometry = brakes
      g.userData.wheels.geometry.dispose()
      g.userData.wheels.geometry = (bike.moves = new BikeWheels(moving, bike.moves)).geometry
      return
    }
    const parts = harmedParts(look, id, harm)
    for (const k of ['body', 'lamps', 'brakes'] as const) {
      const m = g.userData[k]!
      if (!isCarPart(m.geometry)) m.geometry.dispose()
      m.geometry = parts[k]
    }
    g.userData.wheels.geometry.dispose()
    g.userData.wheels.geometry = (g.userData.rolling = new RollingWheels(parts.wheels, g.userData.rolling)).geometry
    const was = g.userData.glass
    if (was) was.geometry.dispose(), g.remove(was)
    g.userData.glass = parts.glass && this.glassOf(parts.glass)
    if (!g.userData.glass) return
    g.userData.glass.layers.mask = g.userData.body.layers.mask
    g.add(g.userData.glass)
  }
  /** (The light goes in through it.) */
  private glassOf(g: T.BufferGeometry) {
    const m = new T.Mesh(g, this.glassMaterial)
    m.receiveShadow = true
    return m
  }
  /** One burns, so much of it flame; null: it does not. */
  burnCar(g: CarModel, flame: number | null) {
    if (flame === null) return void this.alight.delete(g)
    const { x, y, z } = g.position
    const [sin, cos] = [Math.sin(g.rotation.y), Math.cos(g.rotation.y)]
    // (The same one all along: it goes with the car.)
    this.alight.set(g, Object.assign(this.alight.get(g) ?? { size: 0.9, isColumn: false, isInCar: true }, g.userData.bike ? { x, y: y + 0.4, z, flame } : { x: x + sin * 1.4, y: y + 0.7, z: z + cos * 1.4, flame }))
  }
  sheep() {
    const m = this.mesh(this.sheepGeometry)
    this.scene.add(m)
    return m
  }
  bomb() {
    const m = this.mesh(this.bombGeometry)
    this.scene.add(m)
    return m
  }
  machine(pieces: Piece[]): MachineModel {
    const g = new T.Group() as MachineModel
    const b = new Builder(pieces.length)
    const swing: Swing = { legs: [], blades: [] }
    const box = boundsOf(pieces)
    const [mx, mz] = [(box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2]
    for (const [x, y, z, cell] of pieces) {
      const kind = kindOf(cell)
      if (kind === 'leg') {
        const m = this.mesh(this.legGeometry)
        m.position.set(x + 0.5, y, z + 0.5)
        // Its foot out from the machine's middle.
        const [dx, dz] = [x + 0.5 - mx, z + 0.5 - mz]
        m.rotation.y = Math.atan2(dx || 0.01, dz || 0.01) - Math.PI / 4
        swing.legs.push({ mesh: m, phase: (Math.round(x + z) & 1) * Math.PI + (swing.legs.length % 3) * 0.7 })
        g.add(m)
      } else buildCell(b, cell, x, y, z, { bare: true })
      if (kind === 'propeller') {
        const m = this.mesh(this.bladesGeometry)
        m.position.set(x + 0.5, y + BLADES_Y, z + 0.5)
        swing.blades.push(m)
        g.add(m)
      }
    }
    g.add(this.mesh(b.geometry()))
    g.userData = { ...swing, pieces }
    this.scene.add(g)
    return g
  }
  /** Its legs and its blades as it goes: `at` how far it has walked, `spin` how far its blades have turned. */
  work(m: MachineModel, at: number, isWalking: boolean, spin: number) {
    for (const l of m.userData.legs) {
      const t = at * 3.2 + l.phase
      l.mesh.position.y = isWalking ? Math.max(0, Math.sin(t)) * 0.22 : 0
      l.mesh.rotation.x = isWalking ? Math.cos(t) * 0.16 : 0
    }
    m.userData.blades.forEach((b, i) => (b.rotation.y = i % 2 ? spin : -spin))
  }
  /** `isKept`: it is no more, but still to be shown as it was; till it is removed without that. */
  remove(o: T.Object3D, isKept = false) {
    if (!isKept) this.scene.remove(o)
    this.cars.delete(o as CarModel)
    this.alight.delete(o as CarModel)
    this.outlined.delete(o)
    this.dull(o)
    if (isKept) return void (o.visible = false)
    o.traverse((m) => {
      if (m instanceof T.SkinnedMesh) m.skeleton.dispose()
      if (m instanceof T.Mesh && ![this.sheepGeometry, this.bombGeometry, this.legGeometry, this.bladesGeometry, ...this.gear.values(), ...this.fullGuns.values()].includes(m.geometry) && !isShared(m.geometry) && !isCarPart(m.geometry) && !isBikePart(m.geometry)) m.geometry.dispose()
    })
  }

  /** The player, to be seen whatever stands before them; null: no one. */
  show(figure: Stage['figure']) {
    if (figure?.model !== this.figure?.model) {
      this.figure?.model.traverse((o) => o.layers.disable(FIGURE_LAYER))
      figure?.model.traverse((o) => o.layers.enable(FIGURE_LAYER))
    }
    this.figure = figure
  }
  /** Has someone, or a car, outlined where what is seen through covers them (`foeInDark`: and where they are seen); null: not any more. */
  outline(o: T.Object3D, as: Outline | null) {
    const was = this.outlined.get(o) ?? null
    if (was === as) return
    o.traverse((m) => {
      if (was) m.layers.disable(OUTLINES[was])
      if (as) m.layers.enable(OUTLINES[as])
    })
    if (as) this.outlined.set(o, as)
    else this.outlined.delete(o)
  }
  private *crowns() {
    for (const { crowns } of this.chunks.values()) yield* crowns
  }
  private *shelters() {
    for (const { shelters } of this.chunks.values()) yield* shelters
  }
  /** A cell framed: the one to be dug, or the one something is about to be put in (`cell`: what), shown there. */
  frame(at: { x: number; y: number; z: number; look: 'here' | 'far' | 'no'; cell?: number; isBehind?: boolean } | null) {
    this.mark.visible = !!at
    if (at) this.mark.position.set(at.x + 0.5, at.y + 0.5, at.z + 0.5), (this.mark.material = this.markMaterials[at.look]), (this.mark.material.depthTest = !at.isBehind)
    const cell = at?.cell
    if (this.ghost && this.ghost.cell !== cell) {
      this.scene.remove(this.ghost.mesh)
      this.ghost.mesh.geometry.dispose()
      this.ghost = null
    }
    if (!at || !cell) return
    if (!this.ghost) {
      const mesh = new T.Mesh(this.geometryOf((b) => buildCell(b, cell, 0, 0, 0)), this.ghostMaterial)
      this.scene.add(mesh)
      this.ghost = { cell, mesh }
    }
    this.ghost.mesh.position.set(at.x, at.y - sinkOf(cell, (down) => this.grid.get(at.x, at.y - down, at.z)), at.z)
  }

  // ── The picture ──

  resize(w: number, h: number) {
    this.css = { w: Math.max(1, w), h: Math.max(1, h) }
    this.dpr = devicePixelRatio
    this.scale = Math.max(1, Math.max(2, Math.round(this.dpr)) + SQUARE_MORE[this.sharpness])
    // One small pixel more all round, for the canvas to move by what the camera does not.
    const W = Math.ceil((this.css.w * this.dpr) / this.scale) + 2
    const H = Math.ceil((this.css.h * this.dpr) / this.scale) + 2
    this.gl.setSize(W, H, false)
    for (const t of [this.target, this.veilTarget, this.wayTarget, this.figureTarget]) t.setSize(W, H)
    this.post.uniforms.px.value.set(1 / W, 1 / H)
    this.canvas.style.width = `${(W * this.scale) / this.dpr}px`
    this.canvas.style.height = `${(H * this.scale) / this.dpr}px`
    this.fit()
  }
  /** How finely it is drawn, as the player has chosen: its squares, and its shadows. */
  setPicture({ sharpness, shadows }: PictureQuality) {
    if (sharpness !== this.sharpness) {
      this.sharpness = sharpness
      this.resize(this.css.w, this.css.h)
    }
    this.shadowed = shadows === 'off' ? 0 : 1
    const { shadow } = this.sun
    if (shadow.mapSize.x === SHADOW_MAP[shadows]) return
    shadow.mapSize.setScalar(SHADOW_MAP[shadows])
    this.kept.forget()
  }
  /** The zoom to come to, smoothly. */
  setZoom(zoom: number) {
    this.zoomTo = zoom
    this.zoomRestS = 0
  }
  private putZoom(zoom: number) {
    this.zoom = this.zoomTo = zoom
    this.fit()
  }
  /** The zoom at which so much (units) takes such a share of the picture's shorter side. */
  zoomFor(h: number, share: number) {
    return (share * Math.min(this.css.w, this.css.h) * this.dpr) / this.scale / h / this.unitAt1
  }
  /** The zoom at which so much is seen from the picture's foot to its head (m; zoom.ts). */
  zoomSeeing(metres: number) {
    return STANDS_H / (TUNED.playerShare / 100) / metres
  }
  /** The zoom at which a room fills what is clear of the page, whichever way it is turned; in whole small pixels to a unit. */
  zoomOf(plan: RoomPlan, { left, top, right, bottom }: Clear) {
    const { w, h } = sizeOfRoom(plan, RAISED)
    const unit = (Math.min((this.css.w - left - right) / w, (this.css.h - top - bottom) / h) * this.dpr) / this.scale
    return Math.max(1, Math.floor(unit)) / this.unitAt1
  }
  /** Where to look, at the height of the player at `at`, for the room they are in to lie in what is clear of the page. */
  lookInto({ plan, slot }: { plan: RoomPlan; slot: number }, at: Point, { left, top, right, bottom }: Clear) {
    const { w, h } = this.css
    const units = (px: number) => (px * this.dpr) / this.scale / this.unit
    return lookInto(plan, { ...originOf(slot), y: FLOOR_Y }, at, this.right, this.up, { left: units(left - w / 2), right: units(w / 2 - right), bottom: units(bottom - h / 2), top: units(h / 2 - top) })
  }
  private approach(dt: number) {
    this.zoomRestS += dt
    if (this.zoomRestS > ZOOM_REST_S) this.zoomTo = Math.round(this.zoomTo * this.unitAt1) / this.unitAt1
    if (this.zoom === this.zoomTo) return
    // (By shares, not by amounts: as fast near as far.)
    this.zoom *= (this.zoomTo / this.zoom) ** (1 - Math.exp(-dt * ZOOM_K))
    if (Math.abs(this.zoomTo / this.zoom - 1) < 0.0008) this.zoom = this.zoomTo
    this.fit()
  }
  /** CSS pixels to a unit at a zoom of 1, whatever the picture's size (a lesson's small one); null: by its size, for the player to be as large on any. */
  unitPx: number | null = null
  /** Small pixels to a unit, at a zoom of 1. */
  private get unitAt1() {
    const { w, h } = this.css
    const px = this.unitPx ?? ((TUNED.playerShare / 100) * heightThatCounts(w, h)) / STANDS_H
    return (px * this.dpr) / this.scale
  }
  /** CSS pixels to a metre across the picture, wherever in it: nothing is smaller for being farther off. */
  get pxPerMetre() {
    return (this.unit * this.scale) / this.dpr
  }
  private fit() {
    this.unit = this.unitAt1 * this.zoom
    const [w, h] = [this.target.width / this.unit / 2, this.target.height / this.unit / 2]
    Object.assign(this.camera, { left: -w, right: w, top: h, bottom: -h })
    this.camera.updateProjectionMatrix()
    const r = Math.min(SHADOW_R_MAX, Math.ceil((Math.hypot(w, h * 2) + SHADOW_AHEAD) / SHADOW_STEP) * SHADOW_STEP)
    if (r === this.sun.shadow.camera.right) return
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r })
    this.sun.shadow.camera.updateProjectionMatrix()
  }

  /** The sun where it is; once it has set, the moon's light, which casts no shadow. */
  private turnSun({ height, azimuth }: { height: number; azimuth: number }) {
    const isUp = sunlightAt(height) > 0
    if (isUp) this.toSun.set(...wayToSun({ height: Math.max(SUN_LOW_DEG, height), azimuth }))
    else this.toSun.copy(FROM_ABOVE)
    const { x, y, z } = this.toSun
    this.casts = isUp ? { x: -x / y, z: -z / y } : { x: 0, z: 0 }
  }
  /** `day`: how bright it is, 1 by day, 0 by night; `height`: the sun's (degrees). */
  private light(day: number, height: number) {
    const mix = (a: string, b: string) => new T.Color(a).lerp(new T.Color(b), day)
    const sunlight = sunlightAt(height)
    if (sunlight) {
      this.sun.color.set('#ff9a55').lerp(new T.Color('#ffe9c4'), Math.min(1, Math.max(0, height / 24)))
      this.sun.intensity = TUNED.sunDay * sunlight * Math.min(SUN_MORE_MAX, Math.sqrt(SUN_HIGH / this.toSun.y))
    } else {
      this.sun.color.set('#9db2ff')
      this.sun.intensity = TUNED.sunNight * moonlightAt(height)
    }
    this.air.color = mix('#6f86d2', '#b9d2f2')
    this.air.groundColor = mix('#34385c', '#b09a72')
    this.air.intensity = TUNED.airNight + (TUNED.airDay - TUNED.airNight) * day
    // Clouds before the sun: less of its light, more of the grey sky's.
    const { cloud, rain, snow, storm } = this.sky.now
    const dull = cloud * cloud
    // Its shadows are cast by what comes straight from it: through clouds, rain and fog the less of it does, and the wider the part of the sky it comes from.
    const { shadow } = this.sun
    const { fog } = this.sky.now
    const veiled = T.MathUtils.smoothstep(cloud, 0.3, 0.9)
    shadow.intensity = sunlight ? this.shadowed * (1 - 0.85 * veiled) * (1 - 0.6 * Math.max(rain, snow, storm)) * (1 - 0.85 * fog) : 0
    shadow.radius = 1 + ((TUNED.shadowSoft * Math.max(veiled, fog)) / (2 * shadow.camera.right)) * shadow.mapSize.x
    this.sun.intensity *= 1 - dull * (0.42 + 0.18 * day) - 0.16 * Math.max(rain, storm) * day
    this.sun.color.lerp(mix('#9fb0dc', '#e8edf3'), dull * 0.8)
    this.air.color.lerp(mix('#7484b4', '#c5cfda'), dull * 0.7)
    this.air.intensity *= 1 + 0.12 * dull * day - 0.34 * storm + 0.1 * snow
    ;(this.post.uniforms.fogColor.value as T.Color).copy(mix('#1d2740', '#aebfcb').multiplyScalar(1 - 0.45 * Math.max(rain, storm)))
    this.glow.value = 1.7 - 0.85 * day
    this.night.value = TUNED.windows * (1 - day)
    this.lightStreets(day)
    this.lampLight.uniforms.lampK.value = TUNED.lamp * (1 - day)
    // The nearest fires give their light, by day as well, a little; the others only glow. The farther of them fade as they are left for nearer ones: none goes out at once.
    const fires = [...this.fires.lights()].map(({ at, k }) => ({ at, far: at.distanceTo(this.look), k: k * (FIRE_NIGHT + (FIRE_DAY - FIRE_NIGHT) * day) })).sort((a, b) => a.far - b.far)
    const end = Math.min(FIRE_R, fires[this.lamps.length]?.far ?? FIRE_R)
    this.lamps.forEach((l, i) => {
      const fire = fires[i]
      l.intensity = fire ? TUNED.lamp * fire.k * T.MathUtils.clamp((end - fire.far) / FIRE_FADES, 0, 1) : 0
      l.distance = TUNED.lampReach
      if (fire) l.position.copy(fire.at).addScaledVector(this.toCamera, 0.6)
      l.color.set(FIRE_COLOR)
    })
  }

  /** The cars' lamps, once it is dark. */
  private lightCars(day: number) {
    const dark = T.MathUtils.smoothstep(1 - day, 0.35, 0.8)
    const near = [...this.cars].filter((c) => c.visible && c.userData.seen !== 'wreck' && (!c.userData.bike || c.userData.bike.isLit)).sort((a, b) => a.position.distanceToSquared(this.look) - b.position.distanceToSquared(this.look))
    // (One that finds its way no more blinks them, whatever the hour.)
    const isBlinkOn = performance.now() % BLINK_MS < BLINK_MS / 2
    for (const c of near) if (c.userData.lamps) c.userData.lamps.visible = c.userData.isLost ? isBlinkOn : dark > 0
    this.beams.forEach((l, i) => {
      l.intensity = (near[i]?.userData.lamps?.visible ?? near[i]?.userData.bike?.isLit) ? BEAM * dark : 0
      Object.assign(l, { distance: BEAM_REACH, angle: BEAM_RAD, penumbra: BEAM_SOFT }).color.set(near[i]?.userData.isTaxi ? TAXI_BEAM_COLOR : BEAM_COLOR)
      if (!near[i]) return
      near[i].updateMatrixWorld()
      near[i].localToWorld(near[i].userData.bike ? l.position.set(0, 0.95, 0.75) : l.position.set(0, 1.15, 2.3))
      near[i].localToWorld(l.target.position.set(0, 0, 9))
    })
  }

  private orient(turn = this.turning.at, raised = this.raised) {
    const way = FIRST_WAY + turn
    this.toCamera.set(Math.sin(way) * Math.cos(raised), Math.sin(raised), Math.cos(way) * Math.cos(raised))
    this.right.set(Math.cos(way), 0, -Math.sin(way))
    this.up.crossVectors(this.toCamera, this.right)
  }

  /** Draws the world as it is now, `dt` s on (what is in it goes at its own `pace`), looking at (x, y, z); `keys`: which way they turn it (turning.ts). */
  draw(x: number, y: number, z: number, day: number, sun: { height: number; azimuth: number }, dt: number, keys = 0) {
    this.approach(dt)
    const isTurned = this.turning.step(dt, keys) || this.isLed
    this.isLed = false
    if (isTurned) this.orient()
    this.soft.value += ((isTurned ? 1 : 0) - this.soft.value) * (1 - Math.exp(-dt * (isTurned ? SOFT_K : CRISP_K)))
    this.look.set(x, y, z)
    const isOnLand = !this.room && !this.set
    if (isOnLand) {
      this.turnSun(sun)
      this.survey()
      this.renew()
      this.lampLight.step(this.look, this.grid, this.gl, this.isCovered ? COVERED_BUILD_MS / 2 : LAMPS_MS)
    }
    // (In a room nothing is seen through but the bars of a cage.)
    this.lookThroughCage()
    const figure = this.room ? null : this.figure
    this.veil.uniforms.veilLeft.value = TUNED.veil
    this.veil.move(dt, TUNED.veilSpeed, figure, this.right, this.grid, (x, z) => (this.covered.has(chunkOf(x, z)) ? this.sky.topAt(x, z) : 0), () => this.crowns(), () => this.shelters(), figure ? this.groundAt(figure.x, figure.z) : 0)
    this.room?.papers?.move(dt)
    for (const m of this.room?.baths ?? []) m.turn(dt, m.place.id === this.bath?.id ? this.bath.bathing : null, this.effects)
    if (this.room) {
      this.outside.turn(dt, day, sun, this.sky.now)
      this.lightRoom(this.room)
    } else if (this.set) this.lightSet(this.set)
    else {
      this.light(day, sun.height)
      this.lightCars(day)
    }
    this.entrances.light(isOnLand && poweredAt(this.town, x, z) > 0.5 ? day : null, this.look)
    const slow = dt * this.pace
    this.effects.move(slow, this.toCamera, this.unit, day)
    this.risings.move(slow, this.room ? 0.5 : day, this)
    this.effects.lightBy(this.risings.lights(), this.look)
    const half = { w: this.camera.right, h: this.camera.top }
    if (isOnLand) {
      this.choseS -= dt
      if (this.choseS <= 0) {
        this.choseS = CHOOSE_EVERY_S
        this.fires.choose([...[...this.burning.values()].flat(), ...this.alight.values(), ...this.kindled], this.land?.columns ?? [], this.look)
        this.sky.ash = this.land?.columns ? struckAt(this.look.x, this.look.z) : 0
      }
      this.fires.move(slow, this.sky.now.wind, day, { right: this.right, up: this.up, toCamera: this.toCamera, look: this.look, unit: this.unit }, (x, y, z) => this.veil.leftAt(x, y, z))
    }
    this.sky.move(slow, this.look, half, this.unit, day)
    this.shake = Math.max(0, this.shake - dt * 1.6)
    const s = this.shake * this.shake * 0.5
    this.thrown.step(dt)
    this.off = { right: (Math.random() - 0.5) * s + this.thrown.right * half.h * 2, up: (Math.random() - 0.5) * s + this.thrown.up * half.h * 2 }
    const at = this.look.clone().addScaledVector(this.right, this.off.right).addScaledVector(this.up, this.off.up)
    // Whole pixels for the camera; what is left over, for the canvas.
    const [u, v] = [at.dot(this.right) * this.unit, at.dot(this.up) * this.unit]
    // (As it turns, what it turns about keeps its place among the pixels.)
    if (isTurned) this.base = { u: u + this.rest.u, v: v + this.rest.v }
    const whole = (k: number, from: number) => Math.round(k - from) + from
    const [U, V] = [whole(u, this.base.u), whole(v, this.base.v)]
    this.rest = { u: U - u, v: V - v }
    this.grain.value.set(Math.round(U - this.base.u), Math.round(V - this.base.v))
    at.addScaledVector(this.right, (U - u) / this.unit).addScaledVector(this.up, (V - v) / this.unit)
    this.camera.position.copy(at).addScaledVector(this.toCamera, CAMERA_FAR)
    this.camera.up.copy(this.up)
    this.camera.lookAt(at)
    const rest = (k: number) => Math.round(k * this.scale) / this.dpr
    const over = this.scale / this.dpr
    this.canvas.style.transform = `translate(${rest(U - u) - over}px, ${-rest(V - v) - over}px)`
    this.aimLine.move(dt, this.right, this.up, this.unit, this.room ? 1 : day)
    this.shine(at)
    this.kept.move(slow, !isOnLand ? '' : this.veil.sunk)
    this.leaves.move(slow, this.sky.now.wind, this.toSun, { right: this.right, up: this.up, unit: this.unit }, { sway: TUNED.leafSway, flutter: TUNED.leafFlutter, through: TUNED.leafThrough })
    const fog = this.post.uniforms
    fog.fog.value = !isOnLand ? 0 : this.sky.now.fog
    fog.drain.value = this.drain
    fog.eye.value.copy(this.camera.position)
    fog.across.value.copy(this.right).multiplyScalar(half.w)
    fog.up.value.copy(this.up).multiplyScalar(half.h)
    fog.drift.value.addScaledVector(this.sky.now.wind, -slow * 0.25)
    this.gl.info.reset()
    // (By night nothing asks where the shadows are; but the map is there from the start.)
    this.gl.shadowMap.autoUpdate = this.sun.shadow.intensity > 0 || !this.sun.shadow.map
    // (Come to the lift, the world's picture stays as it was: by now they are elsewhere in it.)
    const { ride } = this
    if (!ride || ride.isOut || this.isWarming) {
      if (this.room) this.mirrored(this.room, dt)
      if (this.veil.isInWay) this.drawWay()
      this.gl.setRenderTarget(this.target)
      this.gl.render(this.scene, this.camera)
      this.reveal()
    }
    this.gl.setRenderTarget(null)
    if (!ride || ride.share < 1) this.gl.render(this.quad, this.quadCamera)
    if (ride) this.drawLift(ride)
  }

  /** What the mirrors in the picture show; and the walls as the camera itself sees them. */
  private mirrored(room: NonNullable<Stage['room']>, dt: number) {
    const view = { eye: this.camera.position, right: this.right, up: this.up, toCamera: this.toCamera, w: this.camera.right, h: this.camera.top, unit: this.unit }
    for (const m of room.mirrors) {
      if (!m.turn(dt, view, this.figure, this.bath?.bathing.steam)) continue
      this.openTo(room, m.toCamera)
      m.draw(this.gl, this.scene)
      // (The shadows are the same for all who look.)
      this.gl.shadowMap.autoUpdate = false
    }
    this.openTo(room, this.toCamera)
  }

  // ── The lift ──

  /** Someone gets into the lift, as they are; from then on it is what is seen, as far as the ride says. */
  board(ride: Ride, { id, worn, held, ...as }: Boarding) {
    this.leaveLift()
    const p = this.person(id, worn, as)
    this.hold(p, held)
    this.lift.take(p)
    this.liftTarget.setSize(this.target.width, this.target.height)
    this.ride = ride
  }
  /** The ride is over. */
  leaveLift() {
    const p = this.lift.empty()
    if (p) this.lift.scene.remove(p), this.remove(p)
    this.ride = null
    this.isWarming = false
    this.liftTarget.setSize(2, 2)
  }
  private drawLift(ride: Ride) {
    const { width, height } = this.target
    if (this.liftTarget.width !== width || this.liftTarget.height !== height) this.liftTarget.setSize(width, height)
    this.lift.set(ride, width, height)
    const { t, z, isLaid, outline, own, covered, fog, drain, share } = this.post.uniforms
    const was = [t, z, isLaid, outline, own, covered, fog, drain, share].map((u) => [u, u.value] as const)
    Object.assign(t, { value: this.liftTarget.texture })
    Object.assign(z, { value: this.liftTarget.depthTexture })
    for (const u of [isLaid, outline, own, covered, fog, drain]) u.value = 0
    share.value = ride.share
    this.gl.shadowMap.autoUpdate = true
    this.gl.setRenderTarget(this.liftTarget)
    this.gl.render(this.lift.scene, this.lift.camera)
    this.gl.setRenderTarget(null)
    this.gl.autoClear = false
    this.gl.render(this.quad, this.quadCamera)
    this.gl.autoClear = true
    for (const [u, value] of was) u.value = value
  }
  /** Who rides, as they go now. */
  moveRider({ person: { z: _z, v, facing, stride, step } }: Ride, dt: number) {
    const p = this.lift.person
    if (p) this.move(p, { facing, vx: 0, vz: v, vy: 0, stride, step, leap: 0 }, dt)
  }

  // ── Before it is seen ──

  /** Has every shader the world is drawn with made, many at once, while the page goes on. Of each there is something in the scene, till `rehearse`. */
  async compile() {
    // (The films, on the graphics card before the first fire is seen, or anyone gets up again.)
    const films = Promise.all([this.fires, this.risings].map((f) => f.ready.then(() => this.gl.initTexture(f.film))))
    const land = new T.BufferGeometry()
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) land.setAttribute(name, new T.Float32BufferAttribute(size * 3, size))
    const tree = new Builder(1)
    buildCell(tree, cellOf('tree'), 0, 0, 0)
    const [things, one, hurt, out] = [this.mesh(tree.geometry()), this.robot('humanoid', 0), this.robot('humanoid', 0), this.robot('humanoid', 0)]
    things.material = this.thingsMaterial
    this.redden(hurt, true)
    this.redden(out, false, 0, true)
    const leaves = tree.foliage.geometry()
    const leafy = leaves && this.leaves.mesh(leaves)
    // (And a room's window.)
    const pane = this.outside.mesh([{ x: 0, y: 0, z: 0, out: [0, 1], w: 1, h: 1, open: 1 }])
    this.samples.add(new T.Mesh(land, this.landMaterial), things, one, hurt, out, pane, this.glassOf(things.geometry), new T.Mesh(things.geometry, this.clearMaterial), ...(leafy ? [leafy] : []))
    this.effects.all(0, 0, 0)
    this.risings.sample()
    // As they are for their shadows, and as the figure; and by themselves.
    const body = (m: T.Material) => figureOf(one.userData.mesh.geometry, m).mesh
    const [apart, alone] = [new T.Group(), new T.Group()]
    apart.add(new T.Mesh(things.geometry, new T.MeshDepthMaterial()), new T.Mesh(land, this.landShadow), body(this.bodyShadow), new T.Mesh(things.geometry, this.flats.own), body(this.flats.own))
    if (leafy?.customDepthMaterial) apart.add(new T.Mesh(leafy.geometry, leafy.customDepthMaterial))
    alone.add(new T.Mesh(things.geometry, this.material), body(this.bodyMaterial))
    // (A shader is of what it draws to, too: a picture of a thing, the world's own, then the screen.)
    const target = pictureTarget(1, 1)
    this.gl.setRenderTarget(target)
    const all = [this.gl.compileAsync(pictureScene(alone), this.camera)]
    this.scene.add(this.samples)
    this.gl.setRenderTarget(this.target)
    all.push(this.gl.compileAsync(this.scene, this.camera), this.gl.compileAsync(apart, this.camera, this.scene))
    this.gl.setRenderTarget(null)
    all.push(this.gl.compileAsync(this.quad, this.quadCamera))
    this.gl.setRenderTarget(this.liftTarget)
    all.push(this.compileLift())
    this.gl.setRenderTarget(null)
    await Promise.all([...all, films, this.skinned])
    target.dispose()
  }
  /** A mirror as in a bathroom, never seen: while it is kept, so are the shaders of the others. */
  private mirror: Mirror | null = null
  /** Has made what only rooms are drawn with, once, while there is time for it. */
  compileRooms() {
    if (this.mirror) return
    this.mirror = new Mirror({ x: 0, y: 0, z: 0, w: 1, h: 1, faces: 'south', lean: 0, by: { x: 0, z: 0, w: 0, d: 0 } }, this.mirrorFrame())
    this.gl.setRenderTarget(this.target)
    void this.gl.compileAsync(this.mirror.group, this.camera, this.scene).catch(() => {})
    this.gl.setRenderTarget(null)
  }
  private mirrorFrame = () => this.glowing(new T.MeshLambertMaterial({ vertexColors: true, transparent: true }), 'vColor.a', 'vColor.rgb')
  /** (With someone in it.) */
  private compileLift() {
    const p = this.person('')
    this.lift.take(p)
    const made = this.gl.compileAsync(this.lift.scene, this.lift.camera)
    this.lift.empty()
    this.lift.scene.remove(p)
    this.remove(p)
    return made
  }
  /** How much of what `compile` asked for is made (0 to 1). */
  get compiled() {
    const all = this.gl.info.programs ?? []
    return all.length ? all.filter((p) => (p as unknown as { isReady: () => boolean }).isReady()).length / all.length : 0
  }
  /** Has what comes and goes in the world made, one with each step: every robot, car and thing there is. */
  *models() {
    const put = (...all: T.BufferGeometry[]) => void this.samples.add(...all.map((g) => this.mesh(g)))
    for (const kind of ROBOT_KINDS)
      for (const style of STYLES) for (let look = 0; look < LOOKS; look++) yield put(robotGeometry(kind, look, styleFrom(style)))
    for (let look = 0; look < BODIES * LOADS; look++) {
      const { body, lamps, brakes, wheels } = carParts(look)
      yield put(body, lamps, brakes, wheels.geometry)
    }
    for (const look of BIKE_LOOKS) {
      const { body, brakes, moving } = bikeParts(look)
      yield put(body, brakes, moving.geometry)
    }
    for (const kind of [...GEAR_KINDS, 'coins', 'crate'] as const) yield put(this.gearGeometry(kind))
  }
  /** Draws all there is once, in sight or not, every way it is ever drawn, so that the graphics card has it all from then on: with each step those of one kind, and how many steps of all are done by then (0 to 1). */
  *rehearse() {
    const { scene } = this
    this.samples.position.copy(this.look)
    // (Whatever flies, again: what `compile` threw may have come down.)
    this.effects.clear()
    this.effects.all(0, 0, 0)
    this.risings.sample()
    this.samples.traverse((o) => (o.layers.enable(VEIL_LAYER), o.layers.enable(FIGURE_LAYER)))
    // (What is drawn with one shader, whichever thing it is of.)
    const kinds = new Map<string, T.Mesh[]>()
    scene.traverse((o) => {
      if (!isDrawable(o)) return
      const key = [o.material].flat().map((m) => m.uuid).join() + [o.type, !!o.customDepthMaterial, o.castShadow, Object.keys(o.geometry.attributes)].join()
      kinds.set(key, [...(kinds.get(key) ?? []), o])
    })
    let done = 0
    for (const some of kinds.values()) {
      this.drawOnly(new Set(some))
      yield ++done / (kinds.size + 2)
    }
    const ride = new Ride(true, HOME_FLOORS[0], () => {})
    this.board(ride, { id: '', worn: {}, held: null })
    this.drawLift(ride)
    this.leaveLift()
    yield ++done / (kinds.size + 2)
    this.gl.setRenderTarget(null)
    this.gl.render(this.quad, this.quadCamera)
    this.effects.clear()
    this.risings.clear()
    scene.remove(this.samples)
    this.samples.traverse((o) => o instanceof T.SkinnedMesh && o.skeleton.dispose())
    this.samples.clear()
    // (Those by themselves, in a light of their own, too.)
    this.takeGearPictures()
    this.personPicture('', {})
  }
  /** These, in sight or not, drawn as they are, through the veil and as the figure; and nothing else. */
  private drawOnly(some: ReadonlySet<T.Object3D>) {
    this.kept.touch()
    const were: [T.Object3D, boolean, boolean, number][] = []
    this.scene.traverse((o) => {
      were.push([o, o.visible, o.frustumCulled, o.layers.mask])
      o.visible = true
      o.frustumCulled = false
      if (isDrawable(o) && !some.has(o)) o.layers.disableAll()
    })
    this.gl.shadowMap.autoUpdate = true
    this.gl.setRenderTarget(this.target)
    this.gl.render(this.scene, this.camera)
    this.drawApart(true, ['own'])
    for (const [o, isVisible, isCulled, mask] of were) (o.visible = isVisible), (o.frustumCulled = isCulled), (o.layers.mask = mask)
    this.kept.touch()
  }

  /** The bars of a room's cage are seen through while the player is behind them. */
  private lookThroughCage() {
    const { room, figure } = this
    if (!room?.cage) return
    const { mesh, box } = room.cage
    const at = new T.Vector3()
    room.cage.hides = !!figure && CAGED_AT.some((h) => new T.Ray(at.set(figure.x, figure.y + h, figure.z), this.toCamera).intersectsBox(box))
    mesh.material = room.cage.hides ? this.clearMaterial : this.material
  }
  /** How far off the room in the way under the ground begins, for each pixel: the farthest, where it is met more than once, so nothing hides the last of it. */
  private drawWay() {
    const { depth } = this.gl.state.buffers
    this.gl.setRenderTarget(this.wayTarget)
    depth.setClear(0)
    this.gl.render(this.wayScene, this.camera)
    depth.setClear(1)
  }
  /** What hides the player, and the player themselves, drawn apart, for the finished picture to lay over the rest. (The player always: whether anything covers them, and what of them, is told by the picture alone, whatever it is.) */
  private reveal() {
    const { isLaid, outline, own, covered } = this.post.uniforms
    const isOn = this.veil.isOn
    const others = new Set(this.outlined.values())
    const isInDark = !this.room && others.has('foeInDark')
    const apart: Apart[] = []
    if (TUNED.outlinePx && this.figure && (this.figure.model.visible || others.has('own'))) apart.push('own')
    if (isOn) for (const who of ['foe', 'other'] as const) if (others.has(who)) apart.push(who)
    if (isInDark) apart.push('foeInDark')
    if ([...this.things.values()].some((t) => t.mesh.visible)) apart.push('thing')
    isLaid.value = isOn ? 1 : 0
    outline.value = apart.includes('thing') ? THING_OUTLINE_PX : 0
    own.value = apart.includes('own') ? TUNED.outlinePx : 0
    covered.value = isOn || isInDark ? TUNED.outlinePx : 0
    if (own.value) this.placeOwn(this.figure!, others.has('own') ? OWN_R.car : OWN_R.figure)
    const elsewhere = isOn ? [...this.chunks].filter(([c]) => !this.veil.isIn(c)).flatMap(([, { land, things, leaves }]) => (leaves ? [land, things, leaves] : [land, things])) : []
    for (const m of elsewhere) m.visible = false
    if (isOn || apart.length) this.drawApart(isOn, apart)
    for (const m of elsewhere) m.visible = true
  }
  /** Where in the picture the player is, no farther from their middle than `r` (m): their outline is looked for there alone. */
  private placeOwn({ x, y, z }: Point, r: number) {
    const { ownAt, ownY } = this.post.uniforms
    const { position, right: w, top: h } = this.camera
    const at = new T.Vector3(x, y + PLAYER_H / 2, z).sub(position)
    ownAt.value.set(0.5 + at.dot(this.right) / (2 * w), 0.5 + at.dot(this.up) / (2 * h), r / (2 * w), r / (2 * h))
    ownY.value = y
  }
  private drawApart(isOn: boolean, apart: readonly Apart[]) {
    const { background } = this.scene
    this.scene.background = null
    // (Nothing has moved since the picture itself was drawn: neither shadows, places nor joints are worked out again.)
    this.gl.shadowMap.autoUpdate = this.scene.matrixWorldAutoUpdate = false
    const { render } = this.gl.info
    const again = () => (render.frame--, this.gl.render(this.scene, this.camera))
    this.gl.setClearColor('#000000', 0)
    if (isOn) {
      this.isVeil.value = 1
      this.camera.layers.set(VEIL_LAYER)
      this.gl.setRenderTarget(this.veilTarget)
      again()
      this.isVeil.value = 0
    }
    this.gl.setRenderTarget(this.figureTarget)
    this.gl.clear()
    this.gl.autoClear = false
    for (const who of apart) {
      this.scene.overrideMaterial = this.flats[who]
      this.camera.layers.set(layerOf(who))
      again()
    }
    this.gl.autoClear = true
    this.scene.overrideMaterial = null
    this.camera.layers.set(0)
    this.scene.background = background
    this.scene.matrixWorldAutoUpdate = true
  }

  /** The sun over what is looked at, moved by whole pixels of its shadow map, so the shadows' edges keep still; as it goes on in the sky, those pixels turn about where it shone last, so that the edges near there do too. */
  private shine(at: T.Vector3) {
    const { toSun } = this
    const { shadow, target, position } = this.sun
    const r = shadow.camera.right
    const side = new T.Vector3(0, 1, 0).cross(toSun).normalize()
    const over = new T.Vector3().crossVectors(toSun, side)
    const step = (r * 2) / shadow.mapSize.x
    const { from } = this.shone
    const isSame = this.shone.toSun.equals(toSun) && this.shone.step === step
    if (!isSame) from.copy(target.position), this.shone.toSun.copy(toSun), (this.shone.step = step)
    // (Gone no farther from where it is than it reaches over the picture, it stays: the shadows of what stands still are there.)
    const gone = [side, over, toSun].map((v) => at.dot(v) - target.position.dot(v))
    if (isSame && Math.max(Math.abs(gone[0]), Math.abs(gone[1])) < SHADOW_AHEAD && Math.abs(gone[2]) < SHADOW_AHEAD * 2) return
    const isWalked = isSame && Math.hypot(...gone) < SHADOW_AHEAD * 4
    const [a, b, c] = [side, over, toSun].map((v, i) => at.dot(v) - from.dot(v) + (isWalked ? T.MathUtils.clamp(gone[i], -SHADOW_AHEAD, SHADOW_AHEAD) * SHADOW_LEAD : 0))
    target.position.copy(from).addScaledVector(side, Math.round(a / step) * step).addScaledVector(over, Math.round(b / step) * step).addScaledVector(toSun, c)
    // (So far off that all whose shadow is followed is before it.)
    const far = Math.ceil(r + Math.min((HEIGHT - LOWEST_Y) / toSun.y, SHADOW_L_MAX / Math.hypot(toSun.x, toSun.z) + HEIGHT) + SHADOW_AHEAD * 4)
    position.copy(target.position).addScaledVector(toSun, far)
    shadow.bias = TUNED.shadowBias / (far + r)
    shadow.normalBias = TUNED.shadowNormalBias
    if (shadow.camera.far === far + r) return
    shadow.camera.far = far + r
    shadow.camera.updateProjectionMatrix()
  }

  /** As it was before a fall: at once at a zoom and turned an angle, with its colours, and nothing in the air. */
  settle(zoom: number, turn: number) {
    this.cut(zoom, turn)
    this.drain = 0
    this.pace = 1
  }
  /** Seen from elsewhere at once: a zoom, turned an angle, and so high over the ground (rad); with nothing in the air. */
  cut(zoom: number, turn: number, raised = RAISED) {
    this.putZoom(zoom)
    this.turning.put(turn)
    this.raised = raised
    this.orient()
    this.shake = 0
    this.thrown.stop()
    this.effects.clear()
    this.risings.clear()
  }
  /** Where the camera is with the next picture, led from one to the next (openingScene.ts): a zoom, an angle, and how high over the ground (rad). */
  lead(zoom: number, turn: number, raised: number) {
    if (zoom !== this.zoom) this.putZoom(zoom)
    this.zoomRestS = 0
    if (turn === this.turning.at && raised === this.raised) return
    this.turning.put(turn)
    this.raised = raised
    this.isLed = true
    this.orient()
  }
  /** A zoom at which a unit is whole small pixels, next to this one: what stands still under it does not shimmer. */
  wholeZoom = (zoom: number) => Math.max(1, Math.round(zoom * this.unitAt1)) / this.unitAt1
  /** The ground jolts: `k` from 0 to 1. */
  jolt(k: number) {
    this.shake = Math.min(1, this.shake + k)
  }
  /** The player's own shot, that way (rad, in the world): the picture is thrown back from it as far as `by` (a share of its height). */
  recoil(facing: number, by: number) {
    const way = new T.Vector3(Math.sin(facing), 0, Math.cos(facing))
    this.thrown.kick(way.dot(this.right), way.dot(this.up), by)
  }

  /** How far over level ground so much of the page is (px, right and down). */
  overGround(x: number, y: number) {
    const [across, near] = [x, y / Math.sin(this.raised)].map((v) => (v * this.dpr) / this.scale / this.unit)
    return { x: this.right.x * across - this.right.z * near, z: this.right.z * across + this.right.x * near }
  }
  /** Where a point of the world is on the page (px from the canvas's box). */
  toPage(x: number, y: number, z: number) {
    const v = new T.Vector3(x, y, z).project(this.camera)
    return { x: (v.x * 0.5 + 0.5) * this.css.w, y: (0.5 - v.y * 0.5) * this.css.h }
  }
  /** One who stands there, on the page: their middle, how far over it their head is, and how long a metre is (px). */
  bodyOnPage({ x, y, z }: Point) {
    const at = this.toPage(x, y + PLAYER_H / 2, z)
    return { ...at, head: at.y - this.toPage(x, y + PLAYER_H, z).y, metre: this.toPage(x + this.right.x, y + PLAYER_H / 2, z + this.right.z).x - at.x }
  }
  /** The line of sight through a point of the page: from where it comes over the world, and its way. (What shakes the picture moves nothing that is aimed at.) */
  ray(px: number, py: number) {
    const o = new T.Vector3((px / this.css.w) * 2 - 1, 1 - (py / this.css.h) * 2, 0).unproject(this.camera).addScaledVector(this.right, -this.off.right).addScaledVector(this.up, -this.off.up)
    const d = this.toCamera.clone().negate()
    return { o: o.addScaledVector(d, (HEIGHT + 4 - o.y) / d.y), d }
  }

  /** A picture of an item by itself, for the hotbar and the bag. */
  picture(item: Item) {
    const { r, y } = item.what === 'pickaxe' ? { r: 0.8, y: 0.5 } : item.what === 'bomb' ? { r: 0.5, y: 0.36 } : item.kind === 'tablet' ? { r: 1.12, y: 0.8 } : { r: 0.88, y: item.shape === 'slab' ? 0.3 : 0.5 }
    const mesh = new T.Mesh(itemModel(item), this.material)
    const [picture] = this.picturesOf([{ mesh, middle: new T.Vector3(0, y, 0), r }])
    mesh.geometry.dispose()
    return picture
  }
  /** The same of what a survivor carries. */
  gearPicture(kind: GearKind) {
    if (!this.gearPictures.size) this.takeGearPictures()
    return this.gearPictures.get(kind)!
  }
  /** A weapon from its side, in squares (weaponMark.ts): made as it is first asked for. */
  weaponMark(kind: GearKind) {
    let rows = this.weaponMarks.get(kind)
    if (!rows) this.weaponMarks.set(kind, (rows = weaponMark(this.gearGeometry(kind), GEAR[kind].is === 'gun')))
    return rows
  }
  /** Of all of it, at once: each read back from the graphics card by itself, as it is picked up, would hold up that frame. */
  private takeGearPictures() {
    if (this.gearPictures.size) return
    const pictures = this.picturesOf(GEAR_KINDS.map((kind) => posed(kind, new T.Mesh(this.gearGeometry(kind), this.material))))
    GEAR_KINDS.forEach((kind, i) => this.gearPictures.set(kind, pictures[i]))
  }
  /** The same of a robot, as it comes for someone. */
  robotPicture(kind: RobotKind, px = 72) {
    const robot = this.robot(kind, 0)
    for (let s = 0; s < ROBOT_POSED_S; s += 0.05) this.move(robot, { facing: 0, vx: 0, vz: 0, vy: 0, stride: 0.9, step: 0.4, leap: 0, isAfter: 0.5 }, 0.05)
    robot.updateMatrixWorld(true)
    const box = new T.Box3().setFromObject(robot, true)
    const size = box.getSize(new T.Vector3())
    const [picture] = this.picturesOf([{ mesh: robot, middle: box.getCenter(new T.Vector3()), r: Math.max(Math.hypot(size.x, size.z) * 0.6, size.y) * 0.54 }], px, px, PERSON_VIEW)
    this.remove(robot)
    return picture
  }
  /** The same of a taxi that drives itself: no one in it, its lamps lit. */
  taxiPicture(kind: TaxiKind, px = 72) {
    const look = taxiLook(kind)
    const car = this.car(look)
    this.harmCar(car, look, 0, { ...unharmed(look), driver: 'machine' })
    car.updateMatrixWorld(true)
    const box = new T.Box3().setFromObject(car, true)
    const size = box.getSize(new T.Vector3())
    const [picture] = this.picturesOf([{ mesh: car, middle: box.getCenter(new T.Vector3()), r: (size.x + size.z) * 0.36 }], px)
    this.remove(car)
    return picture
  }
  /** The same of what goes on two wheels. */
  bikePicture(kind: BikeKind, px = 72) {
    const bike = this.car(bikeLook(kind))
    bike.updateMatrixWorld(true)
    const box = new T.Box3().setFromObject(bike, true)
    const size = box.getSize(new T.Vector3())
    const [picture] = this.picturesOf([{ mesh: bike, middle: box.getCenter(new T.Vector3()), r: (size.x + size.z) * 0.4 }], px)
    this.remove(bike)
    return picture
  }
  /** A picture of a person by themselves, all of them, in what they have on; `isBack`: from behind. */
  personPicture(id: string, worn: Worn, as?: As, w = 40, h = 80, isBack = false) {
    const p = this.person(id, worn, as)
    if (isBack) p.rotation.y = Math.PI
    p.updateMatrixWorld(true)
    const box = new T.Box3().setFromObject(p, true)
    const size = box.getSize(new T.Vector3())
    const [picture] = this.picturesOf([{ mesh: p, middle: box.getCenter(new T.Vector3()), r: Math.max(size.y * 0.53, ((Math.hypot(size.x, size.z) / 2) * h) / w) }], w, h, PERSON_VIEW)
    this.remove(p)
    return picture
  }
  /** Who serves at a window, in each pose they take there. */
  bust(server: Server) {
    const sitters = bustSitters(server, this.bodyMaterial)
    const images = imagesOf(this.gl, sitters, BUST_W, BUST_H, BUST_VIEW)
    for (const { mesh } of sitters) (mesh.geometry.dispose(), mesh.skeleton.dispose())
    return images
  }
  /** `w` and `h`: each picture's pixels. */
  private picturesOf = (sitters: Sitter[], w?: number, h?: number, view?: T.Vector3) => picturesOf(this.gl, sitters, w, h, view)

  get triangles() {
    return this.gl.info.render.triangles
  }
  /** Whether a square is among what is drawn. */
  isDrawn(c: number) {
    return this.chunks.has(c)
  }
  /** Takes back what the picture tells the dev readout. */
  private untold = devScene(() => ({ triangles: this.triangles, calls: this.gl.info.render.calls, chunks: this.chunks.size }))
  /** For the dev panel: what the picture takes. */
  get load() {
    return { triangles: this.triangles, calls: this.gl.info.render.calls, squares: this.chunks.size }
  }

  end() {
    this.untold()
    this.untune()
    this.sky.end()
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.LineSegments) o.geometry.dispose()
    })
    for (const g of [...this.gear.values(), ...this.fullGuns.values()]) g.dispose()
    for (const t of [this.veilTarget, this.wayTarget, this.figureTarget]) t.dispose()
    for (const m of Object.values(this.flats)) m.dispose()
    this.veil.caps.geometry.dispose()
    this.veil.caps.material.dispose()
    this.veil.outside.geometry.dispose()
    this.veil.outside.material.dispose()
    this.aimLine.dispose()
    this.leaves.end()
    this.lampLight.dispose()
    this.lift.end()
    this.liftTarget.dispose()
    this.fires.end()
    this.risings.end()
    for (const m of [...this.shining.values(), ...this.shiningFree]) m.dispose()
    this.landMaterial.map?.dispose()
    this.landMaterial.normalMap?.dispose()
    this.target.dispose()
    this.gl.dispose()
    this.gl.forceContextLoss()
  }
}

/** Among leaves a line is drawn only where they stand so far before what is behind them (units): round a bough, not round each leaf. */
const LEAF_LINE = 2.4
/** Where the picture's alpha is less, a flame is before what is there (fires.ts), and no line is drawn. */
const FLAME_ALPHA = 0.35
/** The player is covered by what is so far before them, and no lower than this over their feet (m): grass and a kerb cover nothing. */
const HIDES_FROM = 0.15
const HIDES_H = 0.35
/** The small picture, finished: what hides the player laid over it, and the outline of whatever of them is covered; fog, thickest low on the land and drifting with the wind; for one who has fallen, the colours gone (`drain`) and the edges dark; an ink line where a thing stands well in front of what is behind it (not where the ground only falls away, or by a kerb's height), and few colours, quiet ones, dithered between (their grain on the land: grain.ts). */
const POST = `varying vec2 u;uniform sampler2D t,z,veil,veilZ,figure,figureZ;uniform vec2 px,drift,grainAt;uniform float fog,isLaid,outline,own,ownY,covered,drain,share;uniform vec4 ownAt;uniform vec3 fogColor,eye,across,up,toCamera;
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
const mat3 A=mat3(.4122,.2119,.0883,.5363,.6807,.2817,.0514,.1074,.6300),B=mat3(.2105,1.978,.0259,.7936,-2.4286,.7828,-.0041,.4506,-.8087);
float d(vec2 o){return texture2D(z,u+o*px).r*${(FAR - NEAR).toFixed(1)};}
float bend(vec2 o){return d(o)+d(-o)-2.*texture2D(z,u).r*${(FAR - NEAR).toFixed(1)};}
float bayer(vec2 p){ivec2 i=ivec2(mod(p,4.));int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);return (float(m[i.y*4+i.x])+.5)/16.-.5;}
float e(vec2 o){return texture2D(veilZ,u+o*px).r*${(FAR - NEAR).toFixed(1)};}
vec4 g(vec2 o){return texture2D(figure,u+o*px);}
bool isCovered(vec2 o){float w=d(o);return texture2D(veil,u+o*px).a>0.&&e(o)<w&&texture2D(figureZ,u+o*px).r*${(FAR - NEAR).toFixed(1)}<w+.3;}
bool isHid(vec2 o){float w=isLaid>0.?min(d(o),e(o)):d(o);return texture2D(figureZ,u+o*px).r*${(FAR - NEAR).toFixed(1)}-w>${HIDES_FROM.toFixed(2)}&&eye.y+up.y*((u+o*px).y*2.-1.)-toCamera.y*(w+${NEAR.toFixed(1)})>ownY+${HIDES_H.toFixed(2)};}
bool isShown(vec2 o,float a){return isLaid>0.&&isCovered(o)||a>.6&&texture2D(figureZ,u+o*px).r*${(FAR - NEAR).toFixed(1)}<d(o)+.3;}
vec3 low(vec3 c){return c/(1.+max(0.,max(c.r,max(c.g,c.b))-1.));}
void main(){vec4 seen=texture2D(t,u);vec3 c=low(seen.rgb);
float here=d(vec2(0.)),far=max(max(d(vec2(1.,0.)),d(vec2(-1.,0.))),d(vec2(0.,1.)));if(seen.a>${FLAME_ALPHA}&&far-here>(seen.a<.6?${LEAF_LINE}:.8)&&max(bend(vec2(1.,0.)),bend(vec2(0.,1.)))>1.1)c*=.55;
bool isBy=own>0.&&abs(u.x-ownAt.x)<ownAt.z&&abs(u.y-ownAt.y)<ownAt.w;
float who=isLaid>0.||outline>0.||covered>0.||isBy?g(vec2(0.)).a:0.,me=who>.8||who>.3&&isLaid>0.&&isCovered(vec2(0.))?1.:0.;
if(isLaid>0.){vec4 v=texture2D(veil,u);float w=e(vec2(0.));if(v.a>0.&&w<here){v.rgb=low(v.rgb);if(max(max(e(vec2(1.,0.)),e(vec2(-1.,0.))),e(vec2(0.,1.)))-w>.8)v.rgb*=.5;
c=here>${(FAR - NEAR - 1).toFixed(1)}?v.rgb*.5:mix(v.rgb,c,mix(v.a,1.,me*.7));}}
if((outline>0.||covered>0.||isBy)&&(who<.8||who>.95)){vec3 line;float o=0.,most=max(max(outline*outline,covered*covered),isBy?own*own:0.);for(float i=-3.;i<=3.;i++)for(float j=-3.;j<=3.;j++){float r=i*i+j*j-.5;if(r>most)continue;vec4 q=g(vec2(i,j));
if(q.a>.95){if(who<.8&&r<=outline*outline)o=1.,line=q.rgb;}else if(q.a>.8){if(isBy&&r<=own*own&&isHid(vec2(i,j)))o=1.,line=q.rgb;}else if(o<.5&&q.a>.3&&who<.3&&r<=covered*covered&&isShown(vec2(i,j),q.a))o=.5,line=q.rgb;}if(o>0.)c=line;}
if(fog>.01){vec2 s=u*2.-1.;vec3 w=eye+across*s.x+up*s.y-toCamera*(here+${NEAR.toFixed(1)});
vec2 q=w.xz+drift;float k=n(q*.11)*.6+n(q*.27+7.)*.3+n(q*.6)*.1;c=mix(c,fogColor,clamp(fog*(.1+exp(-max(0.,w.y-6.5)*.2)*(smoothstep(.2,.8,k)*.75)),0.,.7));}
vec3 l=B*pow(max(A*c,0.),vec3(1./3.));if(drain>0.){l.yz*=1.-.9*drain;l.x*=1.-drain*(.04+.45*smoothstep(.45,1.35,length(u*2.-1.)));}float b=bayer(gl_FragCoord.xy+grainAt);l.yz*=.93;l.x=(floor(l.x*26.+.5+b*.4))/26.;l.yz=floor(l.yz*55.+.5+b*.2)/55.;
vec3 m=mat3(1.,1.,1.,.3963,-.1056,-.0894,.2158,-.0639,-1.2915)*l;m=m*m*m;
c=mat3(4.0767,-1.2685,-.0042,-3.3077,2.6098,-.7034,.2309,-.3413,1.7076)*m;gl_FragColor=vec4(clamp(c,0.,1.),share);
#include <colorspace_fragment>
}`
