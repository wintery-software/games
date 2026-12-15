// The gan deng yan table in 3D, seen from the player's own side, a little above their hand: the square table
// (squareTable.ts) and the other players' places round it (one across, two at the sides, or all three), the
// player's own cards held up in front of the camera, as dou dizhu's are (doudizhu/room.ts).
//
// In front of each player, from the table's edge in: their hand (face down, the others'), their minions and
// their last play. The deck stands in the far right corner, the discards face down in the far left one; a
// secret is not laid on the table.
//
// It is lit as the other card rooms are, by a light box over the table and a lamp straight from it for the
// shadows; the picture is the same film. The room plays the game's log (game.ts) back step by step: each step's
// snapshot is the table as it should be, and every card moves from where it is to where the snapshot has it.

import * as THREE from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'

import { CARD_H, CARD_W, courtsLoaded } from '../art'
import { FELT, buildSquareTable } from '../squareTable'
import { gandengyanTuning } from './tuning'
import { DECK_SIZE, isSkill, type EventKind, type Piece, type Snap, type TableEvent } from './game'
import { SKILL_KEYS } from './skills'
import { BADGE_IN, SKILL_FACES } from './art'
import { CARD_T, FaceLayers, FaceLayersMaterial, backMaterial, buildFloor, cardGeometry, edgeMaterial, warmFaceLayers } from '../props'
import { cardRoomRenderer, inCasino } from '../casino'
import { cardSound, dealSound } from '../sound'
import { type RenderingKey, applyRendering, isRenderingKey, isRigKey, renderingTuning } from '@/shared/rendering'
import { extentOf, leanCamera, nearestFitting } from '@/shared/camera'
import { Pacer } from '@/shared/pace'
import { GHOSTS, ghostMaterial, shutterMs, smearTimes } from '@/shared/smear'
import { Post } from '@/shared/post'
import { sceneReady } from '@/layouts/curtain'
import { cssPx } from '@/components/layout'
import { compileFor } from '@/shared/warm'

const T = gandengyanTuning.values
/** At most this many device pixels in the picture (a 4K screen's), for the GPU. */
const MAX_PX = 8.3e6

/** A play's cards, a step apart (mm). */
const PLAY_STEP = 19
/**
 * A play's cards are shown at least this wide on the screen (CSS px), grown to it where the table is small in the
 * picture (a phone's), never more than PLAY_GROW times their size, nor past the room their rows have (see rows).
 */
const PLAY_PX = 58
const PLAY_GROW = 1.6
/** The others' hands: face down in a fan along their sides, this far apart at the most, the fan this long at the most. */
const HELD_STEP = 13
const HELD_SPAN = 260
/** A minion or a secret on the table: smaller than a card in play, and this far apart. */
const TOKEN = 0.8
const TOKEN_STEP = CARD_W * TOKEN + 6
const TOKEN_STEP_TALL = CARD_H * TOKEN + 6

/**
 * Where things lie, for the picture's shape and how many play (mm from the table's middle). At the sides: how far out
 * the others' hands and minions are, and the outer edge of their plays; how far their hands' middle is from their
 * plays' row along the side (`along`: their minions' is level with it), and how long the hands' fan is at the most.
 * Across: how far off the hand and the minions are, and how far to the player's right. `mine`: how far to the right
 * the middle of the player's own minions is. The deck and the discards, each with its z null where they lie in the
 * player's own minions' row.
 *
 * `plays`, round the turn's clock, which is in the very middle of the table's clear part: the sides' at its left and
 * right, and the player's own under it and the one's across over it (`rows`); or, with too little height, the player's
 * own beside their minions (`beside`), or, two playing, theirs at its right and the other's at its left (`flank`).
 */
type Layout = {
  side: { held: number; board: number; play: number; along: number; span: number }
  across: { held: number; board: number; heldX: number; boardX: number; span: number }
  mine: number
  deck: [x: number, z: number | null]
  pile: [x: number, z: number | null]
  plays: 'rows' | 'beside' | 'flank'
  /** What the picture must hold, its near and far ends (z) and half its width there (null: the baize, see frame). */
  box: { far: number; near: number; half: number } | null
}

const WIDE: Layout = {
  side: { held: 372, board: 268, play: 235, along: 0, span: HELD_SPAN },
  across: { held: 372, board: 264, heldX: 0, boardX: 0, span: HELD_SPAN },
  mine: 0,
  deck: [306, -318],
  pile: [-306, -318],
  plays: 'rows',
  box: null,
}
/** On a narrow picture, which has less of the table's width in it: the sides' hands over their minions, not outside them. */
const TALL: Layout = {
  side: { held: 290, board: 300, play: 260, along: -190, span: 70 },
  across: { held: 380, board: 380, heldX: -88, boardX: 88, span: 100 },
  mine: 0,
  deck: [180, null],
  pile: [-180, null],
  plays: 'rows',
  box: null,
}
/**
 * On a phone held sideways, which has little height: the middle of the table alone, as large as it can be. Whoever
 * sits across has their hand and their minions in one row; the deck lies by the player's own minions, or, three
 * playing, with nobody across, at the far side.
 */
const LOW: Record<number, Layout> = {
  2: {
    side: { held: 286, board: 204, play: 260, along: 0, span: 130 },
    across: { held: 160, board: 160, heldX: -88, boardX: 88, span: 100 },
    mine: 0,
    deck: [140, null],
    pile: [214, null],
    plays: 'flank',
    box: { far: -204, near: 204, half: 280 },
  },
  3: {
    side: { held: 300, board: 222, play: 189, along: 58, span: 130 },
    across: { held: 160, board: 160, heldX: -88, boardX: 88, span: 100 },
    mine: -90,
    deck: [92, -152],
    pile: [-92, -152],
    plays: 'beside',
    box: { far: -200, near: 200, half: 345 },
  },
  4: {
    side: { held: 356, board: 279, play: 246, along: 85, span: 130 },
    across: { held: 202, board: 202, heldX: -88, boardX: 88, span: 100 },
    mine: 0,
    deck: [125, null],
    pile: [198, null],
    plays: 'rows',
    box: { far: -246, near: 246, half: 400 },
  },
}
/** The deck in the player's own minions' row: this far in from it (mm), its near edge level with theirs. */
const DECK_IN = (CARD_H * (1 - TOKEN)) / 2
/** Upright on a narrow picture, how near (z, mm) the sides' things come; and the least of the baize that must be in the clear part, down to here. */
const TALL_SIDES = 70
const TALL_LEAST = 110
/** Upright, the baize's near edge: this far behind the hand's top (CSS px), the picture moved down at most this much for it. */
const EDGE_IN = 12
const EDGE_MOST = 48
/** The least between one row of cards on the table and the next (mm). */
const ROW_GAP = 12
/** The turn's clock with its arrow: this far from its middle to what it must keep clear of (CSS px). */
const CLOCK_PX = 38
/** How much of the light the cards' faces throw back as a mirror does (the casino's stock: 0.7). */
const FACE_SPECULAR = 0.3
/** A minion struck: how far it is knocked round (rad) and up (mm), and how long it takes to come back down (ms). */
const STRUCK_RAD = 0.32
const STRUCK_LIFT = 26
const STRUCK_MS = 420
/** Held sideways, what lies on the table keeps this far over the hand (CSS px). */
const LOW_GAP = 6
/** The player's own minions: this far (CSS px) over the hand and the controls over it, on the baize. */
const MINE_GAP = 10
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
  | { at: 'pile'; i: number }
  | { at: 'mine'; i: number; n: number; chosen: boolean }
  | { at: 'held'; seat: number; i: number; n: number; up: boolean }
  | { at: 'played'; seat: number; i: number; n: number }
  | { at: 'board'; seat: number; i: number }
  | { at: 'secret'; seat: number; i: number }

type Move = { from: Pose; fromScale: number; t0: number; dur: number; lift: number; done?: () => void }

type CardObj = {
  /** Where it is (drawn as its instance of the deck: see sync). */
  mesh: THREE.Object3D
  /** Its instance in the deck. */
  i: number
  /** The id it is known by now, once out of the deck (null: one of the deck's or the discards', face down). */
  id: number | null
  /** The card it is, if it is known. */
  card: Piece | null
  slot: Slot
  pose: Pose
  scale: number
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

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

export type GandengyanRoomOptions = {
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
}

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
  private playing: { e: TableEvent; until: number } | null = null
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
  /** Where the player's own play lies (z, mm): in front of their hand, as the picture shows it. */
  private mineZ = 200
  /** The middle of the table's clear part, between the others' tags and the player's controls: on the screen, and on the baize (z, mm). */
  private centre = { x: 0, y: 0, z: 0 }
  /** How large a mm of the table is in the picture, across its middle, and how much less it is along it (CSS px). */
  private perMm = 1
  private steep = 1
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
    lamp.position.set(40, 1300, 60)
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

    this.scene.add(buildSquareTable(), buildFloor())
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
    this.scene.add(this.deck, this.shadowDeck)
    for (let i = 0; i < DECK_SIZE; i++) {
      const slot: Slot = { at: 'deck', i }
      const c: CardObj = { mesh: new THREE.Object3D(), i, id: null, card: null, slot, pose: this.poseOf(slot), scale: 1 }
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
  private sync() {
    this.camera.updateMatrixWorld()
    const lens = this.camera.matrixWorld
    const fromLens = this.camera.matrixWorldInverse
    this.lamp.updateMatrixWorld()
    this.lamp.target.updateMatrixWorld()
    this.lamp.shadow.updateMatrices(this.lamp)
    const lamp = this.lamp.shadow.camera
    for (const c of this.objs) {
      c.mesh.updateMatrix()
      this.deck.setMatrixAt(c.i, aboutLens.multiplyMatrices(fromLens, c.mesh.matrix))
      this.shadowDeck.setMatrixAt(c.i, aboutLens.multiplyMatrices(lamp.matrixWorldInverse, c.mesh.matrix))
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

  /** Where things lie on the table, for the picture's shape (see Layout). */
  private get layout(): Layout {
    if (this.isLow) return LOW[this.seats] ?? LOW[4]
    return this.clear.w / this.size.h < 1 ? TALL : WIDE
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

  /** The middle of the table, on the screen. */
  middle(): Spot {
    return this.project(0, 0, 0)
  }

  /**
   * Where the plays lie round the turn's clock (see Layout): the middle of the player's own, of the sides' and of the
   * one's across (z, mm), how far from the middle the clock keeps them (`clear`, mm), and how large they are (see
   * PLAY_PX): as large as leaves each its own room, none over another nor under the clock.
   */
  private get rows() {
    const L = this.layout
    const n = this.seats
    const token = (CARD_H * TOKEN) / 2
    const zc = this.centre.z
    const clear = CLOCK_PX / this.perMm
    const deepClear = clear / this.steep
    // The room under the clock's middle, down to the player's own minions, and over it, to whoever is across or the deck.
    const below = (L.plays === 'beside' ? this.mineZ + token : this.mineZ - token - ROW_GAP) - zc
    const above = zc + (n === 3 ? -(L.deck[1] ?? -FELT) - CARD_H / 2 - ROW_GAP : L.across.board - (L.across.held === L.across.board ? CARD_H / 2 : token) - ROW_GAP)
    // How deep a play may be, at its largest, for each of these rooms.
    const most: number[] = []
    if (L.plays === 'flank') most.push((below + above) / 1.3)
    else {
      if (n > 2) most.push((below - ROW_GAP) / 1.5, n === 3 ? 2 * above : (above - ROW_GAP) / 1.5, ((L.side.play - clear) / (CARD_W + 2 * PLAY_STEP)) * CARD_H)
      if (L.plays === 'rows') most.push(below - deepClear)
      if (n !== 3) most.push(above - deepClear)
    }
    const wanted = Math.min(PLAY_GROW, Math.max(1, PLAY_PX / Math.max(1, CARD_W * this.perMm)))
    const k = Math.min(wanted, Math.max(0.8, Math.min(...most) / CARD_H))
    const deep = CARD_H * k
    const at = { k, clear, side: zc }
    if (L.plays === 'flank') return { ...at, me: zc + Math.min(deep * 0.15, below - deep / 2), across: zc - Math.min(deep * 0.15, above - deep / 2) }
    // Each near the clock, a third of its free room between them.
    const from = Math.max(n > 2 ? deep / 2 + ROW_GAP : 0, deepClear)
    return { ...at, me: zc + (L.plays === 'beside' ? below - deep / 2 : from + deep / 2 + (below - from - deep) / 3), across: zc - from - deep / 2 - (above - from - deep) / 3 }
  }

  /** Where the page shows the turn's clock, on the screen: the very middle of the table's clear part, the plays round it (see rows). */
  clock(): Spot {
    return { x: this.centre.x, y: this.centre.y }
  }

  /** Where the player's own play lies, on the screen: what they did instead is told there. */
  playSpot(): Spot {
    return this.project(0, 0, this.rows.me)
  }

  /**
   * Where what happens to a seat is told, on the screen: over the middle of the others' hands, and over the player's
   * own minions' row, just over their hand.
   */
  seatSpot(s: number): Spot {
    const place = this.placeOf(s)
    const L = this.layout
    if (place === 'me') return this.project(L.mine, 0, this.mineZ - (CARD_H * TOKEN) / 2)
    if (place === 'across') return this.project(L.across.heldX, 0, -L.across.held)
    return this.project((place === 'right' ? 1 : -1) * L.side.held, 0, this.rows.side + L.side.along)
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
        const p = this.poseOf({ at: 'board', seat, i }).p
        out.push({ seat, id: m.id, at: this.project(p.x + (CARD_W / 2 - BADGE_IN) * TOKEN, p.y, p.z - (CARD_H / 2 - BADGE_IN) * TOKEN) })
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
   * Points the camera: from over the player's side, down at T.elevation, as near as it can be with the
   * baize in the clear part of the picture, between the page's row at the top and the hand at the bottom.
   */
  private frame() {
    const { w, h } = this.size
    const cam = this.camera
    cam.fov = T.fov
    cam.aspect = w / h
    cam.clearViewOffset()
    const top = Math.min(this.inset(this.o.top), h * 0.3)
    const { box } = this.layout
    // (Held sideways, right down to the hand, its chosen cards let rise over what lies nearest.)
    const hand = box ? this.handTop + LOW_GAP : this.handHeight * 0.8
    const bottom = Math.min(this.inset(this.o.bottom) + hand, h * 0.6)
    const { l, w: cw0 } = this.clear
    const across = (cw0 / w) * (box ? 2 : 1.92)
    const yt = 1 - (2 * top) / h
    const yb = -1 + (2 * bottom) / h
    const tall = Math.min(1, Math.max(0, (1.2 - cw0 / h) / 0.6))
    const up = box ? T.elevationLow : T.elevation + (T.elevationTall - T.elevation) * tall
    // On a narrow screen, the middle of the table and the edges of the others' hands; on a wide one, the whole of it.
    // Held sideways, what lies on it alone, the table going on past the picture's clear part.
    const half = box?.half ?? (tall > 0.5 ? 326 : FELT + 40)
    const z0 = box?.far ?? -FELT - 20
    const z1 = box?.near ?? FELT * 0.55
    const target = new THREE.Vector3(0, 0, (z0 + z1) / 2)
    const dir = new THREE.Vector3(0, Math.sin(up), Math.cos(up))
    // (Upright, the others' things end at the sides' minions: nearer, only the player's own, which are in the middle.)
    const zs = box || tall <= 0.5 ? z1 : TALL_SIDES
    const pts = [
      [-half, 0, z0], [half, 0, z0], [-half, 0, zs], [half, 0, zs], [0, 0, z1],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z))
    // (On a short one, as much of the baize as the rows need, the rest of it behind the controls and the hand.)
    const needed = box || tall <= 0.5 ? pts : [...pts.slice(0, 4), new THREE.Vector3(0, 0, TALL_LEAST)]
    const fits = (dist: number) => {
      cam.position.copy(target).addScaledVector(dir, dist)
      cam.lookAt(target)
      const seen = extentOf(cam, needed)
      return seen.x2 - seen.x1 < across && seen.y2 - seen.y1 < (yt - yb) * (box ? 1 : 0.96)
    }
    fits(nearestFitting(fits))
    // The lens shifted (as a tilt-shift does) to put the baize in the middle of the clear part.
    // (Where it is longer than that, its far edge at the top.)
    const seen = extentOf(cam, pts)
    let shift = Math.min((yt + yb) / 2 - (seen.y2 + seen.y1) / 2, yt - seen.y2)
    // Upright, the baize goes on down behind the hand: held clearly over the table, its edge not just above the cards.
    if (tall > 0.5 && !box) {
      const edge = new THREE.Vector3(0, 0, FELT).project(cam).y + shift
      const hand = -1 + (2 * (this.handTop - EDGE_IN)) / h
      shift -= Math.min((2 * EDGE_MOST) / h, Math.max(0, edge - hand))
    }
    // And across, to the middle of the part between the page's columns.
    const across0 = ((l + cw0 / 2) / w) * 2 - 1
    leanCamera(cam, target, this.leaning, T.lean)
    cam.setViewOffset(w, h, (-across0 * w) / 2, (shift * h) / 2, w, h)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const a = this.project(-CARD_W / 2, 0, 0)
    const b = this.project(CARD_W / 2, 0, 0)
    this.perMm = Math.hypot(b.x - a.x, b.y - a.y) / CARD_W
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
    // The player's own minions: on the baize just over the hand and the controls the page puts over it, their near
    // edge there, and kept on the baize; their play beyond them (see rows).
    const over = this.screenRay(this.clear.l + this.clear.w / 2, h - (box ? this.handTop + LOW_GAP : 6 + this.handHeight + MINE_GAP) - this.inset(this.o.bottom))
    const onBaize = over.y < 0 ? cam.position.z + over.z * (-cam.position.y / over.y) : FELT
    this.mineZ = Math.max(60, Math.min(onBaize, FELT - 20) - (CARD_H * TOKEN) / 2)
    // The middle of the part between the others' tags (or the top) and the player's controls (or their hand).
    const foot = h - (box ? this.handTop + LOW_GAP : this.handHeight) - this.inset(this.o.bottom)
    const x = l + cw0 / 2
    const y = (top + foot) / 2
    const mid = this.screenRay(x, y)
    this.centre = { x, y, z: mid.y < 0 ? cam.position.z + mid.z * (-cam.position.y / mid.y) : 0 }
    this.steep = Math.sin(up)
    for (const c of this.objs) if (c.slot.at !== 'mine' && !c.move) this.place(c, true)
    for (const c of this.objs) if (c.slot.at === 'mine' && !c.move) this.place(c, true)
    this.dirty = true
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
    const L = this.layout
    switch (slot.at) {
      case 'deck':
        return this.flat(L.deck[0], L.deck[1] ?? this.mineZ - DECK_IN, 0.08, false, slot.i * CARD_T * 1.05)
      case 'pile':
        return this.flat(L.pile[0], L.pile[1] ?? this.mineZ - DECK_IN, -0.12, false, slot.i * CARD_T * 1.05)
      case 'played': {
        // Face up, upright as the player sees them, each seat's in front of it, round the turn's clock (see rows): the
        // right's growing left from their side, the left's growing right, each closer together rather than under the clock.
        const place = this.placeOf(slot.seat)
        const R = this.rows
        const isSide = place === 'left' || place === 'right'
        const card = CARD_W * R.k
        const own = L.mine + 1.5 * TOKEN_STEP + ROW_GAP
        const room = isSide || L.plays === 'flank' ? L.side.play - R.clear : place === 'me' && L.plays === 'beside' ? L.side.play - own : 2 * L.side.play
        const step = slot.n > 1 ? Math.min(PLAY_STEP * R.k, (room - card) / (slot.n - 1)) : 0
        const width = (slot.n - 1) * step
        const edge = L.side.play - card / 2
        const start = { right: edge - width, left: -edge, me: -width / 2, across: -width / 2 }
        if (L.plays === 'beside') start.me = own + card / 2
        if (L.plays === 'flank') {
          start.me = R.clear + card / 2
          start.across = -R.clear - card / 2 - width
        }
        const x0 = start[place]
        const z = isSide ? R.side : R[place]
        return this.flat(x0 + slot.i * step, z, 0, true, slot.i * 0.4 * R.k)
      }
      case 'held': {
        // Face down in a fan along their side of the table, each a little over the one before.
        const place = this.placeOf(slot.seat)
        const step = slot.n > 1 ? Math.min(HELD_STEP, (place === 'across' ? L.across : L.side).span / (slot.n - 1)) : 0
        const along = (slot.i - (slot.n - 1) / 2) * step
        if (place === 'across') return this.flat(L.across.heldX - along, -L.across.held, Math.PI, slot.up, slot.i * 0.45)
        const side = place === 'right' ? 1 : -1
        return this.flat(side * L.side.held, this.rows.side + L.side.along + along, side * (Math.PI / 2), slot.up, slot.i * 0.45)
      }
      case 'board':
      case 'secret': {
        // A player's minions in a row before them (a column, at the sides); a secret in the middle of it, shrunk to nothing.
        const place = this.placeOf(slot.seat)
        const i = slot.at === 'secret' ? 0 : slot.i - 1
        if (place === 'me') return this.flat(L.mine + i * TOKEN_STEP, this.mineZ, 0, slot.at === 'board')
        if (place === 'across') return this.flat(L.across.boardX - i * TOKEN_STEP, -L.across.board, 0, slot.at === 'board')
        const side = place === 'right' ? 1 : -1
        return this.flat(side * L.side.board, this.rows.side - side * i * TOKEN_STEP_TALL, 0, slot.at === 'board')
      }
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
    // Face to the lens: the card's face (+y) along the camera's back (+z), its top (-z) up.
    const q = this.camera.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2))
    return { p, q }
  }

  /** The size a card is drawn at in a place: held smaller in the hand on a small screen, and smaller as a minion or a secret. */
  private scaleOf(slot: Slot) {
    // (A secret is not laid on the table: it shrinks away to nothing at its player's place, the page telling how many.)
    return slot.at === 'mine' ? this.handLayout.k : slot.at === 'secret' ? 0 : slot.at === 'board' ? TOKEN : slot.at === 'played' ? this.rows.k : 1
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

  /** The card on the table under a point of the page (CSS px), if any: a minion or a card played; its id. */
  pickOnTable(px: number, py: number): number | null {
    return this.under(px, py, (c) => c.slot.at === 'board' || c.slot.at === 'played')?.id ?? null
  }

  // Playing the log.

  play(events: TableEvent[]) {
    this.queue.push(...events)
    if (!this.playing) this.advance(performance.now())
  }

  /** Shows a table at once, nothing moving (a page coming back to a game). */
  show(snap: Snap) {
    this.queue = []
    this.playing = null
    this.snap = snap
    this.layoutHand()
    this.frame()
    this.arrange(performance.now(), true)
  }

  get busy() {
    return !!this.playing || this.queue.length > 0
  }

  private advance(now: number) {
    const e = this.queue.shift()
    if (!e) {
      this.playing = null
      this.o.onIdle?.()
      return
    }
    this.o.onStep?.(e)
    const sizeWas = this.snap?.size
    this.snap = e.snap
    const handWas = this.handLayout.cw
    this.layoutHand()
    // (A seat more or fewer: the places are others, and the picture may be.)
    if (this.handLayout.cw !== handWas || sizeWas !== e.snap.size) this.frame()
    const dur = this.arrange(now, sizeWas !== undefined && sizeWas !== e.snap.size, 0, e.kind)
    this.playing = { e, until: now + dur }
  }

  /** Every card sent to its place in the snapshot shown; how long that takes (ms). */
  private arrange(now: number, instant: boolean, quick = 0, kind?: EventKind): number {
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
    snap.secrets.forEach((list, s) => list.forEach((t, i) => want.set(t.card.id, { slot: { at: 'secret', seat: s, i }, card: null })))

    let end = 0
    const go = (c: CardObj, slot: Slot, delay: number, dur: number, lift: number, done?: () => void) => {
      c.slot = slot
      if (instant) {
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
      c.move = { from: { p: c.pose.p.clone(), q: c.pose.q.clone() }, fromScale: c.scale, t0: now + delay, dur, lift, done }
      end = Math.max(end, delay + dur)
    }

    // Cards no longer out are discarded, face down, the last of them on top.
    const gone: CardObj[] = []
    for (const [id, c] of this.byId) {
      if (want.has(id)) continue
      this.byId.delete(id)
      c.id = null
      c.card = null
      gone.push(c)
    }
    const inPlace = (at: 'deck' | 'pile') =>
      this.objs.filter((c) => c.id === null && c.slot.at === at && !gone.includes(c)).sort((a, b) => (a.slot as { i: number }).i - (b.slot as { i: number }).i)
    const deck = inPlace('deck')
    const pile = [...inPlace('pile'), ...gone]
    // The discards shuffled to draw from again (or gathered up for a new deal): out of their corner, into the deck's.
    const shuffled = pile.splice(Math.min(pile.length, snap.pile))
    deck.push(...shuffled)
    // (And any the deck has too many of, the other way: never in play, but the counts are the table's.)
    const fresh = [...want.keys()].filter((id) => !this.byId.has(id)).length
    while (deck.length - fresh > snap.deck && deck.length) pile.push(deck.pop()!)

    pile.forEach((c, i) => {
      const was = c.slot
      const slot: Slot = { at: 'pile', i }
      if (gone.includes(c)) {
        // Its face kept till it lies there, turned down (unless it is out again by then).
        go(c, slot, quick ? 0 : 60 + gone.indexOf(c) * 30, 460, 24, () => c.id === null && this.setFace(c, null))
      } else if (was.at !== 'pile' || was.i !== i) go(c, slot, 0, 300, 4)
    })
    // Out of the deck now: off its top, one to each place in turn.
    const order = [...want.entries()].filter(([id]) => !this.byId.has(id))
    order.sort(([, a], [, b]) => rank(a.slot) - rank(b.slot))
    const taken: CardObj[] = []
    for (let n = 0; n < order.length; n++) {
      const c = deck.pop() ?? pile.pop()
      if (!c) break
      taken.push(c)
    }
    deck.forEach((c, i) => {
      const was = c.slot
      const slot: Slot = { at: 'deck', i }
      if (shuffled.includes(c)) {
        this.setFace(c, null)
        go(c, slot, 40 + shuffled.indexOf(c) * 6, 520, 30)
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
    let landing = 0
    for (const [id, { slot, card }] of want) {
      const c = this.byId.get(id)!
      if (order.some(([o]) => o === id)) continue
      // A card face down is known only once it is turned (see game.ts, hidden); one turned down again is forgotten.
      if (JSON.stringify(c.card) !== JSON.stringify(card)) this.setFace(c, card)
      c.card = card
      const same = JSON.stringify(c.slot) === JSON.stringify(slot)
      if (same && !instant) continue
      const flipping = upOf(c.slot) !== upOf(slot)
      const played = slot.at === 'played' && c.slot.at !== 'played'
      const down = (slot.at === 'board' || slot.at === 'secret') && c.slot.at !== slot.at
      if (flipping && !played && !instant && this.o.sound !== false) cardSound('flip', 150 + flips * 40)
      const toHand = slot.at === 'mine' && c.slot.at !== 'mine'
      // Within the hand, straight across its face (raised or put back): no lift, which would bring it through the cards before it.
      const inHand = slot.at === 'mine' && c.slot.at === 'mine'
      const delay = quick ? 0 : flipping ? flips++ * 40 : 0
      const dur = quick || (flipping || toHand || down ? 520 : 380)
      if (played || down) landing = Math.max(landing, delay + dur * 0.8)
      go(c, slot, delay, dur, flipping ? CARD_W / 2 : played || down ? 40 : inHand ? 0 : 10)
    }
    // A minion struck: knocked askew and up off the baize, and back down where it lay.
    const health = new Map(snap.boards.flatMap((b) => b.map((m) => [m.id, m.hp] as const)))
    for (const [id, hp] of health) {
      const c = this.byId.get(id)
      const was = this.health.get(id)
      if (instant || !c || was === undefined || hp >= was || c.move) continue
      const to = this.poseOf(c.slot)
      const askew = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (id % 2 ? 1 : -1) * STRUCK_RAD)
      c.move = { from: { p: to.p.clone().add(new THREE.Vector3(0, STRUCK_LIFT, 0)), q: askew.multiply(to.q) }, fromScale: c.scale, t0: now, dur: STRUCK_MS, lift: 0 }
      end = Math.max(end, STRUCK_MS)
    }
    this.health = health
    // A play, a minion or a secret: one sound as it comes down on the baize.
    if (landing && !instant && this.o.sound !== false) cardSound('play', landing)
    this.dirty = true
    const minimum: Partial<Record<EventKind, number>> = { deal: 1200, sweep: 500, settle: 900, clear: 500, shuffle: 600, cast: 900, reveal: 900, hide: 500, effect: 400, hit: 300, die: 400, skip: 400, turn: 0 }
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
    if (this.playing && now >= this.playing.until) this.advance(now)
    let moving = false
    for (const c of this.objs) moving = this.step(c, now) || moving
    for (const c of this.objs) moving = this.stepPassed(c, now) || moving
    if (moving || this.dirty) {
      this.sync()
      this.post.render()
      this.dirty = false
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
    const t = Math.min(1, Math.max(0, (time - m.t0) / m.dur))
    // To where its place is now (the hand moves with the camera).
    const to = this.poseOf(c.slot)
    const hand = this.handLayout.k
    // (The hand is held over the baize, higher than anything on it or going over it.)
    const fromHand = m.from.p.y > HAND_CLEAR
    const toHand = c.slot.at === 'mine'
    if (fromHand !== toHand) return this.through(m, to, t, hand, fromHand, this.scaleOf(c.slot))
    const k = ease(t)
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
      const way = m.from.p.clone().add(up)
      if (t < near) {
        p.lerpVectors(m.from.p, way, ease(t / near))
        q.copy(m.from.q)
        s = hand
      } else {
        const u = (t - near) / (1 - near)
        p.lerpVectors(way, to.p, ease(u))
        p.y += Math.sin(Math.PI * u) * m.lift
        q.slerpQuaternions(m.from.q, to.q, ease(u))
        s = hand + (table - hand) * ease(u)
      }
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
      ;(g.userData.at as THREE.Matrix4).compose(p.p, p.q, ghostScale.setScalar(p.s))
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

/** Whether a place has the card face up. */
function upOf(s: Slot) {
  return s.at === 'mine' || s.at === 'played' || s.at === 'board' || (s.at === 'held' && s.up)
}

/** The order cards come out of the deck: round the seats a card at a time, the player's own from the top of the hand down. */
function rank(s: Slot) {
  if (s.at === 'mine') return (s.n - 1 - s.i) * 4
  if (s.at === 'held') return s.i * 4 + s.seat
  return 2000
}
