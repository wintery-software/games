// The dou dizhu table in 3D, seen from the player's own side, a little above their hand: the table
// and the other two players' places beyond it, the player's own cards held up in front of the camera
// (their faces to it, fanned across the bottom of the picture, in two rows on a narrow screen).
//
// It is lit as the blackjack room is (room.ts), by a light box over the table and a lamp straight
// from it for the shadows, wide enough to take in the player's hand; the picture is the same film.
//
// The room plays the game's log (doudizhu.ts) back step by step: each step's snapshot is the table
// as it should be, and every card moves from where it is to where the snapshot has it — out of the
// deck to the hands, into the middle as it is played, onto the pile, and back into the deck.

import * as THREE from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'

import { CARD_H, CARD_W, CHIP_D, courtsLoaded } from './art'
import { DdzChips, type Side } from './ddzChips'
import { FELT, buildDdzTable } from './ddzProps'
import { ddzTuning } from './ddzTuning'
import { seeded, type Card } from './deck'
import { HAND, SEATS, type EventKind, type Snap, type TableCard, type TableEvent } from './doudizhu'
import { CARD_T, FaceLayers, FaceLayersMaterial, backMaterial, buildFloor, cardGeometry, edgeMaterial, setAnisotropy, warmFaceLayers } from './props'
import { casino } from './room'
import { cardSound, dealSound } from './sound'
import { type RenderingKey, applyRendering, isRenderingKey, isRigKey, renderingTuning } from '@/game/rendering'
import { Pacer } from '@/game/pace'
import { GHOSTS, ghostMaterial, shutterMs, smearTimes } from '@/game/smear'
import { Post } from '@/game/post'
import { sceneReady } from '@/layouts/curtain'
import { cssPx } from '@/components/layout'
import { compileFor, quiet } from '@/game/warm'

const T = ddzTuning.values
/** At most this many device pixels in the picture (a 4K screen's), for the GPU. */
const MAX_PX = 8.3e6

/** Where the deck stands between deals, and the three cards lie during the bidding (mm). */
const DECK: [number, number] = [0, -40]
const BOTTOM: [number, number] = [0, -250]
const BOTTOM_STEP = 76
/** Played cards cleared away: a loose heap, face up, in the middle of the table, beyond the plays. */
const PILE: [number, number] = [0, -170]
/** A play's cards, a step apart (mm). */
const PLAY_STEP = 19
/** The others' hands: face down in a fan along their sides. */
const HELD_STEP = 13

/**
 * Where things lie on a wide picture and on a narrow one (which has less of the table's width in it):
 * the others' plays (right, left), each in front of its hand, towards the middle; and their hands, along
 * the sides (x, and the middle of their fan, z). The player's own play is in front of their hand (see mineZ).
 */
const LAYOUTS = {
  wide: { play: [[285, 0], [-285, 0]] as [number, number][], held: [372, 0] as [number, number] },
  tall: { play: [[195, 20], [-195, 20]] as [number, number][], held: [282, 55] as [number, number] },
}
/** The player's own play: this far (CSS px) over the hand and the controls over it, on the baize. */
const MINE_GAP = 10
/** The player's own cards, as a fraction of a card's height: their rows' overlap, and how far a chosen card rises. */
const ROW_RISE = 0.42
const CHOSEN_RISE = 0.2
/** Each card's step across its row, as a fraction of its width: the least it may be, and the most. */
const STEP_MIN = 0.3
const STEP_MAX = 0.5
/** The hand's lowest point is kept this high over the baize (mm): it is held over the table, never through it. */
const HAND_CLEAR = 140
/** Each of the player's cards this much (mm) nearer the lens than the one under it. */
const HAND_STEP = 1.4

type Pose = { p: THREE.Vector3; q: THREE.Quaternion }

/** Where a card belongs: each place's pose is worked out when it is needed (the player's hand moves with the camera). */
type Slot =
  | { at: 'deck'; i: number }
  | { at: 'mine'; i: number; n: number; chosen: boolean }
  | { at: 'held'; seat: number; i: number; n: number; up: boolean }
  | { at: 'played'; seat: number; i: number; n: number; back?: number }
  | { at: 'bottom'; i: number; up: boolean }
  | { at: 'pile'; i: number }

type Move = { from: Pose; t0: number; dur: number; lift: number; done?: () => void }

type CardObj = {
  /** Where it is (drawn as its instance of the deck: see sync). */
  mesh: THREE.Object3D
  /** Its instance in the deck. */
  i: number
  /** The card it is now, once dealt (null: one of the deck's, face down). */
  card: Card | null
  slot: Slot
  pose: Pose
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

export type DdzRoomOptions = {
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
  /** CSS px below the hand kept clear of the host's chips: the tallest the controls get in a deal (by default, `bottom`). */
  chipsBottom?: number | (() => number)
  /** CSS px of the picture kept clear of the table and the hand at the left and the right (the page's columns on a phone held sideways). */
  left?: number | (() => number)
  right?: number | (() => number)
  /** CSS px of the picture kept clear of the hand at the left and the right (by default, none: the whole width). */
  handLeft?: number | (() => number)
  handRight?: number | (() => number)
  /** The device's lean, read each frame (see src/game/tilt.ts). */
  tilt?: { x: number; y: number }
  /** The hand's height on the screen changed (CSS px: see handHeight). */
  onLayout?: (handHeight: number) => void
}

/** The layer of what only the lamp sees, for its shadow (see sync). */
const SHADOW_LAYER = 1

/** A deck's 54 cards: the table has the same cards all the time, in the deck or dealt. */
const DECK_SIZE = 54

export class DdzRoom {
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
  /**
   * The deck, all its cards in one instanced mesh: three draws for all of them (faces, backs, edges), where a
   * mesh a card was three each. Each card's face is a layer of one texture (see FaceLayersMaterial).
   */
  private deck: THREE.InstancedMesh
  /** The deck again, for the lamp's shadow only (see sync). */
  private shadowDeck: THREE.InstancedMesh
  private lamp: THREE.SpotLight
  /** The faces, each a layer of one texture. */
  private layers: FaceLayers
  /** Each card's face (its layer) and its darkening (see setPassed), per instance. */
  private faceLayer: THREE.InstancedBufferAttribute
  private faceShade: THREE.InstancedBufferAttribute
  private objs: CardObj[] = []
  /** The dealt cards, by id. */
  private byId = new Map<number, CardObj>()
  private queue: TableEvent[] = []
  private playing: { e: TableEvent; until: number } | null = null
  private snap: Snap | null = null
  private chosen = new Set<number>()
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
  /** The player's hand, as laid out for this picture: each card's middle on the screen (CSS px), its width, and the scale it is held at. */
  private handLayout = { cw: 80, rows: 1, k: 1, depth: 600 }
  /** The space kept under the hand (CSS px): the home indicator's, on a phone. */
  private foot = 6
  /** Where the player's own play lies (z, mm): in front of their hand, as the picture shows it. */
  private mineZ = 200
  /** How far the host's chips' front row stands back from the near edge of the player's own play (mm). */
  private chipsBack = 0
  private canvas: HTMLCanvasElement
  /** 底分's chips, and the player's own to throw it from (see ddzChips.ts). */
  private chips: DdzChips
  /** The table's host's seat (-1: none), and whether the player sits at the table (not watching). */
  private host = -1
  private seated: boolean
  /** Nothing drawn and nothing played while set (a scene kept for later, out of sight). */
  paused = false

  constructor(
    canvas: HTMLCanvasElement,
    private o: DdzRoomOptions = {},
  ) {
    this.canvas = canvas
    this.me = Math.max(0, o.seat ?? 0)
    this.seated = (o.seat ?? 0) >= 0
    // The picture is kept once shown, as the pool table's is (game/stage.ts): the glass over the room
    // reads it whenever it likes, and WebKit clears a picture not kept, so the glass would show black.
    this.gl = quiet(new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }))
    this.gl.toneMapping = THREE.CustomToneMapping
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = THREE.PCFShadowMap
    setAnisotropy(Math.min(8, this.gl.capabilities.getMaxAnisotropy()))

    const pmrem = new THREE.PMREMGenerator(this.gl)
    this.scene.environment = pmrem.fromScene(casino(), 0.02).texture
    pmrem.dispose()
    this.scene.background = new THREE.Color('#050404')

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
    // (Before the picture is first taken, which lays out the player's chips: see frame.)
    this.chips = new DdzChips(this.scene)
    this.chips.sound = o.sound !== false
    const parts = { gl: this.gl, scene: this.scene, post: this.post, fill: box, key: lamp, bounce: hemi, shadowSpan: () => 2 * lamp.position.y * Math.tan(lamp.angle) }
    const tune = (k: RenderingKey | keyof typeof T) => {
      if (isRenderingKey(k) || isRigKey(k)) applyRendering(k, renderingTuning.values, T, parts)
      else this.refit()
      this.dirty = true
    }
    for (const k of [...Object.keys(renderingTuning.values), ...Object.keys(T)] as (RenderingKey | keyof typeof T)[]) tune(k)
    const unlook = renderingTuning.on(tune)
    const untune = ddzTuning.on(tune)
    this.untune = () => {
      unlook()
      untune()
    }

    this.scene.add(buildDdzTable(), buildFloor())
    this.cardGeo = cardGeometry()
    // Turned about the card's middle (its thickness), so a flip keeps it in place.
    this.cardGeo.translate(0, -CARD_T / 2, 0)
    this.layers = new FaceLayers(this.gl)
    const back = this.layers.layerOf(null)
    const geo = this.faceGeometry(DECK_SIZE, back)
    this.faceLayer = geo.getAttribute('faceLayer') as THREE.InstancedBufferAttribute
    this.faceShade = geo.getAttribute('faceShade') as THREE.InstancedBufferAttribute
    this.deck = new THREE.InstancedMesh(geo, [new FaceLayersMaterial(this.layers.texture), backMaterial(), edgeMaterial()], DECK_SIZE)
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
      const c: CardObj = { mesh: new THREE.Object3D(), i, card: null, slot, pose: this.poseOf(slot) }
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
   * The deck's instances where its cards are now. The deck is put where the camera is, and each card about
   * it: the matrix a card is drawn with is then the one a mesh of its own would have (the camera's and its
   * own, multiplied out before they go to the GPU), and so is every pixel of it. Its shadow likewise: cast
   * by a deck seen only by the lamp, put where the lamp's shadow camera is, each card about that.
   */
  private sync() {
    this.camera.updateMatrixWorld()
    const lens = this.camera.matrixWorld
    const fromLens = this.camera.matrixWorldInverse
    // The lamp's shadow camera, as the shadow map will work it out.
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
    // A canvas sized again is cleared, and the page shows it as it is at the end of the frame: drawn
    // again now, not at the next frame (a ResizeObserver's call comes after this frame's drawing), or
    // the table goes black for a frame.
    if (this.compiled && !this.paused && !this.disposed) this.tick(performance.now())
  }

  /** Where things lie on the table, for the picture's shape (see LAYOUTS). */
  private get layout() {
    return this.clear.w / this.size.h < 1 ? LAYOUTS.tall : LAYOUTS.wide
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

  /** The picture taken again (its size, the settings, or the hand changed); every card still in its place put there again (the places move with its shape). */
  refit() {
    this.layoutHand()
    this.frame()
    for (const c of this.objs) if (!c.move) this.place(c, true)
    this.dirty = true
  }

  /** The seat the picture is taken from. */
  setSeat(s: number) {
    const me = Math.max(0, s)
    const seated = s >= 0
    if (seated === this.seated && me === this.me) return
    this.seated = seated
    if (me !== this.me) {
      this.me = me
      this.refit()
    }
    if (this.snap) this.arrange(performance.now(), true)
  }

  /**
   * Just past the near end of one of the others' hands as long as a hand gets (the landlord's twenty), on
   * the screen (CSS px from the picture's top left): where the page shows how many cards it holds, the
   * same place however many. Null for the player's own seat, or no cards.
   */
  heldEnd(s: number): { x: number; y: number } | null {
    const v = this.seen(s)
    const n = this.snap?.hands[s]?.length ?? 0
    if (v === 0 || !n) return null
    const [hx, hz] = this.layout.held
    // (Each card lies across the table there: its width along z.)
    const p = new THREE.Vector3((v === 1 ? 1 : -1) * hx, 0, hz + ((HAND + 3 - 1) / 2) * HELD_STEP + CARD_W / 2 + 10).project(this.camera)
    return { x: ((p.x + 1) / 2) * this.size.w, y: ((1 - p.y) / 2) * this.size.h }
  }

  /**
   * One of the others' hands as long as a hand gets (the landlord's twenty) on the screen (CSS px): the box round it,
   * its near end's middle (`near`) and its far end's (`far`), so the page puts the count of its cards clear of it
   * however many it holds. Null for the player's own seat, or no cards.
   */
  heldBox(s: number): { l: number; t: number; r: number; b: number; near: { x: number; y: number }; far: { x: number; y: number } } | null {
    const v = this.seen(s)
    if (v === 0 || !this.snap?.hands[s]?.length) return null
    const [hx, hz] = this.layout.held
    const x = (v === 1 ? 1 : -1) * hx
    // (Each card lies across the table there: its length along x, its width along z; each a little over the one before.)
    const half = ((HAND + 3 - 1) / 2) * HELD_STEP + CARD_W / 2
    const top = (HAND + 3) * 0.45 + CARD_T
    const out = (px: number, py: number, pz: number) => {
      const p = new THREE.Vector3(px, py, pz).project(this.camera)
      return { x: ((p.x + 1) / 2) * this.size.w, y: ((1 - p.y) / 2) * this.size.h }
    }
    const corners = [-1, 1].flatMap((i) => [-1, 1].flatMap((k) => [0, top].map((y) => out(x + (i * CARD_H) / 2, y, hz + k * half))))
    return {
      l: Math.min(...corners.map((p) => p.x)),
      t: Math.min(...corners.map((p) => p.y)),
      r: Math.max(...corners.map((p) => p.x)),
      b: Math.max(...corners.map((p) => p.y)),
      near: out(x, 0, hz + half),
      far: out(x, top, hz - half),
    }
  }

  /**
   * The outer side of one of the others' hands, half way along it, on the screen (CSS px): where the page puts their
   * tag held sideways, beside their hand. Null for the player's own seat.
   */
  heldSide(s: number): { x: number; y: number } | null {
    const v = this.seen(s)
    if (v === 0) return null
    const [hx, hz] = this.layout.held
    // (Each card lies across the table there: its length along x.)
    const p = new THREE.Vector3((v === 1 ? 1 : -1) * (hx + CARD_H / 2), 0, hz).project(this.camera)
    return { x: ((p.x + 1) / 2) * this.size.w, y: ((1 - p.y) / 2) * this.size.h }
  }

  /** The middle of the table, between the others' plays, on the screen (CSS px): where the page shows the turn's clock. */
  middle(): { x: number; y: number } {
    const p = new THREE.Vector3(0, 0, this.layout.play[0][1]).project(this.camera)
    return { x: ((p.x + 1) / 2) * this.size.w, y: ((1 - p.y) / 2) * this.size.h }
  }

  /** The picture's size on the screen (CSS px). */
  get view(): { w: number; h: number } {
    return this.size
  }

  /** Seat s as seen from here: 0 the player, 1 on their right (next to play), 2 on their left. */
  private seen(s: number) {
    return (s - this.me + SEATS) % SEATS
  }

  private inset(v: number | (() => number) | undefined) {
    return typeof v === 'function' ? v() : (v ?? 0)
  }

  /** The player's cards across the bottom of the picture: how wide each is, and in how many rows (see poseOf). */
  private layoutHand() {
    const { w, h } = this.size
    const n = Math.max(1, this.snap?.hands[this.me]?.length ?? 17)
    const tall = w / h < 1
    const room = this.band.w - 24
    let cw = Math.min(tall ? T.handTall : T.hand, h * (w > h && h <= 540 ? 0.19 : 0.17))
    let rows = 1
    this.foot = Math.max(6, cssPx('env(safe-area-inset-bottom, 0px)'))
    if (n > 1 && (room - cw) / (n - 1) < cw * STEP_MIN) {
      // Fit in one row with smaller cards, or else two rows.
      const one = room / (1 + (n - 1) * STEP_MIN)
      if (one >= cw * 0.65) cw = one
      else {
        rows = 2
        const per = Math.ceil(n / 2)
        cw = Math.min(cw, room / (1 + (per - 1) * STEP_MIN))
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
    const bottom = Math.min(this.inset(this.o.bottom) + this.handHeight * 0.8, h * 0.6)
    const { l, w: cw0 } = this.clear
    const across = (cw0 / w) * 1.92
    const yt = 1 - (2 * top) / h
    const yb = -1 + (2 * bottom) / h
    const tall = Math.min(1, Math.max(0, (1.2 - cw0 / h) / 0.6))
    const up = T.elevation + (T.elevationTall - T.elevation) * tall
    // On a narrow screen, the middle of the table, the others' plays and the edges of their hands; on a wide one, the whole of it.
    const half = tall > 0.5 ? 345 : FELT + 40
    const z0 = -FELT - 20
    const z1 = FELT * 0.55
    const target = new THREE.Vector3(0, 0, (z0 + z1) / 2)
    const dir = new THREE.Vector3(0, Math.sin(up), Math.cos(up))
    const pts = [
      [-half, 0, z0], [half, 0, z0], [-half, 0, z1], [half, 0, z1],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z))
    let lo = -1
    let hi = 1
    const fits = (dist: number) => {
      cam.position.copy(target).addScaledVector(dir, dist)
      cam.lookAt(target)
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      lo = Infinity
      hi = -Infinity
      let west = Infinity
      let east = -Infinity
      for (const p of pts) {
        const q = p.clone().project(cam)
        west = Math.min(west, q.x)
        east = Math.max(east, q.x)
        lo = Math.min(lo, q.y)
        hi = Math.max(hi, q.y)
      }
      return east - west < across && hi - lo < (yt - yb) * 0.96
    }
    let near = 300
    let far = 12000
    for (let i = 0; i < 40; i++) {
      const mid = (near + far) / 2
      if (fits(mid)) far = mid
      else near = mid
    }
    fits(far)
    // The lens shifted (as a tilt-shift does) to put the baize in the middle of the clear part.
    const shift = (yt + yb) / 2 - (hi + lo) / 2
    // And across, to the middle of the part between the page's columns.
    const across0 = ((l + cw0 / 2) / w) * 2 - 1
    // Moved with the device's lean, still looking at the same point.
    const { x: lx, y: ly } = this.leaning
    if (lx || ly) {
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0)
      const above = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
      cam.position.addScaledVector(right, -lx * T.lean).addScaledVector(above, ly * T.lean)
      cam.lookAt(target)
    }
    cam.setViewOffset(w, h, (-across0 * w) / 2, (shift * h) / 2, w, h)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    // The hand: as far from the lens as makes a card cw px wide at its real size, unless that would put it
    // into the table; then nearer, and held smaller (k), its lowest point HAND_CLEAR mm over the baize.
    const { cw } = this.handLayout
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)
    const full = (CARD_W * h) / (2 * cw * tan)
    const ray = this.screenRay(this.band.l + this.band.w / 2, h - 4)
    const down = -ray.y
    const most = down > 0 ? (cam.position.y - HAND_CLEAR) / down : Infinity
    // (The ray's length to depth `d` along the view: d / cos of its angle off the axis.)
    const axis = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion)
    const depthMost = most * ray.dot(axis)
    const k = Math.min(1, depthMost / full)
    this.handLayout = { ...this.handLayout, k, depth: full * k }
    // The player's own play: on the baize just over the hand and the controls the page puts over it,
    // its near edge there, and kept on the baize.
    const over = this.screenRay(this.clear.l + this.clear.w / 2, h - 6 - this.handHeight - this.inset(this.o.bottom) - MINE_GAP)
    const onBaize = over.y < 0 ? cam.position.z + over.z * (-cam.position.y / over.y) : FELT
    this.mineZ = Math.max(-40, Math.min(onBaize, FELT - 20) - CARD_H / 2)
    // The host's chips where their play lies in a deal, their front row's near edge at the play's, and clear of the
    // tallest the controls get (the bidding's): they stay out through a deal.
    const overChips = this.screenRay(this.clear.l + this.clear.w / 2, h - 6 - this.handHeight - this.inset(this.o.chipsBottom ?? this.o.bottom) - MINE_GAP)
    const chipsNear = Math.min(overChips.y < 0 ? cam.position.z + overChips.z * (-cam.position.y / overChips.y) : FELT, FELT - 20)
    this.chipsBack = Math.max(0, this.mineZ + CARD_H / 2 - chipsNear)
    this.chips.layout(this.mineZ + CARD_H / 2 - this.chipsBack - CHIP_D / 2, this.layout === LAYOUTS.tall)
    for (const c of this.objs) if (c.slot.at === 'played' && !c.move) this.place(c, true)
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

  /** A seat's place on the table as seen (0: the player's, 1 right, 2 left): x, z turned round to it. */
  private poseOf(slot: Slot): Pose {
    switch (slot.at) {
      case 'deck':
        return this.flat(DECK[0], DECK[1], 0.08, false, slot.i * CARD_T * 1.05)
      case 'bottom':
        return this.flat(BOTTOM[0] + (slot.i - 1) * BOTTOM_STEP, BOTTOM[1], 0, slot.up)
      case 'pile': {
        const r = seeded(slot.i * 31 + 7)
        return this.flat(PILE[0] + (r() - 0.5) * 110, PILE[1] + (r() - 0.5) * 36, (r() - 0.5) * 1.2, true, slot.i * CARD_T * 1.1)
      }
      case 'played': {
        const v = this.seen(slot.seat)
        const [ax, az] = v === 0 ? [0, this.mineZ - (slot.back ?? 0)] : this.layout.play[v - 1]
        const width = (slot.n - 1) * PLAY_STEP
        // The player's own in the middle; the right's growing left from their side, the left's growing right.
        const x0 = v === 0 ? ax - width / 2 : v === 1 ? ax - width : ax
        return this.flat(x0 + slot.i * PLAY_STEP, az, 0, true, slot.i * 0.4)
      }
      case 'held': {
        const v = this.seen(slot.seat)
        const side = v === 1 ? 1 : -1
        const [hx, hz] = this.layout.held
        const z = hz + (slot.i - (slot.n - 1) / 2) * HELD_STEP
        // Lying along their side of the table, each a little over the one before.
        return this.flat(side * hx, z, side * (Math.PI / 2), slot.up, slot.i * 0.45)
      }
      case 'mine':
        return this.handPose(slot)
    }
  }

  /** The player's own card i of n: held up facing the lens, fanned across the bottom of the picture. */
  private handPose(slot: Extract<Slot, { at: 'mine' }>): Pose {
    const { w, h } = this.size
    const { cw, rows, k, depth } = this.handLayout
    const ch = (cw * CARD_H) / CARD_W
    // In two rows, the front one the longer: the back row stands inside it, none of it sticking out.
    const per = rows === 2 ? Math.floor(slot.n / 2) : slot.n
    const row = rows === 2 && slot.i >= per ? 1 : 0
    const j = row ? slot.i - per : slot.i
    const inRow = rows === 2 ? (row ? slot.n - per : per) : slot.n
    const { l, w: room } = this.band
    const step = inRow > 1 ? Math.min(cw * STEP_MAX, (room - 24 - cw) / (inRow - 1)) : 0
    const x = l + room / 2 + (j - (inRow - 1) / 2) * step
    // The back row above the front one; a chosen card raised.
    const base = h - this.foot - ch * (1 + CHOSEN_RISE) + ch / 2 + ch * CHOSEN_RISE
    const y = base - (rows === 2 && row === 0 ? ch * ROW_RISE : 0) - (slot.chosen ? ch * CHOSEN_RISE : 0)
    // Each card a little nearer the lens than the one under it (more than a card's thickness and its
    // cupping, so none goes through the next), the front row nearer than the back.
    const p = this.atScreen(x, y, depth - (row * 30 + j * HAND_STEP) * k)
    // Face to the lens: the card's face (+y) along the camera's back (+z), its top (-z) up.
    const q = this.camera.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2))
    return { p, q }
  }

  private place(c: CardObj, fresh = false) {
    if (fresh) c.pose = this.poseOf(c.slot)
    c.mesh.position.copy(c.pose.p)
    c.mesh.quaternion.copy(c.pose.q)
    const s = c.slot.at === 'mine' ? this.handLayout.k : 1
    c.mesh.scale.setScalar(s)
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
      if (c.slot.at !== 'mine' || !c.card) continue
      const to = on.has(c.card.id) ? PASSED : 1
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

  /** The player's own card under a point of the page (CSS px), if any: the front one where they overlap. */
  pick(px: number, py: number): number | null {
    const r = this.canvas.getBoundingClientRect()
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, 1 - ((py - r.top) / r.height) * 2), this.camera)
    this.sync()
    // (Its bounds as the cards are now.)
    this.deck.boundingSphere = null
    const mine = (i: number | undefined) => {
      const c = i === undefined ? undefined : this.objs[i]
      return c && c.slot.at === 'mine' && c.card ? c : undefined
    }
    const hit = ray.intersectObject(this.deck, false).find((h) => mine(h.instanceId))
    return hit ? (mine(hit.instanceId)?.card?.id ?? null) : null
  }

  // Playing the log.

  play(events: TableEvent[]) {
    // Chips thrown on 底分 or taken back go at once, however fast they come, each in the air with the others (as
    // blackjack's: room.ts).
    const quick = (e: TableEvent) => e.kind === 'bet'
    if (!this.queue.length && events.every(quick) && (!this.playing || quick(this.playing.e))) {
      const now = performance.now()
      for (const e of events) this.playing = { e, until: Math.max(now + this.showStep(e, now), this.playing?.until ?? 0) }
      return
    }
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
    this.playing = { e, until: now + this.showStep(e, now) }
  }

  /** A step of the log shown, from `now`; how long it takes (ms). */
  private showStep(e: TableEvent, now: number) {
    this.o.onStep?.(e)
    this.snap = e.snap
    const handWas = this.handLayout.cw
    this.layoutHand()
    if (this.handLayout.cw !== handWas) this.frame()
    return this.arrange(now, false, 0, e.kind)
  }

  /** Every card sent to its place in the snapshot shown; how long that takes (ms). */
  private arrange(now: number, instant: boolean, quick = 0, kind?: EventKind): number {
    const snap = this.snap!
    // The chips first: where the player's own play lies depends on theirs.
    const chipped = this.setChips(now, instant, kind)
    const want = new Map<number, { slot: Slot; t: TableCard }>()
    snap.hands.forEach((hand, s) =>
      hand.forEach((t, i) => {
        const slot: Slot = s === this.me ? { at: 'mine', i, n: hand.length, chosen: this.chosen.has(t.card.id) } : { at: 'held', seat: s, i, n: hand.length, up: t.up }
        want.set(t.card.id, { slot, t })
      }),
    )
    snap.bottom.forEach((t, i) => want.set(t.card.id, { slot: { at: 'bottom', i, up: t.up }, t }))
    snap.played.forEach((p, s) => {
      if (!p || p === 'pass') return
      // The player's own behind their chips while these are out (see setChips).
      const back = s === this.me && this.chips.depth ? this.chips.depth + this.chipsBack : 0
      p.cards.forEach((card, i) => want.set(card.id, { slot: { at: 'played', seat: s, i, n: p.cards.length, ...(back ? { back } : {}) }, t: { card, up: true } }))
    })
    snap.pile.forEach((card, i) => want.set(card.id, { slot: { at: 'pile', i }, t: { card, up: true } }))

    let end = chipped
    const go = (c: CardObj, slot: Slot, delay: number, dur: number, lift: number) => {
      c.slot = slot
      if (instant) {
        c.move = undefined
        this.place(c, true)
        return
      }
      const to = this.poseOf(slot)
      if (c.pose.p.distanceTo(to.p) < 0.01 && c.pose.q.angleTo(to.q) < 0.001 && !c.move) {
        this.place(c, true)
        return
      }
      c.move = { from: { p: c.pose.p.clone(), q: c.pose.q.clone() }, t0: now + delay, dur, lift }
      end = Math.max(end, delay + dur)
    }

    // Cards no longer out go back to the deck, the last of them on top.
    const free: CardObj[] = []
    for (const [id, c] of this.byId) {
      if (want.has(id)) continue
      this.byId.delete(id)
      c.card = null
      free.push(c)
    }
    const deck = this.objs.filter((c) => !c.card)
    // The deck's order: those already in it, then those gathered back.
    const inDeck = deck.filter((c) => !free.includes(c)).sort((a, b) => (a.slot.at === 'deck' && b.slot.at === 'deck' ? a.slot.i - b.slot.i : 0))
    const stack = [...inDeck, ...free]
    stack.forEach((c, i) => {
      const was = c.slot
      const gathered = free.includes(c)
      const slot: Slot = { at: 'deck', i }
      if (gathered) {
        this.setFace(c, null)
        go(c, slot, 80 + (i - inDeck.length) * 12, 520, 30)
      } else if (was.at !== 'deck' || was.i !== i) go(c, slot, 0, 300, 4)
    })

    // Dealt now: off the top of the deck, one to each seat in turn.
    let dealt = 0
    const order = [...want.entries()].filter(([id]) => !this.byId.has(id))
    // (In the order they are dealt round: the hands' cards by their place, then the three.)
    order.sort(([, a], [, b]) => rank(a.slot) - rank(b.slot))
    for (const [id, { slot, t }] of order) {
      const c = stack.pop() ?? this.objs.find((o) => !o.card)
      if (!c) break
      c.card = t.card
      this.byId.set(id, c)
      this.setFace(c, t.card)
      const delay = instant ? 0 : dealt * 42
      go(c, slot, delay, 460, slot.at === 'mine' ? 60 : 30)
      // Each card heard, softly: the deal a riffle.
      if (!instant && this.o.sound !== false) dealSound(delay + 30)
      dealt++
    }

    // The rest: wherever the snapshot has them now.
    let flips = 0
    let landing = 0
    let sweeps = 0
    for (const [id, { slot, t }] of want) {
      const c = this.byId.get(id)!
      if (order.some(([o]) => o === id)) continue
      // A card face down is known only once it is turned (see doudizhu.ts, hidden).
      if (t.up && (!c.card || c.card.rank !== t.card.rank || c.card.suit !== t.card.suit)) this.setFace(c, t.card)
      c.card = t.card
      const same = JSON.stringify(c.slot) === JSON.stringify(slot)
      if (same && !instant) continue
      const flipping = upOf(c.slot) !== upOf(slot)
      const played = slot.at === 'played' && c.slot.at !== 'played'
      if (flipping && !played && !instant && this.o.sound !== false) cardSound('flip', 150 + flips * 40)
      const toHand = slot.at === 'mine' && c.slot.at !== 'mine'
      // Within the hand, straight across its face (raised or put back): no lift, which would bring it through the cards before it.
      const inHand = slot.at === 'mine' && c.slot.at === 'mine'
      // Onto the pile: one after another in the order they lie there, over the cards already on it.
      const swept = slot.at === 'pile' && c.slot.at !== 'pile'
      const delay = quick ? 0 : flipping ? flips++ * 40 : swept ? sweeps++ * 30 : 0
      const dur = quick || (flipping ? 520 : toHand ? 520 : swept ? 460 : 380)
      if (played) landing = Math.max(landing, delay + dur * 0.8)
      go(c, slot, delay, dur, flipping ? CARD_W / 2 : slot.at === 'played' ? 40 : swept ? 24 : inHand ? 0 : 10)
    }
    // A play: one sound as its cards come down on the baize.
    if (landing && !instant && this.o.sound !== false) cardSound('play', landing)
    this.dirty = true
    const minimum: Partial<Record<EventKind, number>> = { deal: 1200, reveal: 700, take: 600, sweep: 500, settle: 900, redeal: 500, clear: 500 }
    return instant ? 0 : Math.max(end, (kind && minimum[kind]) ?? 260) + 40
  }

  /** The table's host (-1: none): their chips come from their side. */
  setHost(s: number) {
    if (s === this.host) return
    this.host = s
    if (this.snap) this.arrange(performance.now(), false)
  }

  /**
   * The chips as the snapshot shown has them: 底分's, and between deals, while the player is the host, their own off
   * the table to throw it from. How long their moves take (ms).
   */
  private setChips(now: number, instant: boolean, kind?: EventKind) {
    const snap = this.snap!
    const mine = this.seated && this.host === this.me
    // The host's stacks stay where they are through a deal and a deal again (all passing) too: chips move only as 底分
    // is thrown or taken back, and as a deal is settled (from the side that paid, or to the side paid).
    const bank = mine ? Math.max(0, (snap.chips[this.me] ?? 0) - snap.base) : null
    const side = (this.host >= 0 ? this.seen(this.host) : 0) as Side
    const d = kind === 'settle' && mine ? snap.result?.deltas : undefined
    const other = d && d[this.me] ? [0, 1, 2].find((s) => s !== this.me && Math.sign(d[s]) === -Math.sign(d[this.me])) : undefined
    this.dirty = true
    return this.chips.set(snap.pot ?? [], bank, side, now, instant, other === undefined ? undefined : (this.seen(other) as Side))
  }

  /** What the player touches of the chips at a point of the page (CSS px): one of their stacks (a chip of its value to throw), or 底分 (its top chip back). */
  pickChip(px: number, py: number) {
    const r = this.canvas.getBoundingClientRect()
    const v = new THREE.Vector3()
    return this.chips.pick(px, py, (x, y, z) => {
      v.set(x, y, z).project(this.camera)
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]
    })
  }

  /** A card's face: the card's picture, or the back's for one not known. */
  private setFace(c: CardObj, card: Card | null) {
    c.passed = undefined
    this.shade(c, 1)
    const layer = this.layers.layerOf(card && card.rank ? card : null)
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
    moving = this.chips.step(now) || moving
    if (moving || this.dirty) {
      this.sync()
      this.chips.draw()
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
    this.place(c)
    c.mesh.scale.setScalar(a.s)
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
    const fromHand = m.from.p.distanceTo(this.camera.position) < this.handLayout.depth * 1.6
    const toHand = c.slot.at === 'mine'
    if (fromHand !== toHand) return this.through(m, to, t, hand, fromHand)
    const k = ease(t)
    const p = new THREE.Vector3().lerpVectors(m.from.p, to.p, k)
    p.y += Math.sin(Math.PI * t) * m.lift
    const q = new THREE.Quaternion().slerpQuaternions(m.from.q, to.q, k)
    return { p, q, s: toHand ? hand : 1, t }
  }

  /**
   * A card into the hand or out of it, never through the hand's other cards: each stands a little nearer the lens
   * than the one under it, so a card going straight between the table and its place would pass through those it
   * overlaps. Out of the hand it first rises straight up the picture, at its own depth, till it is clear of them all
   * (the back row and a chosen card's rise too), then goes; into the hand it comes to that place over its own, then
   * straight down into it. Grown or shrunk on the way between the hand's scale and the table's.
   */
  private through(m: Move, to: Pose, t: number, hand: number, out: boolean) {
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
        s = hand + (1 - hand) * ease(u)
      }
    } else {
      const way = to.p.clone().add(up)
      if (t < 1 - near) {
        // Across the picture in the lens's own terms, at its depth early on: it comes in behind the cards over it
        // (dealt before it: see rank) and never as near as they are. The lift up the picture, not the room's up, which
        // would bring it nearer and farther again on the way.
        const u = t / (1 - near)
        const a = this.camera.worldToLocal(m.from.p.clone())
        const b = this.camera.worldToLocal(way)
        p.set(a.x + (b.x - a.x) * ease(u), a.y + (b.y - a.y) * ease(u) + Math.sin(Math.PI * u) * m.lift, a.z + (b.z - a.z) * ease(Math.min(1, u / 0.5)))
        this.camera.localToWorld(p)
        // Turned to the lens by then too: a card still tilted reaches out past its depth, into those under it.
        q.slerpQuaternions(m.from.q, to.q, ease(Math.min(1, u / 0.5)))
        s = 1 + (hand - 1) * ease(Math.min(1, u / 0.5))
      } else {
        p.lerpVectors(way, to.p, ease((t - (1 - near)) / near))
        q.copy(to.q)
        s = hand
      }
    }
    return { p, q, s, t }
  }

  /**
   * A moving card's smear, as the blackjack table's (see src/game/smear.ts): its copies along its way
   * while the shutter is open, each a little see-through, so that all of them make the average. Its way
   * counts its turning too, by how far its corner goes. None once it has come to rest.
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
      // The card's own materials, see-through (its face may have turned since the last frame); a hair nearer
      // the lens than the card, so that a copy lying in its plane is drawn over it all, never in stripes where
      // their depths, worked out apart, come out a hair either way.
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
    this.chips.dispose()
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
  return s.at === 'mine' || s.at === 'played' || s.at === 'pile' || ((s.at === 'held' || s.at === 'bottom') && s.up)
}

/** The order cards come out of the deck in a deal: round the seats a card at a time, then the three. */
function rank(s: Slot) {
  // The player's own from the top of the hand down (the right, the front row first): each comes in behind those
  // already there, never through them (see through).
  if (s.at === 'mine') return (s.n - 1 - s.i) * SEATS
  if (s.at === 'held') return s.i * SEATS + s.seat
  if (s.at === 'bottom') return 1000 + s.i
  return 2000
}

