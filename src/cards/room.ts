// The blackjack table in 3D, seen from high over the players' side, looking down across the felt to
// the dealer's tray. The picture is graded as film, the same as the pool hall's (src/game/post.ts):
// AgX's curve with a little more contrast, shadows towards teal and highlights towards amber, and a
// fine grain.
//
// The table is lit as a casino lights one, by a light box over it (warm, as large as the felt) and
// the dim glow of the floor round it, which the shiny things — cards, acrylic, the chips' inlays —
// show as reflections.
//
// The room plays the game's log (see blackjack.ts) back step by step: each step's snapshot is the
// table as it should be, and what differs from what is shown moves — cards out of the shoe and into
// the discard holder, chips between the player's stacks, the betting circle and the dealer's tray.

import * as THREE from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'

import { ARC_Z, CARD_H, CARD_W, CHIP_D, CHIP_T, SEATS, SEAT_R, courtsLoaded, onArc, PREMIUM } from './art'
import { CHIPS, SEAT_COUNT, SOLO, chipsFor, type Chip, type EventKind, type SeatView, type Snap, type TableCard, type TableEvent } from './blackjack'
import { RANKS, SUITS, seeded } from './deck'
import { type RenderingKey, applyRendering, isRenderingKey, isRigKey, renderingTuning } from '@/game/rendering'
import { Pacer } from '@/game/pace'
import { GHOSTS, smearTimes } from '@/game/smear'
import { Post } from '@/game/post'
import { sceneReady } from '@/layouts/curtain'
import { isLandscapePhone } from '@/components/layout'
import { glassOn } from '@/components/look'
import { compileFor, quiet } from '@/game/warm'
import { CARD_T, DISCARD, DISCARD_RIM, SHOE, SHOE_CARDS, SHOE_DRAW, SIGN, TRAY, TRAY_TUBES, TUBE_HOLDS, tubeSlot, backMaterial, buildDiscard, buildFloor, buildLimitSign, buildShoe, buildTable, buildTray, cardGeometry, chipGeometryFor, chipMaterials, edgeMaterial, faceMaterial, setAnisotropy, warmChips, warmFaces } from './props'
import { chipWay } from './chipWay'
import { cardSound, chipSound, hush } from './sound'
import { cardsTuning } from './tuning'

/**
 * The look's settings (see tuning.ts): among them the camera, how steeply it looks down (radians from level;
 * on a tall narrow screen, steeper, so the table's depth fills more of the height), and its lens (vertical
 * field of view, degrees); the lights; the exposure.
 */
const T = cardsTuning.values
/**
 * How far the player may turn the camera from their own view (see Room.look), round the players' arc: until
 * an end seat is in the middle of the picture (radians from the middle seat).
 */
const LOOK_TURN = SEATS[SEATS.length - 1]
/** How quickly the camera goes back to the player's own view (ms to get most of the way). */
const LOOK_BACK_MS = 110
/**
 * A free seat's circle lit, to sit at or move to: a ring of light set into the felt over its printed
 * ring (an inlay that gives off light: the lens's glow round it is the grade's, see post), breathing.
 */
const OFFER_RING: [number, number] = [45.2, 48.6]
const OFFER_LIGHT = '#7dd3fc'
/**
 * Its glow, from dimmest to brightest (as fractions of the setting, T.seatGlow): bright enough, at its
 * brightest, to be past where the lens's bloom takes it (the rendering settings' bloomFrom), so that it glows.
 */
const OFFER_GLOW: [number, number] = [0.4, 1]
const OFFER_BREATH_MS = 2600
/** The breathing glow's own frame (ms): 30 a second (at 20 its steps show on the ring). */
const OFFER_BREATH_FRAME_MS = 33
/** The camera's glide to a new seat (ms): round the table's arc, as the seats are. */
const GLIDE_MS = 900
/** A moved player's chips, sliding to their new seat (ms). */
const MOVE_MS = 760
/** At most this many device pixels in the picture (a 4K screen's), for the GPU. */
const MAX_PX = 8.3e6

/**
 * The middle seat's betting circle. Each seat's things are placed as the middle seat's would be, then
 * turned round the table's arc to that seat's circle (see Room.world).
 */
const SEAT = onArc(0, SEAT_R)
/** How far apart split hands are (mm). */
const HAND_GAP = 128
/** A card's step from the one before it in a hand (mm, x and z). */
const FAN: [number, number] = [15, -19]
/** The dealer's first card, and the step to the next. */
const DEALER: [number, number] = [-52, -186]
const DEALER_STEP = 42
/**
 * The player's chips, in rows near the armrest, the first at BANK_Z, each row BANK_ROW nearer the player: eight to a
 * row BANK_STEP apart centred at BANK_MID (at a full table, six closer together, a seat's own width, centred on it),
 * fewer if the picture is narrower. Three rows have room for every value's stack.
 */
const BANK_Z = 238
const BANK_ROW = 46
const BANK_STEP = 45
const BANK_STEP_COMPACT = 42
const BANK_MID = 7.5
const BANK_COLS = 8
const BANK_COLS_COMPACT = 6
/** The most rows of them: past the third, they would be on the armrest (see tick: coloured up). */
const BANK_ROWS = 3
/** Tallest a stack of the player's own gets before another is started beside it. */
const BANK_STACK = 20
/** A chip's own way, to or off a stack (ms). */
const CHIP_MS = 420
/** The longest a move of chips takes, however many (ms; see chipsMs). */
const CHIPS_MAX_MS = 1000
/** How many chips the time a move of chips takes grows over, before it is nearly CHIPS_MAX_MS (see chipsMs). */
const CHIPS_EASE = 10.5
/**
 * How long a move of n chips takes, from the first leaving to the last down (ms): one chip's way, and for more, the
 * more of them the longer, at first about 55 ms a chip, then less and less, never past CHIPS_MAX_MS (a tall stack
 * pushed across as one too).
 */
const chipsMs = (n: number) => CHIP_MS + (CHIPS_MAX_MS - CHIP_MS) * (1 - Math.exp(-Math.max(0, n - 1) / CHIPS_EASE))
/** Of n chips going one after another (to or off a stack, counted out, given as change), how long after the first the i-th leaves. */
const spread = (i: number, n: number) => (n > 1 ? (i * (chipsMs(n) - CHIP_MS)) / (n - 1) : 0)
/** No closer than this one after another, a chip's sound: more at once would be one loud noise (ms). */
const CHIP_SOUND_GAP_MS = 45
/** More chips than this to one stack, or off it, in one step: not one by one, but pushed across as one (see pushAsOne). */
const MANY_CHIPS = 40

/**
 * A card drawn from the shoe: slid out from the front of the cards in it, down under the front plate and
 * over the lip onto the felt (ms), then sent across the felt to its place, the farther the longer (ms, at
 * the least and most), a little off the felt.
 */
const DRAW_MS = 190
const DEAL_MS: [number, number] = [340, 500]
const DEAL_LIFT = 6
/** How long before a dealt card comes down at its place its sound starts: the clips' attack, so it is loudest as it lands (ms). */
const LAND_LEAD_MS = 40
/** Of a card's way across the felt, how much is gone when the next card is drawn (one dealt after another, in rhythm). */
const DEAL_OVERLAP = 0.55
/**
 * A used card into the discard holder: picked up (raised this far, mm), carried over the holder's walls
 * and lowered into it onto the others (ms each), one after another (ms apart), all at the same pace so
 * they land in the order they were picked up.
 */
const DISCARD_PICK = 10
const DISCARD_CARRY_MS = 470
const DISCARD_DROP_MS = 190
const DISCARD_GAP = 100
/** Nearer the holder than this (mm, the card's middle from the holder's), a card is over its walls. */
const DISCARD_CLEAR = 125
/** And starts to rise to go over them this far off (mm). */
const DISCARD_RISE = 240
/**
 * How a card's way across the table is chosen (see route): what part of the picture it may not cross
 * (the page's own things, at its edges: the insets), against how much farther round it goes (px² of the
 * card under them, each step of its way, against each mm more), and what it may not go through.
 */
const ROUTE_DETOUR = 15
const ROUTE_STEPS = 24
const ROUTE_HIT = 20000

type Pose = {
  x: number
  y: number
  z: number
  yaw: number
  flip: number
  /** Its far end (its own +z) raised this much (radians): a card standing in the shoe, or coming out of it. */
  tilt?: number
}
/** A move from one pose to another; or along a way of its own (`path`, for the move's time from 0 to 1). */
type Move = { from: Pose; to: Pose; t0: number; dur: number; lift: number; done?: () => void; path?: (t: number) => Pose; chip?: boolean }

type CardObj = {
  id: number
  card: TableCard['card']
  mesh: THREE.Mesh
  pose: Pose
  move?: Move
  leaving?: boolean
  ghosts?: THREE.Mesh[]
  /** Not seen until then: a card still in the shoe (ms). */
  hidden?: number
}
type XZ = [number, number]
type ChipObj = { chip: Chip; pose: Pose; jx: number; jz: number; move?: Move; leaving?: boolean }

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const easeOut = (t: number) => 1 - (1 - t) ** 3
/** 0 at a, 1 at b, smoothly between (a may be more than b). */
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * A way across the table, a cubic Bézier from p0 to p3 (x, z), walked by its length: `at(q)` is the point
 * a fraction q of its length along it.
 */
function bezier(p0: XZ, p1: XZ, p2: XZ, p3: XZ) {
  const N = 48
  const pts: XZ[] = []
  const run = [0]
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const u = 1 - t
    const a = u * u * u
    const b = 3 * u * u * t
    const c = 3 * u * t * t
    const d = t * t * t
    pts.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]])
    if (i) run.push(run[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  }
  const length = run[N]
  return {
    length,
    at(q: number): XZ {
      const d = Math.min(1, Math.max(0, q)) * length
      let i = 1
      while (i < N && run[i] < d) i++
      const k = run[i] > run[i - 1] ? (d - run[i - 1]) / (run[i] - run[i - 1]) : 0
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k]
    },
  }
}

/**
 * A card drawn out of the shoe, in the shoe's own space (see SHOE_DRAW), as its foot (the end nearest the
 * mouth) goes from where the front card stands to past the lip: its middle's height and place along the
 * shoe (mm), and how far it leans back (radians). It leans as the cards in the shoe do; drawn, it slides
 * under the front plate's lower edge, which lays it flatter the farther it comes, over the lip, and tips
 * down onto the felt, its back end last over the lip's edge. And how far its foot goes (mm).
 */
const drawOut = (() => {
  const D = SHOE_DRAW
  const n = Math.sin(D.lean)
  const c = Math.cos(D.lean)
  // Its middle, between the front card's face and the front plate (with room either side).
  const off = CARD_T / 2 + 0.1
  const z0 = D.foot - off * n
  const footY = (z: number) => D.floor + off * c + (D.lip.top - D.floor) * smooth(D.lip.back + 3, D.lip.back, z)
  // Its face, under the plate's lower edge: lying no steeper than that lets it.
  const under = (y: number, z: number) => {
    const dy = D.edge.y - y
    const dz = D.edge.z - z
    const r = Math.hypot(dy, dz)
    return Math.acos(Math.min(1, (CARD_T / 2 + 0.15) / r)) - Math.atan2(dz, dy)
  }
  // Past the lip's edge: on the edge, as low as the plate lets it, its foot coming down to the felt.
  const rest = CARD_T / 2 + 0.05
  const yEdge = footY(D.lip.front)
  const tEdge = Math.min(D.lean, under(yEdge, D.lip.front))
  const at = (z: number) => {
    if (z >= D.lip.front) {
      const y = footY(z)
      return { y, z, tilt: Math.min(D.lean, under(y, z)) }
    }
    const run = D.lip.front - z
    const y = yEdge - run * Math.tan(tEdge)
    if (y >= rest) return { y, z, tilt: tEdge }
    return { y: rest, z, tilt: Math.atan2(yEdge - rest, run) }
  }
  // Out once its back end is past the lip's edge.
  let z1 = D.lip.front - 40
  while (z1 + CARD_H * Math.cos(at(z1).tilt) > D.lip.front - 2) z1 -= 0.5
  return {
    way: z0 - z1,
    /** At s from 0 (in the shoe) to 1 (out), along its foot's way. */
    at(s: number) {
      const f = at(z0 + (z1 - z0) * s)
      return { y: f.y + (CARD_H / 2) * Math.sin(f.tilt), z: f.z + (CARD_H / 2) * Math.cos(f.tilt), tilt: f.tilt }
    },
  }
})()

function lerpAngle(a: number, b: number, t: number) {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

/**
 * What shiny things mirror: the casino round the table (in metres, the table at the middle): a
 * dark room, rows of warm downlights in the ceiling, banks of slot machines glowing red, blue and
 * gold along the walls, and the bright light box right overhead.
 */
export function casino() {
  const scene = new THREE.Scene()
  const room = new THREE.Mesh(new THREE.BoxGeometry(30, 6, 30), new THREE.MeshBasicMaterial({ color: '#0c0908', side: THREE.BackSide }))
  room.position.y = 2
  scene.add(room)
  const panel = (w: number, h: number, color: string, k: number, x: number, y: number, z: number, look?: THREE.Vector3) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }))
    m.position.set(x, y, z)
    if (look) m.lookAt(look)
    else m.rotation.x = Math.PI / 2
    scene.add(m)
  }
  // The light box over the table.
  panel(1.7, 0.95, '#fff1dc', 9, 0, 1.15, 0)
  // Downlights.
  for (let x = -12; x <= 12; x += 3) for (let z = -12; z <= 12; z += 3) if (Math.abs(x) + Math.abs(z) > 2) panel(0.25, 0.25, '#ffd9a8', 5, x, 4.9, z)
  // Slot banks round the walls.
  const glow = ['#ff3b30', '#2f6bff', '#ffcc33', '#b44dff', '#22d3ee']
  const rnd = seeded(8)
  for (let i = 0; i < 26; i++) {
    const side = i % 4
    const t = (rnd() - 0.5) * 26
    const pos: [number, number, number] = side === 0 ? [t, 1.3, -14.8] : side === 1 ? [t, 1.3, 14.8] : side === 2 ? [-14.8, 1.3, t] : [14.8, 1.3, t]
    panel(0.9, 1.4, glow[Math.floor(rnd() * glow.length)], 1.4 + rnd() * 1.6, ...pos, new THREE.Vector3(0, 1.3, 0))
  }
  // The carpet, dim red.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: '#1c0609' }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.9
  scene.add(floor)
  return scene
}

export type RoomOptions = {
  /** The steps are played as they start: the page shows the table they lead to. */
  onStep?: (e: TableEvent) => void
  /** Nothing left to play. */
  onIdle?: () => void
  /** No moving noise (reduced motion). */
  still?: boolean
  sound?: boolean
  /** CSS px of the picture kept clear of the table (under the page's own UI), or worked out from its size. */
  insets?: Insets | ((w: number, h: number) => Insets)
  /** In close, to the cards: the picture must reach at most this far each side of the middle (mm), and back only to the dealer's cards. */
  reach?: number
  /** The seat the picture is taken from, and whose chips the player may touch (null: none, the table from the middle). */
  seat?: number | null
  /** The whole table in the picture, from the middle, for a picture this size (CSS px): every seat in sight. */
  whole?: (w: number, h: number) => boolean
  /** Each player's chips in rows of six, in their own seat's width: for a table with other players at it. */
  compact?: boolean
  /** The device's lean, read each frame (see src/game/tilt.ts): the camera moves with it, by the rig's lean. */
  tilt?: { x: number; y: number }
}

export type Insets = { top?: number; bottom?: number; left?: number; right?: number }

export class Room {
  private gl: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(T.fov, 1, 60, 12000)
  /** The camera's side of the picture, as every game's: occlusion, bloom, tone mapping and the grade (see src/game/post.ts). */
  private post: Post
  /** Device px per CSS px: the screen's, MAX_PX in all. */
  private ratio = 3
  /** While frames come one after another, too slow: no ambient occlusion (see src/game/pace.ts). The picture is never drawn with fewer pixels than the screen's. */
  private pacer = new Pacer([
    () => {
      if (!this.post.occlusion) return false
      this.post.occlusion = false
      this.dirty = true
      return true
    },
  ])
  private cardGeo: THREE.BufferGeometry
  private discard: ReturnType<typeof buildDiscard>
  private shoe: ReturnType<typeof buildShoe>
  /** The cards in the shoe, once those still to be drawn (at these times, ms) are out of it. */
  private shoeLeft = SHOE_CARDS
  private draws: number[] = []
  /** The cards in the discard holder, and those besides on their way to it (each lands on the one before). */
  private piled = 0
  private piling = 0
  private cards = new Map<number, CardObj>()
  private chips = new Map<string, ChipObj[]>()
  private flying: ChipObj[] = []
  /** The dealer's tray: each tube's chips, from the back of the tube to the front. */
  private tubes: ChipObj[][] = []
  private canvas: HTMLCanvasElement
  private chipMeshes = new Map<Chip, THREE.InstancedMesh>()
  private queue: TableEvent[] = []
  private playing: { e: TableEvent; until: number } | null = null
  private snap: Snap | null = null
  private raf = 0
  private dirty = true
  /** Stops painting the faces ahead (see warmFaces). */
  private unwarm = () => {}
  private size = { w: 1, h: 1 }
  private rnd = seeded(77)
  private disposed = false
  /** The seat the picture is taken from (see RoomOptions.seat). */
  private me: number | null
  /** The camera turned by the player from their own view, round the arc (radians; see look). */
  private view = 0
  /** Going back to the player's own view. */
  private viewBack = false
  /** The camera's own turn, as framed (before the player's). */
  private framed = 0
  /** The most columns of the player's own chips the picture has room for across it, in close (see frame). */
  private bankFit = Infinity
  /** The rows of the player's own chips the picture is framed for (see tick). */
  private framedRows = 1
  /** How much farther (mm) the picture reaches toward the player to have all of them, for a picture (its key). */
  private rowRoom = { key: '', extra: 0 }
  private lastTick = 0
  /** The camera as it was when the seat changed, gliding from there to its new place (see setSeat). */
  /** When the offered seats' glow was last made new (see OFFER_BREATH_FRAME_MS). */
  private breathAt = 0
  /** The glide to a new seat: from where the camera was, to where frame put it (`to`, kept so as not to frame again each frame of it). */
  private glide: { pos: THREE.Vector3; quat: THREE.Quaternion; off: [number, number]; fov: number; t0: number; to?: { pos: THREE.Vector3; quat: THREE.Quaternion; off: [number, number]; fov: number } } | null = null
  /** The device's lean the camera was last framed for. */
  private leaning = { x: 0, y: 0 }
  /** Each chip's copies for its smear, the i-th drawn over the ones before it (see drawChips). */
  private chipGhosts = new Map<Chip, THREE.InstancedMesh[]>()
  private untune: () => void = () => {}
  /** Each seat's ring of light (see offer). */
  private rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshStandardMaterial>[] = []

  constructor(
    canvas: HTMLCanvasElement,
    private o: RoomOptions = {},
  ) {
    this.canvas = canvas
    this.me = o.seat === undefined ? SOLO : o.seat
    // The picture is kept once shown, as the pool table's is (game/stage.ts): the glass over the room
    // reads it whenever it likes, and WebKit clears a picture not kept, so the glass would show black (with the
    // plain look there is no glass, and nothing to keep).
    this.gl = quiet(new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: glassOn() }))
    this.gl.toneMapping = THREE.CustomToneMapping
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = THREE.PCFShadowMap
    setAnisotropy(Math.min(8, this.gl.capabilities.getMaxAnisotropy()))
    const maxTex = this.gl.capabilities.maxTextureSize


    const pmrem = new THREE.PMREMGenerator(this.gl)
    this.scene.environment = pmrem.fromScene(casino(), 0.02).texture
    pmrem.dispose()
    this.scene.background = new THREE.Color('#050404')

    // A casino lights its tables and little else: a narrow light box over the felt, and a downlight
    // straight from it for the shadows (a panel casts none in three), its beam falling off past the
    // table's edge, so the floor round it is dark.
    RectAreaLightUniformsLib.init()
    const box = new THREE.RectAreaLight(0xffffff, 1, 1300, 600)
    box.position.set(0, 1150, -40)
    box.rotation.x = -Math.PI / 2
    const sun = new THREE.SpotLight(0xffffff, 1, 0, 0.62, 0.75, 0)
    sun.position.set(60, 1150, -120)
    sun.target.position.set(0, 0, -20)
    sun.castShadow = true
    sun.shadow.camera.near = 700
    sun.shadow.camera.far = 2600
    sun.shadow.mapSize.set(2048, 2048)
    // The casino's dim glow, into every shadow a little.
    const hemi = new THREE.HemisphereLight('#4a3c30', '#200a0e', 1)
    this.scene.add(box, sun, sun.target, hemi)
    this.post = new Post(this.gl, this.scene, this.camera, renderingTuning.values, o.still)
    // The settings (see tuning.ts): all as they are now, then each as it changes on the dev server's panel.
    // The shadow map's width on the table, for its softness in mm: the beam's, where it meets the felt.
    const parts = { gl: this.gl, scene: this.scene, post: this.post, fill: box, key: sun, bounce: hemi, shadowSpan: () => 2 * sun.position.y * Math.tan(sun.angle) }
    const tune = (k: RenderingKey | keyof typeof T) => {
      if (isRenderingKey(k) || isRigKey(k)) applyRendering(k, renderingTuning.values, T, parts)
      else if (k === 'fov') this.camera.fov = T.fov
      if (k === 'fov' || k === 'elevation' || k === 'elevationTall' || k === 'zoom' || k === 'zoomTall' || k === 'lean') this.frame(this.size.w, this.size.h)
      this.dirty = true
    }
    for (const k of [...Object.keys(renderingTuning.values), ...Object.keys(T)] as (RenderingKey | keyof typeof T)[]) tune(k)
    const unlook = renderingTuning.on(tune)
    const untune = cardsTuning.on(tune)
    this.untune = () => {
      unlook()
      untune()
    }

    // The seats' rings of light, out till a seat is offered.
    const ringGeo = new THREE.RingGeometry(OFFER_RING[0], OFFER_RING[1], 96)
    ringGeo.rotateX(-Math.PI / 2)
    const ringMat = new THREE.MeshStandardMaterial({ color: '#0b1a22', emissive: OFFER_LIGHT, emissiveIntensity: OFFER_GLOW[0] * T.seatGlow, roughness: 0.4 })
    for (const a of SEATS) {
      const ring = new THREE.Mesh(ringGeo, ringMat)
      const [x, z] = onArc(a, SEAT_R)
      ring.position.set(x, 0.3, z)
      ring.visible = false
      this.rings.push(ring)
      this.scene.add(ring)
    }
    this.shoe = buildShoe()
    this.scene.add(buildTable(maxTex), buildTray(), this.shoe.group, buildFloor(), buildLimitSign())
    this.discard = buildDiscard()
    this.scene.add(this.discard.group)

    this.cardGeo = cardGeometry()
    // Turned about the card's middle (its thickness), so a flip keeps it in place.
    this.cardGeo.translate(0, -CARD_T / 2, 0)
    warmChips()
    for (const c of CHIPS) {
      const m = new THREE.InstancedMesh(chipGeometryFor(c), chipMaterials(c), PREMIUM[c] ? 60 : 700)
      m.count = 0
      m.castShadow = m.receiveShadow = true
      m.frustumCulled = false
      this.scene.add(m)
      this.chipMeshes.set(c, m)
    }
    // The tray as the shift found it: each tube between half and most of the way full.
    const fill = seeded(5)
    TRAY_TUBES.forEach((chip, i) => {
      const list: ChipObj[] = []
      const n = Math.floor(TUBE_HOLDS * (0.5 + fill() * 0.35))
      for (let k = 0; k < n; k++) list.push(this.newChip(chip, this.tubePose(i, k)))
      this.tubes.push(list)
    })
  }

  /** Sizes the picture to the canvas, `w` × `h` CSS px. */
  resize(w: number, h: number) {
    if (w < 2 || h < 2) return
    this.size = { w, h }
    // As sharp as the screen, a phone's 3× too (with MAX_PX the limit on the whole).
    this.ratio = Math.min(devicePixelRatio || 1, Math.sqrt(MAX_PX / (w * h)))
    this.gl.setPixelRatio(this.ratio)
    this.gl.setSize(w, h, false)
    this.post.setSize(w, h, this.ratio)
    this.frame(w, h)
    this.dirty = true
    // A canvas sized again is cleared, and the page shows it as it is at the end of the frame: drawn
    // again now, not at the next frame (a ResizeObserver's call comes after this frame's drawing), or
    // the table goes black for a frame.
    if (this.compiled && !this.paused && !this.disposed) this.tick(performance.now())
  }

  /**
   * Points the camera: from over the players' side, down at T.elevation, as near as it can be with
   * what matters in the picture — on a wide screen the whole table from the shoe to the discards,
   * on a narrow one the dealer's cards, the circle and the player's chips.
   */
  private frame(w: number, h: number, again = false, tryExtra?: number): void {
    const cam = this.camera
    cam.fov = T.fov
    // From behind the player's own seat (the middle one's view, turned round the arc to it), or from the middle.
    const whole = this.me === null || (this.o.whole?.(w, h) ?? false)
    const turn = whole ? 0 : SEATS[this.me!]
    const reach = whole ? undefined : this.o.reach
    const aspect = w / h
    cam.aspect = aspect
    cam.clearViewOffset()
    const o = this.o.insets
    const { top = 0, bottom = 0, left = 0, right = 0 } = (typeof o === 'function' ? o(w, h) : o) ?? {}
    // The part of the picture left clear, in the picture's -1 to 1.
    const yt = 1 - (2 * Math.min(top, h * 0.3)) / h
    const yb = -1 + (2 * Math.min(bottom, h * 0.4)) / h
    const xl = -1 + (2 * Math.min(left, w * 0.6)) / w
    const xr = 1 - (2 * Math.min(right, w * 0.45)) / w
    // How much of the table: all of it on a wide picture (if the words take a side, the table still has the rest
    // of the room round it), on a narrow one the dealer's cards, the circle and the chips.
    // (In close on a phone, the seat's own cards and chips across it: the camera can be moved for the rest.)
    let half = reach ? Math.max(210, Math.min(reach, 210 + (aspect - 0.46) * 700)) : Math.max(300, Math.min(760, 300 + (aspect - 0.55) * 560))
    // Not sat down: every seat's circle in the picture, to choose one.
    if (this.me === null) half = Math.max(half, SEAT_R * Math.sin(SEATS[SEATS.length - 1]) + 90)
    // From the tray (or, in close, from just over the dealer's cards) to the player's chips, framed as from
    // the middle seat, then turned round the arc to the player's own (below): every seat seen from the same
    // height and distance, as a player sits at each the same.
    const z0 = reach ? DEALER[1] - CARD_H * 0.9 : TRAY.z - 30
    // (And every row of the player's own chips past the first one or two.)
    const rows = this.framedRows
    const key = `${w}x${h}:${top}:${bottom}:${rows}:${this.me}:${whole}:${reach}`
    const extra = tryExtra ?? (this.rowRoom.key === key ? this.rowRoom.extra : 0)
    const z1 = BANK_Z + (this.o.compact ? 106 : 60) + extra
    const target = new THREE.Vector3(0, 0, (z0 + z1) / 2 + 10)
    const tall = Math.min(1, Math.max(0, (1.2 - aspect) / 0.6))
    const up = T.elevation + (T.elevationTall - T.elevation) * tall
    const dir = new THREE.Vector3(0, Math.sin(up), Math.cos(up))
    const pts = [
      [-half, 0, z0], [half, 0, z0], [-half, 0, z1], [half, 0, z1], [-half * 0.8, 60, z0], [half * 0.8, 60, z0],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z))
    let lo = -1
    let hi = 1
    let west = -1
    let east = 1
    const fits = (dist: number) => {
      cam.position.copy(target).addScaledVector(dir, dist)
      cam.lookAt(target)
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      lo = Infinity
      hi = -Infinity
      west = Infinity
      east = -Infinity
      for (const p of pts) {
        const q = p.clone().project(cam)
        west = Math.min(west, q.x)
        east = Math.max(east, q.x)
        lo = Math.min(lo, q.y)
        hi = Math.max(hi, q.y)
      }
      return east - west < (xr - xl) * 0.92 && hi - lo < (yt - yb) * 0.94
    }
    let near = 300
    let far = 12000
    for (let i = 0; i < 40; i++) {
      const mid = (near + far) / 2
      if (fits(mid)) far = mid
      else near = mid
    }
    // In close, then nearer by the zoom (what is framed above fills the clear part at 1; past it, its edges
    // go off it; a phone held sideways, its own zoom). Not the whole table's picture: that has every seat in it, to choose one.
    if (reach) far /= isLandscapePhone() ? T.zoomSideways : T.zoom + (T.zoomTall - T.zoom) * tall
    fits(far)
    // Shift the lens (as a tilt-shift does) to put the table in the middle of the clear part.
    const shift = (yt + yb) / 2 - (hi + lo) / 2
    const across = (xl + xr) / 2 - (east + west) / 2
    this.framed = turn
    // The player's own seat, and any turn they gave it, from there: round the arc's middle, as the seats
    // are, at the same height and distance.
    const a = turn + this.view
    if (a) {
      const [vx, vz] = turned(a, target.x, target.z)
      target.set(vx, 0, vz)
      dir.set(Math.cos(up) * Math.sin(a), Math.sin(up), Math.cos(up) * Math.cos(a))
      cam.position.copy(target).addScaledVector(dir, far)
      cam.lookAt(target)
    }
    cam.setViewOffset(w, h, (-across * w) / 2, (shift * h) / 2, w, h)
    cam.updateMatrixWorld()
    // In close, the player's chips in no more columns than the picture has across (more rows instead, nearer
    // them): seen from the player's own view, not as they look round.
    if (this.view === 0) this.fitBank(reach && this.me !== null ? (mid: number, n: number) => {
      const room = (k: number) => {
        const x1 = mid - ((k - 1) * this.bankStep()) / 2 - CHIP_D / 2
        const x2 = mid + ((k - 1) * this.bankStep()) / 2 + CHIP_D / 2
        for (const [x, y, z] of [[x1, 0, BANK_Z], [x2, 0, BANK_Z], [x1, BANK_STACK * CHIP_T, BANK_Z + (rows - 1) * BANK_ROW], [x2, BANK_STACK * CHIP_T, BANK_Z + (rows - 1) * BANK_ROW]]) {
          const [px, pz] = turned(a, x, z)
          const q = new THREE.Vector3(px, y, pz).project(cam)
          if (q.x < xl * 0.96 || q.x > xr * 0.96) return false
        }
        return true
      }
      let k = n
      while (k > 3 && !room(k)) k--
      return k
    } : null)
    // ... and every row of them in the clear part of the picture: if the last is below it, the picture reaching
    // farther toward the player, a step at a time (worked out once for each picture and number of rows).
    if (reach && this.me !== null && this.view === 0 && this.rowRoom.key !== key) {
      const [px, pz] = turned(a, this.o.compact ? 0 : BANK_MID, BANK_Z + (rows - 1) * BANK_ROW + CHIP_D / 2)
      if (new THREE.Vector3(px, 0, pz).project(cam).y < yb + 0.03 && extra < 240) return this.frame(w, h, again, extra + 20)
      this.rowRoom = { key, extra }
    }
    // In close from a seat off the middle, the dealer's cards lie off to one side and farther off: the camera
    // stays where it is, as high as from any seat, turns its head to have them and the player's own place
    // (the circle, the cards in front of it and the chips) in the middle of the picture, as the player
    // there would, and widens the lens as far as it takes to have them all.
    if (reach && turn) {
      const near = (x: number, z: number) => {
        const [px, pz] = turned(a, x, z)
        return new THREE.Vector3(px, 0, pz)
      }
      const x0 = this.bankX0()
      const keep = [
        new THREE.Vector3(DEALER[0] - CARD_W / 2, 0, DEALER[1] - CARD_H / 2),
        new THREE.Vector3(DEALER[0] + 3 * DEALER_STEP + CARD_W / 2, 0, DEALER[1] - CARD_H / 2),
        new THREE.Vector3(DEALER[0] - CARD_W / 2, 0, DEALER[1] + CARD_H / 2),
        new THREE.Vector3(DEALER[0] + 3 * DEALER_STEP + CARD_W / 2, 0, DEALER[1] + CARD_H / 2),
        // The far end of a hand of three, laid out in front of the circle (see cardPose).
        near(-CARD_W, SEAT[1] - 51 - CARD_H + 2 * FAN[1]),
        near(CARD_W + 2 * FAN[0], SEAT[1] - 51 - CARD_H + 2 * FAN[1]),
        // Every one of the player's own chips: the first row's and the last row's ends, the whole width across.
        near(x0 - CHIP_D / 2, BANK_Z - CHIP_D / 2),
        near(x0 + (this.bankAcross() - 1) * this.bankStep() + CHIP_D / 2, BANK_Z - CHIP_D / 2),
        near(x0 - CHIP_D / 2, BANK_Z + (rows - 1) * BANK_ROW + CHIP_D / 2),
        near(x0 + (this.bankAcross() - 1) * this.bankStep() + CHIP_D / 2, BANK_Z + (rows - 1) * BANK_ROW + CHIP_D / 2),
      ]
      const box = () => {
        cam.updateProjectionMatrix()
        cam.updateMatrixWorld()
        let [x1, x2, y1, y2] = [Infinity, -Infinity, Infinity, -Infinity]
        for (const p of keep) {
          const q = p.clone().project(cam)
          x1 = Math.min(x1, q.x)
          x2 = Math.max(x2, q.x)
          y1 = Math.min(y1, q.y)
          y2 = Math.max(y2, q.y)
        }
        return { x1, x2, y1, y2 }
      }
      const upright = new THREE.Vector3(0, 1, 0)
      const aim = (axis: THREE.Vector3, angle: number) => {
        target.sub(cam.position).applyAxisAngle(axis, angle).add(cam.position)
        cam.lookAt(target)
      }
      // Turned and tilted till what it keeps is in the middle of the clear part (a few steps: each nearly there).
      for (let i = 0; i < 4; i++) {
        const b = box()
        const halfV = THREE.MathUtils.degToRad(cam.fov) / 2
        const halfH = Math.atan(Math.tan(halfV) * cam.aspect)
        aim(upright, -((b.x1 + b.x2) / 2 - (xl + xr) / 2) * halfH)
        cam.updateMatrixWorld()
        const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0)
        aim(right, ((b.y1 + b.y2) / 2 - (yb + yt) / 2) * halfV)
      }
      const fit = () => {
        const b = box()
        return b.x1 > xl * 0.94 && b.x2 < xr * 0.94 && b.y2 < yt - 0.06 && b.y1 > yb + 0.04
      }
      if (!fit()) {
        let short = T.fov
        let enough = T.fov + 50
        for (let i = 0; i < 20; i++) {
          cam.fov = (short + enough) / 2
          if (fit()) enough = cam.fov
          else short = cam.fov
        }
        cam.fov = enough
      }
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
    }
    // Moved with the device's lean, to the side that rose, still looking at the same point: the table seen
    // a little from that side, as through a window.
    const { x: lx, y: ly } = this.leaning
    if (lx || ly) {
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0)
      const above = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
      cam.position.addScaledVector(right, -lx * T.lean).addScaledVector(above, ly * T.lean)
      cam.lookAt(target)
      cam.updateMatrixWorld()
    }
    cam.setViewOffset(w, h, (-across * w) / 2, (shift * h) / 2, w, h)
    cam.updateMatrixWorld()
    if (this.glide) this.glide.to = { pos: cam.position.clone(), quat: cam.quaternion.clone(), off: [cam.view!.offsetX, cam.view!.offsetY], fov: cam.fov }
    this.glideTo(w, h)
    // Framed for one number of rows, laid out in another (the columns changed): framed again, once.
    if (!again && this.me !== null && this.bankRows() !== rows) {
      this.framedRows = this.bankRows()
      this.frame(w, h, true)
    }
  }

  /**
   * Partway from where the camera was when the seat changed to where frame has just put it: round the
   * arc's middle (its angle, distance and height each eased from the one to the other, so it swings round
   * the table rather than cutting across it), turning as it goes.
   */
  private glideTo(w: number, h: number) {
    const g = this.glide
    if (!g?.to) return
    const to = g.to
    const t = Math.min(1, (performance.now() - g.t0) / GLIDE_MS)
    const k = ease(t)
    const cam = this.camera
    const polar = (p: THREE.Vector3) => ({ a: Math.atan2(p.x, p.z - ARC_Z), r: Math.hypot(p.x, p.z - ARC_Z), y: p.y })
    const a = polar(g.pos)
    const b = polar(to.pos)
    const angle = a.a + lerpAngle(0, b.a - a.a, k)
    const r = a.r + (b.r - a.r) * k
    if (t >= 1) cam.position.copy(to.pos)
    else cam.position.set(Math.sin(angle) * r, a.y + (b.y - a.y) * k, ARC_Z + Math.cos(angle) * r)
    cam.quaternion.slerpQuaternions(g.quat, to.quat, k)
    cam.fov = g.fov + (to.fov - g.fov) * k
    cam.setViewOffset(w, h, g.off[0] + (to.off[0] - g.off[0]) * k, g.off[1] + (to.off[1] - g.off[1]) * k, w, h)
    cam.updateMatrixWorld()
    if (t >= 1) this.glide = null
  }

  /** The seats offered to sit at (or move to): their circles lit (see OFFER_RING). */
  offer(seats: number[]) {
    this.rings.forEach((r, s) => (r.visible = seats.includes(s)))
    this.post.glowing = this.rings.filter((r) => r.visible)
    this.dirty = true
  }

  /** The offered seat whose circle is at a point on the page (CSS px), if any. */
  pickSeat(px: number, py: number): number | null {
    const r = this.canvas.getBoundingClientRect()
    let best: number | null = null
    let bestD = Infinity
    this.rings.forEach((ring, s) => {
      if (!ring.visible) return
      const [x, z] = onArc(SEATS[s], SEAT_R)
      const c = this.v.set(x, 0, z).project(this.camera)
      const cx = r.left + ((c.x + 1) / 2) * r.width
      const cy = r.top + ((1 - c.y) / 2) * r.height
      const e = this.v.set(x + OFFER_RING[1], 0, z).project(this.camera)
      const rad = Math.max(22, Math.hypot(r.left + ((e.x + 1) / 2) * r.width - cx, r.top + ((1 - e.y) / 2) * r.height - cy) * 1.25)
      const d = Math.hypot(px - cx, py - cy)
      if (d < rad && d < bestD) {
        bestD = d
        best = s
      }
    })
    return best
  }

  /** Turns the camera round the table from where it is, as the player drags (radians), no further than LOOK_TURN. */
  look(turn: number) {
    const f = this.framed
    this.view = Math.max(-LOOK_TURN - f, Math.min(LOOK_TURN - f, this.view + turn))
    this.viewBack = false
    this.frame(this.size.w, this.size.h)
    this.dirty = true
  }

  /** Back to the player's own view (`now`: at once, not moving there). */
  lookBack(now = false) {
    if (now) {
      this.view = 0
      this.viewBack = false
      this.frame(this.size.w, this.size.h)
      this.dirty = true
    } else this.viewBack = true
  }

  /** The camera is somewhere the player moved it, not their own view. */
  get looking() {
    return !this.viewBack && this.view !== 0
  }

  // Where things go on the table.

  /** The picture is taken from this seat now (null: from the middle, the whole table). */
  setSeat(s: number | null) {
    if (s === this.me) return
    // From where it is now (once there is a picture: not as the table first opens).
    if (this.compiled && !this.o.still) this.glide = this.glideFrom()
    this.me = s
    this.view = 0
    this.viewBack = false
    this.frame(this.size.w, this.size.h)
    this.dirty = true
  }

  /** A glide from where the camera is now (see glideTo). */
  private glideFrom() {
    const cam = this.camera
    return { pos: cam.position.clone(), quat: cam.quaternion.clone(), off: [cam.view?.offsetX ?? 0, cam.view?.offsetY ?? 0] as [number, number], fov: cam.fov, t0: performance.now() }
  }

  /** The picture taken again, as the `whole` option (or the insets) now have it; `glide`: gliding there. */
  refit(glide = false) {
    if (glide && this.compiled && !this.o.still && !this.glide) this.glide = this.glideFrom()
    this.frame(this.size.w, this.size.h)
    this.dirty = true
  }

  private handX(j: number, n: number) {
    return SEAT[0] + (j - (n - 1) / 2) * HAND_GAP
  }

  /** A card's place: in the dealer's row, or fanned up from a hand's circle at seat s (a doubled card sideways). */
  private cardPose(t: TableCard, i: number, s: number, hand: number, n: number): Pose {
    const flip = t.up ? 0 : Math.PI
    const y = CARD_T / 2 + 0.2 + i * 0.85
    if (s < 0) return { x: DEALER[0] + i * DEALER_STEP, y, z: DEALER[1], yaw: 0, flip }
    const x = this.handX(hand, n) - 8 + i * FAN[0] + (t.sideways ? 10 : 0)
    const z = SEAT[1] - 47 - CARD_H / 2 - 4 + i * FAN[1] + (t.sideways ? -14 : 0)
    const [wx, wz] = turned(SEATS[s], x, z)
    return { x: wx, y, z: wz, yaw: (t.sideways ? Math.PI / 2 : 0) + SEATS[s], flip }
  }

  /** Where each stack of chips stands: '<seat>/<kind>:<hand>:<part>' (see apply). */
  private stackAt(key: string, n: number): [number, number] {
    const [seat, rest] = key.split('/')
    const [kind, j, part] = rest.split(':')
    const hx = this.handX(Number(j ?? 0), n)
    let at: [number, number]
    switch (kind) {
      case 'stake':
        at = [hx + (part === 'a' ? -23 : part === 'b' ? 23 : 0), SEAT[1]]
        break
      case 'win':
        at = [hx + (part === 'd' ? 68 : 46), SEAT[1] + 8]
        break
      case 'ins':
        at = [-72, ARC_Z + 432]
        break
      case 'insw':
        at = [-116, ARC_Z + 430]
        break
      default: {
        // The player's own: column j of the row by the armrest.
        const col = Number(j)
        const across = this.bankAcross()
        at = [this.bankX0() + (col % across) * this.bankStep(), BANK_Z + Math.floor(col / across) * BANK_ROW]
      }
    }
    return turned(SEATS[Number(seat)], ...at)
  }

  /** Columns in each row of the player's own chips (see BANK_COLS). */
  private bankAcross() {
    return Math.min(this.o.compact ? BANK_COLS_COMPACT : BANK_COLS, this.bankFit)
  }

  /** The first column's x. */
  private bankX0() {
    return (this.o.compact ? 0 : BANK_MID) - ((this.bankAcross() - 1) * this.bankStep()) / 2
  }

  private bankStep() {
    return this.o.compact ? BANK_STEP_COMPACT : BANK_STEP
  }

  /** The rows of the player's own chips (never more than BANK_ROWS: see tick). */
  private bankRows() {
    if (this.me === null) return 1
    return Math.min(BANK_ROWS, Math.max(1, Math.ceil(this.bankColumns(this.me) / this.bankAcross())))
  }

  /** The places a seat's own stacks take, up to the last one used. */
  private bankColumns(s: number) {
    let n = 0
    for (const [k, list] of this.chips) if (list.length && k.startsWith(`${s}/bank:`)) n = Math.max(n, Number(k.slice(k.indexOf(':') + 1)) + 1)
    return n
  }

  /**
   * The columns the picture has room for (`fit`, for a row centred at mid and the most there may be; null: as
   * many as there may be): if that changes, every player's chips moved to their places at once.
   */
  private fitBank(fit: ((x0: number, n: number) => number) | null) {
    const k = fit ? fit(this.o.compact ? 0 : BANK_MID, this.o.compact ? BANK_COLS_COMPACT : BANK_COLS) : Infinity
    const was = this.bankAcross()
    this.bankFit = k
    if (this.bankAcross() === was) return
    const now = performance.now()
    for (const [key, list] of this.chips) if (key.includes('/bank') && list.length) this.restack(key, list, 1, now, true)
    this.dirty = true
  }

  /** The number of hands at a seat, in what is shown. */
  private handsAt(s: number) {
    return this.snap?.seats[s]?.hands.length ?? 1
  }

  /** Chip k of tube i in the dealer's tray, on its edge, turned `yaw` about its own axis. */
  private tubePose(i: number, k: number, yaw = this.rnd() * Math.PI * 2): Pose {
    return { ...tubeSlot(i, k), yaw, flip: Math.PI / 2 }
  }

  /** The tube of this value to take from (the fullest) or to put into (the emptiest). */
  private tube(chip: Chip, take: boolean) {
    let best = -1
    TRAY_TUBES.forEach((c, i) => {
      if (c !== chip) return
      const n = this.tubes[i].length
      if (best < 0 || (take ? n > this.tubes[best].length : n < this.tubes[best].length)) best = i
    })
    return best
  }

  private trayHas(chip: Chip) {
    return TRAY_TUBES.reduce((s, c, i) => s + (c === chip ? this.tubes[i].length : 0), 0)
  }

  /**
   * A chip out of the tray, off the front of its tube. A tray run out of these is filled first: a
   * rack's worth brought from behind the table and dropped into its tubes, quickly.
   */
  private takeTray(chip: Chip, t0: number, instant: boolean): ChipObj {
    // The tray has no tube for the chips from $5K up: they are brought from behind the table.
    if (!TRAY_TUBES.includes(chip)) return this.newChip(chip, { ...this.backstageMid(), yaw: this.rnd() * Math.PI * 2 })
    if (this.trayHas(chip) < 2) this.fillTray(chip, t0, instant)
    const i = this.tube(chip, true)
    return this.tubes[i].pop() ?? this.newChip(chip, this.tubePose(i, 0))
  }

  /** Into the tray, to the front of its tube (a full tube emptied by half first: the dealer sends the surplus away). */
  private toTray(c: ChipObj, t0: number, instant: boolean) {
    // (And taken away behind it.)
    if (!TRAY_TUBES.includes(c.chip)) {
      this.flying.push(c)
      this.moveChip(c, { ...this.backstageMid(), yaw: c.pose.yaw }, t0, 420, 50, () => (this.flying = this.flying.filter((f) => f !== c)), instant)
      return
    }
    const i = this.tube(c.chip, false)
    const list = this.tubes[i]
    if (list.length >= TUBE_HOLDS) this.creditTray(i, t0, instant)
    list.push(c)
    this.moveChip(c, this.tubePose(i, list.length - 1, c.pose.yaw), t0, 420, 50, undefined, instant)
  }

  /** Where chips come from and go to behind the table, out of the picture (a fill or a credit). */
  private backstage(i: number): Pose {
    const s = tubeSlot(i, 0)
    return { x: s.x, y: 220, z: TRAY.z - TRAY.d / 2 - 320, yaw: 0, flip: Math.PI / 2 }
  }

  /** Behind the table, in line with the tray's middle. */
  private backstageMid(): Pose {
    return { x: TRAY.x, y: 220, z: TRAY.z - TRAY.d / 2 - 320, yaw: 0, flip: Math.PI / 2 }
  }

  private fillTray(chip: Chip, t0: number, instant: boolean) {
    let k = 0
    TRAY_TUBES.forEach((c, i) => {
      if (c !== chip) return
      const list = this.tubes[i]
      const want = Math.floor(TUBE_HOLDS * 0.8)
      while (list.length < want) {
        const c = this.newChip(chip, { ...this.backstage(i), yaw: this.rnd() * Math.PI * 2 })
        list.push(c)
        this.moveChip(c, this.tubePose(i, list.length - 1, c.pose.yaw), t0 + k++ * 9, 300, 30, undefined, instant)
      }
    })
    if (!instant && this.o.sound !== false) {
      for (const d of [180, 330]) chipSound(3, Math.max(0, t0 - performance.now()) + d)
    }
  }

  private creditTray(i: number, t0: number, instant: boolean) {
    const list = this.tubes[i]
    const away = list.splice(Math.floor(TUBE_HOLDS / 2))
    away.reverse().forEach((c, k) => {
      this.flying.push(c)
      this.moveChip(c, this.backstage(i), t0 + k * 9, 300, 30, () => (this.flying = this.flying.filter((f) => f !== c)), instant)
    })
  }

  // Each player's own chips, in stacks of one value each ('<seat>/bank:<column>').

  private bankStacks(s: number, chip: Chip) {
    return [...this.chips].filter(([k, list]) => k.startsWith(`${s}/bank`) && list.length && list[0].chip === chip)
  }

  /** A player's stacks by value, each value's in the order the table keeps them. */
  private bankByValue(s: number) {
    const by = new Map<Chip, [string, ChipObj[]][]>()
    for (const [k, list] of this.chips) {
      if (!k.startsWith(`${s}/bank`) || !list.length) continue
      const of = by.get(list[0].chip)
      if (of) of.push([k, list])
      else by.set(list[0].chip, [[k, list]])
    }
    return by
  }

  private bankCount(s: number) {
    let n = 0
    for (const [k, list] of this.chips) if (k.startsWith(`${s}/bank`)) n += list.length
    return n
  }

  private bankSum(s: number) {
    let n = 0
    for (const [k, list] of this.chips) if (k.startsWith(`${s}/bank`)) for (const c of list) n += c.chip
    return n
  }

  /** Onto the player's stacks: one of its value with room, or a new one in the first free place. */
  private toBank(s: number, c: ChipObj, t0: number, instant: boolean) {
    let entry = this.bankStacks(s, c.chip).find(([, list]) => list.length < BANK_STACK)
    if (!entry) {
      let col = 0
      while (this.chips.has(`${s}/bank:${col}`)) col++
      entry = [`${s}/bank:${col}`, []]
      this.chips.set(entry[0], entry[1])
    }
    entry[1].push(c)
    this.restack(entry[0], entry[1], 1, t0, instant, c)
  }

  /**
   * `amount` from the player's stacks, largest chips first. Short of a value, they hand the dealer
   * the next chip up and get it back in smaller ones (change), and bet from those once they are down:
   * the chips, and how long after t0 they may leave (ms).
   */
  private fromBank(s: number, amount: number, t0: number, instant: boolean): { chips: ChipObj[]; lead: number } {
    const chips: ChipObj[] = []
    let left = amount
    let lead = 0
    // The player's stacks of each value, in their order, read once (and again after change, which adds to them):
    // a chip is taken off the top of the last of its value. Each value as many at once as fit, largest first, so the
    // work is the chips taken and a step a value, however much is bet (all in, to the limit).
    let stacks = this.bankByValue(s)
    const take = (v: Chip) => {
      const of = stacks.get(v)!
      const [key, list] = of[of.length - 1]
      const c = list.pop()!
      if (!list.length) {
        this.chips.delete(key)
        of.pop()
      }
      return c
    }
    const count = (v: Chip) => (stacks.get(v) ?? []).reduce((n, [, list]) => n + list.length, 0)
    // At most once a value: change is always into smaller ones.
    for (let round = 0; left > 0 && round <= CHIPS.length; round++) {
      for (let i = CHIPS.length - 1; i >= 0 && left > 0; i--) {
        const v = CHIPS[i]
        const n = Math.min(count(v), Math.floor(left / v))
        for (let k = 0; k < n; k++) chips.push(take(v))
        left -= n * v
      }
      if (left <= 0) break
      const big = CHIPS.find((v) => v > left && count(v) > 0)
      if (!big) break
      // The dealer takes it and counts back its worth: what is still to bet in chips that make it, the rest as large as fit.
      const c = take(big)
      const t = t0 + lead
      this.toTray(c, t, instant)
      const back = [...chipsFor(big - left), ...chipsFor(left)]
      back.forEach((v, k) => this.toBank(s, this.takeTray(v, t + 320, instant), t + 320 + spread(k, back.length), instant))
      lead += 320 + chipsMs(back.length)
      stacks = this.bankByValue(s)
    }
    // (Only if the stacks were short of the bankroll, which they never are.)
    for (const v of chipsFor(left)) chips.push(this.newChip(v, this.bankTop(s, v)))
    return { chips, lead: instant ? 0 : lead }
  }

  /**
   * The chip under a point of the page (CSS px), of those the player may touch before the deal: their
   * own stacks (`bank`, a chip of that value to bet) and the stack on their circle (`bet`, its top chip).
   */
  pick(px: number, py: number): { chip: Chip; from: 'bank' | 'bet' } | null {
    const me = this.me
    if (me === null) return null
    const r = this.canvas.getBoundingClientRect()
    const at = (x: number, y: number, z: number) => {
      const q = this.v.set(x, y, z).project(this.camera)
      return [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height]
    }
    let best: { chip: Chip; from: 'bank' | 'bet' } | null = null
    let bestD = Infinity
    for (const [key, list] of this.chips) {
      const from = key.startsWith(`${me}/bank`) ? 'bank' : key === `${me}/stake:0` ? 'bet' : null
      if (!from || !list.length) continue
      const [x, z] = this.stackAt(key, this.handsAt(me))
      const h = list.length * (CHIP_T + 0.04)
      const [ax, ay] = at(x, 0, z)
      const [bx, by] = at(x, h, z)
      const [ex, ey] = at(x + CHIP_D / 2, h, z)
      // A chip's half-width, and never less than a fingertip's.
      const rad = Math.max(22, Math.hypot(ex - bx, ey - by) * 1.15)
      // From the point to the stack's axis on the picture, within a chip's half-width.
      const dx = bx - ax
      const dy = by - ay
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)))
      const d = Math.hypot(px - (ax + dx * t), py - (ay + dy * t))
      if (d < rad && d < bestD) {
        bestD = d
        best = { chip: list[list.length - 1].chip, from }
      }
    }
    return best
  }

  // A card's way across the table.

  /** A card face down on the shoe's middle line, its middle at (y, z) of the shoe's own space, leaning back by `tilt`. */
  private inShoe(y: number, z: number, tilt: number): Pose {
    // (Its pose's height leaves out the lift placeCardMesh gives a card face down, onto its edges.)
    return { x: SHOE.x + z * Math.sin(SHOE.turn), y: y - 0.5, z: SHOE.z + z * Math.cos(SHOE.turn), yaw: SHOE.turn, flip: Math.PI, tilt }
  }

  /**
   * A card dealt from the shoe to `to`: drawn out from the front of the cards in it (see drawOut), then
   * across the felt by the clearest of a few ways (see route), each leaving the shoe straight ahead, as the
   * card came out of it, and bending round to its place. Off the shoe's own speed, it slows to a stop there;
   * a card dealt face up is turned over on the way, the last part of it. Its way, for the move's time from
   * 0 to 1; how long that takes (ms); and how long it is across the felt (ms).
   */
  private dealPath(to: Pose): { path: (t: number) => Pose; dur: number; flight: number } {
    const out = drawOut.at(1)
    const e = this.inShoe(out.y, out.z, out.tilt)
    const ahead: XZ = [-Math.sin(SHOE.turn), -Math.cos(SHOE.turn)]
    const p0: XZ = [e.x, e.z]
    const p3: XZ = [to.x, to.z]
    const span = Math.hypot(p3[0] - p0[0], p3[1] - p0[1])
    // Drawn eased in (from still), it leaves the shoe this fast (mm/ms).
    const v0 = (2 * drawOut.way) / DRAW_MS
    const tilt = e.tilt ?? 0
    const ways: { fly: (u: number) => Pose; ms: number; extra: number }[] = []
    for (const a of [0.08, 0.16, 0.26, 0.38, 0.5, 0.65, 0.8]) {
      for (const b of [0.15, 0.4]) {
        const p1: XZ = [p0[0] + ahead[0] * a * span, p0[1] + ahead[1] * a * span]
        const p2: XZ = [p3[0] + (p1[0] - p3[0]) * b, p3[1] + (p1[1] - p3[1]) * b]
        const way = bezier(p0, p1, p2, p3)
        const ms = Math.min(DEAL_MS[1], Math.max(DEAL_MS[0], 220 + way.length * 0.36))
        // How far along at time u: off at the shoe's speed, to a stop (a cubic Hermite curve).
        const m0 = Math.min(2.5, (v0 * ms) / way.length)
        const fly = (u: number): Pose => {
          const q = (u * u * u - 2 * u * u + u) * m0 + (3 * u * u - 2 * u * u * u)
          const [x, z] = way.at(q)
          // Its back end off the lip, it lies flat on the felt.
          const flat = smooth(0, 0.07, q)
          return {
            x,
            y: e.y + (to.y - e.y) * flat + DEAL_LIFT * Math.sin(Math.PI * q),
            z,
            yaw: lerpAngle(e.yaw, to.yaw, smooth(0.05, 0.85, q)),
            flip: e.flip + (to.flip - e.flip) * smooth(0.42, 0.96, u),
            tilt: tilt * (1 - flat),
          }
        }
        ways.push({ fly, ms, extra: way.length - span })
      }
    }
    const best = this.route(ways, true)
    const dur = DRAW_MS + best.ms
    const path = (t: number): Pose => {
      const ms = t * dur
      if (ms >= DRAW_MS) return best.fly((ms - DRAW_MS) / best.ms)
      const s = ms / DRAW_MS
      const d = drawOut.at(s * s)
      return this.inShoe(d.y, d.z, d.tilt)
    }
    return { path, dur, flight: best.ms }
  }

  /**
   * A used card from where it lies (`from`) into the discard holder, onto the n cards in it: picked up and
   * turned face down, carried by the clearest of a few ways (see route), rising as it nears the holder to
   * go over its walls, and lowered into it. Its way, for the move's time from 0 to 1.
   */
  private discardPath(from: Pose, n: number): (t: number) => Pose {
    const hold: XZ = [DISCARD.x, DISCARD.z]
    const land = this.discard.top(n).y + CARD_T / 2
    const over = DISCARD_RIM + 5
    const p0: XZ = [from.x, from.z]
    const span = Math.max(1, Math.hypot(hold[0] - p0[0], hold[1] - p0[1]))
    const dir: XZ = [(hold[0] - p0[0]) / span, (hold[1] - p0[1]) / span]
    const carry = DISCARD_CARRY_MS / (DISCARD_CARRY_MS + DISCARD_DROP_MS)
    // Lowered from just before it is still over the holder (by the time it is below their top, within a mm of its middle).
    const lower = carry * 0.8
    const ways: { fly: (u: number) => Pose; extra: number }[] = []
    // Each way turning it over as it is picked up, or once it is on its way (up on its edge as it turns,
    // it may otherwise stand up into the page's things at the picture's edge).
    for (const turn of [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2]) {
      for (const [k, f0, f1] of [0.3, 0.55].flatMap((k) => [[k, 0.12, 0.5], [k, 0.32, 0.7], [k, 0.55, 0.9]])) {
        const c = Math.cos(turn)
        const s = Math.sin(turn)
        const p1: XZ = [p0[0] + (dir[0] * c - dir[1] * s) * k * span, p0[1] + (dir[0] * s + dir[1] * c) * k * span]
        const p2: XZ = [hold[0] + (p1[0] - hold[0]) * 0.25, hold[1] + (p1[1] - hold[1]) * 0.25]
        const way = bezier(p0, p1, p2, hold)
        // Where on its way it starts to rise, and where it is over the walls.
        let rise = 0
        let clear = 1
        for (let i = 0; i <= 64; i++) {
          const [x, z] = way.at(i / 64)
          const d = Math.hypot(x - hold[0], z - hold[1])
          if (d <= DISCARD_CLEAR) {
            clear = i / 64
            break
          }
          if (d > DISCARD_RISE) rise = i / 64
        }
        clear = Math.max(clear, 0.3)
        rise = Math.max(0, Math.min(rise, clear - 0.25))
        const fly = (u: number): Pose => {
          const drop = u > lower ? (land - over) * ease((u - lower) / (1 - lower)) : 0
          if (u >= carry) return { x: hold[0], y: over + drop, z: hold[1], yaw: DISCARD.turn, flip: Math.PI }
          const q = ease(u / carry)
          const [x, z] = way.at(q)
          const base = from.y + DISCARD_PICK * smooth(0, 0.15, q)
          return {
            x,
            y: base + (over - base) * smooth(rise, clear, q) + drop,
            z,
            yaw: lerpAngle(from.yaw, DISCARD.turn, smooth(0.1, 0.9, q)),
            flip: from.flip + (Math.PI - from.flip) * smooth(f0, f1, q),
          }
        }
        ways.push({ fly, extra: way.length - span })
      }
    }
    return this.route(ways, false).fly
  }

  /**
   * The clearest of a card's ways across the table (each its poses for its time from 0 to 1): the one
   * least under the page's own things at the picture's edges (its insets), going least far round, and
   * through nothing on the table (the tray, the limit sign, stacks of chips, and for a dealt card the discard
   * holder).
   */
  private route<T extends { fly: (u: number) => Pose; extra: number }>(ways: T[], dealing: boolean): T {
    const { w, h } = this.size
    const o = this.o.insets
    const ins = (typeof o === 'function' ? o(w, h) : o) ?? {}
    const top = Math.min(ins.top ?? 0, h * 0.3)
    const bottom = Math.min(ins.bottom ?? 0, h * 0.4)
    const left = Math.min(ins.left ?? 0, w * 0.6)
    const right = Math.min(ins.right ?? 0, w * 0.45)
    const boxes: [number, number, number, number, number][] = [
      [TRAY.x - TRAY.w / 2, TRAY.x + TRAY.w / 2, TRAY.z - TRAY.d / 2, TRAY.z + TRAY.d / 2, TRAY.h + CHIP_D],
      [SIGN.x - 55, SIGN.x + 55, SIGN.z - 45, SIGN.z + 30, 85],
    ]
    if (dealing) boxes.push([DISCARD.x - 70, DISCARD.x + 70, DISCARD.z - 70, DISCARD.z + 70, DISCARD_RIM])
    const stacks: [number, number, number][] = []
    for (const list of this.chips.values()) {
      if (!list.length) continue
      const p = list[0].move?.to ?? list[0].pose
      stacks.push([p.x, p.z, list.length * (CHIP_T + 0.04)])
    }
    // A card's half-width, round its middle, to keep clear of things by.
    const r = CARD_W / 2 + 4
    const under = (x0: number, x1: number, y0: number, y1: number) => {
      const a = (lo: number, hi: number, a0: number, a1: number) => Math.max(0, Math.min(hi, a1) - Math.max(lo, a0))
      return a(0, top, y0, y1) * (x1 - x0) + a(h - bottom, h, y0, y1) * (x1 - x0) + a(0, left, x0, x1) * (y1 - y0) + a(w - right, w, x0, x1) * (y1 - y0)
    }
    let best = ways[0]
    let least = Infinity
    for (const way of ways) {
      let cost = way.extra * ROUTE_DETOUR
      for (let i = 1; i <= ROUTE_STEPS; i++) {
        const p = way.fly(i / ROUTE_STEPS)
        // From its lowest to its highest: on its edge while turning over (risen by half its width, see cardAt,
        // and standing as high again), or an end raised.
        const high = p.y + Math.abs(Math.sin(p.flip)) * CARD_W + Math.abs(Math.sin(p.tilt ?? 0)) * (CARD_H / 2)
        let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
        for (const [dx, y, dz] of [[-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1], [-1, 1, 0], [1, 1, 0], [0, 1, -1], [0, 1, 1]]) {
          const q = this.v.set(p.x + (dx * CARD_H) / 2, y ? high : p.y, p.z + (dz * CARD_H) / 2).project(this.camera)
          const sx = ((q.x + 1) / 2) * w
          const sy = ((1 - q.y) / 2) * h
          x0 = Math.min(x0, sx)
          x1 = Math.max(x1, sx)
          y0 = Math.min(y0, sy)
          y1 = Math.max(y1, sy)
        }
        // Only what is in the picture.
        ;[x0, x1, y0, y1] = [Math.max(0, x0), Math.min(w, x1), Math.max(0, y0), Math.min(h, y1)]
        if (x1 > x0 && y1 > y0) cost += under(x0, x1, y0, y1)
        const low = p.y - 2
        for (const [bx0, bx1, bz0, bz1, bh] of boxes) if (low < bh && p.x > bx0 - r && p.x < bx1 + r && p.z > bz0 - r && p.z < bz1 + r) cost += ROUTE_HIT
        for (const [sx, sz, sh] of stacks) if (low < sh && Math.hypot(p.x - sx, p.z - sz) < CHIP_D / 2 + r) cost += ROUTE_HIT
      }
      if (cost < least) {
        least = cost
        best = way
      }
    }
    return best
  }

  // Playing the log.

  /** Steps to play, after any still playing. */
  play(events: TableEvent[]) {
    // Chips put on or taken off the circle go at once, however fast they come, each in the air with the others.
    const quick = (e: TableEvent) => e.kind === 'bet' || e.kind === 'unbet'
    if (!this.queue.length && events.every(quick) && (!this.playing || quick(this.playing.e))) {
      const now = performance.now()
      for (const e of events) {
        this.o.onStep?.(e)
        const until = now + this.apply(e, now, false)
        this.playing = { e, until: Math.max(until, this.playing?.until ?? 0) }
      }
      return
    }
    this.queue.push(...events)
    if (!this.playing) this.advance(performance.now())
  }

  /** Shows a table at once, with nothing moving (a page coming back to a game). */
  show(snap: Snap) {
    this.queue = []
    this.playing = null
    this.apply({ kind: 'clear', snap }, performance.now(), true)
  }

  /** What is still being shown, shown at once as it ends (the player starting the next round): the page told each step, then that all is shown. */
  skip() {
    const last = this.queue.at(-1) ?? this.playing?.e
    if (!last) return
    for (const e of this.queue) this.o.onStep?.(e)
    // (Nor heard: the sounds still to come with it.)
    hush()
    this.land()
    this.show(last.snap)
    this.o.onIdle?.()
  }

  /** Every card and chip on its way put down where it was going, at once. */
  private land() {
    // (Twice: a move's end may send it on again, a chip sent away behind the table.)
    for (let pass = 0; pass < 2; pass++) {
      for (const list of this.chips.values()) for (const c of list) this.stepChip(c, Infinity)
      for (const c of [...this.flying]) this.stepChip(c, Infinity)
      for (const list of this.tubes) for (const c of list) this.stepChip(c, Infinity)
      for (const c of this.cards.values()) this.stepCard(c, Infinity)
    }
    this.dirty = true
  }

  /** Only chips going on or off the circle are moving (more of them may come at once: see play). */
  get betting() {
    const k = this.playing?.e.kind
    return !this.queue.length && (!k || k === 'bet' || k === 'unbet')
  }

  get busy() {
    return !!this.playing || this.queue.length > 0
  }

  private advance(now: number) {
    const e = this.queue.shift()
    if (!e) {
      this.playing = null
      // (Each player's stacks always add up to their bankroll; were they ever not, they are stacked afresh.)
      this.snap?.seats.forEach((seat, s) => {
        if (seat && this.bankSum(s) !== seat.bankroll) {
          console.warn('card room: the stacks were off the bankroll', s, this.bankSum(s), seat.bankroll)
          this.setBank(s, seat.bankroll)
        }
      })
      this.o.onIdle?.()
      return
    }
    this.o.onStep?.(e)
    const dur = this.apply(e, now, false)
    this.playing = { e, until: now + dur }
  }

  /** Moves what is shown to snapshot e.snap; how long that takes (ms). */
  private apply(e: TableEvent, now: number, instant: boolean): number {
    const prev = this.snap
    const snap = e.snap
    this.snap = snap
    let end = 0
    const at = (delay: number, dur: number) => {
      end = Math.max(end, delay + dur)
      return now + delay
    }
    const pause = e.kind === 'collect' ? 750 : e.kind === 'settle' ? 300 : e.kind === 'flip' ? 120 : 0

    // Cards.
    const want = new Map<number, Pose>()
    const cardsOf = new Map<number, TableCard>()
    snap.dealer.forEach((t, i) => {
      want.set(t.card.id, this.cardPose(t, i, -1, 0, 0))
      cardsOf.set(t.card.id, t)
    })
    snap.seats.forEach((seat, s) =>
      seat?.hands.forEach((h, j) =>
        h.cards.forEach((t, i) => {
          want.set(t.card.id, this.cardPose(t, i, s, j, seat.hands.length))
          cardsOf.set(t.card.id, t)
        }),
      ),
    )
    // Used cards to the discard holder, as a dealer gathers them: the players' from the dealer's right
    // round to their left, each hand's from its top card down (so none is drawn out from under another),
    // then the dealer's own; each onto the one before.
    const gathered = new Map<number, number>()
    prev?.seats.forEach((seat, s) => seat?.hands.forEach((h, j) => h.cards.forEach((t, i) => gathered.set(t.card.id, s * 1000 + j * 100 + 99 - i))))
    prev?.dealer.forEach((t, i) => gathered.set(t.card.id, 9000 + 99 - i))
    const leaving = [...this.cards.values()].filter((c) => !want.has(c.id) && !c.leaving)
    leaving.sort((a, b) => (gathered.get(a.id) ?? 1e4) - (gathered.get(b.id) ?? 1e4))
    leaving.forEach((c, i) => {
      c.leaving = true
      const n = this.piling++
      const first = i === 0
      const landed = () => {
        this.removeCard(c.id)
        // The pile one card higher as the card comes to rest on it.
        this.discard.setDiscards(++this.piled)
        if (first && !instant && this.o.sound !== false) cardSound('play')
      }
      if (instant) return this.moveCard(c, this.discardPose(n), now, 0, 0, landed, true)
      const dur = DISCARD_CARRY_MS + DISCARD_DROP_MS
      this.moveCard(c, this.discardPose(n), at(80 + i * DISCARD_GAP, dur), dur, 0, landed, false, this.discardPath(c.pose, n))
    })
    // Cards out of the shoe: each hidden in it till drawn, the cards left in it one fewer as it is (see tick).
    // While more cards follow, the next is drawn as this one is on its way (see DEAL_OVERLAP).
    const more = e.kind === 'card' && this.queue[0]?.kind === 'card'
    if (instant) this.draws = []
    let dealt = 0
    for (const [id, to] of want) {
      let c = this.cards.get(id)
      const t = cardsOf.get(id)!
      if (!c) {
        if (instant) {
          this.addCard(t, to)
          continue
        }
        const { path, dur, flight } = this.dealPath(to)
        const delay = dealt * (DRAW_MS + 80)
        c = this.addCard(t, path(0))
        c.hidden = now + delay
        c.mesh.visible = false
        this.moveCard(c, to, now + delay, dur, 0, undefined, false, path)
        at(delay, more ? DRAW_MS + flight * DEAL_OVERLAP : dur)
        this.draws.push(now + delay)
        // As it comes down at its place, not as it is drawn (the clip's attack a little before: see LAND_LEAD_MS).
        if (this.o.sound !== false) cardSound('deal', delay + dur - LAND_LEAD_MS)
        dealt++
        continue
      }
      // A card dealt face down is known only once it is turned (online: see blackjack.ts, hidden).
      if (c.card.rank !== t.card.rank || c.card.suit !== t.card.suit) {
        c.card = t.card
        ;(c.mesh.material as THREE.Material[])[0] = faceMaterial(t.card)
      }
      const p = c.pose
      const target = c.move?.to ?? p
      if (Math.abs(target.x - to.x) + Math.abs(target.z - to.z) + Math.abs(target.y - to.y) > 0.01 || Math.abs(target.flip - to.flip) > 0.01) {
        const flipping = Math.abs(target.flip - to.flip) > 0.01
        if (flipping && this.o.sound !== false && !instant) cardSound('flip', pause + 150)
        this.moveCard(c, to, at(pause, flipping ? 520 : 380), flipping ? 520 : 380, flipping ? 8 : 14, undefined, instant)
      }
    }
    // The holder as the table has it once every card is in (emptied for a new shoe).
    const settle = () => {
      this.piled = this.piling = snap.discards
      this.discard.setDiscards(snap.discards)
    }
    if (instant) settle()
    else if (e.kind === 'clear' || e.kind === 'shuffle') window.setTimeout(settle, end)
    // The shoe: what is neither out on the table nor in the discards (a new shoe once shuffled).
    const out = snap.dealer.length + snap.seats.reduce((a, s) => a + (s?.hands.reduce((b, h) => b + h.cards.length, 0) ?? 0), 0)
    this.shoeLeft = SHOE_CARDS - snap.discards - out
    this.showShoe(now)

    // Chips: each seat's, keyed '<seat>/<what>'.
    const stacks = new Map<string, number>()
    snap.seats.forEach((seat, s) => {
      if (!seat) return
      seat.hands.forEach((h, j) => {
        if (h.doubled) {
          stacks.set(`${s}/stake:${j}:a`, h.stake / 2)
          stacks.set(`${s}/stake:${j}:b`, h.stake / 2)
        } else stacks.set(`${s}/stake:${j}`, h.stake)
        stacks.set(`${s}/win:${j}${h.doubled ? ':d' : ''}`, h.win)
      })
      stacks.set(`${s}/ins`, seat.insurance)
      stacks.set(`${s}/insw`, seat.insuranceWin)
    })
    // Keys follow the hands: a split pushes the seat's hands after it along; a double's stake becomes its first half.
    const playing = prev && prev.turn >= 0 ? prev.seats[prev.turn] : null
    if (prev && playing && e.kind === 'split') this.renameStacks(prev.turn, (j) => (j > playing.active ? j + 1 : j))
    if (prev && playing && e.kind === 'double') {
      const key = `${prev.turn}/stake:${playing.active}`
      const old = this.chips.get(key)
      if (old) {
        this.chips.delete(key)
        this.chips.set(`${key}:a`, old)
      }
    }
    // A player who moved to another seat: their chips slide over with them, their own stacks and their bet.
    const moved = prev && e.kind === 'seat' && !instant ? this.movedSeat(prev, snap) : null
    if (moved) {
      const [from, to] = moved
      for (const [k, list] of [...this.chips]) {
        if (!k.startsWith(`${from}/`)) continue
        this.chips.delete(k)
        const key = `${to}${k.slice(String(from).length)}`
        this.chips.set(key, list)
        this.restack(key, list, k.includes('/bank') ? 1 : this.handsAt(to), at(pause, MOVE_MS), instant, undefined, MOVE_MS)
      }
      if (this.o.sound !== false) chipSound(2, pause + MOVE_MS - 80)
    }
    // A player who got up: their chips go with them. One who sat down, or was given chips, has them at once.
    for (let s = 0; s < SEAT_COUNT; s++) {
      const seat = snap.seats[s]
      if (moved && s === moved[1]) continue
      if (!seat) {
        for (const k of [...this.chips.keys()]) if (k.startsWith(`${s}/`)) this.chips.delete(k)
      } else if (e.kind === 'refill' && !instant && prev?.seats[s] && seat.bankroll > this.bankSum(s)) {
        // Given chips again (领取): the dealer counts them out of the tray onto the player's stacks, one after another;
        // too many to count, pushed across all at once.
        const given = bankChips(seat.bankroll - this.bankSum(s))
        const total = given.reduce((n, [, count]) => n + count, 0)
        const quick = total > MANY_CHIPS
        const moved: ChipObj[] = []
        const from: Pose[] = []
        let k = 0
        for (const [chip, count] of given)
          for (let i = 0; i < count; i++, k++) {
            const c = this.takeTray(chip, now + pause, quick)
            moved.push(c)
            from.push({ ...c.pose })
            // (Pushed as one, they are put down at once: no time each.)
            this.toBank(s, c, quick ? now + pause : at(pause + spread(k, total), CHIP_MS), quick)
          }
        if (quick) {
          this.pushAsOne(moved, from, at(pause, chipsMs(moved.length)))
          if (this.o.sound !== false) chipSound(3, pause + chipsMs(moved.length) - 80)
        } else if (this.o.sound !== false) this.chipSounds(k, pause + 380)
      } else if (instant || !prev?.seats[s] || (e.kind === 'seat' && this.bankSum(s) !== seat.bankroll)) this.setBank(s, seat.bankroll)
    }
    const fromTray = e.kind === 'settle' || (e.kind === 'insurance' && snap.seats.some((x) => x && x.insuranceWin > 0))
    const toTray = (['settle', 'bust', 'insurance'] as EventKind[]).includes(e.kind)
    let order = 0
    const keys = new Set([...stacks.keys(), ...[...this.chips.keys()].filter((k) => !k.includes('/bank'))])
    for (const key of keys) {
      const s = Number(key.split('/')[0])
      const n = this.handsAt(s)
      const amount = stacks.get(key) ?? 0
      const have = this.chips.get(key) ?? []
      const sum = have.reduce((t, c) => t + c.chip, 0)
      if (sum === amount) {
        // Still where it should be? (A split or double moves a stack.)
        this.restack(key, have, n, at(pause, 360), instant)
        continue
      }
      // Less: the chips off the top that make the difference; failing that all of it, and the rest put down again.
      let remove: ChipObj[] = []
      let more = amount - sum
      if (amount < sum) {
        let d = sum - amount
        for (let k = have.length - 1; k >= 0 && d > 0 && have[k].chip <= d; k--) {
          remove.push(have[k])
          d -= have[k].chip
        }
        if (d) {
          remove = have.slice().reverse()
          more = amount
        } else more = 0
      }
      // Too many to watch go one by one (a tall stack, all in): pushed across as one, a stack at a time.
      // (All the player has, from their stacks: every chip of them, not just the fewest that make it.)
      const all = more > 0 && !fromTray && more >= this.bankSum(s)
      const coming = more > 0 ? (all ? this.bankCount(s) : chipsFor(more).length) : 0
      const quick = instant || remove.length + coming > MANY_CHIPS
      const push = quick && !instant
      // Every chip goes somewhere: to the dealer's tray, or back to the player's stacks, from the top down.
      const left = remove.map((c) => ({ ...c.pose }))
      remove.forEach((c, i) => {
        const t = quick ? now + pause : at(pause + order * 30 + spread(i, remove.length), CHIP_MS)
        if (toTray) this.toTray(c, t, quick)
        else this.toBank(s, c, t, quick)
      })
      const pushOff = chipsMs(remove.length)
      if (push && remove.length) this.pushAsOne(remove, left, at(pause + order * 30, pushOff))
      const kept = have.filter((c) => !remove.includes(c))
      this.chips.set(key, kept)
      // And every chip comes from somewhere: the tray (paid), or the player's own stacks.
      const t0 = now + pause + (remove.length ? 220 : 0) + order * 30
      let add: ChipObj[] = []
      let lead = 0
      if (more > 0) {
        if (instant) add = chipsFor(more).map((v) => this.newChip(v, this.bankTop(s, v)))
        else if (fromTray) add = chipsFor(more).map((v) => this.takeTray(v, t0, quick))
        else ({ chips: add, lead } = this.fromBank(s, more, t0, quick))
      }
      const came = add.map((c) => ({ ...c.pose }))
      add.forEach((c, i) => {
        const delay = pause + (remove.length ? 220 : 0) + order * 30 + lead + spread(i, add.length)
        kept.push(c)
        this.restack(key, kept, n, quick ? now + delay : at(delay, CHIP_MS), quick, c)
      })
      if (this.o.sound !== false && !quick && add.length) this.chipSounds(add.length, pause + (remove.length ? 220 : 0) + order * 30 + lead + 380)
      if (push && add.length) this.pushAsOne(add, came, at(pause + (remove.length ? pushOff : 0) + order * 30, chipsMs(add.length)))
      if (!add.length) this.restack(key, kept, n, at(pause, 360), instant)
      if (this.o.sound !== false && !instant) {
        if (push) chipSound(3, pause + (remove.length ? pushOff : 0) + (add.length ? chipsMs(add.length) : 0) - 80)
        else if (remove.length) chipSound(3, pause + 300)
      }
      order++
    }

    this.dirty = true
    const minimum: Partial<Record<EventKind, number>> = { card: 420, flip: 560, settle: 650, collect: 900, shuffle: 700, clear: 400, bust: 500 }
    return instant ? 0 : Math.max(end, minimum[e.kind] ?? 260) + 40
  }

  private renameStacks(s: number, f: (j: number) => number) {
    const next = new Map<string, ChipObj[]>()
    for (const [k, v] of this.chips) {
      const [seat, rest] = k.split('/')
      const parts = rest.split(':')
      if (Number(seat) === s && (parts[0] === 'stake' || parts[0] === 'win') && parts[1] !== undefined) parts[1] = String(f(Number(parts[1])))
      next.set(`${seat}/${parts.join(':')}`, v)
    }
    this.chips = next
  }

  /** The cards left in the shoe, as many as are still to be drawn back in it. */
  private showShoe(now: number) {
    this.draws = this.draws.filter((t) => t > now)
    this.shoe.setLeft(this.shoeLeft + this.draws.length)
  }

  /** A card lying face down on the n cards in the discard holder. */
  private discardPose(n: number): Pose {
    return { x: DISCARD.x, y: this.discard.top(n).y + CARD_T / 2, z: DISCARD.z, yaw: DISCARD.turn, flip: Math.PI }
  }

  private addCard(t: TableCard, at: Pose): CardObj {
    const mesh = new THREE.Mesh(this.cardGeo, [faceMaterial(t.card), backMaterial(), edgeMaterial()])
    mesh.castShadow = true
    mesh.receiveShadow = true
    this.scene.add(mesh)
    const c: CardObj = { id: t.card.id, card: t.card, mesh, pose: { ...at } }
    this.cards.set(t.card.id, c)
    this.placeCard(c)
    return c
  }

  private removeCard(id: number) {
    const c = this.cards.get(id)
    if (!c) return
    this.scene.remove(c.mesh)
    for (const g of c.ghosts ?? []) {
      this.scene.remove(g)
      for (const m of g.material as THREE.Material[]) m.dispose()
    }
    this.cards.delete(id)
  }

  private moveCard(c: CardObj, to: Pose, t0: number, dur: number, lift: number, done: (() => void) | undefined, instant: boolean, path?: (t: number) => Pose) {
    if (instant) {
      c.pose = { ...to }
      c.move = undefined
      // (A card still to be drawn from the shoe is out of it at once too.)
      c.hidden = undefined
      c.mesh.visible = true
      this.placeCard(c)
      done?.()
      return
    }
    c.move = { from: { ...c.pose }, to: { ...to }, t0, dur, lift, done, path }
  }

  private newChip(chip: Chip, at: Pose): ChipObj {
    return { chip, pose: { ...at }, jx: (this.rnd() - 0.5) * 1.2, jz: (this.rnd() - 0.5) * 1.2 }
  }

  /** Sets a stack's chips moving to their places in it, bottom up (just `only`, if given). */
  private restack(key: string, list: ChipObj[], n: number, t0: number, instant: boolean, only?: ChipObj, dur = CHIP_MS) {
    const [x, z] = this.stackAt(key, n)
    list.forEach((c, i) => {
      if (only && c !== only) return
      const to: Pose = { x: x + c.jx, y: i * (CHIP_T + 0.04), z: z + c.jz, yaw: c.pose.yaw, flip: 0 }
      const p = c.move?.to ?? c.pose
      if (Math.abs(p.x - to.x) + Math.abs(p.y - to.y) + Math.abs(p.z - to.z) + Math.abs(p.flip) < 0.01) return
      this.moveChip(c, to, t0, dur, only ? 50 : dur > 420 ? 24 : 10, undefined, instant)
    })
  }

  /**
   * Chips just put where they go (at once), shown instead pushed across as one, as a dealer pushes a tall stack:
   * from where they were (`from`), all together and as they stood, to where they go, and there at once in their
   * places (into their own stacks, or the tray's tubes). Leaving a stack, they go as it stood; coming to one, as it will.
   */
  /** The sounds of n chips set down one after another from `inMs` (see spread), no closer than CHIP_SOUND_GAP_MS; the last a fuller one. */
  private chipSounds(n: number, inMs: number) {
    let last = -Infinity
    for (let i = 0; i < n; i++) {
      const t = inMs + spread(i, n)
      if (i === n - 1) chipSound(2, Math.max(t, last + CHIP_SOUND_GAP_MS))
      else if (t - last >= CHIP_SOUND_GAP_MS) {
        chipSound(1, t)
        last = t
      }
    }
  }

  private pushAsOne(chips: ChipObj[], from: Pose[], t0: number) {
    if (!chips.length) return
    const to = chips.map((c) => ({ ...c.pose }))
    const mid = (ps: Pose[]) => ps.reduce(([x, z], p) => [x + p.x / ps.length, z + p.z / ps.length], [0, 0])
    const [ax, az] = mid(from)
    const [bx, bz] = mid(to)
    const dx = bx - ax
    const dz = bz - az
    // Many to one stack (coming): as it will stand, from where they were; one stack's many to many (leaving): as it stood.
    const coming = new Set(to.map((p) => `${Math.round(p.x)},${Math.round(p.z)}`)).size <= new Set(from.map((p) => `${Math.round(p.x)},${Math.round(p.z)}`)).size
    chips.forEach((c, i) => {
      const end = to[i]
      const a: Pose = coming ? { ...end, x: end.x - dx, z: end.z - dz } : { ...from[i] }
      const b: Pose = coming ? end : { ...from[i], x: from[i].x + dx, z: from[i].z + dz }
      c.pose = { ...from[i] }
      c.move = { from: a, to: end, t0, dur: chipsMs(chips.length), lift: 0, chip: true, path: (t) => (t >= 1 ? end : { ...a, x: a.x + (b.x - a.x) * ease(t), z: a.z + (b.z - a.z) * ease(t) }) }
    })
  }

  /** The seats a player moved from and to between two snapshots (see Table.move): one left, one taken, the same chips. */
  private movedSeat(prev: Snap, snap: Snap): [number, number] | null {
    const left = prev.seats.flatMap((s, i) => (s && !snap.seats[i] ? [i] : []))
    const took = snap.seats.flatMap((s, i) => (s && !prev.seats[i] ? [i] : []))
    if (left.length !== 1 || took.length !== 1) return null
    const a = prev.seats[left[0]]!
    const b = snap.seats[took[0]]!
    const stake = (v: SeatView) => v.hands.reduce((t, h) => t + h.stake, 0)
    return a.bankroll === b.bankroll && stake(a) === stake(b) ? [left[0], took[0]] : null
  }

  private moveChip(c: ChipObj, to: Pose, t0: number, dur: number, lift: number, done: (() => void) | undefined, instant: boolean) {
    if (instant) {
      c.pose = { ...to }
      c.move = undefined
      done?.()
      return
    }
    c.move = { from: { ...c.pose, yaw: c.pose.yaw }, to: { ...to, yaw: c.pose.yaw + (this.rnd() - 0.5) * 1.5 }, t0, dur, lift, done, chip: true }
  }

  /** A player's own chips as they would stack them: a few of each small value and the rest in large (see bankChips). */
  private setBank(s: number, amount: number) {
    for (const k of [...this.chips.keys()]) if (k.startsWith(`${s}/bank`)) this.chips.delete(k)
    let col = 0
    for (const [chip, count] of bankChips(amount)) {
      for (let i0 = 0; i0 < count; i0 += BANK_STACK) {
        const list: ChipObj[] = []
        const key = `${s}/bank:${col++}`
        for (let i = 0; i < Math.min(BANK_STACK, count - i0); i++) {
          const c = this.newChip(chip, { x: 0, y: 0, z: 0, yaw: this.rnd() * Math.PI * 2, flip: 0 })
          list.push(c)
        }
        this.chips.set(key, list)
        this.restack(key, list, 1, 0, true)
      }
    }
    this.dirty = true
  }

  /** Where a chip of this value leaves from or lands on, among the player's own. */
  private bankTop(s: number, chip: Chip): Pose {
    for (const [k, list] of this.chips) {
      if (!k.startsWith(`${s}/bank`) || !list.length || list[0].chip !== chip) continue
      const [x, z] = this.stackAt(k, 1)
      return { x, y: list.length * CHIP_T, z, yaw: 0, flip: 0 }
    }
    const [x, z] = this.stackAt(`${s}/bank:3`, 1)
    return { x, y: 0, z, yaw: 0, flip: 0 }
  }

  // Drawing.

  /** Nothing drawn and nothing played while set (a scene kept for later, out of sight). */
  paused = false

  /** The scene's shaders are compiled (see start): until then nothing is drawn. */
  private compiled = false

  start() {
    // Every shader compiled away from the page where the browser can (its parallel compile): the first
    // frame waits for them, not the page round it.
    const done = () => {
      this.compiled = true
      this.dirty = true
      this.unwarm()
      if (!this.disposed) this.unwarm = warmFaces(this.gl, SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit }))))
      // The first frame now, not at the next one asked for: the page may be being made ready out of
      // sight (launch.ts), where no frame is asked for until it is opened.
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
    const dt = Math.min(100, now - (this.lastTick || now))
    this.lastTick = now
    if (this.viewBack) {
      this.view *= Math.exp(-dt / LOOK_BACK_MS)
      if (Math.abs(this.view) < 1e-3) {
        this.view = 0
        this.viewBack = false
      }
      this.frame(this.size.w, this.size.h)
      this.dirty = true
    }
    // A lit circle breathes (held at its brightest with reduced motion).
    // The offered seats' breathing glow: a new picture for it only every OFFER_BREATH_FRAME_MS (a slow
    // swell does not need the screen's every frame); when nothing else changed, only the little of it round
    // the circles (see Post.relight).
    let breathed = false
    if (this.rings.some((r) => r.visible) && (this.o.still || this.dirty || now - this.breathAt >= OFFER_BREATH_FRAME_MS)) {
      const k = this.o.still ? 1 : 0.5 + 0.5 * Math.sin((now / OFFER_BREATH_MS) * Math.PI * 2)
      this.rings[0].material.emissiveIntensity = (OFFER_GLOW[0] + (OFFER_GLOW[1] - OFFER_GLOW[0]) * k) * T.seatGlow
      this.breathAt = now
      breathed = !this.o.still
    }
    // More stacks than three rows hold (a win paid in the tray's chips, a thousand at most, many of them): once the
    // table is still, changed for the fewest chips that make it, as the dealer colours a player up.
    if (!this.playing && !this.queue.length)
      for (let s = 0; s < SEAT_COUNT; s++)
        if (this.bankColumns(s) > this.bankAcross() * BANK_ROWS) {
          this.setBank(s, this.bankSum(s))
          if (this.o.sound !== false) chipSound(2, 0)
        }
    // The player's chips grown by a row: the picture moved to have every row, gliding there (down by one: once the
    // table is still, not back and forth as change is made).
    const rows = this.me === null ? this.framedRows : this.bankRows()
    if (rows > this.framedRows || (rows < this.framedRows && !this.playing && !this.queue.length)) {
      this.framedRows = rows
      if (this.compiled && !this.o.still && !this.glide) this.glide = this.glideFrom()
      this.frame(this.size.w, this.size.h)
      this.dirty = true
    }
    // Gliding to a new seat: partway to where it was framed (not framed again each frame: that reads the
    // page's layout, which the glass over it has just written to).
    if (this.glide) {
      if (this.glide.to) this.glideTo(this.size.w, this.size.h)
      else this.frame(this.size.w, this.size.h)
      this.dirty = true
    }
    // The camera leans with the device.
    const tilt = this.o.tilt
    if (tilt && (tilt.x !== this.leaning.x || tilt.y !== this.leaning.y)) {
      this.leaning = { x: tilt.x, y: tilt.y }
      this.frame(this.size.w, this.size.h)
      this.dirty = true
    }
    if (this.playing && now >= this.playing.until) this.advance(now)
    if (this.draws.length) this.showShoe(now)
    let moving = false
    for (const c of [...this.cards.values()]) {
      moving = this.stepCard(c, now) || moving
      this.smearCard(c, now)
    }
    for (const list of [...this.chips.values(), this.flying, ...this.tubes]) for (const c of list) moving = this.stepChip(c, now) || moving
    if (breathed && !moving && !this.dirty) {
      // (Not timed by the pacer: these come only every OFFER_BREATH_FRAME_MS, by design.)
      this.post.relight()
    } else if (moving || this.dirty) {
      this.drawChips(now)
      this.post.render()
      this.dirty = false
      this.pacer.frame()
    } else if (!this.post.present()) {
      // The picture goes out again only when it changed, or when the grain does (not with reduced motion).
      return
    }
    sceneReady(this.gl.domElement)
  }

  private pose(m: Move, now: number): { p: Pose; done: boolean } {
    const t = Math.min(1, Math.max(0, (now - m.t0) / m.dur))
    if (m.path) return { p: m.path(t), done: t >= 1 }
    const { from: a, to: b } = m
    // A chip over a stack only above its top: never through the chips of the one it leaves or the one it goes to.
    const { across: k, up } = m.chip ? chipWay(a, b, t) : { across: ease(t), up: ease(t) }
    const flip = a.flip + (b.flip - a.flip) * easeOut(t)
    return {
      p: {
        x: a.x + (b.x - a.x) * k,
        y: a.y + (b.y - a.y) * up + Math.sin(Math.PI * t) * m.lift,
        z: a.z + (b.z - a.z) * k,
        yaw: lerpAngle(a.yaw, b.yaw, ease(t)),
        flip,
      },
      done: t >= 1,
    }
  }

  private stepCard(c: CardObj, now: number) {
    const m = c.move
    if (!m) return false
    if (now < m.t0) return true
    // Out of the shoe: seen from now on.
    if (c.hidden !== undefined) {
      c.hidden = undefined
      c.mesh.visible = true
    }
    const { p, done } = this.cardAt(m, now)
    c.pose = p
    this.placeCard(c)
    if (done) {
      c.move = undefined
      c.pose = { ...m.to }
      this.placeCard(c)
      m.done?.()
    }
    return true
  }

  /** Where a card on its move is at `now`. */
  private cardAt(m: Move, now: number) {
    const at = this.pose(m, now)
    // Turning over, it rises on its edge, clear of the felt.
    at.p.y += Math.abs(Math.sin(at.p.flip)) * (CARD_W / 2)
    return at
  }

  private euler = new THREE.Euler(0, 0, 0, 'YZX')
  /** A card's turn: about its own length (flip), then its far end raised (tilt), then round (yaw). */
  private cardEuler = new THREE.Euler(0, 0, 0, 'YXZ')

  private placeCard(c: CardObj) {
    this.placeCardMesh(c.mesh, c.pose)
  }

  private placeCardMesh(mesh: THREE.Object3D, p: Pose) {
    // Face down, the cupped card rests on its edges.
    const y = p.y + (1 - Math.cos(p.flip)) * 0.25
    mesh.position.set(p.x, y, p.z)
    this.cardEuler.set(-(p.tilt ?? 0), p.yaw, p.flip)
    mesh.quaternion.setFromEuler(this.cardEuler)
  }

  /**
   * How a thing on its move `m` smears at `now`, as the pool hall's balls do (src/game/stage.ts): the
   * shutter's times, as fractions of it from its middle, to draw it at (the first, its middle, is the
   * thing itself), as many as its way while the shutter is open takes (see smearTimes, src/game/smear.ts).
   * Its way counts a card's turning too, by how far its corner goes.
   */
  private smear(m: Move | undefined, now: number, at: (m: Move, t: number) => Pose): number[] {
    if (!m || now < m.t0 || now > m.t0 + m.dur) return [0]
    const open = 1000 / renderingTuning.values.shutter
    const a = at(m, now - open / 2)
    const b = at(m, now + open / 2)
    const way = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) + (Math.abs(b.flip - a.flip) + Math.abs(b.yaw - a.yaw) + Math.abs((b.tilt ?? 0) - (a.tilt ?? 0))) * (CARD_H / 2)
    return smearTimes(way)
  }

  /** A card's smear (see smear): its copies, each a little see-through, the i-th at 1 / (i + 1), so all of them make the average. */
  private smearCard(c: CardObj, now: number) {
    const times = this.smear(c.move, now, (m, t) => this.cardAt(m, t).p)
    if (times.length === 1 && !c.ghosts) return
    const open = 1000 / renderingTuning.values.shutter
    for (let i = 1; i <= GHOSTS; i++) {
      if (i >= times.length) {
        if (c.ghosts?.[i - 1]) c.ghosts[i - 1].visible = false
        continue
      }
      const g = this.cardGhost(c, i)
      this.placeCardMesh(g, this.cardAt(c.move!, now + times[i] * open).p)
      g.visible = true
    }
  }

  private cardGhost(c: CardObj, i: number) {
    c.ghosts ??= []
    let g = c.ghosts[i - 1]
    if (!g) {
      const mats = (c.mesh.material as THREE.Material[]).map((m) => {
        const k = m.clone()
        k.transparent = true
        k.opacity = 1 / (i + 1)
        k.depthWrite = false
        return k
      })
      g = new THREE.Mesh(this.cardGeo, mats)
      // No shadow of its own; drawn after the copies before it.
      g.renderOrder = i
      this.scene.add(g)
      c.ghosts[i - 1] = g
    }
    return g
  }

  private stepChip(c: ChipObj, now: number) {
    const m = c.move
    if (!m) return false
    if (now < m.t0) return true
    const { p, done } = this.pose(m, now)
    c.pose = p
    if (done) {
      c.move = undefined
      c.pose = { ...m.to }
      m.done?.()
    }
    return true
  }

  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private v = new THREE.Vector3()
  private one = new THREE.Vector3(1, 1, 1)

  private drawChips(now: number) {
    const count = new Map<Chip, number>()
    for (const c of CHIPS) count.set(c, 0)
    const ghostCount = new Map<THREE.InstancedMesh, number>()
    const open = 1000 / renderingTuning.values.shutter
    const matrix = (p: Pose) => {
      this.euler.set(0, p.yaw, 0)
      this.q.setFromEuler(this.euler)
      // A chip coming from or going to the tray turns to lie on its edge there.
      if (p.flip) this.q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), p.flip))
      return this.m.compose(this.v.set(p.x, p.y, p.z), this.q, this.one)
    }
    const put = (c: ChipObj) => {
      const i = count.get(c.chip)!
      const mesh = this.chipMesh(c.chip, i + 1)
      mesh.setMatrixAt(i, matrix(c.pose))
      count.set(c.chip, i + 1)
      // Its smear (see smear), the i-th copy of every chip of its kind in one mesh, see-through at 1 / (i + 1).
      const times = this.smear(c.move, now, (m, t) => this.pose(m, t).p)
      for (let g = 1; g < times.length; g++) {
        const ghost = this.chipGhost(c.chip, g)
        const n = ghostCount.get(ghost) ?? 0
        if (n >= ghost.instanceMatrix.count) continue
        ghost.setMatrixAt(n, matrix(this.pose(c.move!, now + times[g] * open).p))
        ghostCount.set(ghost, n + 1)
      }
    }
    // Each stack from its top down: the camera is always above, so a chip hides those under it, and drawn
    // first, it spares the GPU their hidden faces (a tall stack's many, all in), which then fail the depth test.
    for (const list of this.chips.values()) for (let i = list.length - 1; i >= 0; i--) put(list[i])
    for (const c of this.flying) put(c)
    for (const list of this.tubes) for (const c of list) put(c)
    for (const [chip, mesh] of this.chipMeshes) {
      mesh.count = count.get(chip)!
      mesh.instanceMatrix.needsUpdate = true
    }
    for (const list of this.chipGhosts.values()) {
      for (const ghost of list) {
        ghost.count = ghostCount.get(ghost) ?? 0
        ghost.instanceMatrix.needsUpdate = true
      }
    }
  }

  /** The chips of one kind, room for `n` of them (twice as many made room for when more are wanted: all in, however much). */
  private chipMesh(chip: Chip, n: number) {
    const mesh = this.chipMeshes.get(chip)!
    if (n <= mesh.instanceMatrix.count) return mesh
    const more = new THREE.InstancedMesh(mesh.geometry, mesh.material, Math.max(n, mesh.instanceMatrix.count * 2))
    more.count = 0
    // (Those already placed this frame kept.)
    more.instanceMatrix.array.set(mesh.instanceMatrix.array)
    more.castShadow = more.receiveShadow = true
    more.frustumCulled = false
    this.scene.remove(mesh)
    mesh.dispose()
    this.scene.add(more)
    this.chipMeshes.set(chip, more)
    return more
  }

  /** The i-th copies of the chips of one kind, for their smear (see drawChips): no shadow of their own. */
  private chipGhost(chip: Chip, i: number) {
    let list = this.chipGhosts.get(chip)
    if (!list) this.chipGhosts.set(chip, (list = []))
    let g = list[i - 1]
    if (!g) {
      const base = this.chipMeshes.get(chip)!
      const mats = (Array.isArray(base.material) ? base.material : [base.material]).map((m) => {
        const k = m.clone()
        k.transparent = true
        k.opacity = 1 / (i + 1)
        k.depthWrite = false
        return k
      })
      g = new THREE.InstancedMesh(base.geometry, mats.length === 1 ? mats[0] : mats, 60)
      g.count = 0
      g.frustumCulled = false
      g.renderOrder = i
      this.scene.add(g)
      list[i - 1] = g
    }
    return g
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
    this.gl.dispose()
    this.gl.forceContextLoss()
  }
}

/** Of each value but the largest, at least this many in a player's stacks, as far as their chips go (see bankChips). */
const HANDFUL = 6

/**
 * How a player stacks their chips: of each value but the largest, enough to make change and a
 * handful more (so there is some of everything to bet with), and the rest in the largest that fit.
 * A step a value, each count worked out at once (no chip counted one at a time).
 */
export function bankChips(amount: number): [Chip, number][] {
  let left = Math.max(0, Math.floor(amount))
  const out: [Chip, number][] = []
  for (let i = 0; i < CHIPS.length; i++) {
    const d = CHIPS[i]
    const next = CHIPS[i + 1]
    let n: number
    if (!next) n = Math.floor(left / d)
    else {
      n = Math.floor((left % next) / d)
      // Short of a handful: as few whole `next`s more of it as make one, as far as the amount goes.
      const r = next / d
      if (n < HANDFUL) n += Math.min(Math.ceil((HANDFUL - n) / r), Math.floor((left - n * d) / next)) * r
    }
    if (n) out.push([d, n])
    left -= n * d
  }
  return out
}

/** A point on the table (mm) turned by `a` (radians) round the middle of the players' arc: from the middle seat's place to seat a's. */
function turned(a: number, x: number, z: number): [number, number] {
  if (!a) return [x, z]
  const c = Math.cos(a)
  const n = Math.sin(a)
  const dz = z - ARC_Z
  return [x * c + dz * n, ARC_Z - x * n + dz * c]
}
