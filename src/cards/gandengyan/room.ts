// The gan deng yan table in 3D, seen from the player's own side, a little above their hand: the square table
// (squareTable.ts) and the other players' places round it (one across, two at the sides, or all three), the
// player's own cards held up in front of the camera, as dou dizhu's are (doudizhu/room.ts).
//
// The others' hands lie at the compass points, each at the middle of its side: due east, north and west of the
// turn's clock, which is in the very middle of the baize. A side's minions lie beside its hand, the player's own in
// front of them; each one's last play is between them and the clock. The deck lies off to one side; what is
// discarded shrinks away and is seen no more, and a secret is not laid on the table.
//
// It is lit as the other card rooms are, by a light box over the table and a lamp straight from it for the
// shadows; the picture is the same film. The room plays the game's log (game.ts) back step by step: each step's
// snapshot is the table as it should be, and every card moves from where it is to where the snapshot has it.

import * as THREE from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'

import { CARD_H, CARD_W, courtsLoaded } from '../art'
import { FELT, FRAME_TOP, buildSquareTable } from '../squareTable'
import { layPlays, PLAY_ROW, PLAY_STEP, extent, type Area, type Lain } from './quarters'
import { gandengyanTuning } from './tuning'
import { DECK_SIZE, isFrozen, isSkill, type EventKind, type Piece, type Snap, type TableEvent } from './game'
import { SKILLS, SKILL_KEYS, type SkillKey } from './skills'
import { BURN_MS, BOMB_LAND_MS, LEAVE_MS, SHOW_MS, WAVE_SPEED, nextAct, type Act, type Look, type Show } from './acts'
import { Effects, type Carried, type Reach, type Stage } from './effects'
import type { HandAt } from './ice'
import { HAND_OVER, flyAt, smooth, styleOf, type Flight } from './flight'
import { Burning, type Burnt } from './burn'
import { leanOf } from './storm'
import { MINIONS, MINION_ART, RARITY_INK, SKILL_FACES, photosLoaded } from './art'
import { HEALTH_AT, Tokens } from './tokens'
import { CARD_T, FaceLayers, FaceLayersMaterial, backMaterial, buildFloor, cardGeometry, edgeMaterial, warmFaceLayers } from '../props'
import { cardRoomRenderer, inCasino } from '../casino'
import { cardSound, dealSound } from '../sound'
import { type RenderingKey, applyRendering, isRenderingKey, isRigKey, renderingTuning } from '@/shared/rendering'
import { extentOf, leanCamera, nearestFitting } from '@/shared/camera'
import { Pacer } from '@/shared/pace'
import { carry, falling, near, restOf, settling, stateOf, swell, type Box, type State, type Way } from '@/shared/motion'
import { Post } from '@/shared/post'
import { release } from '@/shared/release'
import { sceneReady } from '@/layouts/curtain'
import { cssPx } from '@/components/layout'
import { compileFor } from '@/shared/warm'

const T = gandengyanTuning.values
/** At most this many device pixels in the picture (a 4K screen's), for the GPU. */
const MAX_PX = 8.3e6

/** A card played is never wider on the screen than this many times the player's own in the hand. */
const PLAY_GROW = 1.3
/** A trap another's card turned up, against the cards of its player's play. */
const BARED = 0.74
/** The minions, and the others' hands, and the deck, against a card's own size. */
const TOKEN = 1.12
const BACKS = 1.1
/** The others' hands: face down in a fan along their sides, this far apart at the most, the fan this long at the most. */
const HELD_STEP = 13
const HELD_SPAN = 110
/** What lies along the table's edge is this far in from it, and one thing on the table this far from the next (mm). */
const EDGE_IN = 8
const ROW_GAP = 10
/** A clock's face over the table folds in to a ring so large (mm). */
const WHEEL_IN = 70
/** The whirl round the turn's clock while the order of play is turned round: this far out, of the clock's own half; and its colour where no card says. */
const WHIRL_OUT = 1.32
const REVERSED = '#fbbf24'

/**
 * How large things are on the table and where they lie (mm), for the picture and how many play (see planned).
 */
type Plan = {
  /** The others' hands' middle from the table's, and half of how far one goes along its side. */
  held: number
  heldHalf: number
  /** A minion to the next; the middle from the table's of the row across, of the player's own, and the sides' rows' z. */
  step: number
  board: number
  mineBoard: number
  sideBoard: number
  /** The baize's near edge as it is seen (z). */
  near: number
  /** The player's own minions' row's middle: in the near corner at their left, the rest of their part their plays'. */
  mineX: number
  deck: [x: number, z: number]
}

/** How much of the light the cards' faces throw back as a mirror does (the casino's stock: 0.7). */
const FACE_SPECULAR = 0.3
/** A minion struck: how far it is knocked round (rad) and up (mm), and how long it takes to come back down (ms). */
const STRUCK_RAD = 0.32
const STRUCK_LIFT = 26
const STRUCK_MS = 420
/** A card shown large, as high over the baize as it is taken to be (mm: its shadow's), and a minion falls from there; an edge of it comes down first, so far up at the other side (rad), and slaps flat (ms). */
const DROP_HIGH = 420
const DROP_TILT = 0.15
const SLAP_MS = 70
/** And the card jolts where it lies, it alone, less and less (ms): knocked on by this much of the speed it came at, hopping up off the baize (mm), rocking and swung round (rad). */
const JOLT_MS = 340
const JOLT = { on: 0.3, hop: 6, rock: 0.055, swing: 0.05 }
/** Held sideways, the baize ends this far over the hand (CSS px): the frame's near side between them. */
const LOW_GAP = 12
/** How much of the table's frame is in the picture at the sides, at least (mm). */
const SIDE_FRAME = 14
/** The player's own cards, as a fraction of a card's height: their rows' overlap, and how far a chosen card rises. */
const ROW_RISE = 0.42
const CHOSEN_RISE = 0.2
/**
 * Each card's step across its row, as a fraction of its width, the least it may be and the most: over a playing card
 * (its index in the clear), over a skill card (its name, across its middle, in the clear), and from the last playing
 * card to the first skill card, a little apart.
 */
const STEP = { card: { least: 0.3, most: 0.5 }, skill: { least: 0.86, most: 0.88 }, group: { least: 0.36, most: 0.66 } }
/** The hand's lowest point is kept this high over the baize (mm): it is held over the table, never through it. */
const HAND_CLEAR = 140
/** A card out of the hand goes up out of it first, for this share of its way: clear of the others by then, and never slower on from there. */
const UP_FIRST = 0.1
/** And no higher than this (mm), well under the lamp and its light box: from a lens far over the table, it is held larger instead. */
const HAND_HIGH = 420
/** A play held in the air over the table: so far on its way there, this high over the baize (mm), turned to the lens by so much; and rising and sinking by this (mm, ms). */
const ALOFT = { on: 0.55, high: 210, tilt: 0.55, size: 1.25, bob: 7, every: 3200 }
/** Each of the player's cards this much (mm) nearer the lens than the one under it. */
const HAND_STEP = 1.4

type Pose = { p: THREE.Vector3; q: THREE.Quaternion }

/** A player's place as seen from the player's own. */
export type Place = 'me' | 'right' | 'across' | 'left'

/** Seat s's place as seen from seat `me`, `size` playing: with two the other is across; with three, at the right and the left. */
export function placeOf(s: number, me: number, size: number): Place {
  const v = (((s - me) % size) + size) % size
  if (v === 0) return 'me'
  if (size === 2) return 'across'
  if (size === 3) return v === 1 ? 'right' : 'left'
  return (['me', 'right', 'across', 'left'] as const)[v]
}

/** Where a card belongs: each place's pose is worked out when it is needed (the player's hand moves with the camera). */
type Slot =
  | { at: 'deck'; i: number }
  /** Discarded: shrunk away where it was, and not seen again till it is back in the deck. */
  /** Out of sight; of a hand's card burning away there, `s`: how large it is. */
  | { at: 'gone'; p: [number, number, number]; q: [number, number, number, number]; s?: number }
  /** A trap another's card turned up: face up before its player, till the next step. */
  | { at: 'bared'; seat: number }
  | { at: 'mine'; i: number; n: number; chosen: boolean }
  | { at: 'held'; seat: number; i: number; n: number; up: boolean }
  /** `lain`: where the play lies and how large, as the plays on the table have it (see laid): once that changes, it moves. */
  | { at: 'played'; seat: number; i: number; n: number; lain?: string }
  /** A play in the air, half way from its player's hand to the table, while a trap it has sprung has its say. */
  | { at: 'aloft'; seat: number; i: number; n: number }
  | { at: 'board'; seat: number; i: number }
  | { at: 'secret'; seat: number; up: boolean }
  | { at: 'shown' }

/** How fast a card goes: its place (mm), its turn (rad, about each axis) and its scale, a ms. */
type Speed = { p: THREE.Vector3; w: THREE.Vector3; s: number }

/** A card on its way (see `at`): from where it was, at the speed it had there, to where its place is. */
type Move = {
  from: Pose
  fromScale: number
  speed: Speed | null
  t0: number
  dur: number
  lift: number
  done?: () => void
  /** Carried by an effect, or slammed down: its way (flight.ts); out of a hand held up. */
  flight?: Flight
  isFromHand?: boolean
  /** It has been drawn on its way. */
  isSeen?: boolean
  /** Coming down into the hand by now. */
  isInto?: boolean
  /** Out of the air over the table (aloft). */
  isAloft?: boolean
  /** Dropped on the table from where it was shown large on the screen (see dropped). */
  drop?: State & { hard: number }
}

type CardObj = {
  /** Where it is (drawn as its instance of the deck: see sync). */
  mesh: THREE.Object3D
  /** Its instance in the deck. */
  i: number
  /** The id it is known by now, once out of the deck (null: one of the deck's, face down). */
  id: number | null
  /** The card it is, if it is known. */
  card: Piece | null
  slot: Slot
  pose: Pose
  scale: number
  move?: Move
  /** A minion's: how far it has turned from a card to what it is on the table, and since when (see turned). */
  token?: { to: number; way: Way; t0: number }
  /** Darker (passed over by a finger choosing cards, or a skill card that cannot be cast now): its face's colour going to `to` from `from` since `t0`. */
  passed?: { from: number; to: number; t0: number }
  /** It burns away since `t0`, or has (see burn). */
  burnt?: Burnt & { t0: number }
}

/** A card a finger has passed over, choosing: its face's colour (a state of the card, as a chosen one is raised). */
const PASSED = 0.55
/** A skill card of the player's that cannot be cast now, on their turn: its face's colour, darker still. */
const UNUSABLE = 0.4
/** How long a card takes to darken or come back (ms). */
const PASSED_MS = 80

/** A paradox's book: so high over the table (mm); its film's picture as wide as this much of the table's width, and no wider than this much of the picture's height; and so much of that over the table's middle. */
const BOOK = { high: 170, wide: 1.38, tall: 0.95, up: 0.05 }
/** How long a card put on the table, or taken up, takes to turn to a minion or back (ms). */
const TURN_MS = 380

export type GandengyanRoomOptions = {
  /** Where the page counts a seat's traps. */
  trapAt?: (seat: number) => Spot | null
  /** Where the page shows the turn's clock, and half of how wide it is (null: it does not now): see setClock. */
  clockAt?: () => (Spot & { r: number }) | null
  /** Where the page tells this card's rule, or will once it is in force (CSS px). */
  ruleAt?: (skill: SkillKey) => Spot | null
  /** The parts of the picture the page covers over the table (the others' tags), for the plays to keep clear of (CSS px). */
  covers?: () => { left: number; right: number; top: number; bottom: number }[]
  /**
   * A card shown to all is the page's to draw till it lies on the table again: it comes `out` of a place on the screen
   * (`at`), is `there`, goes `away` to another (a minion dropped there, the room's already: see dropped), and is `gone`.
   */
  onShow?: (phase: ShowPhase, s: Show, at: Box | null, now: number) => void
  /** Where the page has the card it shows, and how fast it goes (x, y, width: CSS px). */
  shownAt?: (now: number) => State | null
  /** An act (acts.ts) starts: what is announced before any of its steps is the page's to show. */
  onAct?: (a: Act) => void
  /** The steps are played as they start: the page shows the table they lead to. */
  onStep?: (e: TableEvent) => void
  /** Nothing left to play. */
  onIdle?: () => void
  still?: boolean
  sound?: boolean
  /** The seat the picture is taken from (-1: someone watching, from seat 0's place). */
  seat?: number
  /** CSS px of the picture kept clear of the table above (under the page's own row) and below the hand (its controls). */
  top?: number | (() => number)
  bottom?: number | (() => number)
  /** CSS px of the picture kept clear of the table and the hand at the left and the right (the page's columns on a phone held sideways). */
  left?: number | (() => number)
  right?: number | (() => number)
  /** CSS px of the picture kept clear of the hand at the left and the right (by default, none: the whole width). */
  handLeft?: number | (() => number)
  handRight?: number | (() => number)
  /** The device's lean, read each frame (see src/shared/tilt.ts). */
  tilt?: { x: number; y: number }
  /** The hand's height on the screen changed (CSS px: see handHeight). */
  onLayout?: (handHeight: number) => void
  /** The table lies elsewhere in the picture: what the page puts by its places (middle, handBox) is elsewhere too. */
  onFrame?: () => void
}

export type ShowPhase = 'out' | 'there' | 'away' | 'gone'

/** A point of the picture (CSS px from its top left). */
export type Spot = { x: number; y: number }

/** The layer of what only the lamp sees, for its shadow (see sync). */
const SHADOW_LAYER = 1

export class GandengyanRoom {
  private gl: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(T.fov, 1, 40, 12000)
  private post: Post
  private ratio = 3
  private pacer = new Pacer([
    () => {
      if (!this.post.occlusion) return false
      this.post.occlusion = false
      this.dirty = true
      return true
    },
  ])
  private cardGeo: THREE.BufferGeometry
  /** The deck, all its cards in one instanced mesh (see doudizhu/room.ts): each card's face a layer of one texture. */
  private deck: THREE.InstancedMesh
  /** The deck again, for the lamp's shadow only (see sync). */
  private shadowDeck: THREE.InstancedMesh
  private lamp: THREE.SpotLight
  private layers: FaceLayers
  /** Each card's face (its layer) and its darkening (see setPassed), per instance. */
  private faceLayer: THREE.InstancedBufferAttribute
  private faceShade: THREE.InstancedBufferAttribute
  private objs: CardObj[] = []
  /** The cards out of the deck, by id. */
  private byId = new Map<number, CardObj>()
  private queue: TableEvent[] = []
  /** The act being played (acts.ts): since when, how many of its steps have been, and till when at least. */
  private act: (Act & { t0: number; n: number; until: number }) | null = null
  private fx: Effects
  /** The cards burning away, apart from the deck (burn.ts). */
  private burning: Burning
  /** The minions on the table, or on their way to it or from it, apart from the deck too (tokens.ts). */
  private tokens: Tokens
  /** Where each minion last lay (by id): what it does as it goes comes from there. */
  private lain = new Map<number, THREE.Vector3>()
  /** No motion wanted (prefers-reduced-motion), or a picture asked to be still: no effects, and each card straight to its place. */
  private isPlain = false
  private snap: Snap | null = null
  private chosen = new Set<number>()
  /** The player's own cards a finger has passed over (see setPassed), and their skill cards that cannot be cast now (see setUnusable). */
  private passedIds = new Set<number>()
  private unusable = new Set<number>()
  /** Each minion's health as it was last shown (by id): one whose health falls is struck (see arrange). */
  private health = new Map<number, number>()
  private raf = 0
  private dirty = true
  /** Stops painting the faces ahead (see warmFaceLayers). */
  private unwarm = () => {}
  private size = { w: 1, h: 1 }
  private disposed = false
  private compiled = false
  /** The room's own time: the page's (performance.now), as much faster or slower since it was last set (see setTimeScale). */
  private clockAt = { real: 0, own: 0 }
  timeScale = 1

  now(real = performance.now()) {
    return this.clockAt.own + (real - this.clockAt.real) * this.timeScale
  }

  /** When a moment of the room's time is, on the page's clock. */
  realOf(own: number) {
    return this.clockAt.real + (own - this.clockAt.own) / this.timeScale
  }

  /** How fast everything in the room goes, from now on: 1 as it is, 0.5 half as fast. */
  setTimeScale(k: number) {
    if (k === this.timeScale) return
    const real = performance.now()
    this.clockAt = { real, own: this.now(real) }
    this.timeScale = k
  }

  private me: number
  private leaning = { x: 0, y: 0 }
  private untune: () => void = () => {}
  /** The player's hand, as laid out for this picture: a card's width on the screen, its rows, the scale it is held at, and how far from the lens. */
  private handLayout = { cw: 80, rows: 1, k: 1, depth: 600 }
  /** The space kept under the hand (CSS px): the home indicator's, on a phone. */
  private foot = 6
  /** The middle of the baize as the picture shows it: on the screen, and on the baize (z, mm). */
  private centre = { x: 0, y: 0, z: 0 }
  /** How large a mm of the table is in the picture, across its middle, and how much less it is along it (CSS px). */
  private perMm = 1
  private steep = 1
  private plan: Plan = this.planned()
  private canvas: HTMLCanvasElement
  /** Nothing drawn and nothing played while set (a scene kept for later, out of sight). */
  paused = false

  constructor(
    canvas: HTMLCanvasElement,
    private o: GandengyanRoomOptions = {},
  ) {
    this.canvas = canvas
    this.me = Math.max(0, o.seat ?? 0)
    this.gl = cardRoomRenderer(canvas)

    inCasino(this.gl, this.scene)

    // A card room lights its table: a light box over it, and a lamp straight from it for the shadows, its
    // beam wide enough to take in the players' hands held over the table's edge, and falling off past them.
    RectAreaLightUniformsLib.init()
    const box = new THREE.RectAreaLight(0xffffff, 1, 1100, 1100)
    box.position.set(0, 1250, 0)
    box.rotation.x = -Math.PI / 2
    const lamp = new THREE.SpotLight(0xffffff, 1, 0, 0.78, 0.6, 0)
    // (Over the player's side of the table: mirrored in the frame's near side, where the picture is taken from, it glared.)
    lamp.position.set(40, 1300, 480)
    lamp.target.position.set(0, 0, 80)
    lamp.castShadow = true
    lamp.shadow.camera.near = 600
    lamp.shadow.camera.far = 2600
    lamp.shadow.mapSize.set(2048, 2048)
    // What it sees for its shadow: the deck's shadow is cast by a deck of its own (see sync).
    lamp.shadow.camera.layers.enable(SHADOW_LAYER)
    this.lamp = lamp
    const hemi = new THREE.HemisphereLight('#4a3c30', '#200a0e', 1)
    this.scene.add(box, lamp, lamp.target, hemi, this.camera)
    this.post = new Post(this.gl, this.scene, this.camera, renderingTuning.values, o.still)
    const parts = { gl: this.gl, scene: this.scene, post: this.post, fill: box, key: lamp, bounce: hemi, shadowSpan: () => 2 * lamp.position.y * Math.tan(lamp.angle) }
    const tune = (k: RenderingKey | keyof typeof T) => {
      if (isRenderingKey(k) || isRigKey(k)) applyRendering(k, renderingTuning.values, T, parts)
      else this.refit()
      this.dirty = true
    }
    for (const k of [...Object.keys(renderingTuning.values), ...Object.keys(T)] as (RenderingKey | keyof typeof T)[]) tune(k)
    const unlook = renderingTuning.on(tune)
    const untune = gandengyanTuning.on(tune)
    this.untune = () => {
      unlook()
      untune()
    }

    const table = buildSquareTable()
    this.scene.add(table, buildFloor())
    this.isPlain = !!o.still || matchMedia('(prefers-reduced-motion: reduce)').matches
    this.fx = new Effects(this.scene, (table.children[0] as THREE.Mesh).material as THREE.Material, this.gl, this.camera)
    this.fx.shadowsOf(SHADOW_LAYER)
    this.fx.handAt = (s) => this.handAt(s)
    // (Seen through ice, which blurs it: a smaller picture will do.)
    this.gl.transmissionResolutionScale = 0.6
    this.cardGeo = cardGeometry()
    // Turned about the card's middle (its thickness), so a flip keeps it in place.
    this.cardGeo.translate(0, -CARD_T / 2, 0)
    this.layers = new FaceLayers(this.gl, [...SKILL_FACES, ...MINION_ART], photosLoaded())
    const back = this.layers.layerOf(null)
    const geo = this.faceGeometry(DECK_SIZE, back)
    this.faceLayer = geo.getAttribute('faceLayer') as THREE.InstancedBufferAttribute
    this.faceShade = geo.getAttribute('faceShade') as THREE.InstancedBufferAttribute
    // A matte stock, not the casino's coated one: the light box mirrored in the coat greys the skill cards' dark faces.
    const face = new FaceLayersMaterial(this.layers.texture)
    face.clearcoat = 0
    face.specularIntensity = FACE_SPECULAR
    this.deck = new THREE.InstancedMesh(geo, [face, backMaterial(), edgeMaterial()], DECK_SIZE)
    this.deck.receiveShadow = true
    // (Its cards are all over the table, and move: never left out as off the picture.)
    this.deck.frustumCulled = false
    // Placed where the camera is, its cards about the lens (see sync).
    this.deck.matrixAutoUpdate = false
    this.shadowDeck = new THREE.InstancedMesh(geo, this.deck.material, DECK_SIZE)
    this.shadowDeck.castShadow = true
    this.shadowDeck.frustumCulled = false
    this.shadowDeck.matrixAutoUpdate = false
    this.shadowDeck.layers.set(SHADOW_LAYER)
    this.burning = new Burning(this.gl, this.camera, this.layers.texture, FACE_SPECULAR)
    this.tokens = new Tokens(this.layers.texture, FACE_SPECULAR)
    this.tokens.shadow.layers.set(SHADOW_LAYER)
    const token = this.tokens.mesh.geometry
    token.computeBoundingBox()
    this.cardGeo.computeBoundingBox()
    this.hull.copy(this.cardGeo.boundingBox!).union(token.boundingBox!)
    this.scene.add(this.deck, this.shadowDeck, this.burning.group, this.tokens.mesh, this.tokens.shadow)
    for (let i = 0; i < DECK_SIZE; i++) {
      const slot: Slot = { at: 'deck', i }
      const c: CardObj = { mesh: new THREE.Object3D(), i, id: null, card: null, slot, pose: this.poseOf(slot), scale: 1 }
      this.objs.push(c)
      this.place(c)
    }
    this.sync(this.now())
  }

  /** The card's shape for `n` instances, each with its face's layer (`layer` to begin with) and no darkening. */
  private faceGeometry(n: number, layer: number) {
    const base = this.cardGeo
    const geo = new THREE.BufferGeometry()
    // The card's own buffers, shared (sent to the graphics card once).
    for (const [k, a] of Object.entries(base.attributes)) geo.setAttribute(k, a)
    geo.setIndex(base.index)
    for (const g of base.groups) geo.addGroup(g.start, g.count, g.materialIndex)
    geo.setAttribute('faceLayer', new THREE.InstancedBufferAttribute(new Float32Array(n).fill(layer), 1))
    geo.setAttribute('faceShade', new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1))
    return geo
  }

  /**
   * The deck's instances where its cards are now: the deck is put where the camera is, and each card about it,
   * and its shadow's likewise about the lamp (see doudizhu/room.ts, sync).
   */
  /** The cards that lie on one another, at rest: the deck, each play, each hand of the others. Where the middle of each is, and how far its cards lie from it (mm). */
  private heaps() {
    const out = new Map<string, { x: number; z: number; n: number; wide: number; seed: number; loose: number }>()
    for (const c of this.objs) {
      const key = heapOf(c)
      if (!key) continue
      const h = out.get(key) ?? { x: 0, z: 0, n: 0, wide: 0, seed: c.slot.at === 'deck' ? 0.3 : chance(key.charCodeAt(key.length - 1) * 7.3), loose: c.slot.at === 'deck' ? 1 : 6 }
      h.x += c.pose.p.x
      h.z += c.pose.p.z
      h.n++
      out.set(key, h)
    }
    for (const h of out.values()) {
      h.x /= h.n
      h.z /= h.n
    }
    for (const c of this.objs) {
      const h = out.get(heapOf(c))
      if (h) h.wide = Math.max(h.wide, Math.abs(c.pose.p.x - h.x), Math.abs(c.pose.p.z - h.z))
    }
    return out
  }

  private sync(now = 0) {
    this.camera.updateMatrixWorld()
    const lens = this.camera.matrixWorld
    const fromLens = this.camera.matrixWorldInverse
    this.lamp.updateMatrixWorld()
    this.lamp.target.updateMatrixWorld()
    this.lamp.shadow.updateMatrices(this.lamp)
    const lamp = this.lamp.shadow.camera
    this.tokens.clear()
    const heaps = now && this.fx.isShaking ? this.heaps() : null
    for (const c of this.objs) {
      c.mesh.updateMatrix()
      const m = c.mesh.matrix
      // Thrown up as a shock wave goes by under it: its place itself stays.
      // (Those that lie on one another as one, about their middle, the upper ones a little farther up: never through one another.)
      const heap = heaps?.get(heapOf(c)) ?? null
      const jolt = now && c.slot.at !== 'mine' && !c.move?.flight ? this.fx.joltAt(now, heap?.x ?? c.pose.p.x, heap?.z ?? c.pose.p.z, heap && 'i' in c.slot ? c.slot.i * heap.loose : 0, heap ? heap.seed : chance(c.i), c.scale, heap?.wide ?? 0) : null
      if (jolt) {
        joltTurn.setFromEuler(joltEuler.set(jolt.rx, jolt.ry, jolt.rz))
        joltAt.copy(c.pose.p)
        if (heap) {
          joltAt.x -= heap.x
          joltAt.z -= heap.z
          joltAt.applyQuaternion(joltTurn)
          joltAt.x += heap.x
          joltAt.z += heap.z
        }
        joltAt.y += jolt.y
        m.compose(joltAt, joltTurn.multiply(c.pose.q), joltScale.setScalar(c.scale))
      }
      const turned = this.turned(c, now)
      if (turned > 0 && c.card && isSkill(c.card)) {
        const { skill } = c.card
        const isSeen = c.slot.at !== 'shown'
        this.tokens.put(c.i, { lens: isSeen ? aboutLens.multiplyMatrices(fromLens, m) : NOWHERE, lamp: aboutLamp.multiplyMatrices(lamp.matrixWorldInverse, m), turned, face: this.faceLayer.getX(c.i), art: this.layers.layerOfExtra(SKILL_FACES.length + MINIONS.indexOf(skill)), shade: this.faceShade.getX(c.i), ink: tokenInk.set(RARITY_INK[SKILLS[skill].rarity]) })
        this.deck.setMatrixAt(c.i, NOWHERE)
        this.shadowDeck.setMatrixAt(c.i, NOWHERE)
      } else if (c.burnt?.isTaken && c.slot.at === 'gone' && c.slot.s) {
        // (Its shadow gets smaller as it does.)
        const left = 1 - smooth((now - c.burnt.t0) / BURN_MS.gone)
        this.deck.setMatrixAt(c.i, NOWHERE)
        this.shadowDeck.setMatrixAt(c.i, left > 0 ? aboutLens.multiplyMatrices(lamp.matrixWorldInverse, m).scale(joltScale.setScalar(left)) : NOWHERE)
      } else {
        this.deck.setMatrixAt(c.i, c.slot.at === 'shown' ? NOWHERE : aboutLens.multiplyMatrices(fromLens, m))
        this.shadowDeck.setMatrixAt(c.i, aboutLens.multiplyMatrices(lamp.matrixWorldInverse, m))
      }
    }
    this.tokens.done(lens, lamp.matrixWorld)
    this.deck.instanceMatrix.needsUpdate = true
    this.deck.matrix.copy(lens)
    this.deck.matrixWorldNeedsUpdate = true
    this.deck.updateMatrixWorld()
    this.shadowDeck.instanceMatrix.needsUpdate = true
    this.shadowDeck.matrix.copy(lamp.matrixWorld)
    this.shadowDeck.matrixWorldNeedsUpdate = true
    this.shadowDeck.updateMatrixWorld()
  }

  /** How far card `c` has turned from a card to a minion on the table (0 to 1): while it falls there; and back, as it is taken up. */
  private turned(c: CardObj, now: number) {
    const isOn = c.slot.at === 'board'
    const t = c.token
    if (!t && !isOn) return 0
    // (Gone, it goes as it was.)
    const to = isOn || (t && c.slot.at === 'gone') ? 1 : 0
    const drop = c.move?.drop && c.move
    if (!c.move) c.token = to ? { to, way: () => [1], t0: 0 } : undefined
    else if (!t || t.to !== to) {
      const from = t ? stateOf(t.way, now - t.t0) : { at: [0], v: [0] }
      c.token = { to, way: drop ? (ms) => [smooth((ms / drop.dur - 0.3) / 0.7)] : settling(from, [to], TURN_MS), t0: drop ? drop.t0 : now }
    }
    return c.token ? Math.min(1, Math.max(0, c.token.way(now - c.token.t0)[0])) : 0
  }

  // The picture.

  resize(w: number, h: number) {
    if (w < 2 || h < 2) return
    this.size = { w, h }
    this.ratio = Math.min(devicePixelRatio || 1, Math.sqrt(MAX_PX / (w * h)))
    this.gl.setPixelRatio(this.ratio)
    this.gl.setSize(w, h, false)
    this.post.setSize(w, h, this.ratio)
    this.refit()
    // A canvas sized again is cleared, and the page shows it as it is at the end of the frame: drawn again now.
    if (this.compiled && !this.paused && !this.disposed) this.tick(this.now())
  }

  /** A phone held sideways. */
  private get isLow() {
    return this.size.w > this.size.h && this.size.h <= 540
  }

  /** The part of the picture's width the hand is held across: where it starts, and how wide it is. */
  private get band() {
    const l = this.inset(this.o.handLeft)
    return { l, w: Math.max(120, this.size.w - l - this.inset(this.o.handRight)) }
  }

  /** The part of the picture's width between the page's columns: where it starts, and how wide it is. */
  private get clear() {
    const l = this.inset(this.o.left)
    return { l, w: Math.max(120, this.size.w - l - this.inset(this.o.right)) }
  }

  /** The picture taken again (its size, the settings, or the hand changed); every card still in its place put there again. */
  refit() {
    this.layoutHand()
    this.frame()
    for (const c of this.objs) if (!c.move) this.place(c, true)
    this.dirty = true
  }

  /** The seat the picture is taken from. */
  setSeat(s: number) {
    const me = Math.max(0, s)
    if (me === this.me) return
    this.me = me
    this.refit()
    if (this.snap) this.arrange(this.now(), true)
  }

  /** How many seats play. */
  private get seats() {
    return this.snap?.size ?? 3
  }

  /** Seat s's place as seen from here (see placeOf). */
  placeOf(s: number): Place {
    return placeOf(s, this.me, this.seats)
  }

  private project(x: number, y: number, z: number): Spot {
    const p = new THREE.Vector3(x, y, z).project(this.camera)
    return { x: ((p.x + 1) / 2) * this.size.w, y: ((1 - p.y) / 2) * this.size.h }
  }

  /**
   * Where everything lies: the others' hands at the middle of their sides, each side's minions in a row beside its hand
   * (the sides' nearer the player, from the edge in; the one's across at their left), the player's own in the near
   * corner at their left; each one's play in their own part of the rest (see laid). The deck has a side nobody sits at: the left and
   * the right with two, the far one with three; with four, the near corners.
   */
  private planned(): Plan {
    const n = this.seats
    const { steep } = this
    const zc = this.centre.z
    const R = FELT - EDGE_IN
    // (The frame stands over the baize: from the player's side it hides this much of the near edge.)
    const near = R - (FRAME_TOP * Math.sqrt(1 - steep * steep)) / steep
    const step = CARD_W * TOKEN + 6
    const heldHalf = (HELD_SPAN + CARD_W * BACKS) / 2
    const corner = 26 + (CARD_H * BACKS) / 2
    const spots: Record<number, [number, number]> = { 2: [R - 110, zc], 3: [0, -(R - corner)], 4: [R - corner, near - corner + 10] }
    const [x, z] = spots[n] ?? spots[4]
    const held = R - (CARD_H * BACKS) / 2
    return {
      held,
      heldHalf,
      step,
      board: R - (CARD_H * TOKEN) / 2,
      mineBoard: near - (CARD_H * TOKEN) / 2,
      sideBoard: zc + heldHalf + ROW_GAP + (CARD_H * TOKEN) / 2,
      near,
      mineX: 1.5 * step - R,
      deck: n === 4 ? [R - (CARD_W * BACKS) / 2, near - (CARD_H * BACKS) / 2] : [x, z],
    }
  }

  /** The very middle of the baize, on the screen. */
  middle(): Spot {
    return { x: this.centre.x, y: this.centre.y }
  }

  /** The plays on the table as they lie now (see laid), till the table or the picture changes. */
  private plays: { of: Snap | null; plan: Plan; at: Lain[] } | null = null

  /**
   * How each seat's play lies, or where it will with none yet: in that player's own part of the table (quarters.ts),
   * clear of the hands and the deck along the edges, of the minions there are, and of what the page has over the table.
   */
  private laid(): Lain[] {
    const { snap, plan: P } = this
    if (this.plays && this.plays.of === snap && this.plays.plan === P) return this.plays.at
    const R = FELT - EDGE_IN
    const about = (x: number, z: number, w: number, h: number): Area => ({ x1: x - w / 2, x2: x + w / 2, z1: z - h / 2, z2: z + h / 2 })
    const [bw, bh] = [CARD_W * BACKS, CARD_H * BACKS]
    const taken = [about(P.deck[0], P.deck[1], bw, bh)]
    for (let s = 0; s < this.seats; s++) {
      const place = this.placeOf(s)
      if (place === 'across') taken.push(about(0, -P.held, 2 * P.heldHalf, bh))
      else if (place !== 'me') taken.push(about((place === 'left' ? -1 : 1) * P.held, this.centre.z, bh, 2 * P.heldHalf))
      ;(snap?.boards[s] ?? []).forEach((_, i) => {
        const { p } = this.poseOf({ at: 'board', seat: s, i })
        taken.push(about(p.x, p.z, CARD_W * TOKEN, CARD_H * TOKEN))
      })
    }
    for (const c of this.o.covers?.() ?? []) {
      const at = [c.left, c.right].flatMap((x) => [c.top, c.bottom].map((y) => this.onTable(x, y)))
      taken.push({ x1: Math.min(...at.map((p) => p.x)), x2: Math.max(...at.map((p) => p.x)), z1: at[0].z, z2: at[1].z })
    }
    const plays = Array.from({ length: this.seats }, (_, s) => {
      const p = snap?.played[s]
      return p && p !== 'pass' ? { place: this.placeOf(s), n: p.cards.length, isPairs: p.combo.kind === 'pairs' } : { place: this.placeOf(s), n: 1 }
    })
    const most = (PLAY_GROW * this.handLayout.cw) / (CARD_W * this.perMm)
    const at = layPlays(plays, { seats: this.seats, middle: this.centre.z, all: { x1: -R, x2: R, z1: -R, z2: P.near }, taken, most })
    this.plays = { of: snap, plan: P, at }
    return at
  }

  /** How a play in the air is laid: larger than it will lie, never than the hand's own cards look, in as many rows. */
  private aloft(slot: Extract<Slot, { at: 'aloft' }>) {
    const { camera } = this
    const per = slot.n > 7 ? Math.ceil(slot.n / 2) : slot.n
    const deep = this.aloftOver(slot.seat).sub(camera.position).dot(new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion))
    const focal = (this.size.h / 2) * camera.projectionMatrix.elements[5]
    const most = (this.handLayout.cw * deep) / (focal * CARD_W)
    return { s: Math.min(most, this.laid()[slot.seat].s * ALOFT.size), per }
  }

  /** Where it hangs: seen over the point of the baize half way there, as high as it is. */
  private aloftOver(seat: number) {
    return this.aloftAt(seat).lerp(this.camera.position, ALOFT.high / this.camera.position.y)
  }

  /** The point of the baize it is over. */
  private aloftAt(seat: number) {
    return this.placeAt(seat).p.lerp(this.playAt(seat), ALOFT.on)
  }

  /** How far what hangs in the air has risen since it got there, and how fast it goes (mm, a ms). */
  private bob(now: number) {
    const w = (2 * Math.PI) / ALOFT.every
    const t = Math.max(0, now - this.aloftSince)
    return { y: ALOFT.bob * (1 - Math.cos(w * t)), v: ALOFT.bob * w * Math.sin(w * t) }
  }
  private aloftSince = 0

  /** The middle of a seat's play, lying on the baize. */
  private playAt(seat: number) {
    const { x, z } = this.laid()[seat]
    return new THREE.Vector3(x, 0, z)
  }

  /** The point of the baize seen at a point of the picture (CSS px). */
  private onTable(x: number, y: number) {
    const ray = this.screenRay(x, y)
    return this.camera.position.clone().addScaledVector(ray, -this.camera.position.y / Math.min(-1e-3, ray.y))
  }

  /** Where one of the others' hands lies, at its longest, on the screen: their tag is put beside it. */
  handBox(s: number): { left: number; right: number; top: number; bottom: number } {
    const { held, heldHalf } = this.plan
    const deep = (CARD_H * BACKS) / 2
    const place = this.placeOf(s)
    const side = place === 'left' ? -1 : 1
    const [x1, x2, z1, z2] = place === 'across' ? [-heldHalf, heldHalf, -held - deep, -held + deep] : [side * held - deep, side * held + deep, this.centre.z - heldHalf, this.centre.z + heldHalf]
    const at = [this.project(x1, 0, z1), this.project(x2, 0, z1), this.project(x1, 0, z2), this.project(x2, 0, z2)]
    return { left: Math.min(...at.map((p) => p.x)), right: Math.max(...at.map((p) => p.x)), top: at[0].y, bottom: at[2].y }
  }

  /**
   * Where what happens to a seat is told, on the screen: over the middle of the others' hands, and just over the
   * player's own.
   */
  seatSpot(s: number): Spot {
    const place = this.placeOf(s)
    const { held, near } = this.plan
    if (place === 'me') return this.project(0, 0, near)
    if (place === 'across') return this.project(0, 0, -held)
    return this.project((place === 'right' ? 1 : -1) * held, 0, this.centre.z)
  }

  /** The near edge of another's hand, on the screen: what happens to it is told under it, the cards themselves left to be seen (null: the player's own). */
  underHand(s: number): Spot | null {
    const place = this.placeOf(s)
    const { held, heldHalf } = this.plan
    if (place === 'me') return null
    if (place === 'across') return this.project(0, 0, -held + (CARD_H * BACKS) / 2)
    return this.project((place === 'right' ? 1 : -1) * held, 0, this.centre.z + heldHalf)
  }

  /** The far edge of a minion on the table, on the screen (null: none with this id): what it lost is told there, the card itself left to be seen. */
  minionSpot(id: number): Spot | null {
    let out: Spot | null = null
    this.snap?.boards.forEach((board, seat) =>
      board.forEach((m, i) => {
        if (m.id !== id) return
        const p = this.poseOf({ at: 'board', seat, i }).p
        out = this.project(p.x, p.y, p.z - (CARD_H * TOKEN) / 2)
      }),
    )
    return out
  }

  /** Every minion on the table as the picture has it: whose, which, and where its health is printed, on the screen (for its health now). */
  minions(): { seat: number; id: number; at: Spot }[] {
    const out: { seat: number; id: number; at: Spot }[] = []
    this.snap?.boards.forEach((board, seat) =>
      board.forEach((m, i) => {
        // (Not one still on its way to its place.)
        const c = this.byId.get(m.id)
        // (Not there yet: shown to all, or falling.)
        if (c?.slot.at === 'shown' || (c?.move?.drop && this.now() < c.move.t0 + c.move.dur)) return
        const p = this.poseOf({ at: 'board', seat, i }).p
        out.push({ seat, id: m.id, at: this.project(p.x + HEALTH_AT[0] * TOKEN, p.y, p.z + HEALTH_AT[1] * TOKEN) })
      }),
    )
    return out
  }

  /** A bomb of seat `by` about to land: how long till its shock wave is under each minion (by id; ms). */
  shakenAt(by: number) {
    const out = new Map<number, number>()
    const at = this.playAt(by)
    this.snap?.boards.forEach((board, seat) =>
      board.forEach((m, i) => {
        const p = this.poseOf({ at: 'board', seat, i }).p
        out.set(m.id, BOMB_LAND_MS + Math.hypot(p.x - at.x, p.z - at.z) / WAVE_SPEED)
      }),
    )
    return out
  }

  /** How wide a minion's card is in the picture, about (CSS px). */
  get minionWidth(): number {
    return CARD_W * TOKEN * this.perMm
  }

  /** The picture's size on the screen (CSS px). */
  get view(): { w: number; h: number } {
    return this.size
  }

  private inset(v: number | (() => number) | undefined) {
    return typeof v === 'function' ? v() : (v ?? 0)
  }

  /** The player's cards across the bottom of the picture: how wide each is, and in how many rows (see handPose). */
  private layoutHand() {
    const { w, h } = this.size
    const n = Math.max(1, this.snap?.hands[this.me]?.length ?? 6)
    const tall = w / h < 1
    const room = this.band.w - 24
    let cw = Math.min(tall ? T.handTall : T.hand, h * (w > h && h <= 540 ? 0.19 : 0.17))
    let rows = 1
    this.foot = Math.max(6, cssPx('env(safe-area-inset-bottom, 0px)'))
    // The narrowest a row of `count` cards from the `first` may be, in card widths.
    const least = (first: number, count: number) => 1 + this.stepKinds(first, count).reduce((t, k) => t + STEP[k].least, 0)
    if (cw * least(0, n) > room) {
      // Fit in one row with smaller cards, or else two rows.
      const one = room / least(0, n)
      if (one >= cw * 0.65) cw = one
      else {
        rows = 2
        const per = Math.floor(n / 2)
        cw = Math.max(cw * 0.65, Math.min(cw, room / Math.max(least(0, per), least(per, n - per))))
      }
    }
    const was = this.handHeight
    this.handLayout = { ...this.handLayout, cw, rows }
    if (Math.abs(this.handHeight - was) > 0.5) this.o.onLayout?.(this.handHeight)
  }

  /** The hand's height on the screen (CSS px), from the bottom: the page puts its controls over it. */
  get handHeight() {
    const { cw, rows } = this.handLayout
    const ch = (cw * CARD_H) / CARD_W
    return this.foot - 6 + ch * (1 + CHOSEN_RISE) + (rows - 1) * ch * ROW_RISE
  }

  /** How high the hand stands on the screen with no card chosen (CSS px, from the bottom). */
  private get handTop() {
    const { cw, rows } = this.handLayout
    return this.foot + ((cw * CARD_H) / CARD_W) * (1 + (rows - 1) * ROW_RISE)
  }

  /**
   * Points the camera: from over the player's side, the whole baize in the clear part of the picture, between what the
   * page has at the top and its controls (held sideways, the hand) at the bottom, as large as it can be there: from
   * as high as leaves it the part's whole width, lower where the part is wide and not high.
   */
  private frame() {
    const { w, h } = this.size
    const cam = this.camera
    cam.fov = T.fov
    cam.aspect = w / h
    cam.clearViewOffset()
    const top = Math.min(this.inset(this.o.top), h * 0.4)
    const bottom = Math.min(this.inset(this.o.bottom) + (this.isLow ? this.handTop + LOW_GAP : this.handHeight), h * 0.7)
    const { l, w: cw0 } = this.clear
    const across = (cw0 / w) * 2
    const yt = 1 - (2 * top) / h
    const yb = -1 + (2 * bottom) / h
    const target = new THREE.Vector3(0, 0, 0)
    // (A little of the frame at the sides too.)
    const baize = [-1, 1].flatMap((x) => [-1, 1].map((z) => new THREE.Vector3(x * (FELT + SIDE_FRAME), 0, z * FELT)))
    /** From `up` over the table, as near as has the baize in the clear part: whether it is then as wide as that is. */
    const look = (up: number) => {
      const dir = new THREE.Vector3(0, Math.sin(up), Math.cos(up))
      const fits = (dist: number) => {
        cam.position.copy(target).addScaledVector(dir, dist)
        cam.lookAt(target)
        const seen = extentOf(cam, baize)
        return seen.x2 - seen.x1 < across && seen.y2 - seen.y1 < yt - yb
      }
      fits(nearestFitting(fits))
      const seen = extentOf(cam, baize)
      return seen.x2 - seen.x1 > across * 0.99
    }
    let up = T.elevationTall
    if (!look(up)) {
      let low = this.isLow ? T.elevationLow : T.elevation
      if (look(low)) {
        for (let i = 0; i < 8; i++) {
          const mid = (low + up) / 2
          if (look(mid)) low = mid
          else up = mid
        }
      }
      up = low
      look(up)
    }
    // The lens shifted (as a tilt-shift does) to put the baize in the middle of the clear part, up and down and across.
    const seen = extentOf(cam, baize)
    const shift = (yt + yb) / 2 - (seen.y2 + seen.y1) / 2
    const across0 = ((l + cw0 / 2) / w) * 2 - 1
    leanCamera(cam, target, this.leaning, T.lean)
    cam.setViewOffset(w, h, (-across0 * w) / 2, (shift * h) / 2, w, h)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const a = this.project(-CARD_W / 2, 0, 0)
    const b = this.project(CARD_W / 2, 0, 0)
    this.perMm = Math.hypot(b.x - a.x, b.y - a.y) / CARD_W
    this.steep = Math.sin(up)
    // The middle of the baize, between its far edge and its near one as they are seen (that one over the frame).
    const x = this.project(0, 0, 0).x
    const y = (this.project(0, 0, -FELT).y + this.project(0, FRAME_TOP, FELT).y) / 2
    const mid = this.screenRay(x, y)
    const was = this.centre
    this.centre = { x, y, z: cam.position.z + mid.z * (-cam.position.y / mid.y) }
    this.plan = this.planned()
    // The hand: as far from the lens as makes a card cw px wide at its real size, unless that would put it
    // into the table, or up by the lamp; then nearer, and held smaller (k), its lowest point HAND_CLEAR mm over the
    // baize, or farther, and held larger, its lowest point HAND_HIGH mm over it.
    const { cw } = this.handLayout
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)
    const full = (CARD_W * h) / (2 * cw * tan)
    const ray = this.screenRay(this.band.l + this.band.w / 2, h - 4)
    const down = -ray.y
    // (The ray's length to depth `d` along the view: d / cos of its angle off the axis.)
    const axis = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion)
    const depthAt = (y: number) => (down > 0 ? ((cam.position.y - y) / down) * ray.dot(axis) : y === HAND_CLEAR ? Infinity : 0)
    const k = Math.min(Math.max(1, depthAt(HAND_HIGH) / full), depthAt(HAND_CLEAR) / full)
    this.handLayout = { ...this.handLayout, k, depth: full * k }
    for (const c of this.objs) if (c.slot.at !== 'mine' && !c.move) this.place(c, true)
    for (const c of this.objs) if (c.slot.at === 'mine' && !c.move) this.place(c, true)
    this.dirty = true
    if (Math.abs(was.x - x) > 0.5 || Math.abs(was.y - y) > 0.5 || Math.abs(was.z - this.centre.z) > 0.5) {
      if (this.snap) this.settle(this.now())
      this.o.onFrame?.()
    }
  }

  /** The way into the scene through a point of the picture (CSS px from its top left), as a unit vector. */
  private screenRay(x: number, y: number) {
    const { w, h } = this.size
    const v = new THREE.Vector3((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(this.camera)
    return v.sub(this.camera.position).normalize()
  }

  /** A point `depth` mm in front of the lens (along its axis), through a point of the picture (CSS px). */
  private atScreen(x: number, y: number, depth: number) {
    const ray = this.screenRay(x, y)
    const axis = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion)
    return this.camera.position.clone().addScaledVector(ray, depth / ray.dot(axis))
  }

  // Where things go.

  private euler = new THREE.Euler(0, 0, 0, 'YZX')

  /** A card `s` times as large lying on the baize at (x, z), turned `yaw`, face up or down (its bow then down), `y` mm up. */
  private flat(x: number, z: number, yaw: number, up: boolean, y = 0, s = 1): Pose {
    this.euler.set(0, yaw, up ? 0 : Math.PI)
    return { p: new THREE.Vector3(x, (CARD_T / 2 + (up ? 0 : 0.5)) * s + 0.2 + y, z), q: new THREE.Quaternion().setFromEuler(this.euler) }
  }

  private poseOf(slot: Slot): Pose {
    const P = this.plan
    switch (slot.at) {
      case 'deck':
        return this.flat(P.deck[0], P.deck[1], 0.08, false, slot.i * CARD_T * 1.05 * BACKS, BACKS)
      case 'gone':
        return { p: new THREE.Vector3(...slot.p), q: new THREE.Quaternion(...slot.q) }
      case 'bared': {
        // (Over their play, towards its player.)
        const { s } = this.laid()[slot.seat]
        const p = this.placeAt(slot.seat).p.lerp(this.playAt(slot.seat), 0.72)
        return this.flat(p.x, p.z, 0, true, 14 * s, s * BARED)
      }
      case 'played': {
        // Face up, upright as the player sees them (see laid).
        const { x, z, s, per } = this.laid()[slot.seat]
        const [w, h] = extent(slot.n, per)
        const row = Math.floor(slot.i / per)
        return this.flat(x + ((CARD_W - w) / 2 + (slot.i - row * per) * PLAY_STEP) * s, z + ((CARD_H - h) / 2 + row * PLAY_ROW) * s, 0, true, slot.i * 0.4 * s, s)
      }
      case 'aloft': {
        const p = this.aloftOver(slot.seat)
        p.y += this.bob(this.now()).y
        const { s, per } = this.aloft(slot)
        const [w, h] = extent(slot.n, per)
        const row = Math.floor(slot.i / per)
        const q = this.flat(0, 0, 0, true).q.slerp(this.toLens(true), ALOFT.tilt)
        const at = new THREE.Vector3(((CARD_W - w) / 2 + (slot.i - row * per) * PLAY_STEP) * s, slot.i * 0.5 * s, ((CARD_H - h) / 2 + row * PLAY_ROW) * s)
        return { p: p.add(at.applyQuaternion(q)), q }
      }
      case 'held': {
        // Face down in a fan at the very middle of their side of the table, each a little over the one before.
        const place = this.placeOf(slot.seat)
        const step = slot.n > 1 ? Math.min(HELD_STEP, HELD_SPAN / (slot.n - 1)) : 0
        const along = (slot.i - (slot.n - 1) / 2) * step
        if (place === 'across') return this.flat(-along, -P.held, Math.PI, slot.up, slot.i * 0.45 * BACKS, BACKS)
        const side = place === 'right' ? 1 : -1
        return this.flat(side * P.held, this.centre.z + along, side * (Math.PI / 2), slot.up, slot.i * 0.45 * BACKS, BACKS)
      }
      case 'board': {
        // A player's minions in a row (see planned).
        const place = this.placeOf(slot.seat)
        const { i } = slot
        if (place === 'me') return this.flat(P.mineX + (i - 1) * P.step, P.mineBoard, 0, true, 0, TOKEN)
        if (place === 'across') return this.flat(P.heldHalf + ROW_GAP + (i + 0.5) * P.step, -P.board, 0, true, 0, TOKEN)
        const side = place === 'right' ? 1 : -1
        return this.flat(side * (FELT - EDGE_IN - (i + 0.5) * P.step), P.sideBoard, 0, true, 0, TOKEN)
      }
      case 'secret': {
        // A trap: shrunk to nothing where the page counts its player's, over the table there.
        const { x, y } = this.o.trapAt?.(slot.seat) ?? this.seatSpot(slot.seat)
        const ray = this.screenRay(x, y)
        const away = ray.y < -0.05 ? (HAND_CLEAR - this.camera.position.y) / ray.y : this.handLayout.depth
        return { p: this.camera.position.clone().addScaledVector(ray, away), q: this.toLens(slot.up) }
      }
      case 'shown':
        // The page has it (see onShow).
        return { p: new THREE.Vector3(0, HAND_CLEAR, 0), q: this.toLens(true) }
      case 'mine':
        return this.handPose(slot)
    }
  }

  /**
   * Each card's step from the one before (CSS px), for `n` of the hand's cards from the `first` in a row `room` wide:
   * a playing card's half a card; a skill card's more, its name in the clear, with a gap between the playing cards
   * and the skill cards. With less room, the playing cards closer together first, and only then them all.
   */
  private handSteps(first: number, n: number, room: number) {
    const { cw } = this.handLayout
    const kinds = this.stepKinds(first, n)
    const most = kinds.reduce((t, k) => t + STEP[k].most, 0) * cw
    const least = kinds.reduce((t, k) => t + STEP[k].least, 0) * cw
    const free = Math.max(0, room - cw)
    const u = most > least ? Math.min(1, Math.max(0, (free - least) / (most - least))) : 1
    const fit = least > free ? free / least : 1
    return kinds.map((k) => cw * (STEP[k].least + (STEP[k].most - STEP[k].least) * u) * fit)
  }

  /** What each card after the first lies over, for `n` of the hand's cards from the `first` (see STEP). */
  private stepKinds(first: number, n: number) {
    const hand = this.snap?.hands[this.me] ?? []
    const isSkillAt = (i: number) => {
      const p = hand[i]?.card
      return !!p && isSkill(p)
    }
    return Array.from({ length: Math.max(0, n - 1) }, (_, k): keyof typeof STEP => (!isSkillAt(first + k + 1) ? 'card' : isSkillAt(first + k) ? 'skill' : 'group'))
  }

  /** Facing the lens upright, its face (+y) along the camera's back (+z), its top (-z) up; or its back. */
  private toLens(up: boolean) {
    const q = this.camera.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(axis.set(1, 0, 0), Math.PI / 2))
    return up ? q : q.multiply(new THREE.Quaternion().setFromAxisAngle(axis.set(0, 0, 1), Math.PI))
  }

  /** The box a card is in on the screen in a place: where it is seen, as large as the cards there. */
  private boxOf(slot: Slot): Box {
    const { p } = this.poseOf(slot)
    const at = this.project(p.x, p.y, p.z)
    if (slot.at === 'mine') return { ...at, w: this.handLayout.cw, h: (this.handLayout.cw * CARD_H) / CARD_W }
    const s = (slot.at === 'secret' ? BACKS : this.scaleOf(slot)) / 2
    const left = this.project(p.x - CARD_W * s, p.y, p.z)
    const right = this.project(p.x + CARD_W * s, p.y, p.z)
    const top = this.project(p.x, p.y, p.z - CARD_H * s)
    const foot = this.project(p.x, p.y, p.z + CARD_H * s)
    return { ...at, w: right.x - left.x, h: foot.y - top.y }
  }

  /** The player's own card i of n: held up facing the lens, fanned across the bottom of the picture. */
  private handPose(slot: Extract<Slot, { at: 'mine' }>): Pose {
    const { h } = this.size
    const { cw, rows, k, depth } = this.handLayout
    const ch = (cw * CARD_H) / CARD_W
    // In two rows, the front one the longer: the back row stands inside it, none of it sticking out.
    const per = rows === 2 ? Math.floor(slot.n / 2) : slot.n
    const row = rows === 2 && slot.i >= per ? 1 : 0
    const j = row ? slot.i - per : slot.i
    const inRow = rows === 2 ? (row ? slot.n - per : per) : slot.n
    const { l, w: room } = this.band
    const first = row ? per : 0
    const steps = this.handSteps(first, inRow, room - 24)
    const before = steps.slice(0, j).reduce((t, x) => t + x, 0)
    const x = l + room / 2 - steps.reduce((t, x) => t + x, 0) / 2 + before
    // The back row above the front one; a chosen card raised.
    const base = h - this.foot - ch * (1 + CHOSEN_RISE) + ch / 2 + ch * CHOSEN_RISE
    const y = base - (rows === 2 && row === 0 ? ch * ROW_RISE : 0) - (slot.chosen ? ch * CHOSEN_RISE : 0)
    // Each card a little nearer the lens than the one under it, the front row nearer than the back.
    const p = this.atScreen(x, y, depth - (row * 30 + j * HAND_STEP) * k)
    return { p, q: this.toLens(true) }
  }

  /** Where a seat's whole hand is, as it lies or is held up, a little before its cards (see ice.ts); null: it has none. */
  private handAt(s: number): HandAt | null {
    const n = this.snap?.hands[s]?.length ?? 0
    if (!n) return null
    if (this.placeOf(s) !== 'me') {
      const { held } = this.plan
      const place = this.placeOf(s)
      const wide = (n > 1 ? Math.min(HELD_STEP * (n - 1), HELD_SPAN) : 0) + CARD_W * BACKS
      const high = CARD_H * BACKS
      // (Its foot to the middle of the table: what breaks off slides there.)
      const in_ = place === 'across' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(place === 'right' ? -1 : 1, 0, 0)
      const up = new THREE.Vector3(0, 1, 0)
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, in_), in_.clone().negate(), up))
      const p = in_.clone().multiplyScalar(high / 2 - held)
      if (place !== 'across') p.z = this.centre.z
      return { p: p.setY(n * 0.45 + 3), q, high, wide }
    }
    const { cw, rows, k, depth } = this.handLayout
    const ch = (cw * CARD_H) / CARD_W
    const boxes = Array.from({ length: n }, (_, i) => this.project(...this.handPose({ at: 'mine', i, n, chosen: false }).p.toArray()))
    const l = Math.min(...boxes.map((b) => b.x)) - cw / 2
    const r = Math.max(...boxes.map((b) => b.x)) + cw / 2
    const foot = Math.max(...boxes.map((b) => b.y)) + ch / 2
    const per = rows === 2 ? Math.floor(n / 2) : n
    const near = depth - ((rows - 1) * 30 + (rows === 2 ? n - per : n) * HAND_STEP + 2) * k
    const mm = ((CARD_W * k) / cw) * (near / depth)
    return { p: this.atScreen((l + r) / 2, foot, near), q: this.camera.quaternion.clone(), high: ch * (1 + (rows - 1) * ROW_RISE) * mm, wide: (r - l) * mm }
  }

  /** The size a card is drawn at in a place: the hand's own on a small screen, and the table's (see planned). */
  private scaleOf(slot: Slot) {
    // (A secret is not laid on the table: it shrinks away to nothing at its player's place, the page telling how many.)
    return { mine: this.handLayout.k, secret: 0, shown: 0, gone: slot.at === 'gone' ? (slot.s ?? 0) : 0, board: TOKEN, aloft: slot.at === 'aloft' ? this.aloft(slot).s : 1, played: slot.at === 'played' ? this.laid()[slot.seat].s : 1, bared: slot.at === 'bared' ? this.laid()[slot.seat].s * BARED : 1, held: BACKS, deck: BACKS }[slot.at]
  }

  private place(c: CardObj, fresh = false) {
    if (fresh) {
      c.pose = this.poseOf(c.slot)
      c.scale = this.scaleOf(c.slot)
    }
    c.mesh.position.copy(c.pose.p)
    c.mesh.quaternion.copy(c.pose.q)
    c.mesh.scale.setScalar(c.scale)
  }

  // Choosing cards.

  /** The player's chosen cards (raised). */
  setChosen(ids: Iterable<number>) {
    this.chosen = new Set(ids)
    if (this.snap) this.arrange(this.now(), false, 140)
  }

  /** The player's own cards a finger has passed over while choosing: a little darker till it lifts (then none). */
  setPassed(ids: Iterable<number>) {
    this.passedIds = new Set(ids)
    this.dirty = true
  }

  /** The player's skill cards that cannot be cast now, on their turn: darker, till they can be or the turn is over (none). */
  setUnusable(ids: Iterable<number>) {
    this.unusable = new Set(ids)
    this.dirty = true
  }

  /** A card's face's colour as it should be: one of the player's own passed over, or one they cannot cast, darker; any other, its own. */
  private shadeOf(c: CardObj) {
    if (c.slot.at !== 'mine' || c.id === null) return 1
    return Math.min(this.passedIds.has(c.id) ? PASSED : 1, this.unusable.has(c.id) ? UNUSABLE : 1)
  }

  private passedLevel(p: NonNullable<CardObj['passed']>, now: number) {
    const t = Math.min(1, Math.max(0, (now - p.t0) / PASSED_MS))
    return p.from + (p.to - p.from) * t
  }

  /** A passed-over card's colour now; back to its own face once it has come back. True while it changes. */
  private stepPassed(c: CardObj, now: number) {
    const to = this.shadeOf(c)
    if ((c.passed?.to ?? 1) !== to) c.passed = { from: c.passed ? this.passedLevel(c.passed, now) : 1, to, t0: now }
    const p = c.passed
    if (!p) return false
    this.shade(c, this.passedLevel(p, now))
    if (now - p.t0 < PASSED_MS) return true
    if (p.to === 1) {
      this.shade(c, 1)
      c.passed = undefined
      return true
    }
    return false
  }

  /** A card's face darkened to `level` (1: not at all). */
  private shade(c: CardObj, level: number) {
    if (this.faceShade.getX(c.i) === Math.fround(level)) return
    this.faceShade.setX(c.i, level)
    this.faceShade.needsUpdate = true
  }

  /** The card under a point of the page (CSS px) that `which` takes, if any: the front one where they overlap. */
  private under(px: number, py: number, which: (c: CardObj) => boolean) {
    const r = this.canvas.getBoundingClientRect()
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, 1 - ((py - r.top) / r.height) * 2), this.camera)
    this.sync(this.now())
    // (Its bounds as the cards are now.)
    this.deck.boundingSphere = null
    const of = (i: number | undefined) => {
      const c = i === undefined ? undefined : this.objs[i]
      return c && c.id !== null && which(c) ? c : undefined
    }
    const token = of(this.tokens.under(ray) ?? undefined)
    return token ?? of(ray.intersectObject(this.deck, false).find((h) => of(h.instanceId))?.instanceId)
  }

  /** The player's own card under a point of the page (CSS px), if any. */
  pick(px: number, py: number): number | null {
    return this.under(px, py, (c) => c.slot.at === 'mine')?.id ?? null
  }

  /** The card on the table under a point of the page (CSS px), if any: a minion or a card played; its id. */
  pickOnTable(px: number, py: number): number | null {
    return this.under(px, py, (c) => c.slot.at === 'board' || c.slot.at === 'played' || c.slot.at === 'aloft' || c.slot.at === 'bared')?.id ?? null
  }

  // Playing the log.

  play(events: TableEvent[]) {
    this.queue.push(...events)
    if (!this.act) this.begin(this.now())
  }

  /** Shows a table at once, nothing moving (a page coming back to a game). */
  show(snap: Snap) {
    this.queue = []
    this.act = null
    this.shownId = null
    this.fx.clear()
    this.take(snap)
    this.layoutHand()
    this.settle(this.now(), true)
    this.frame()
    this.arrange(this.now(), true)
  }

  /** The card the page has now, shown to all, and how far that has come. */
  private shownId: number | null = null
  private shownSince = 0
  private phase: ShowPhase | null = null

  get busy() {
    return !!this.act || this.queue.length > 0
  }

  /** The next act begun: its effect set going, and its first step played if it comes at once. */
  private begin(now: number) {
    const a = nextAct(this.queue, this.isPlain)
    if (!a) {
      this.act = null
      this.o.onIdle?.()
      return
    }
    this.act = { ...a, t0: now, n: 0, until: now + (a.ms ?? 0) }
    this.phase = null
    this.o.onAct?.(a)
    if (a.look && !this.isPlain) this.stage(a, a.look, now)
    if (a.show?.leave === 'land' && !this.isPlain) this.fx.ready()
    const thrown = this.isPlain ? undefined : a.steps.find((s) => s.e.kind === 'discard')
    if (thrown) {
      const seat = thrown.e.note!.seat
      const c = this.objs.find(({ slot }) => (seat === this.me ? slot.at === 'mine' : slot.at === 'held' && slot.seat === seat))
      if (c) this.burning.ready(c.pose, thrown.e.note!.n ?? 1)
    }
    this.run(now)
  }

  /** The steps of the act that are due. */
  private run(now: number) {
    const a = this.act!
    while (a.n < a.steps.length && now >= a.t0 + a.steps[a.n].at) {
      const { e } = a.steps[a.n++]
      if (a.show && a.n === 1 && !this.isPlain) {
        const c = this.byId.get(a.show.id)
        const from = c && this.boxOf(c.slot)
        this.shownId = a.show.id
        this.shownSince = now
        this.phase = 'out'
        this.o.onShow?.('out', a.show, from ?? null, now)
      }
      const dur = this.advance(e, now, a)
      a.until = Math.max(a.until, now + dur)
    }
    const { show } = a
    if (!show || a.n < 1) return
    const t = now - a.t0
    if ((this.phase === null || this.phase === 'out') && t >= show.there) {
      this.phase = 'there'
      this.o.onShow?.('there', show, null, now)
    }
    if (this.phase === 'there' && t >= show.leaves) {
      this.phase = 'away'
      if (!this.isPlain) {
        const { seat, id, skill } = show
        const i = show.leave === 'land' ? this.snap!.boards[seat].findIndex((m) => m.id === id) : -1
        this.o.onShow?.('away', show, i < 0 ? null : this.boxOf({ at: 'board', seat, i }), now)
        // A minion is let go of: the room's from here on, under the page's picture of it as that fades.
        const at = i < 0 ? null : this.o.shownAt?.(now)
        const c = this.byId.get(id)
        if (at && c) {
          this.shownId = null
          c.slot = { at: 'board', seat, i }
          const to = this.poseOf(c.slot)
          // The dearer, the harder it lands.
          c.move = { from: to, fromScale: 1, speed: null, t0: now, dur: LEAVE_MS.land, lift: 0, drop: { ...at, hard: 0.7 + 0.1 * SKILLS[skill].cost } }
          // (Flat on the table, the air is pressed out from under it.)
          this.fx.land(to.p.clone().setY(0), now + LEAVE_MS.land + SLAP_MS * 0.4, 0.78 + 0.06 * SKILLS[skill].cost)
        }
      }
    }
    if (this.phase !== 'away' || t < show.gone) return
    this.phase = 'gone'
    this.shownId = null
    if (!this.isPlain) {
      this.arrange(now, false, 0, undefined, a)
    }
    this.o.onShow?.('gone', show, null, now)
  }

  /** The table as it is now. What a seat no longer there had is out of sight till it is dealt again: it has no place. */
  private take(snap: Snap) {
    this.snap = snap
    for (const c of this.objs) if ('seat' in c.slot && c.slot.seat >= snap.size) c.slot = this.goneFrom(c)
  }

  private advance(e: TableEvent, now: number, a: Act) {
    this.o.onStep?.(e)
    const sizeWas = this.snap?.size
    this.take(e.snap)
    const handWas = this.handLayout.cw
    this.layoutHand()
    // (A seat more or fewer: the places are others, and the picture may be.)
    if (this.handLayout.cw !== handWas || sizeWas !== e.snap.size) this.frame()
    const dur = this.arrange(now, sizeWas !== undefined && sizeWas !== e.snap.size, 0, e.kind, a)
    this.settle(now)
    return dur
  }

  /** What stays of the effects: the ice on the hand of a seat that has a turn to miss (`isAtOnce`: there already), and, while the order is turned round, the whirl round the turn's clock. */
  private settle(now: number, isAtOnce = false) {
    const { snap } = this
    if (!snap || this.isPlain) return
    this.fx.settle(now, Array.from({ length: snap.size }, (_, s) => s).filter((s) => isFrozen(snap, s)), isAtOnce)
    // The order turned round: told by the card that did it. (With two at the table, a turn is missed instead.)
    const by = snap.inForce?.find((k) => SKILLS[k].verb === 'reverse')
    const isTurned = snap.dir === -1 && snap.size > 2
    const clock = isTurned ? this.o.clockAt?.() : null
    if (!clock) this.fx.reverse(now, null)
    else {
      // (Over the table, turned to the lens, where the page has the clock.)
      const ray = this.screenRay(clock.x, clock.y)
      const lens = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion)
      const depth = ((HAND_CLEAR - this.camera.position.y) / Math.min(-0.2, ray.y)) * ray.dot(lens)
      const perPx = (2 * depth * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / this.size.h
      this.fx.reverse(now, { p: this.atScreen(clock.x, clock.y, depth), q: this.toLens(true), r: clock.r * WHIRL_OUT * perPx, colour: by ? SKILLS[by].vfx.colour : REVERSED })
    }
    this.dirty = true
  }

  /** The page's clock comes, goes, or is elsewhere (see GandengyanRoomOptions.clockAt). */
  setClock() {
    this.settle(this.now())
  }

  /** Seat s's place on the baize: its hand's, the player's own the near edge's middle; and half its room. */
  private placeAt(s: number): { p: THREE.Vector3; half: [number, number] } {
    const { held, heldHalf, near, step } = this.plan
    const deep = (CARD_H * BACKS) / 2 + 8
    const place = this.placeOf(s)
    if (place === 'me') return { p: new THREE.Vector3(0, 0, near - (CARD_H * TOKEN) / 2), half: [1.5 * step + 6, (CARD_H * TOKEN) / 2 + 6] }
    if (place === 'across') return { p: new THREE.Vector3(0, 0, -held), half: [heldHalf + 8, deep] }
    return { p: new THREE.Vector3((place === 'right' ? 1 : -1) * held, 0, this.centre.z), half: [deep, heldHalf + 8] }
  }

  /** An act's effect set going: where its card is, and whom its steps reach, when. */
  private stage(a: Act, look: Look, now: number) {
    const onBaize = (p: THREE.Vector3) => new THREE.Vector3(p.x, 0, p.z)
    const middle = new THREE.Vector3(0, 0, this.centre.z)
    const size = (CARD_W * TOKEN) / 2
    const ends: Reach[] = []
    let source: THREE.Vector3 | null = null
    let was = this.snap
    for (const { e, at } of a.steps) {
      const n = e.note!
      const isShown = !!e.snap.shown && n.by === undefined
      if (isShown) {
        source = this.placeAt(n.seat).p
      } else if (e.kind !== 'die') {
        const lain = n.card !== undefined ? this.lain.get(n.card) : undefined
        source ??= lain ? onBaize(lain) : n.card === undefined && e.kind !== 'hit' ? middle : this.placeAt(n.by ?? n.seat).p
        if (e.kind === 'hit') {
          const left = new Map((e.snap.boards[n.seat] ?? []).map((m) => [m.id, m.hp]))
          const i = (was?.boards[n.seat] ?? []).findIndex((m) => m.hp > (left.get(m.id) ?? 0))
          if (i >= 0) ends.push({ p: onBaize(this.poseOf({ at: 'board', seat: n.seat, i }).p), at, seat: n.seat, half: [size, size * 1.4] })
        } else if (look.verb === 'swapHands' && n.by !== undefined) for (const s of [n.by, n.seat]) ends.push({ ...this.placeAt(s), at, seat: s })
        // (A rule reaches nobody in particular; nor does a card that only turns the way round, or passes every hand on.)
        else if (n.by !== undefined) ends.push({ ...this.placeAt(n.seat), at, seat: n.seat })
      }
      was = e.snap
    }
    // A trap that answers a move does it before its own player.
    const { thrown } = a.steps[0].e.snap
    if (!ends.length && a.isTrap && thrown) ends.push({ p: this.aloftAt(thrown.seat), half: [CARD_W, CARD_H * 0.7], at: look.first, seat: thrown.seat })
    if (!ends.length && a.isTrap) ends.push({ ...this.placeAt(a.show!.seat), at: look.first, seat: a.show!.seat })
    if (look.verb === 'guard' && ends.length) source = ends[0].p
    const lead = this.snap?.lead ?? -1
    const led = lead >= 0 ? this.snap!.played[lead] : null
    this.fx.start(
      {
        look,
        source: source ?? middle,
        ends,
        centre: middle,
        ring: WHEEL_IN,
        deck: new THREE.Vector3(this.plan.deck[0], 20, this.plan.deck[1]),
        play: led && led !== 'pass' ? this.playAt(lead) : null,
        spin: (this.snap?.dir ?? 1) === 1 ? -1 : 1,
        ...(look.vfx.kind === 'paradox' ? this.bookOf(a, look, ends) : {}),
      },
      now,
    )
  }

  /** Where a paradox's book is, as large as the picture has room for, a little over the table's middle; and where the star of each of its steps goes. */
  private bookOf(a: Act, look: Look, ends: Reach[]): Pick<Stage, 'stand' | 'stars'> {
    const { h } = this.size
    const q = this.camera.quaternion.clone()
    const axis = new THREE.Vector3(0, 0, -1).applyQuaternion(q)
    // (As far off as something a hand's breadth over the table.)
    const depth = new THREE.Vector3(0, BOOK.high, this.centre.z).sub(this.camera.position).dot(axis)
    const perPx = (2 * depth * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / h
    const span = Math.min(this.band.w * BOOK.wide, h * BOOK.tall)
    const y = Math.max(span * 0.3, this.centre.y - h * BOOK.up)
    const made = a.steps.filter((s) => s.at >= look.first)
    return {
      stand: { p: this.atScreen(this.centre.x, y, depth), q, span: span * perPx, right: new THREE.Vector3(1, 0, 0).applyQuaternion(q), up: new THREE.Vector3(0, 1, 0).applyQuaternion(q) },
      stars: made.map(({ e, at }, k) => {
        // (The rule put in force last, this step's.)
        const rule = e.kind === 'effect' ? e.snap.inForce?.at(-1) : undefined
        const end = ends[Math.min(k, ends.length - 1)]?.p
        return {
          at,
          colour: SKILLS[rule ?? look.skill].vfx.colour,
          to: () => {
            const spot = rule && this.o.ruleAt?.(rule)
            if (spot) return this.atScreen(spot.x, spot.y, depth)
            if (end) return end.clone()
            return this.atScreen(this.centre.x, -20, depth)
          },
        }
      }),
    }
  }

  /** Where a card that is discarded goes out of sight: where it lies; out of a hand, a little way over the table. */
  private goneFrom(c: CardObj | undefined, isBurning = false): Slot {
    if (c?.slot.at === 'gone') return c.slot
    // (Burning, it stays where it is.)
    if (c && isBurning && (c.slot.at === 'mine' || c.slot.at === 'held')) {
      const { p, q } = this.poseOf(c.slot)
      return { at: 'gone', p: [p.x, p.y, p.z], q: [q.x, q.y, q.z, q.w], s: this.scaleOf(c.slot) }
    }
    const { p, q } = c?.pose ?? this.poseOf({ at: 'deck', i: 0 })
    const at = p.clone()
    if (c?.slot.at === 'mine' || c?.slot.at === 'held') at.lerp(new THREE.Vector3(0, 60, this.centre.z), 0.4)
    return { at: 'gone', p: [at.x, at.y, at.z], q: [q.x, q.y, q.z, q.w] }
  }

  /** These cards catch fire where they are. */
  private burn(cards: CardObj[], now: number) {
    const back = this.layers.layerOf(null)
    this.burning.light(
      cards.map((c) => {
        const { slot } = c
        return (c.burnt = { t0: now, isTaken: false, at: () => (c.slot === slot ? { ...c.pose, s: c.scale } : null), face: this.faceLayer.getX(c.i), back })
      }),
      now,
    )
  }

  /** Every card sent to its place in the snapshot shown; how long that takes (ms). */
  private arrange(now: number, instant: boolean, quick = 0, kind?: EventKind, act?: Act): number {
    const snap = this.snap!
    const want = new Map<number, { slot: Slot; card: Piece | null }>()
    // Cards thrown away burn where they are (burn.ts).
    const isBurning = kind === 'discard' && !instant && !this.isPlain
    const burnt: CardObj[] = []
    snap.hands.forEach((hand, s) =>
      hand.forEach((t, i) => {
        const slot: Slot = s === this.me ? { at: 'mine', i, n: hand.length, chosen: this.chosen.has(t.card.id) && !isFrozen(snap, s) } : { at: 'held', seat: s, i, n: hand.length, up: t.up }
        want.set(t.card.id, { slot, card: t.up ? t.card : null })
      }),
    )
    snap.played.forEach((p, s) => {
      if (!p || p === 'pass') return
      const lain = Object.values(this.laid()[s]).map((v) => v.toFixed(2)).join(' ')
      p.cards.forEach((card, i) => want.set(card.id, { slot: { at: 'played', seat: s, i, n: p.cards.length, lain }, card }))
    })
    const { thrown } = snap
    if (thrown && kind === 'throw') this.aloftSince = now
    thrown?.cards.forEach((card, i) => want.set(card.id, { slot: { at: 'aloft', seat: thrown.seat, i, n: thrown.cards.length }, card }))
    snap.boards.forEach((board, s) => board.forEach((m, i) => want.set(m.id, { slot: { at: 'board', seat: s, i }, card: { skill: m.skill, id: m.id } })))
    // The discards, out of sight; a trap turned up by another's card, laid there to be read.
    for (const card of snap.pile) want.set(card.id, { slot: this.goneFrom(this.byId.get(card.id), isBurning), card })
    if (snap.shown && !want.has(snap.shown.card.id)) {
      const { seat, card } = snap.shown
      want.set(card.id, { slot: act?.show?.id === card.id ? this.goneFrom(this.byId.get(card.id)) : { at: 'bared', seat }, card })
    }
    snap.secrets.forEach((list, s) => list.forEach((t) => want.set(t.card.id, { slot: { at: 'secret', seat: s, up: s === this.me }, card: s === this.me && t.up ? t.card : null })))
    const shown = this.shownId !== null ? want.get(this.shownId) : undefined
    if (shown) shown.slot = { at: 'shown' }

    let end = 0
    // Carried by the act's effect: each card that goes from one place to another by this step, one after another.
    const look = !this.isPlain && act?.look?.doing === 'carry' && (kind === 'give' || kind === 'draw') ? act.look : null
    const isSwap = look?.verb === 'swapHands'
    let carried = 0
    const many = look ? [...want].filter(([id, { slot }]) => isElsewhere(this.byId.get(id)?.slot ?? null, slot)).length : 0
    const isSlam = kind === 'play' && act?.isBomb && !this.isPlain
    const go = (c: CardObj, slot: Slot, delay: number, dur: number, lift: number, done?: () => void) => {
      const from = c.slot
      const speed = this.speedOf(c, now)
      // (On its way already, it goes on from there at once.)
      if (speed) delay = 0
      // (A trap comes out of where it is counted now.)
      if (from.at === 'secret' && !c.move) c.pose = this.poseOf(from)
      const isFar = isElsewhere(from.at === 'deck' ? null : from, slot)
      c.slot = slot
      if (instant || slot.at === 'shown' || from.at === 'shown') {
        c.move = undefined
        this.place(c, true)
        done?.()
        return
      }
      const to = this.poseOf(slot)
      if (Math.abs(c.scale - this.scaleOf(slot)) < 1e-3 && c.pose.p.distanceTo(to.p) < 0.01 && c.pose.q.angleTo(to.q) < 0.001 && !c.move) {
        this.place(c, true)
        done?.()
        return
      }
      let flight: Flight | undefined
      if (look && isFar && slot.at !== 'deck') {
        const spread = Math.min(0.3, many * 0.045) * look.flight
        delay = many > 1 ? (carried++ / (many - 1)) * spread : 0
        dur = look.flight - spread
        const style = styleOf(look.vfx.kind, isSwap)
        // (The two hands that change places pass on either side.)
        const side = isSwap ? 1 : chance(c.i * 3) > 0.5 ? 1 : -1
        flight = { style, seed: chance(c.i * 7 + 1), side, axis: new THREE.Vector3(0, 0, this.centre.z), lean: new THREE.Vector3(0, 0, -leanOf(Math.asin(this.steep))), spin: this.snap!.dir === 1 ? -1 : 1 }
      } else if (isSlam && slot.at === 'played' && isFar) {
        delay = 0
        dur = BOMB_LAND_MS
        flight = { style: 'slam', seed: chance(c.i), side: c.i % 2 ? 1 : -1, axis: new THREE.Vector3(), spin: 1, power: act!.power }
      }
      c.move = { from: { p: c.pose.p.clone(), q: c.pose.q.clone() }, fromScale: c.scale, speed, t0: now + delay, dur, lift, done, flight, isFromHand: from.at === 'mine' && c.pose.p.y > HAND_CLEAR, isAloft: from.at === 'aloft' }
      end = Math.max(end, delay + dur)
    }

    // Cards no longer out (the discards shuffled, or all gathered up for a new deal): into the deck.
    const gone: CardObj[] = []
    for (const [id, c] of this.byId) {
      if (want.has(id)) continue
      this.byId.delete(id)
      c.id = null
      c.card = null
      gone.push(c)
    }
    const slotted = (c: CardObj) => (c.slot.at === 'deck' ? c.slot.i : 0)
    const deck = [...this.objs.filter((c) => c.id === null && !gone.includes(c)).sort((a, b) => slotted(a) - slotted(b)), ...gone]
    // Out of the deck now: off its top, one to each place in turn.
    const order = [...want.entries()].filter(([id]) => !this.byId.has(id))
    order.sort(([, a], [, b]) => rank(a.slot) - rank(b.slot))
    const taken: CardObj[] = []
    for (let n = 0; n < order.length; n++) {
      const c = deck.pop()
      if (!c) break
      taken.push(c)
    }
    deck.forEach((c, i) => {
      const was = c.slot
      const slot: Slot = { at: 'deck', i }
      if (gone.includes(c)) {
        this.setFace(c, null)
        // (The discards shuffled are back where they go in the deck, growing out of nothing as they went.)
        const isBack = was.at === 'gone'
        if (isBack) {
          c.pose = this.poseOf(slot)
          c.scale = 0
          c.move = undefined
        }
        go(c, slot, 40 + gone.indexOf(c) * 6, isBack ? 260 : 520, isBack ? 0 : 30)
      } else if (was.at !== 'deck' || was.i !== i) go(c, slot, 0, 300, 4)
    })
    order.forEach(([id, { slot, card }], dealt) => {
      const c = taken[dealt]
      if (!c) return
      c.id = id
      c.card = card
      this.byId.set(id, c)
      this.setFace(c, card)
      const delay = instant ? 0 : dealt * 42
      go(c, slot, delay, 460, slot.at === 'mine' ? 60 : 30)
      // Each card heard, softly: the deal a riffle.
      if (!instant && slot.at !== 'gone' && this.o.sound !== false) dealSound(delay + 30)
    })

    // The rest: wherever the snapshot has them now.
    let flips = 0
    let swept = 0
    let landing = 0
    for (const [id, { slot, card }] of want) {
      const c = this.byId.get(id)!
      if (order.some(([o]) => o === id)) continue
      // A card face down is known only once it is turned (see game.ts, hidden); one turned down again is forgotten.
      // (On its way out of the player's hand it keeps its face till it has been turned down.)
      const isHiding = !instant && !card && !!c.card
      if (!isHiding && JSON.stringify(c.card) !== JSON.stringify(card)) this.setFace(c, card)
      c.card = card
      const same = JSON.stringify(c.slot) === JSON.stringify(slot)
      if (same && !instant) {
        if (isHiding) this.setFace(c, null)
        continue
      }
      const isShown = slot.at === 'shown' || c.slot.at === 'shown'
      const isGoing = slot.at === 'gone'
      const flipping = !isShown && !isGoing && upOf(c.slot) !== upOf(slot)
      const played = slot.at === 'played' && c.slot.at !== 'played'
      const down = !isShown && (slot.at === 'board' || slot.at === 'secret') && c.slot.at !== slot.at
      if (flipping && !played && !instant && this.o.sound !== false) cardSound('flip', 150 + flips * 40)
      if (isBurning && slot.at === 'gone' && slot.s && c.slot.at !== 'gone') {
        go(c, slot, 0, 300, 0)
        burnt.push(c)
        continue
      }
      const toHand = slot.at === 'mine' && c.slot.at !== 'mine'
      // Within the hand, straight across its face (raised or put back): no lift, which would bring it through the cards before it.
      const inHand = slot.at === 'mine' && c.slot.at === 'mine'
      // (The hand closes up once there is next to nothing left of what burns in it.)
      const delay = quick ? 0 : isBurning && slot.at === c.slot.at ? BURN_MS.gone - 100 : flipping || played ? flips++ * 40 : isGoing ? swept++ * 16 : 0
      const dur = quick || (isGoing ? (c.slot.at === 'mine' ? 420 : 240) : flipping || toHand || down || slot.at === 'aloft' ? 520 : 380)
      if (played || (down && slot.at === 'board')) landing = Math.max(landing, delay + dur * 0.8)
      go(c, slot, delay, dur, flipping ? CARD_W / 2 : played || down ? 40 : inHand || isGoing ? 0 : 10, isHiding ? () => c.card || this.setFace(c, null) : undefined)
    }
    if (burnt.length) this.burn(burnt, now)
    // A minion struck: knocked up off the baize and round, at once, and back down where it lies.
    const health = new Map(snap.boards.flatMap((b) => b.map((m) => [m.id, m.hp] as const)))
    for (const [id, hp] of health) {
      const c = this.byId.get(id)
      const was = this.health.get(id)
      if (instant || !c || was === undefined || hp >= was || c.move?.drop) continue
      const speed = this.speedOf(c, now) ?? { p: new THREE.Vector3(), w: new THREE.Vector3(), s: 0 }
      const hard = 1 / peakOf(STRUCK_MS)
      speed.p.y += STRUCK_LIFT * hard
      speed.w.y += (id % 2 ? 1 : -1) * STRUCK_RAD * hard
      c.move = { from: { p: c.pose.p.clone(), q: c.pose.q.clone() }, fromScale: c.scale, speed, t0: now, dur: STRUCK_MS, lift: 0, done: c.move?.done }
      end = Math.max(end, STRUCK_MS)
    }
    this.health = health
    snap.boards.forEach((b, seat) => b.forEach((m, i) => this.lain.set(m.id, this.poseOf({ at: 'board', seat, i }).p)))
    if (isSlam) {
      this.fx.shock(this.playAt(this.act!.steps[0].e.note!.seat), now + BOMB_LAND_MS, act!.power ?? 1, true)
    }
    // A play, a minion or a secret: one sound as it comes down on the baize.
    if (isSlam) landing = BOMB_LAND_MS
    if (landing && !instant && this.o.sound !== false) cardSound('play', landing)
    this.dirty = true
    const minimum: Partial<Record<EventKind, number>> = { deal: 1200, sweep: 320, settle: 900, clear: 500, shuffle: 600, reveal: act?.show ? 0 : 900, hide: 500, effect: 400, hit: 300, die: 400, skip: 400, turn: 0, expire: -40 }
    return instant ? 0 : Math.max(end, (kind && minimum[kind]) ?? 260) + 40
  }

  /** A card's face: the card's picture (a playing card's, or a skill card's), or the back's for one not known. */
  private setFace(c: CardObj, card: Piece | null) {
    c.passed = undefined
    this.shade(c, 1)
    const layer = !card ? this.layers.layerOf(null) : isSkill(card) ? this.layers.layerOfExtra(SKILL_KEYS.indexOf(card.skill)) : this.layers.layerOf(card)
    if (this.faceLayer.getX(c.i) === layer) return
    this.faceLayer.setX(c.i, layer)
    this.faceLayer.needsUpdate = true
  }

  // Drawing.

  start() {
    const done = () => {
      this.compiled = true
      this.dirty = true
      this.unwarm()
      if (!this.disposed) this.unwarm = warmFaceLayers(this.layers)
      if (!this.paused && !this.disposed) this.tick(this.now())
      // Then what the effects need, and everything else with their lamp on, in the background: none of it waited on as a card is played.
      if (!this.isPlain)
        window.setTimeout(() => {
          if (this.disposed) return
          const burns = this.burning.warm
          for (const b of burns) b.visible = true
          this.fx.warm(() => void compileFor(this.gl, this.scene, this.camera, this.post.target))
          for (const b of burns) b.visible = false
          this.burning.fetch()
        }, 400)
    }
    void compileFor(this.gl, this.scene, this.camera, this.post.target).then(done, done)
    // The court cards' and the jokers' pictures come a moment later (see art.ts): the table drawn again once they have.
    void courtsLoaded().then(() => {
      this.dirty = true
    })
    void photosLoaded().then(() => {
      this.dirty = true
    })
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop)
      if (this.paused || !this.compiled || this.disposed) return
      this.tick(this.now(now))
    }
    this.raf = requestAnimationFrame(loop)
  }

  private tick(now: number) {
    const tilt = this.o.tilt
    if (tilt && (tilt.x !== this.leaning.x || tilt.y !== this.leaning.y)) {
      this.leaning = { x: tilt.x, y: tilt.y }
      this.frame()
      this.dirty = true
    }
    if (this.act) this.run(now)
    if (this.act && this.act.n >= this.act.steps.length && now >= this.act.until) this.begin(now)
    let moving = false
    for (const c of this.objs) moving = this.step(c, now) || moving
    for (const c of this.objs) moving = this.stepPassed(c, now) || moving
    const carried: Carried[] = []
    for (const [id, c] of this.objs.entries()) {
      const m = c.move
      if (m?.flight && m.flight.style !== 'slam' && now >= m.t0) carried.push({ id, p: c.pose.p, q: c.pose.q, t: (now - m.t0) / m.dur })
    }
    moving = this.burning.step(now) || moving
    moving = this.fx.step(now, carried, this.burning.glow(now)) || moving
    if (moving || this.dirty) {
      // The lens shaken by a shock wave, for this picture only.
      const shake = this.fx.shudder(now)
      if (shake) this.camera.position.add(shake)
      this.sync(now)
      this.post.shade = 1 - this.fx.isBefore
      this.post.render()
      this.dirty = false
      if (shake) {
        this.camera.position.sub(shake)
        this.camera.updateMatrixWorld()
        this.dirty = true
      }
      this.pacer.frame()
    } else if (!this.post.present()) return
    sceneReady(this.gl.domElement)
  }

  private step(c: CardObj, now: number) {
    const m = c.move
    if (c.slot.at === 'shown') {
      // The page draws it; here only its shadow is seen, under it.
      const at = this.o.shownAt?.(now)
      if (at) {
        const a = this.held(at.at, near((now - this.shownSince) / SHOW_MS.out))
        c.pose = { p: a.p, q: this.toLens(true) }
        c.scale = a.s
        this.place(c)
      }
      return true
    }
    if (!m) {
      if (c.slot.at !== 'aloft') return false
      this.place(c, true)
      return true
    }
    if (now < m.t0) return true
    // (The page may take a picture or two to draw the step that set it off: the card has not gone anywhere by then.)
    if (!m.isSeen && !m.drop && m.flight?.style !== 'slam') m.t0 = Math.max(m.t0, now - 8)
    m.isSeen = true
    const a = this.at(c, m, now)
    c.pose.p.copy(a.p)
    c.pose.q.copy(a.q)
    c.scale = a.s
    this.place(c)
    const t = (now - m.t0) / m.dur
    if (t >= 1 && m.done) {
      m.done()
      m.done = undefined
    }
    if (m.flight && m.flight.style !== 'slam' && t >= HAND_OVER) {
      // Out of the effect's hold, and on to its place by itself.
      const at = m.t0 + HAND_OVER * m.dur
      const b = this.at(c, m, at)
      c.move = { from: { p: b.p, q: b.q }, fromScale: b.s, speed: this.speedOf(c, at), t0: at, dur: m.dur * (1 - HAND_OVER) * 2.1, lift: 0, done: m.done, isSeen: true, isInto: c.slot.at === 'mine' }
    } else if (now - m.t0 >= (m.drop ? m.dur + JOLT_MS : m.flight ? m.dur : restOf(m.dur))) {
      c.move = undefined
      this.place(c, true)
    }
    return true
  }

  /** How fast a card is going (null: it is not). */
  private speedOf(c: CardObj, now: number): Speed | null {
    const m = c.move
    if (!m && c.slot.at === 'aloft') return { p: new THREE.Vector3(0, this.bob(now).v, 0), w: new THREE.Vector3(), s: 0 }
    if (!m || now <= m.t0) return null
    const dt = 0.5
    const a = this.at(c, m, now - dt)
    const b = this.at(c, m, now + dt)
    const turn = b.q.multiply(a.q.invert())
    if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w)
    const w = new THREE.Vector3(turn.x, turn.y, turn.z)
    const sin = w.length()
    if (sin > 1e-9) w.multiplyScalar((2 * Math.atan2(sin, turn.w)) / sin / (2 * dt))
    return { p: b.p.sub(a.p).divideScalar(2 * dt), w, s: (b.s - a.s) / (2 * dt) }
  }

  /**
   * Where a card is at `time` on its move `m`: its pose and its scale. Any move goes on from where the one before it left
   * the card, at the speed it had; and nears its end ever slower (see shared/motion.ts), but for one that falls.
   */
  private at(c: CardObj, m: Move, time: number): Pose & { s: number } {
    const ms = Math.max(0, time - m.t0)
    const t = ms / m.dur
    // To where its place is now (the hand moves with the camera).
    const to = this.poseOf(c.slot)
    const scale = this.scaleOf(c.slot)
    if (m.drop) return this.onBaize(this.dropped(m.drop, m.dur, to, scale, ms), to.p.y + this.lowest(to.q, scale))
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion).multiplyScalar(CARD_H * this.handLayout.k * (1 + ROW_RISE + CHOSEN_RISE) + 4)
    const toHand = c.slot.at === 'mine'
    let out: Pose & { s: number }
    if (m.flight) out = flyAt(m.flight, { ...m.from, s: m.fromScale }, { ...to, s: scale }, Math.min(1, t), m.isFromHand ? up : null, toHand ? up : null)
    // (The hand is held over the baize, higher than anything on it or going over it.)
    else if (m.isFromHand && !toHand) out = this.outOfHand(m, to, scale, t, up)
    else if (toHand && !m.isInto && (m.from.p.y < HAND_CLEAR || m.isAloft)) out = this.intoHand(m, to, scale, t, up)
    else {
      const k = near(t)
      out = { p: new THREE.Vector3().lerpVectors(m.from.p, to.p, k), q: new THREE.Quaternion().slerpQuaternions(m.from.q, to.q, k), s: m.fromScale + (scale - m.fromScale) * k }
      out.p.y += swell(t) * m.lift
    }
    if (m.speed) {
      const k = carry(ms, m.dur)
      out.p.addScaledVector(m.speed.p, k)
      out.s = Math.max(0, out.s + m.speed.s * k)
      const turn = m.speed.w.length()
      if (turn > 1e-9) out.q.premultiply(new THREE.Quaternion().setFromAxisAngle(m.speed.w.clone().divideScalar(turn), turn * k))
    }
    if (toHand || c.slot.at === 'secret') return out
    // (Never through the baize.)
    out.p.y = Math.max(out.p.y, Math.min(to.p.y, m.from.p.y))
    // None of it ever under where it will lie or where it lay, turned over or tipped as it is, so never through the baize;
    // and a card going to be played never through the cards of the same play laid before it (each a little over the one
    // before), nor through the baize however it was held.
    const lies = to.p.y + this.lowest(to.q, scale)
    // (Whatever it lay on before, over the baize's cloth.)
    const was = Math.max(Math.min(lies, 0.05), m.from.p.y + this.lowest(m.from.q, m.fromScale))
    return this.onBaize(out, c.slot.at === 'played' ? lies : Math.min(lies, was))
  }

  /** `out` lifted so that none of it is under `floor` (y, mm). */
  private onBaize<P extends Pose & { s: number }>(out: P, floor: number) {
    out.p.y = Math.max(out.p.y, floor - this.lowest(out.q, out.s))
    return out
  }

  /**
   * How far under a card's middle its lowest point is (mm, 0 or less), turned `q` and `s` as large: of the box round it,
   * its thickness and its bow, and the hexagon a minion becomes.
   */
  private lowest(q: THREE.Quaternion, s: number) {
    const { min, max } = this.hull
    let low = 0
    for (let i = 0; i < 8; i++) low = Math.min(low, this.corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyQuaternion(q).y * s)
    return low
  }
  private corner = new THREE.Vector3()
  /** A card's and a minion's hexagon's room, together (mm, about the card's middle). */
  private hull = new THREE.Box3()

  /**
   * Out of the hand, never through its other cards: straight up the picture first, at its own depth, and off across the
   * table as it comes clear of them all, not stopping there.
   */
  private outOfHand(m: Move, to: Pose, scale: number, t: number, up: THREE.Vector3) {
    const k = near((t - UP_FIRST) / (1 - UP_FIRST))
    const p = m.from.p.clone().addScaledVector(up, near(t / 0.34)).lerp(to.p, k)
    p.y += swell((t - UP_FIRST) / (1 - UP_FIRST)) * m.lift
    return { p, q: new THREE.Quaternion().slerpQuaternions(m.from.q, to.q, k), s: m.fromScale + (scale - m.fromScale) * k }
  }

  /**
   * Into the hand, never through its other cards: to over its place in it, in the lens's own terms, at its depth and
   * turned to the lens early on, so that it comes in behind the cards over it and is never as near as they are; and down
   * into it as it gets there, the one going over into the other. (From out of the air it is over them already: no higher.)
   */
  private intoHand(m: Move, to: Pose, scale: number, t: number, up: THREE.Vector3) {
    const k = near(t * 1.25)
    const early = near(t * 2.4)
    const a = this.camera.worldToLocal(m.from.p.clone())
    const b = this.camera.worldToLocal(to.p.clone())
    const over = m.isAloft ? Math.min(up.length(), Math.max(0, a.y - b.y)) : up.length()
    b.y += over * (1 - near((t - 0.42) / 0.62))
    const p = new THREE.Vector3(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + (m.isAloft ? 0 : swell(t) * m.lift), a.z + (b.z - a.z) * early)
    this.camera.localToWorld(p)
    return { p, q: new THREE.Quaternion().slerpQuaternions(m.from.q, to.q, early), s: m.fromScale + (scale - m.fromScale) * early }
  }

  /**
   * A card the page has at (x, y), `w` wide (CSS px), as one in the room: `up` (0 to 1) from over the baize to as high as
   * one is held there, under the lamp. And how deep that is, and how wide something a mm wide is a mm from the lens (CSS px).
   */
  private held([x, y, w]: number[], up: number) {
    const { camera } = this
    const lens = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)
    const ray = this.screenRay(x, y)
    const focal = (this.size.h / 2) * camera.projectionMatrix.elements[5]
    const depth = ((DROP_HIGH * up + 30 - camera.position.y) / Math.min(-0.2, ray.y)) * ray.dot(lens)
    return { p: this.atScreen(x, y, depth), s: (w * depth) / (focal * CARD_W), depth, focal }
  }

  /**
   * A minion dropped on the table from where it was shown, large, on the screen (`from`): at first just where the page
   * has it, turned to the lens, and as fast; then faster and faster, as what falls, to its place, smaller as it is
   * farther off; one edge of it down first, and slapped flat, the card jolting where it lies (JOLT).
   */
  private dropped(from: State & { hard: number }, dur: number, to: Pose, scale: number, ms: number) {
    const { camera } = this
    const lens = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)
    const deep = to.p.clone().sub(camera.position).dot(lens)
    const spot = this.project(to.p.x, to.p.y, to.p.z)
    const { depth: high, focal } = this.held(from.at, 1)
    const way = falling(from, [spot.x, spot.y, (scale * CARD_W * focal) / deep], dur)
    // Landed: on a little by the speed it came at, and back, smaller and smaller swings.
    const t = Math.max(0, ms - dur)
    const left = from.hard * Math.exp(-t / 90) * Math.max(0, 1 - t / JOLT_MS)
    const was = way(dur - 1)
    const on = (JOLT.on * left * Math.sin(0.07 * t)) / 0.07
    const [x, y, w] = way(ms).map((at, i) => (t ? at + (at - was[i]) * on : at))
    const u = Math.min(1, ms / dur)
    const depth = high + (deep - high) * u * u
    const p = this.atScreen(x, y, depth)
    const tilt = DROP_TILT * Math.max(0, 1 - t / SLAP_MS) * smooth((u - 0.3) / 0.5)
    const rock = JOLT.rock * left * Math.sin(0.052 * t)
    this.euler.set(-tilt, JOLT.swing * left * Math.sin(0.044 * t), rock)
    const flat = new THREE.Quaternion().setFromEuler(this.euler).multiply(to.q)
    // (Over the edge that is down, lying on the baize.)
    p.y += (Math.sin(tilt) * (CARD_H / 2) * u * u + Math.abs(Math.sin(rock)) * (CARD_W / 2)) * scale + JOLT.hop * left * Math.abs(Math.sin(0.036 * t))
    return { p, q: new THREE.Quaternion().slerpQuaternions(this.toLens(true), flat, smooth((u - 0.08) / 0.92)), s: (w * depth) / (focal * CARD_W) }
  }

  stop() {
    cancelAnimationFrame(this.raf)
  }

  dispose() {
    this.disposed = true
    this.unwarm()
    this.untune()
    this.stop()
    this.fx.dispose()
    this.tokens.dispose()
    this.burning.dispose()
    this.post.dispose()
    this.layers.dispose()
    this.gl.dispose()
    release(() => this.gl.forceContextLoss())
  }
}

/** At a speed of 1 a ms, taken over by a step of `ms`, a thing goes this far before it comes back. */
const peakOf = (ms: number) => Math.max(...Array.from({ length: 40 }, (_, i) => carry((ms * i) / 80, ms)))
const aboutLens = new THREE.Matrix4()
const aboutLamp = new THREE.Matrix4()
const tokenInk = new THREE.Color()
const joltScale = new THREE.Vector3()
/** The heap a card at rest lies in ('': none, it lies by itself or is on its way). */
const heapOf = (c: CardObj) => (c.move ? '' : c.slot.at === 'deck' ? 'deck' : c.slot.at === 'played' || c.slot.at === 'held' ? `${c.slot.at}${c.slot.seat}` : '')
const joltAt = new THREE.Vector3()
const joltTurn = new THREE.Quaternion()
const joltEuler = new THREE.Euler()
const axis = new THREE.Vector3()
/** An instance not drawn. */
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0)

/** Whether a card goes from one place to another, not only along in the one it is in (`from` null: out of the deck). */
function isElsewhere(from: Slot | null, to: Slot) {
  if (!from) return true
  const isHand = (s: Slot) => s.at === 'mine' || s.at === 'held'
  const seat = (s: Slot) => (s.at === 'mine' ? -1 : 'seat' in s ? s.seat : -2)
  return isHand(from) && isHand(to) ? seat(from) !== seat(to) : from.at !== to.at
}

/** A number from 0 to 1 by chance, the same for the same `n`. */
function chance(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Whether a place has the card face up. */
function upOf(s: Slot) {
  return s.at === 'mine' || s.at === 'aloft' || s.at === 'played' || s.at === 'board' || s.at === 'bared' || (s.at === 'held' && s.up)
}

/** The order cards come out of the deck: round the seats a card at a time, the player's own from the top of the hand down. */
function rank(s: Slot) {
  if (s.at === 'mine') return (s.n - 1 - s.i) * 4
  if (s.at === 'held') return s.i * 4 + s.seat
  return 2000
}
