// The gan deng yan table in 3D, seen from the player's own side, a little above their hand: the square table
// (squareTable.ts) and the other players' places round it (one across, two at the sides, or all three), the
// player's own cards held up in front of the camera, as dou dizhu's are (doudizhu/room.ts).
//
// The others' hands lie at the compass points, each at the middle of its side: due east, north and west of the
// turn's clock, which is in the very middle of the baize. A side's minions lie beside its hand, the player's own in
// front of them; each one's last play is between them and the clock. The discards lie off to one side, face up, as
// they were thrown, the deck across from them; a secret is not laid on the table.
//
// It is lit as the other card rooms are, by a light box over the table and a lamp straight from it for the
// shadows; the picture is the same film. The room plays the game's log (game.ts) back step by step: each step's
// snapshot is the table as it should be, and every card moves from where it is to where the snapshot has it.

import * as THREE from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'

import { CARD_H, CARD_W, courtsLoaded } from '../art'
import { FELT, FRAME_TOP, buildSquareTable } from '../squareTable'
import { gandengyanTuning } from './tuning'
import { DECK_SIZE, isSkill, type EventKind, type Piece, type Skill, type Snap, type TableEvent } from './game'
import { SKILLS, SKILL_KEYS } from './skills'
import { BOMB_LAND_MS, WAVE_SPEED, nextAct, type Act, type Look, type Show } from './acts'
import { Effects, type Carried, type Reach } from './effects'
import { flyAt, smooth, styleOf, type Flight } from './flight'
import { burning } from './burn'
import { BADGE_IN, SKILL_FACES } from './art'
import { CARD_T, FaceLayers, FaceLayersMaterial, backMaterial, buildFloor, cardGeometry, edgeMaterial, warmFaceLayers } from '../props'
import { cardRoomRenderer, inCasino } from '../casino'
import { cardSound, dealSound } from '../sound'
import { type RenderingKey, applyRendering, isRenderingKey, isRigKey, renderingTuning } from '@/shared/rendering'
import { extentOf, leanCamera, nearestFitting } from '@/shared/camera'
import { Pacer } from '@/shared/pace'
import type { Box } from '@/shared/genie'
import { GHOSTS, ghostMaterial, shutterMs, smearTimes } from '@/shared/smear'
import { Post } from '@/shared/post'
import { sceneReady } from '@/layouts/curtain'
import { cssPx } from '@/components/layout'
import { compileFor } from '@/shared/warm'

const T = gandengyanTuning.values
/** At most this many device pixels in the picture (a 4K screen's), for the GPU. */
const MAX_PX = 8.3e6

/** A play's cards, a step apart (mm); and the least step five of them may be down to, to be as large as they can. */
const PLAY_STEP = 19
const PLAY_LEAST = 13
/**
 * A card played is shown at least this wide on the screen (CSS px), grown to it where the table is small in the
 * picture (a phone's), never past PLAY_GROW times its size, nor past the room its place has (see planned).
 */
const PLAY_PX = 96
const PLAY_GROW = 1.9
/** The minions, and the others' hands, the deck and the discards, against a card's own size. */
const TOKEN = 1.12
const BACKS = 1.1
/** The others' hands: face down in a fan along their sides, this far apart at the most, the fan this long at the most. */
const HELD_STEP = 13
const HELD_SPAN = 110
/** What lies along the table's edge is this far in from it, and one thing on the table this far from the next (mm). */
const EDGE_IN = 8
const ROW_GAP = 10
/** The discards: each thrown this far from the heap's middle at the most (mm), and turned this far (rad). */
const THROWN = 26
const THROWN_RAD = 0.9
/**
 * A card on the heap lies pressed flat under those on it, this much of its cupping left; and the next one this far over
 * it (mm): past its raised edges, however the two are turned, so no card goes through another.
 */
const PRESSED = 0.35
const HEAP_STEP = 0.4
/** Cards on their way to the heap at once: each this much over the one that is to lie under it (mm). */
const HEAP_APART = 2.6
/** The turn's clock with its arrow: this far from its middle to what it must keep clear of (CSS px). */
const CLOCK_PX = 40

/**
 * How large things are on the table and where they lie (mm), for the picture and how many play (see planned).
 */
type Plan = {
  /** A played card's scale. */
  play: number
  /** The others' hands' middle from the table's, and half of how far one goes along its side. */
  held: number
  heldHalf: number
  /** A minion to the next; the middle from the table's of the row across, of the player's own, and the sides' rows' z. */
  step: number
  board: number
  mineBoard: number
  sideBoard: number
  /** The plays: the sides' middle from the table's, the player's own and the one's across (z); how wide each may be. */
  sideX: number
  sideWide: number
  mine: number
  across: number
  wide: number
  /**
   * The player's own minions' row's middle, to the right. And how far the player's own play may go to the right, and
   * the one's across to the left: held sideways, those minions lie there, and that one's tag.
   */
  mineX: number
  open: number
  deck: [x: number, z: number]
  pile: [x: number, z: number]
}

/** How much of the light the cards' faces throw back as a mirror does (the casino's stock: 0.7). */
const FACE_SPECULAR = 0.3
/** A minion struck: how far it is knocked round (rad) and up (mm), and how long it takes to come back down (ms). */
const STRUCK_RAD = 0.32
const STRUCK_LIFT = 26
const STRUCK_MS = 420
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
/** And no higher than this (mm), well under the lamp and its light box: from a lens far over the table, it is held larger instead. */
const HAND_HIGH = 420
/** What a card comes out of where it was not seen: an edge this wide and this high (CSS px). */
const SLIVER = { w: 10, h: 18 }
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
  | { at: 'pile'; i: number; id: number }
  | { at: 'mine'; i: number; n: number; chosen: boolean }
  | { at: 'held'; seat: number; i: number; n: number; up: boolean }
  | { at: 'played'; seat: number; i: number; n: number }
  | { at: 'board'; seat: number; i: number }
  | { at: 'secret'; seat: number; up: boolean }
  | { at: 'shown' }

type Move = {
  from: Pose
  fromScale: number
  fromPress: number
  t0: number
  dur: number
  lift: number
  done?: () => void
  /** Carried by an effect, or slammed down: its way (flight.ts); out of a hand held up, and burning as it goes. */
  flight?: Flight
  isFromHand?: boolean
  isBurning?: boolean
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
  /** How much of its cupping it has now (see PRESSED). */
  press: number
  move?: Move
  /** Its copies along its way while it moves, for its smear (see smear): each a deck of one. */
  ghosts?: THREE.InstancedMesh[]
  /** Passed over by a finger choosing cards: its face's colour going to `to` from `from` since `t0`. */
  passed?: { from: number; to: number; t0: number }
}

/** A card a finger has passed over, choosing: its face's colour (a state of the card, as a chosen one is raised). */
const PASSED = 0.55
/** How long a card takes to darken or come back (ms). */
const PASSED_MS = 80

/** How much of a card that burns is gone, `t` of its way along: none, all of it in the flame, and back as it comes to lie with the discards. */
const burntAt = (t: number) => smooth((t - 0.26) / 0.34) * (1 - smooth((t - 0.86) / 0.14))
/** At most this many cards burn at once. */
const BURNING = 4

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
/** A card tossed: off at once, then slower and slower to where it lies. */
const toss = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t)) ** 1.5) ** 3

export type GandengyanRoomOptions = {
  /** Where the page counts a seat's traps. */
  trapAt?: (seat: number) => Spot | null
  /**
   * A card shown to all is the page's to draw till it lies on the table again: it comes `out` of a place on the screen
   * (`at`), is `there`, goes `away` to another, and is `gone`.
   */
  onShow?: (phase: ShowPhase, s: Show, at: Box | null) => void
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
  /** The table lies elsewhere in the picture: what the page puts by its places (clock, handBox) is elsewhere too. */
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
  /** The cards burning, apart from the deck: their shapes eaten away (burn.ts). */
  private burner: THREE.InstancedMesh
  /** Where each minion last lay (by id): what it does as it goes comes from there. */
  private lain = new Map<number, THREE.Vector3>()
  /** No motion wanted (prefers-reduced-motion), or a picture asked to be still: no effects, and each card straight to its place. */
  private isPlain = false
  private snap: Snap | null = null
  private chosen = new Set<number>()
  /** Each minion's health as it was last shown (by id): one whose health falls is struck (see arrange). */
  private health = new Map<number, number>()
  private raf = 0
  private dirty = true
  /** Stops painting the faces ahead (see warmFaceLayers). */
  private unwarm = () => {}
  private size = { w: 1, h: 1 }
  private disposed = false
  private compiled = false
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
    this.fx = new Effects(this.scene, (table.children[0] as THREE.Mesh).material as THREE.Material)
    this.fx.shadowsOf(SHADOW_LAYER)
    this.cardGeo = cardGeometry()
    // Turned about the card's middle (its thickness), so a flip keeps it in place.
    this.cardGeo.translate(0, -CARD_T / 2, 0)
    this.layers = new FaceLayers(this.gl, SKILL_FACES)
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
    const eaten = this.faceGeometry(BURNING, back)
    eaten.setAttribute('burnt', new THREE.InstancedBufferAttribute(new Float32Array(BURNING), 1))
    const paper = new FaceLayersMaterial(this.layers.texture)
    paper.clearcoat = 0
    paper.specularIntensity = FACE_SPECULAR
    this.burner = new THREE.InstancedMesh(eaten, [paper, backMaterial().clone(), edgeMaterial().clone()].map(burning), BURNING)
    this.burner.receiveShadow = true
    this.burner.frustumCulled = false
    this.burner.matrixAutoUpdate = false
    this.burner.visible = false
    this.scene.add(this.deck, this.shadowDeck, this.burner)
    for (let i = 0; i < DECK_SIZE; i++) {
      const slot: Slot = { at: 'deck', i }
      const c: CardObj = { mesh: new THREE.Object3D(), i, id: null, card: null, slot, pose: this.poseOf(slot), scale: 1, press: 1 }
      this.objs.push(c)
      this.place(c)
    }
    this.sync()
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
  private sync(now = 0) {
    this.camera.updateMatrixWorld()
    const lens = this.camera.matrixWorld
    const fromLens = this.camera.matrixWorldInverse
    this.lamp.updateMatrixWorld()
    this.lamp.target.updateMatrixWorld()
    this.lamp.shadow.updateMatrices(this.lamp)
    const lamp = this.lamp.shadow.camera
    let burning = 0
    for (const c of this.objs) {
      c.mesh.updateMatrix()
      const m = c.mesh.matrix
      // Thrown up as a shock wave goes by under it: its place itself stays.
      // (The heap and the deck as one, about their middles: their cards never through one another.)
      const heap = !c.move && (c.slot.at === 'deck' || c.slot.at === 'pile') ? this.plan[c.slot.at] : null
      const jolt = now && c.slot.at !== 'mine' && !c.move?.flight ? this.fx.joltAt(now, heap?.[0] ?? c.pose.p.x, heap?.[1] ?? c.pose.p.z, heap && 'i' in c.slot ? c.slot.i : 0, heap ? 0.3 : chance(c.i)) : null
      if (jolt) {
        joltTurn.setFromEuler(joltEuler.set(jolt.rx, jolt.ry, jolt.rz))
        joltAt.copy(c.pose.p)
        if (heap) {
          joltAt.x -= heap[0]
          joltAt.z -= heap[1]
          joltAt.applyQuaternion(joltTurn)
          joltAt.x += heap[0]
          joltAt.z += heap[1]
        }
        joltAt.y += jolt.y
        m.compose(joltAt, joltTurn.multiply(c.pose.q), ghostScale.set(c.scale, c.scale * c.press, c.scale))
      }
      const burnt = now && c.move?.isBurning ? burntAt((now - c.move.t0) / c.move.dur) : 0
      if (burnt > 0 && burning < BURNING) {
        const geo = this.burner.geometry
        geo.getAttribute('burnt').setX(burning, burnt)
        ;(geo.getAttribute('faceLayer') as THREE.BufferAttribute).setX(burning, this.faceLayer.getX(c.i))
        this.burner.setMatrixAt(burning++, aboutLens.multiplyMatrices(fromLens, m))
        this.deck.setMatrixAt(c.i, NOWHERE)
        this.shadowDeck.setMatrixAt(c.i, burnt > 0.6 ? NOWHERE : aboutLens.multiplyMatrices(lamp.matrixWorldInverse, m))
      } else {
        this.deck.setMatrixAt(c.i, aboutLens.multiplyMatrices(fromLens, m))
        this.shadowDeck.setMatrixAt(c.i, aboutLens.multiplyMatrices(lamp.matrixWorldInverse, m))
      }
      for (const g of c.ghosts ?? []) {
        if (!g.visible) continue
        g.setMatrixAt(0, aboutLens.multiplyMatrices(fromLens, g.userData.at as THREE.Matrix4))
        g.instanceMatrix.needsUpdate = true
        g.matrix.copy(lens)
        g.matrixWorldNeedsUpdate = true
        // (Its bounds where it is now: for the order the see-through copies are drawn in.)
        g.boundingSphere = null
      }
    }
    this.burner.visible = burning > 0
    if (burning) {
      this.burner.count = burning
      this.burner.instanceMatrix.needsUpdate = this.burner.geometry.getAttribute('burnt').needsUpdate = this.burner.geometry.getAttribute('faceLayer').needsUpdate = true
      this.burner.matrix.copy(lens)
      this.burner.matrixWorldNeedsUpdate = true
    }
    this.deck.instanceMatrix.needsUpdate = true
    this.deck.matrix.copy(lens)
    this.deck.matrixWorldNeedsUpdate = true
    this.deck.updateMatrixWorld()
    this.shadowDeck.instanceMatrix.needsUpdate = true
    this.shadowDeck.matrix.copy(lamp.matrixWorld)
    this.shadowDeck.matrixWorldNeedsUpdate = true
    this.shadowDeck.updateMatrixWorld()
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
    if (this.compiled && !this.paused && !this.disposed) this.tick(performance.now())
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
    if (this.snap) this.arrange(performance.now(), true)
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
   * Where everything lies, round the clock: the others' hands at the middle of their sides, each side's minions in
   * a row beside its hand (the sides' nearer the player, from the edge in; the one's across at their left), the
   * player's own at the middle of the near edge; each one's play in the room left between those and the clock, as
   * large as leaves every play its own room. The discards and the deck have the sides nobody sits at: the left and the
   * right with two, the far one with three; with four, the near corners.
   */
  private planned(): Plan {
    const n = this.seats
    const { perMm, steep } = this
    const zc = this.centre.z
    const R = FELT - EDGE_IN
    // (The frame stands over the baize: from the player's side it hides this much of the near edge.)
    const near = R - (FRAME_TOP * Math.sqrt(1 - steep * steep)) / steep
    const step = CARD_W * TOKEN + 6
    const heldHalf = (HELD_SPAN + CARD_W * BACKS) / 2
    const clear = CLOCK_PX / perMm
    const deepClear = clear / steep
    // From the clock to the hands at the sides, to the one across, and to the player's own minions.
    const heldIn = R - CARD_H * BACKS - ROW_GAP
    const sideRoom = heldIn - clear
    const farRoom = heldIn + zc - deepClear
    // (Held sideways, which has little height, right down to the near edge: the minions beside their play.)
    const isLow = this.isLow
    const nearRoom = near - (isLow ? 0 : CARD_H * TOKEN + ROW_GAP) - zc - deepClear
    const most = [nearRoom / CARD_H]
    if (n > 2) most.push(sideRoom / (CARD_W + 4 * PLAY_LEAST))
    if (n !== 3) most.push(farRoom / CARD_H)
    const corner = THROWN + (CARD_H * BACKS) / 2
    const spots: Record<number, [number, number]> = { 2: [R - 110, zc], 3: [110, -(R - corner)], 4: [R - corner, near - corner + 10] }
    const [x, z] = spots[n] ?? spots[4]
    return {
      play: Math.min(PLAY_GROW, Math.max(1, PLAY_PX / (CARD_W * perMm)), Math.max(0.8, Math.min(...most))),
      held: R - (CARD_H * BACKS) / 2,
      heldHalf,
      step,
      board: R - (CARD_H * TOKEN) / 2,
      mineBoard: near - (CARD_H * TOKEN) / 2,
      sideBoard: zc + heldHalf + ROW_GAP + (CARD_H * TOKEN) / 2,
      sideX: clear + sideRoom / 2,
      sideWide: sideRoom,
      mine: zc + deepClear + nearRoom / 2,
      across: zc - deepClear - farRoom / 2,
      wide: 2 * (n > 2 ? R - 3 * step - ROW_GAP : R - 220),
      mineX: isLow ? heldHalf + ROW_GAP + 1.5 * step : 0,
      open: isLow ? heldHalf * 0.9 : R,
      // (In its corner, it lies neat: nearer the edges than the heap may.)
      deck: n === 4 ? [R - (CARD_W * BACKS) / 2, near - (CARD_H * BACKS) / 2] : [x, z],
      pile: [-x, z],
    }
  }

  /** Where the page shows the turn's clock, on the screen: the very middle of the baize. */
  clock(): Spot {
    return { x: this.centre.x, y: this.centre.y }
  }

  /** Where the player's own play lies, on the screen: what they did instead is told there, over all that is theirs. */
  playSpot(): Spot {
    return this.project(0, 0, this.plan.mine)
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
   * Where what happens to a seat is told, on the screen: over the middle of the others' hands, and over the player's
   * own minions' row, just over their hand.
   */
  seatSpot(s: number): Spot {
    const place = this.placeOf(s)
    const { held, mineBoard, mineX } = this.plan
    if (place === 'me') return this.project(mineX, 0, mineBoard - (CARD_H * TOKEN) / 2)
    if (place === 'across') return this.project(0, 0, -held)
    return this.project((place === 'right' ? 1 : -1) * held, 0, this.centre.z)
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
        if (c?.slot.at === 'shown') return
        const p = this.poseOf({ at: 'board', seat, i }).p
        out.push({ seat, id: m.id, at: this.project(p.x + (CARD_W / 2 - BADGE_IN) * TOKEN, p.y, p.z - (CARD_H / 2 - BADGE_IN) * TOKEN) })
      }),
    )
    return out
  }

  /** A bomb of seat `by` about to land: how long till its shock wave is under each minion (by id; ms). */
  shakenAt(by: number) {
    const out = new Map<number, number>()
    const at = this.poseOf({ at: 'played', seat: by, i: 0, n: 1 }).p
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
      if (this.snap) this.settle(performance.now())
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

  /** A card lying on the baize at (x, z), turned `yaw`, face up or down, `y` mm up. */
  private flat(x: number, z: number, yaw: number, up: boolean, y = 0): Pose {
    this.euler.set(0, yaw, up ? 0 : Math.PI)
    return { p: new THREE.Vector3(x, CARD_T / 2 + 0.2 + y + (up ? 0 : 0.5), z), q: new THREE.Quaternion().setFromEuler(this.euler) }
  }

  private poseOf(slot: Slot): Pose {
    const P = this.plan
    switch (slot.at) {
      case 'deck':
        return this.flat(P.deck[0], P.deck[1], 0.08, false, slot.i * CARD_T * 1.05)
      case 'pile': {
        // Face up, as it was thrown: each card a little off the heap's middle and turned, its own way (the same each time).
        return this.flat(P.pile[0] + thrown(slot.id, 0) * THROWN, P.pile[1] + thrown(slot.id, 1) * THROWN, thrownYaw(slot.id), true, slot.i * HEAP_STEP)
      }
      case 'played': {
        // Face up, upright as the player sees them, each seat's in front of it, in the middle of its room (see planned).
        const place = this.placeOf(slot.seat)
        const isSide = place === 'left' || place === 'right'
        const card = CARD_W * P.play
        const step = slot.n > 1 ? Math.min(PLAY_STEP * P.play, ((isSide ? P.sideWide : P.wide) - card) / (slot.n - 1)) : 0
        const half = ((slot.n - 1) * step + card) / 2
        const x = { left: -P.sideX, right: P.sideX, me: Math.min(0, P.open - half), across: Math.max(0, half - P.open) }[place]
        const z = isSide ? this.centre.z : P[place === 'me' ? 'mine' : 'across']
        return this.flat(x + (slot.i - (slot.n - 1) / 2) * step, z, 0, true, slot.i * 0.4 * P.play)
      }
      case 'held': {
        // Face down in a fan at the very middle of their side of the table, each a little over the one before.
        const place = this.placeOf(slot.seat)
        const step = slot.n > 1 ? Math.min(HELD_STEP, HELD_SPAN / (slot.n - 1)) : 0
        const along = (slot.i - (slot.n - 1) / 2) * step
        if (place === 'across') return this.flat(-along, -P.held, Math.PI, slot.up, slot.i * 0.45)
        const side = place === 'right' ? 1 : -1
        return this.flat(side * P.held, this.centre.z + along, side * (Math.PI / 2), slot.up, slot.i * 0.45)
      }
      case 'board': {
        // A player's minions in a row (see planned).
        const place = this.placeOf(slot.seat)
        const { i } = slot
        if (place === 'me') return this.flat(P.mineX + (i - 1) * P.step, P.mineBoard, 0, true)
        if (place === 'across') return this.flat(P.heldHalf + ROW_GAP + (i + 0.5) * P.step, -P.board, 0, true)
        const side = place === 'right' ? 1 : -1
        return this.flat(side * (FELT - EDGE_IN - (i + 0.5) * P.step), P.sideBoard, 0, true)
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

  /** The box a card is in on the screen in a place: where it is seen, the card's own; else (another's hand, a trap) a sliver there. */
  private boxOf(slot: Slot): Box {
    const { p } = this.poseOf(slot)
    const at = this.project(p.x, p.y, p.z)
    if (slot.at === 'mine') return { ...at, w: this.handLayout.cw, h: (this.handLayout.cw * CARD_H) / CARD_W }
    if (slot.at !== 'board' && slot.at !== 'pile') return { ...at, ...SLIVER }
    const s = this.scaleOf(slot) / 2
    const left = this.project(p.x - CARD_W * s, p.y, p.z)
    const right = this.project(p.x + CARD_W * s, p.y, p.z)
    const top = this.project(p.x, p.y, p.z - CARD_H * s)
    const foot = this.project(p.x, p.y, p.z + CARD_H * s)
    return { ...at, w: right.x - left.x, h: foot.y - top.y, turn: slot.at === 'pile' ? -thrownYaw(slot.id) : 0 }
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

  /** The size a card is drawn at in a place: the hand's own on a small screen, and the table's (see planned). */
  private scaleOf(slot: Slot) {
    // (A secret is not laid on the table: it shrinks away to nothing at its player's place, the page telling how many.)
    return { mine: this.handLayout.k, secret: 0, shown: 0, board: TOKEN, played: this.plan.play, held: BACKS, deck: BACKS, pile: BACKS }[slot.at]
  }

  private place(c: CardObj, fresh = false) {
    if (fresh) {
      c.pose = this.poseOf(c.slot)
      c.scale = this.scaleOf(c.slot)
      c.press = pressOf(c.slot)
    }
    c.mesh.position.copy(c.pose.p)
    c.mesh.quaternion.copy(c.pose.q)
    c.mesh.scale.set(c.scale, c.scale * c.press, c.scale)
  }

  // Choosing cards.

  /** The player's chosen cards (raised). */
  setChosen(ids: Iterable<number>) {
    this.chosen = new Set(ids)
    if (this.snap) this.arrange(performance.now(), false, 140)
  }

  /** The player's own cards a finger has passed over while choosing: a little darker till it lifts (then none). */
  setPassed(ids: Iterable<number>) {
    const on = new Set(ids)
    const now = performance.now()
    for (const c of this.objs) {
      if (c.slot.at !== 'mine' || c.id === null) continue
      const to = on.has(c.id) ? PASSED : 1
      const p = c.passed
      if ((p?.to ?? 1) === to) continue
      const level = p ? this.passedLevel(p, now) : 1
      c.passed = { from: level, to, t0: now }
    }
    this.dirty = true
  }

  private passedLevel(p: NonNullable<CardObj['passed']>, now: number) {
    const t = Math.min(1, Math.max(0, (now - p.t0) / PASSED_MS))
    return p.from + (p.to - p.from) * t
  }

  /** A passed-over card's colour now; back to its own face once it has come back. True while it changes. */
  private stepPassed(c: CardObj, now: number) {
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
    this.sync()
    // (Its bounds as the cards are now.)
    this.deck.boundingSphere = null
    const of = (i: number | undefined) => {
      const c = i === undefined ? undefined : this.objs[i]
      return c && c.id !== null && which(c) ? c : undefined
    }
    return of(ray.intersectObject(this.deck, false).find((h) => of(h.instanceId))?.instanceId)
  }

  /** The player's own card under a point of the page (CSS px), if any. */
  pick(px: number, py: number): number | null {
    return this.under(px, py, (c) => c.slot.at === 'mine')?.id ?? null
  }

  /** The card on the table under a point of the page (CSS px), if any: a minion, a card played or one discarded; its id. */
  pickOnTable(px: number, py: number): number | null {
    return this.under(px, py, (c) => c.slot.at === 'board' || c.slot.at === 'played' || c.slot.at === 'pile')?.id ?? null
  }

  // Playing the log.

  play(events: TableEvent[]) {
    this.queue.push(...events)
    if (!this.act) this.begin(performance.now())
  }

  /** Shows a table at once, nothing moving (a page coming back to a game). */
  show(snap: Snap) {
    this.queue = []
    this.act = null
    this.shownCard = null
    this.fx.clear()
    this.snap = snap
    this.layoutHand()
    this.frame()
    this.arrange(performance.now(), true)
    this.settle(0)
  }

  /** The card the page has now, shown to all, and how far that has come. */
  private shownCard: Skill | null = null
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
    this.run(now)
  }

  /** The steps of the act that are due. */
  private run(now: number) {
    const a = this.act!
    while (a.n < a.steps.length && now >= a.t0 + a.steps[a.n].at) {
      const { e } = a.steps[a.n++]
      if (a.show && a.n === 1 && !this.isPlain) {
        const c = this.byId.get(a.show.card.id)
        const from = c && this.boxOf(c.slot)
        this.shownCard = a.show.card
        this.phase = 'out'
        this.o.onShow?.('out', a.show, from ?? null)
      }
      const dur = this.advance(e, now, a)
      a.until = Math.max(a.until, now + dur)
    }
    const { show } = a
    if (!show || a.n < 1) return
    const t = now - a.t0
    if ((this.phase === null || this.phase === 'out') && t >= show.there) {
      this.phase = 'there'
      this.o.onShow?.('there', show, null)
    }
    if (this.phase === 'there' && t >= show.leaves) {
      this.phase = 'away'
      if (!this.isPlain) this.o.onShow?.('away', show, this.boxOf(this.placeOfCard(show.card.id)))
    }
    if (this.phase !== 'away' || t < show.gone) return
    this.phase = 'gone'
    this.shownCard = null
    if (!this.isPlain) {
      this.arrange(now, false, 0, undefined, a)
      if (this.o.sound !== false) cardSound('play', 0)
    }
    this.o.onShow?.('gone', show, null)
  }

  /** Where a card shown to all lies once it has been: among its player's minions, or on top of the discards. */
  private placeOfCard(id: number): Slot {
    const { boards, pile } = this.snap!
    for (let seat = 0; seat < boards.length; seat++) {
      const i = boards[seat].findIndex((m) => m.id === id)
      if (i >= 0) return { at: 'board', seat, i }
    }
    const i = pile.findIndex((c) => c.id === id)
    return { at: 'pile', i: i < 0 ? pile.length : i, id }
  }

  private advance(e: TableEvent, now: number, a: Act) {
    this.o.onStep?.(e)
    const sizeWas = this.snap?.size
    this.snap = e.snap
    const handWas = this.handLayout.cw
    this.layoutHand()
    // (A seat more or fewer: the places are others, and the picture may be.)
    if (this.handLayout.cw !== handWas || sizeWas !== e.snap.size) this.frame()
    const dur = this.arrange(now, sizeWas !== undefined && sizeWas !== e.snap.size, 0, e.kind, a)
    this.settle(now)
    return dur
  }

  /** What stays on the table of the effects: a ring round the turn's clock for each rule that lasts, the ice on a seat that has a turn to miss. */
  private settle(now: number) {
    const { snap } = this
    if (!snap || this.isPlain) return
    const rules = [...new Set(snap.inForce ?? [])].filter((k) => SKILLS[k].isLasting).map((key) => ({ key, vfx: SKILLS[key].vfx }))
    this.fx.settle(now, rules, (seat) => (snap.skips[seat] ?? 0) > 0, { p: new THREE.Vector3(0, 0, this.centre.z), r: (CLOCK_PX - 3) / this.perMm })
    this.dirty = true
  }

  /** Seat s's place on the baize: its hand's, the player's own their minions' row's; and half its room. */
  private placeAt(s: number): { p: THREE.Vector3; half: [number, number] } {
    const { held, heldHalf, mineX, mineBoard, step } = this.plan
    const deep = (CARD_H * BACKS) / 2 + 8
    const place = this.placeOf(s)
    if (place === 'me') return { p: new THREE.Vector3(mineX, 0, mineBoard), half: [1.5 * step + 6, (CARD_H * TOKEN) / 2 + 6] }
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
        clock: (CLOCK_PX - 3) / this.perMm,
        deck: new THREE.Vector3(this.plan.deck[0], 20, this.plan.deck[1]),
        play: led && led !== 'pass' ? onBaize(this.poseOf({ at: 'played', seat: lead, i: (led.cards.length - 1) / 2, n: led.cards.length }).p) : null,
        spin: (this.snap?.dir ?? 1) === 1 ? -1 : 1,
      },
      now,
    )
  }

  /** Every card sent to its place in the snapshot shown; how long that takes (ms). */
  private arrange(now: number, instant: boolean, quick = 0, kind?: EventKind, act?: Act): number {
    const snap = this.snap!
    const want = new Map<number, { slot: Slot; card: Piece | null }>()
    snap.hands.forEach((hand, s) =>
      hand.forEach((t, i) => {
        const slot: Slot = s === this.me ? { at: 'mine', i, n: hand.length, chosen: this.chosen.has(t.card.id) } : { at: 'held', seat: s, i, n: hand.length, up: t.up }
        want.set(t.card.id, { slot, card: t.up ? t.card : null })
      }),
    )
    snap.played.forEach((p, s) => {
      if (!p || p === 'pass') return
      p.cards.forEach((card, i) => want.set(card.id, { slot: { at: 'played', seat: s, i, n: p.cards.length }, card }))
    })
    snap.boards.forEach((board, s) => board.forEach((m, i) => want.set(m.id, { slot: { at: 'board', seat: s, i }, card: { skill: m.skill, id: m.id } })))
    // The discards, and a skill card shown to all on its way there.
    const shown = snap.shown && !want.has(snap.shown.card.id) ? [snap.shown.card] : []
    ;[...snap.pile.filter((c) => c.id !== shown[0]?.id), ...shown].forEach((card, i) => want.set(card.id, { slot: { at: 'pile', i, id: card.id }, card }))
    snap.secrets.forEach((list, s) => list.forEach((t) => want.set(t.card.id, { slot: { at: 'secret', seat: s, up: s === this.me }, card: s === this.me && t.up ? t.card : null })))
    if (this.shownCard) want.set(this.shownCard.id, { slot: { at: 'shown' }, card: this.shownCard })

    let end = 0
    // Carried by the act's effect: each card that goes from one place to another by this step, one after another.
    const look = !this.isPlain && act?.look?.doing === 'carry' && (kind === 'give' || kind === 'draw' || kind === 'discard') ? act.look : null
    const isSwap = look?.verb === 'swapHands'
    let carried = 0
    const many = look ? [...want].filter(([id, { slot }]) => isElsewhere(this.byId.get(id)?.slot ?? null, slot)).length : 0
    const isSlam = kind === 'play' && act?.isBomb && !this.isPlain
    const go = (c: CardObj, slot: Slot, delay: number, dur: number, lift: number, done?: () => void) => {
      const from = c.slot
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
      if (c.pose.p.distanceTo(to.p) < 0.01 && c.pose.q.angleTo(to.q) < 0.001 && !c.move) {
        this.place(c, true)
        done?.()
        return
      }
      let flight: Flight | undefined
      let isBurning = false
      if (look && isFar && slot.at !== 'deck') {
        const spread = Math.min(0.3, many * 0.045) * look.flight
        delay = many > 1 ? (carried++ / (many - 1)) * spread : 0
        dur = look.flight - spread
        const style = styleOf(look.vfx.kind, kind as 'give' | 'draw' | 'discard', isSwap)
        isBurning = style === 'burn'
        // (The two hands that change places pass on either side.)
        const side = isSwap ? 1 : chance(c.i * 3) > 0.5 ? 1 : -1
        flight = { style, seed: chance(c.i * 7 + 1), side, axis: new THREE.Vector3(0, 0, this.centre.z), spin: this.snap!.dir === 1 ? -1 : 1 }
      } else if (isSlam && slot.at === 'played' && isFar) {
        delay = 0
        dur = BOMB_LAND_MS
        flight = { style: 'slam', seed: chance(c.i), side: c.i % 2 ? 1 : -1, axis: new THREE.Vector3(), spin: 1 }
      }
      c.move = { from: { p: c.pose.p.clone(), q: c.pose.q.clone() }, fromScale: c.scale, fromPress: c.press, t0: now + delay, dur, lift, done, flight, isBurning, isFromHand: from.at === 'mine' }
      end = Math.max(end, delay + dur)
    }

    // Cards no longer out (the discards shuffled, or all gathered up for a new deal): into the deck.
    const gone: CardObj[] = []
    const heapAt = new Map(this.objs.map((c) => [c, c.slot.at === 'pile' ? c.slot.i : -1]))
    for (const [id, c] of this.byId) {
      if (want.has(id)) continue
      this.byId.delete(id)
      c.id = null
      c.card = null
      gone.push(c)
    }
    // (The heap from its top down.)
    gone.sort((a, b) => heapAt.get(b)! - heapAt.get(a)!)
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
        go(c, slot, 40 + gone.indexOf(c) * 6, 520, 30)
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
      if (!instant && this.o.sound !== false) dealSound(delay + 30)
    })

    // The rest: wherever the snapshot has them now.
    let flips = 0
    const heaped = this.objs.filter((c) => c.id !== null && c.slot.at === 'pile').length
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
      const flipping = !isShown && upOf(c.slot) !== upOf(slot)
      const played = slot.at === 'played' && c.slot.at !== 'played'
      const down = !isShown && (slot.at === 'board' || slot.at === 'secret') && c.slot.at !== slot.at
      if (flipping && !played && !instant && this.o.sound !== false) cardSound('flip', 150 + flips * 40)
      const toHand = slot.at === 'mine' && c.slot.at !== 'mine'
      // Within the hand, straight across its face (raised or put back): no lift, which would bring it through the cards before it.
      const inHand = slot.at === 'mine' && c.slot.at === 'mine'
      const toHeap = slot.at === 'pile' ? (c.slot.at === 'pile' ? 0 : 14 + Math.max(0, slot.i - heaped) * HEAP_APART) : 0
      const delay = quick ? 0 : flipping ? flips++ * 40 : 0
      const dur = quick || (flipping || toHand || down || toHeap ? 520 : 380)
      if (played || down) landing = Math.max(landing, delay + dur * 0.8)
      go(c, slot, delay, dur, slot.at === 'pile' ? toHeap + (flipping ? (CARD_W * BACKS) / 2 : 0) : flipping ? CARD_W / 2 : played || down ? 40 : inHand ? 0 : 10, isHiding ? () => c.card || this.setFace(c, null) : undefined)
    }
    // A minion struck: knocked askew and up off the baize, and back down where it lay.
    const health = new Map(snap.boards.flatMap((b) => b.map((m) => [m.id, m.hp] as const)))
    for (const [id, hp] of health) {
      const c = this.byId.get(id)
      const was = this.health.get(id)
      if (instant || !c || was === undefined || hp >= was || c.move) continue
      const to = this.poseOf(c.slot)
      const askew = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (id % 2 ? 1 : -1) * STRUCK_RAD)
      c.move = { from: { p: to.p.clone().add(new THREE.Vector3(0, STRUCK_LIFT, 0)), q: askew.multiply(to.q) }, fromScale: c.scale, fromPress: c.press, t0: now, dur: STRUCK_MS, lift: 0 }
      end = Math.max(end, STRUCK_MS)
    }
    this.health = health
    snap.boards.forEach((b, seat) => b.forEach((m, i) => this.lain.set(m.id, this.poseOf({ at: 'board', seat, i }).p)))
    if (isSlam) {
      const p = snap.played[this.act!.steps[0].e.note!.seat]
      const n = p && p !== 'pass' ? p.cards.length : 1
      const at = this.poseOf({ at: 'played', seat: this.act!.steps[0].e.note!.seat, i: (n - 1) / 2, n }).p
      this.fx.shock(new THREE.Vector3(at.x, 0, at.z), now + BOMB_LAND_MS, 1, true)
    }
    // A play, a minion or a secret: one sound as it comes down on the baize.
    if (isSlam) landing = BOMB_LAND_MS
    if (landing && !instant && this.o.sound !== false) cardSound('play', landing)
    this.dirty = true
    const minimum: Partial<Record<EventKind, number>> = { deal: 1200, sweep: 500, settle: 900, clear: 500, shuffle: 600, reveal: act?.show ? 0 : 900, hide: 500, effect: 400, hit: 300, die: 400, skip: 400, turn: 0 }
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
      if (!this.paused && !this.disposed) this.tick(performance.now())
      // Then what the effects need, and everything else with their lamp on, in the background: none of it waited on as a card is played.
      if (!this.isPlain)
        window.setTimeout(() => {
          if (this.disposed) return
          this.burner.visible = true
          this.fx.warm(() => void compileFor(this.gl, this.scene, this.camera, this.post.target))
          this.burner.visible = false
        }, 400)
    }
    void compileFor(this.gl, this.scene, this.camera, this.post.target).then(done, done)
    // The court cards' and the jokers' pictures come a moment later (see art.ts): the table drawn again once they have.
    void courtsLoaded().then(() => {
      this.dirty = true
    })
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop)
      if (this.paused || !this.compiled || this.disposed) return
      this.tick(now)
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
    for (const c of this.objs) {
      const m = c.move
      if (m?.flight && m.flight.style !== 'slam' && now >= m.t0) carried.push({ p: c.pose.p, q: c.pose.q, t: (now - m.t0) / m.dur, burn: m.isBurning ? burntAt((now - m.t0) / m.dur) : -1 })
    }
    moving = this.fx.step(now, carried) || moving
    if (moving || this.dirty) {
      // The lens shaken by a shock wave, for this picture only.
      const shake = this.fx.shudder(now)
      if (shake) this.camera.position.add(shake)
      this.sync(now)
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
    if (!m) {
      // Put in its place at once (mid-move, say): its smear goes too.
      if (c.ghosts) this.smear(c, now)
      return false
    }
    if (now < m.t0) return true
    const a = this.at(c, m, now)
    c.pose.p.copy(a.p)
    c.pose.q.copy(a.q)
    c.scale = a.s
    c.press = THREE.MathUtils.lerp(m.fromPress, pressOf(c.slot), smooth(a.t / 0.6))
    this.place(c)
    if (a.t >= 1) {
      c.move = undefined
      this.place(c, true)
      m.done?.()
    }
    this.smear(c, now)
    return true
  }

  /** Where a card is at `time` on its move `m`: its pose and scale, and how far through the move (0 to 1). */
  private at(c: CardObj, m: Move, time: number) {
    const a = this.along(c, m, time)
    if (c.slot.at !== 'pile' || a.t >= 1) return a
    // Over the heap, its lowest corner never under the place it is to have on it.
    const to = this.poseOf(c.slot).p
    const [x, z] = this.plan.pile
    const isOver = 1 - smooth((Math.hypot(a.p.x - x, a.p.z - z) - 1.2 * CARD_H * a.s - THROWN) / 40)
    const low = (Math.abs(axis.set(1, 0, 0).applyQuaternion(a.q).y) * CARD_W * a.s) / 2 + (Math.abs(axis.set(0, 0, 1).applyQuaternion(a.q).y) * CARD_H * a.s) / 2
    a.p.y = Math.max(a.p.y, (to.y + low) * isOver)
    return a
  }

  private along(c: CardObj, m: Move, time: number) {
    const t = Math.min(1, Math.max(0, (time - m.t0) / m.dur))
    // To where its place is now (the hand moves with the camera).
    const to = this.poseOf(c.slot)
    const hand = this.handLayout.k
    if (m.flight) {
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion).multiplyScalar(CARD_H * hand * (1 + ROW_RISE + CHOSEN_RISE) + 4)
      const a = flyAt(m.flight, { ...m.from, s: m.fromScale }, { ...to, s: this.scaleOf(c.slot) }, t, m.isFromHand ? up : null, c.slot.at === 'mine' ? up : null)
      return { ...a, t }
    }
    // (The hand is held over the baize, higher than anything on it or going over it.)
    const fromHand = m.from.p.y > HAND_CLEAR
    const toHand = c.slot.at === 'mine'
    if (fromHand !== toHand) return this.through(m, to, t, hand, fromHand, this.scaleOf(c.slot))
    if (c.slot.at === 'pile') {
      // Onto the heap: up over it first, across, flat by then, and set down.
      const over = Math.max(m.from.p.y, to.p.y) + m.lift
      const p = new THREE.Vector3().lerpVectors(m.from.p, to.p, toss((t - 0.04) / 0.9))
      p.y = m.from.p.y + (over - m.from.p.y) * smooth(t / 0.4) - (over - to.p.y) * smooth((t - 0.6) / 0.4)
      const k = toss((t - 0.02) / 0.8)
      return { p, q: new THREE.Quaternion().slerpQuaternions(m.from.q, to.q, k), s: m.fromScale + (this.scaleOf(c.slot) - m.fromScale) * k, t }
    }
    const k = c.slot.at === 'played' || c.slot.at === 'board' ? toss(t) : ease(t)
    const p = new THREE.Vector3().lerpVectors(m.from.p, to.p, k)
    p.y += Math.sin(Math.PI * t) * m.lift
    const q = new THREE.Quaternion().slerpQuaternions(m.from.q, to.q, k)
    return { p, q, s: m.fromScale + (this.scaleOf(c.slot) - m.fromScale) * k, t }
  }

  /**
   * A card into the hand or out of it, never through the hand's other cards (see doudizhu/room.ts, through): out of
   * the hand it first rises straight up the picture, at its own depth, till it is clear of them all, then goes; into
   * the hand it comes to that place over its own, then straight down into it. Grown or shrunk on the way between the
   * hand's scale and its scale on the table (`table`).
   */
  private through(m: Move, to: Pose, t: number, hand: number, out: boolean, table: number) {
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion).multiplyScalar(CARD_H * hand * (1 + ROW_RISE + CHOSEN_RISE) + 4)
    // The share of the move spent clear of the hand's face, rising out of it or coming down into it.
    const near = 0.3
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion()
    let s: number
    if (out) {
      // (Off across the table as it comes clear, not stopping there: tossed, smaller and smaller.)
      const u = Math.max(0, (t - near * 0.8) / (1 - near * 0.8))
      const k = toss(u)
      p.copy(m.from.p).addScaledVector(up, smooth(t / near)).lerp(to.p, k)
      p.y += Math.sin(Math.PI * u) * m.lift
      q.slerpQuaternions(m.from.q, to.q, k)
      s = hand + (table - hand) * k
    } else {
      const way = to.p.clone().add(up)
      if (t < 1 - near) {
        // Across the picture in the lens's own terms, at its depth early on: it comes in behind the cards over it
        // and never as near as they are. Turned to the lens by then too.
        const u = t / (1 - near)
        const a = this.camera.worldToLocal(m.from.p.clone())
        const b = this.camera.worldToLocal(way)
        p.set(a.x + (b.x - a.x) * ease(u), a.y + (b.y - a.y) * ease(u) + Math.sin(Math.PI * u) * m.lift, a.z + (b.z - a.z) * ease(Math.min(1, u / 0.5)))
        this.camera.localToWorld(p)
        q.slerpQuaternions(m.from.q, to.q, ease(Math.min(1, u / 0.5)))
        s = m.fromScale + (hand - m.fromScale) * ease(Math.min(1, u / 0.5))
      } else {
        p.lerpVectors(way, to.p, ease((t - (1 - near)) / near))
        q.copy(to.q)
        s = hand
      }
    }
    return { p, q, s, t }
  }

  /**
   * A moving card's smear, as the other card rooms' (see src/shared/smear.ts): its copies along its way while the
   * shutter is open, each a little see-through, so that all of them make the average. None once it has come to rest.
   */
  private smear(c: CardObj, now: number) {
    const m = c.move
    let times = [0]
    const open = shutterMs()
    if (m && !this.o.still) {
      const a = this.at(c, m, now - open / 2)
      const b = this.at(c, m, now + open / 2)
      times = smearTimes(a.p.distanceTo(b.p) + a.q.angleTo(b.q) * (CARD_H / 2))
    }
    if (times.length === 1 && !c.ghosts) return
    c.ghosts ??= []
    const mats = this.deck.material as THREE.Material[]
    for (let i = 1; i <= GHOSTS; i++) {
      let g = c.ghosts[i - 1]
      if (i >= times.length) {
        if (g) g.visible = false
        continue
      }
      if (!g) {
        g = new THREE.InstancedMesh(this.faceGeometry(1, this.faceLayer.getX(c.i)), undefined, 1)
        g.frustumCulled = false
        g.matrixAutoUpdate = false
        g.userData.at = new THREE.Matrix4()
        // No shadow of its own; drawn after the copies before it.
        g.renderOrder = i
        this.scene.add(g)
        c.ghosts[i - 1] = g
      }
      // The card's own materials, see-through; a hair nearer the lens than the card.
      g.material = mats.map((k) => nearer(ghostMaterial(k, i)))
      const layer = g.geometry.getAttribute('faceLayer') as THREE.InstancedBufferAttribute
      const shade = g.geometry.getAttribute('faceShade') as THREE.InstancedBufferAttribute
      if (layer.getX(0) !== this.faceLayer.getX(c.i)) {
        layer.setX(0, this.faceLayer.getX(c.i))
        layer.needsUpdate = true
      }
      if (shade.getX(0) !== this.faceShade.getX(c.i)) {
        shade.setX(0, this.faceShade.getX(c.i))
        shade.needsUpdate = true
      }
      const p = this.at(c, m!, now + times[i] * open)
      // Placed about the lens as the deck's cards are (see sync).
      ;(g.userData.at as THREE.Matrix4).compose(p.p, p.q, ghostScale.set(p.s, p.s * c.press, p.s))
      g.visible = true
    }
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
    this.post.dispose()
    this.layers.dispose()
    this.gl.dispose()
    this.gl.forceContextLoss()
  }
}

/** A copy's material put a hair nearer the lens than the card (see smear). */
function nearer(m: THREE.Material) {
  m.polygonOffset = true
  m.polygonOffsetUnits = -4
  return m
}
const aboutLens = new THREE.Matrix4()
const ghostScale = new THREE.Vector3()
const joltAt = new THREE.Vector3()
const joltTurn = new THREE.Quaternion()
const joltEuler = new THREE.Euler()
const axis = new THREE.Vector3()
/** An instance not drawn. */
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0)

/** How much of its cupping a card has in a place (see PRESSED). */
const pressOf = (s: Slot) => (s.at === 'pile' ? PRESSED : 1)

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

/** How a card lies on the heap, its own way (-1 to 1 along each way, `n`); and turned. */
const thrown = (id: number, n: number) => 2 * chance(id * 3 + n) - 1
const thrownYaw = (id: number) => thrown(id, 2) * THROWN_RAD

/** Whether a place has the card face up. */
function upOf(s: Slot) {
  return s.at === 'mine' || s.at === 'played' || s.at === 'board' || s.at === 'pile' || (s.at === 'held' && s.up)
}

/** The order cards come out of the deck: round the seats a card at a time, the player's own from the top of the hand down. */
function rank(s: Slot) {
  if (s.at === 'mine') return (s.n - 1 - s.i) * 4
  if (s.at === 'held') return s.i * 4 + s.seat
  return 2000
}
