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

import { ARC_Z, CARD_H, CARD_W, CHIP_D, CHIP_T, SEATS, SEAT_R, onArc } from './art'
import { CHIPS, SEAT_COUNT, SOLO, chipsFor, type Chip, type EventKind, type Snap, type TableCard, type TableEvent } from './blackjack'
import { seeded } from './deck'
import { FILM, FILM_GLSL } from '@/game/film'
import { sceneReady } from '@/layouts/curtain'
import { compileFor, quiet } from '@/game/warm'
import { CARD_T, DISCARD, SHOE, TRAY, TRAY_TUBES, TUBE_HOLDS, tubeSlot, backMaterial, buildDiscard, buildFloor, buildLimitSign, buildShoe, buildTable, buildTray, cardGeometry, chipGeometry, chipMaterials, edgeMaterial, faceMaterial, setAnisotropy, warmChips } from './props'
import { cardSound, chipSound } from './sound'

/**
 * The camera: how steeply it looks down (radians from level; on a tall narrow screen, steeper, so the
 * table's depth fills more of the height), and its lens (vertical field of view, degrees).
 */
const ELEVATION = 0.98
const ELEVATION_TALL = 1.22
const FOV = 38
/** The film grain's rate: new grain this many times a second. */
const GRAIN_FPS = 24
/** At most this many device pixels in the picture (a 4K screen's), for the GPU. */
const MAX_PX = 8.3e6
/** The grade, as the pool hall's defaults (src/game/tuning.ts): the same film for both rooms. */
const GRADE = { fringe: 0.001, bloom: 0.28, ...FILM }
/** The camera's exposure: a casino is dim, and is shot for its tables, the room round them left dark. */
const EXPOSURE = 0.62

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
/** The player's chips, in a row near the armrest (at a full table, in rows of four: a seat's own width). */
const BANK_Z = 238
const BANK_X0 = -150
const BANK_STEP = 45
const BANK_X0_COMPACT = -68
/** Tallest a stack of the player's own gets before another is started beside it. */
const BANK_STACK = 20

type Pose = { x: number; y: number; z: number; yaw: number; flip: number }
type Move = { from: Pose; to: Pose; t0: number; dur: number; lift: number; done?: () => void }

type CardObj = { id: number; card: TableCard['card']; mesh: THREE.Mesh; pose: Pose; move?: Move; leaving?: boolean }
type ChipObj = { chip: Chip; pose: Pose; jx: number; jz: number; move?: Move; leaving?: boolean }

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const easeOut = (t: number) => 1 - (1 - t) ** 3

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
function casino() {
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

/** The camera's picture, from the scene's: lens, sharpening, grade and sensor noise (see the file's top). */
const POST_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

const POST_FRAG = /* glsl */ `
precision highp float;
#include <tonemapping_pars_fragment>
uniform sampler2D tScene;
uniform vec2 uRes;
uniform float uAspect;
uniform float uGrain;
varying vec2 vUv;

${FILM_GLSL}
void main() {
  // The lens parts red and blue a little towards the corners.
  vec2 d = (vUv - 0.5) * 2.0 * vec2(uAspect, 1.0) / length(vec2(uAspect, 1.0));
  vec2 shift = (vUv - 0.5) * dot(d, d) * ${GRADE.fringe.toFixed(4)};
  vec3 c = vec3(texture2D(tScene, vUv + shift).r, texture2D(tScene, vUv).g, texture2D(tScene, vUv - shift).b);
  // A lens's glow round what the lights made brighter than the screen can show.
  vec3 glow = textureLod(tScene, vUv, 3.0).rgb * 0.5 + textureLod(tScene, vUv, 5.0).rgb * 0.5;
  c += max(glow - 1.1, 0.0) * ${GRADE.bloom.toFixed(3)};
  // Film's curve (AgX, as the pool hall's: see src/game/stage.ts), then an S for contrast.
  c = AgXToneMapping(c * ${EXPOSURE.toFixed(3)});
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  c = mix(c, c * c * (3.0 - 2.0 * c), ${GRADE.curve.toFixed(3)});
  // The pool hall's film (src/game/film.ts).
  c = filmGrade(c, ${GRADE.split.toFixed(3)}, ${GRADE.saturation.toFixed(3)}, ${GRADE.lift.toFixed(4)});
  c = filmGrain(c, floor(vUv * uRes), uGrain, ${GRADE.grain.toFixed(4)});
  gl_FragColor = vec4(c, 1.0);
}`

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
  /** Each player's chips in rows of four, in their own seat's width: for a table with other players at it. */
  compact?: boolean
}

export type Insets = { top?: number; bottom?: number; left?: number; right?: number }

export class Room {
  private gl: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(FOV, 1, 60, 12000)
  private rt: THREE.WebGLRenderTarget
  private post: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private postScene = new THREE.Scene()
  private postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private cardGeo: THREE.BufferGeometry
  private discard: ReturnType<typeof buildDiscard>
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
  private size = { w: 1, h: 1 }
  private rnd = seeded(77)
  private disposed = false
  /** The seat the picture is taken from (see RoomOptions.seat). */
  private me: number | null

  constructor(
    canvas: HTMLCanvasElement,
    private o: RoomOptions = {},
  ) {
    this.canvas = canvas
    this.me = o.seat === undefined ? SOLO : o.seat
    this.gl = quiet(new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }))
    this.gl.toneMapping = THREE.NoToneMapping
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = THREE.PCFShadowMap
    setAnisotropy(Math.min(8, this.gl.capabilities.getMaxAnisotropy()))
    const maxTex = this.gl.capabilities.maxTextureSize

    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
    this.post = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: POST_VERT,
        fragmentShader: POST_FRAG,
        uniforms: { tScene: { value: this.rt.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uAspect: { value: 1 }, uGrain: { value: 0 } },
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    this.post.frustumCulled = false
    this.postScene.add(this.post)

    const pmrem = new THREE.PMREMGenerator(this.gl)
    this.scene.environment = pmrem.fromScene(casino(), 0.02).texture
    this.scene.environmentIntensity = 0.28
    pmrem.dispose()
    this.scene.background = new THREE.Color('#050404')

    // A casino lights its tables and little else: a narrow light box over the felt, and a downlight
    // straight from it for the shadows (a panel casts none in three), its beam falling off past the
    // table's edge, so the floor round it is dark.
    RectAreaLightUniformsLib.init()
    const box = new THREE.RectAreaLight(0xffdcb4, 1.1, 1300, 600)
    box.position.set(0, 1150, -40)
    box.rotation.x = -Math.PI / 2
    const sun = new THREE.SpotLight(0xffdcb4, 1.25, 0, 0.62, 0.75, 0)
    sun.position.set(60, 1150, -120)
    sun.target.position.set(0, 0, -20)
    sun.castShadow = true
    sun.shadow.camera.near = 700
    sun.shadow.camera.far = 2600
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.radius = 5
    sun.shadow.bias = -0.00008
    sun.shadow.normalBias = 0.5
    // The casino's dim glow, into every shadow a little.
    this.scene.add(box, sun, sun.target, new THREE.HemisphereLight('#4a3c30', '#200a0e', 0.08))

    this.scene.add(buildTable(maxTex), buildTray(), buildShoe(), buildFloor(), buildLimitSign())
    this.discard = buildDiscard()
    this.scene.add(this.discard.group)

    this.cardGeo = cardGeometry()
    // Turned about the card's middle (its thickness), so a flip keeps it in place.
    this.cardGeo.translate(0, -CARD_T / 2, 0)
    warmChips()
    const chipGeo = chipGeometry()
    for (const c of CHIPS) {
      const m = new THREE.InstancedMesh(chipGeo, chipMaterials(c), 700)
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
    const dpr = Math.min(devicePixelRatio || 1, 3)
    this.gl.setPixelRatio(dpr)
    this.gl.setSize(w, h, false)
    // As sharp as the screen (up to a 4K screen's pixels).
    const s = Math.min(dpr, Math.sqrt(MAX_PX / (w * h)))
    const rw = Math.max(2, Math.round(w * s))
    const rh = Math.max(2, Math.round(h * s))
    this.rt.setSize(rw, rh)
    this.post.material.uniforms.uRes.value.set(rw, rh)
    this.post.material.uniforms.uAspect.value = w / h
    this.frame(w, h)
    this.dirty = true
  }

  /**
   * Points the camera: from over the players' side, down at ELEVATION, as near as it can be with
   * what matters in the picture — on a wide screen the whole table from the shoe to the discards,
   * on a narrow one the dealer's cards, the circle and the player's chips.
   */
  private frame(w: number, h: number) {
    const cam = this.camera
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
    const xr = 1 - (2 * Math.min(right, w * 0.3)) / w
    // How much of the table: all of it on a wide picture (if the words take a side, the table still has the rest
    // of the room round it), on a narrow one the dealer's cards, the circle and the chips.
    let half = Math.max(300, Math.min(reach ?? 760, 300 + (aspect - 0.55) * 560))
    // From the tray (or, in close, from just over the dealer's cards) to the player's chips: as seen from
    // the seat, the dealer's cards where they lie from it.
    let z0 = reach ? DEALER[1] - CARD_H * 0.9 : TRAY.z - 30
    if (reach && turn) {
      for (const x of [DEALER[0] - CARD_W, DEALER[0] + 4 * DEALER_STEP + CARD_W]) {
        for (const z of [DEALER[1] - CARD_H * 0.9, DEALER[1] + CARD_H / 2]) {
          const [lx, lz] = turned(-turn, x, z)
          z0 = Math.min(z0, lz)
          half = Math.max(half, Math.abs(lx) + 30)
        }
      }
    }
    const z1 = BANK_Z + (this.o.compact ? 106 : 60)
    const [tx, tz] = turned(turn, 0, (z0 + z1) / 2 + 10)
    const target = new THREE.Vector3(tx, 0, tz)
    const tall = Math.min(1, Math.max(0, (1.2 - aspect) / 0.6))
    const up = ELEVATION + (ELEVATION_TALL - ELEVATION) * tall
    const dir = new THREE.Vector3(Math.cos(up) * Math.sin(turn), Math.sin(up), Math.cos(up) * Math.cos(turn))
    const pts = [
      [-half, 0, z0], [half, 0, z0], [-half, 0, z1], [half, 0, z1], [-half * 0.8, 60, z0], [half * 0.8, 60, z0],
    ].map(([x, y, z]) => {
      const [wx, wz] = turned(turn, x, z)
      return new THREE.Vector3(wx, y, wz)
    })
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
    fits(far)
    // Shift the lens (as a tilt-shift does) to put the table in the middle of the clear part.
    const shift = (yt + yb) / 2 - (hi + lo) / 2
    const across = (xl + xr) / 2 - (east + west) / 2
    cam.setViewOffset(w, h, (-across * w) / 2, (shift * h) / 2, w, h)
  }

  // Where things go on the table.

  /** The picture is taken from this seat now (null: from the middle, the whole table). */
  setSeat(s: number | null) {
    if (s === this.me) return
    this.me = s
    this.frame(this.size.w, this.size.h)
    this.dirty = true
  }

  /** The picture taken again, as the `whole` option now has it. */
  refit() {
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
        const across = this.o.compact ? 4 : 8
        at = [(this.o.compact ? BANK_X0_COMPACT : BANK_X0) + (col % across) * BANK_STEP, BANK_Z + Math.floor(col / across) * 46]
      }
    }
    return turned(SEATS[Number(seat)], ...at)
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
    if (this.trayHas(chip) < 2) this.fillTray(chip, t0, instant)
    const i = this.tube(chip, true)
    return this.tubes[i].pop() ?? this.newChip(chip, this.tubePose(i, 0))
  }

  /** Into the tray, to the front of its tube (a full tube emptied by half first: the dealer sends the surplus away). */
  private toTray(c: ChipObj, t0: number, instant: boolean) {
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
      for (const d of [180, 330]) window.setTimeout(() => chipSound(3), Math.max(0, t0 - performance.now()) + d)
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

  private bankHas(s: number, chip: Chip) {
    return this.bankStacks(s, chip).reduce((n, [, list]) => n + list.length, 0)
  }

  private bankSum(s: number) {
    let n = 0
    for (const [k, list] of this.chips) if (k.startsWith(`${s}/bank`)) for (const c of list) n += c.chip
    return n
  }

  /** Off the top of the player's last stack of this value. */
  private takeBank(s: number, chip: Chip): ChipObj | undefined {
    const stacks = this.bankStacks(s, chip)
    const [key, list] = stacks[stacks.length - 1] ?? []
    if (!key || !list) return undefined
    const c = list.pop()
    if (!list.length) this.chips.delete(key)
    return c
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
    for (let guard = 0; left > 0 && guard < 24; guard++) {
      const fits = [...CHIPS].reverse().find((v) => v <= left && this.bankHas(s, v) > 0)
      if (fits) {
        chips.push(this.takeBank(s, fits)!)
        left -= fits
        continue
      }
      const big = CHIPS.find((v) => v > left && this.bankHas(s, v) > 0)
      if (!big) break
      // The dealer takes it and counts back its worth: what is still to bet in chips that make it, the rest as large as fit.
      const c = this.takeBank(s, big)!
      const t = t0 + lead
      this.toTray(c, t, instant)
      const back = [...chipsFor(big - left), ...chipsFor(left)]
      back.forEach((v, k) => this.toBank(s, this.takeTray(v, t + 320, instant), t + 320 + k * 30, instant))
      lead += 320 + back.length * 30 + 420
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

  private shoeMouth(): Pose {
    const fx = -Math.sin(SHOE.turn)
    const fz = -Math.cos(SHOE.turn)
    return { x: SHOE.x + fx * 30, y: 14, z: SHOE.z + fz * 30, yaw: SHOE.turn, flip: Math.PI }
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
    let leaving = 0
    for (const [id, c] of this.cards) {
      if (want.has(id) || c.leaving) continue
      c.leaving = true
      const to = { ...this.discardPose(snap.discards) }
      this.moveCard(c, to, at(80 + leaving * 40, 520), 520, 40, () => this.removeCard(id), instant)
      leaving++
    }
    let dealt = 0
    for (const [id, to] of want) {
      let c = this.cards.get(id)
      const t = cardsOf.get(id)!
      if (!c) {
        c = this.addCard(t, instant ? to : this.shoeMouth())
        if (!instant) {
          this.moveCard(c, to, at(dealt * 90, 460), 460, 26, undefined, false)
          if (this.o.sound !== false) window.setTimeout(() => cardSound('deal'), dealt * 90 + 40)
          dealt++
        } else c.pose = { ...to }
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
        if (flipping && this.o.sound !== false && !instant) window.setTimeout(() => cardSound('flip'), pause + 150)
        this.moveCard(c, to, at(pause, flipping ? 520 : 380), flipping ? 520 : 380, flipping ? 8 : 14, undefined, instant)
      }
    }
    if (e.kind === 'clear' || e.kind === 'shuffle') window.setTimeout(() => this.discard.setDiscards(snap.discards), instant ? 0 : end)
    if (instant) this.discard.setDiscards(snap.discards)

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
    // A player who got up: their chips go with them. One who sat down, or was given chips, has them at once.
    for (let s = 0; s < SEAT_COUNT; s++) {
      const seat = snap.seats[s]
      if (!seat) {
        for (const k of [...this.chips.keys()]) if (k.startsWith(`${s}/`)) this.chips.delete(k)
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
      // Every chip goes somewhere: to the dealer's tray, or back to the player's stacks.
      remove.forEach((c, i) => {
        const t = at(pause + order * 30 + i * 45, 420)
        if (toTray) this.toTray(c, t, instant)
        else this.toBank(s, c, t, instant)
      })
      const kept = have.filter((c) => !remove.includes(c))
      this.chips.set(key, kept)
      // And every chip comes from somewhere: the tray (paid), or the player's own stacks.
      const t0 = now + pause + (remove.length ? 220 : 0) + order * 30
      let add: ChipObj[] = []
      let lead = 0
      if (more > 0) {
        if (instant) add = chipsFor(more).map((v) => this.newChip(v, this.bankTop(s, v)))
        else if (fromTray) add = chipsFor(more).map((v) => this.takeTray(v, t0, instant))
        else ({ chips: add, lead } = this.fromBank(s, more, t0, instant))
      }
      add.forEach((c, i) => {
        const delay = pause + (remove.length ? 220 : 0) + order * 30 + lead + i * 55
        kept.push(c)
        if (this.o.sound !== false && !instant) window.setTimeout(() => chipSound(i === add.length - 1 ? 2 : 1), delay + 380)
        this.restack(key, kept, n, at(delay, 420), instant, c)
      })
      if (!add.length) this.restack(key, kept, n, at(pause, 360), instant)
      if (remove.length && this.o.sound !== false && !instant) window.setTimeout(() => chipSound(3), pause + 300)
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

  private discardPose(n: number): Pose {
    return { x: DISCARD.x, y: n * CARD_T + 3, z: DISCARD.z, yaw: DISCARD.turn, flip: Math.PI }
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
    this.cards.delete(id)
  }

  private moveCard(c: CardObj, to: Pose, t0: number, dur: number, lift: number, done: (() => void) | undefined, instant: boolean) {
    if (instant) {
      c.pose = { ...to }
      c.move = undefined
      this.placeCard(c)
      done?.()
      return
    }
    c.move = { from: { ...c.pose }, to: { ...to }, t0, dur, lift, done }
  }

  private newChip(chip: Chip, at: Pose): ChipObj {
    return { chip, pose: { ...at }, jx: (this.rnd() - 0.5) * 1.2, jz: (this.rnd() - 0.5) * 1.2 }
  }

  /** Sets a stack's chips moving to their places in it, bottom up (just `only`, if given). */
  private restack(key: string, list: ChipObj[], n: number, t0: number, instant: boolean, only?: ChipObj) {
    const [x, z] = this.stackAt(key, n)
    list.forEach((c, i) => {
      if (only && c !== only) return
      const to: Pose = { x: x + c.jx, y: i * (CHIP_T + 0.04), z: z + c.jz, yaw: c.pose.yaw, flip: 0 }
      const p = c.move?.to ?? c.pose
      if (Math.abs(p.x - to.x) + Math.abs(p.y - to.y) + Math.abs(p.z - to.z) + Math.abs(p.flip) < 0.01) return
      this.moveChip(c, to, t0, 420, only ? 50 : 10, undefined, instant)
    })
  }

  private moveChip(c: ChipObj, to: Pose, t0: number, dur: number, lift: number, done: (() => void) | undefined, instant: boolean) {
    if (instant) {
      c.pose = { ...to }
      c.move = undefined
      done?.()
      return
    }
    c.move = { from: { ...c.pose, yaw: c.pose.yaw }, to: { ...to, yaw: c.pose.yaw + (this.rnd() - 0.5) * 1.5 }, t0, dur, lift, done }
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
      // The first frame now, not at the next one asked for: the page may be being made ready out of
      // sight (launch.ts), where no frame is asked for until it is opened.
      if (!this.paused && !this.disposed) this.tick(performance.now())
    }
    void Promise.all([compileFor(this.gl, this.scene, this.camera, this.rt), compileFor(this.gl, this.postScene, this.postCamera, null)]).then(done, done)
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop)
      if (this.paused || !this.compiled || this.disposed) return
      this.tick(now)
    }
    this.raf = requestAnimationFrame(loop)
  }

  private tick(now: number) {
    if (this.playing && now >= this.playing.until) this.advance(now)
    let moving = false
    for (const c of [...this.cards.values()]) moving = this.stepCard(c, now) || moving
    for (const list of [...this.chips.values(), this.flying, ...this.tubes]) for (const c of list) moving = this.stepChip(c, now) || moving
    const fresh = moving || this.dirty
    if (fresh) {
      this.drawChips()
      this.gl.setRenderTarget(this.rt)
      this.gl.render(this.scene, this.camera)
      this.gl.setRenderTarget(null)
      this.dirty = false
    }
    // The picture goes out again when it changed, or when the grain does (not with reduced motion).
    const grain = this.o.still ? 0 : Math.floor((now / 1000) * GRAIN_FPS) % 1000
    const u = this.post.material.uniforms
    if (!fresh && grain === u.uGrain.value) return
    u.uGrain.value = grain
    this.gl.render(this.postScene, this.postCamera)
    sceneReady(this.gl.domElement)
  }

  private pose(m: Move, now: number): { p: Pose; done: boolean } {
    const t = Math.min(1, Math.max(0, (now - m.t0) / m.dur))
    const k = ease(t)
    const { from: a, to: b } = m
    const flip = a.flip + (b.flip - a.flip) * easeOut(t)
    return {
      p: {
        x: a.x + (b.x - a.x) * k,
        y: a.y + (b.y - a.y) * k + Math.sin(Math.PI * t) * m.lift,
        z: a.z + (b.z - a.z) * k,
        yaw: lerpAngle(a.yaw, b.yaw, k),
        flip,
      },
      done: t >= 1,
    }
  }

  private stepCard(c: CardObj, now: number) {
    const m = c.move
    if (!m) return false
    if (now < m.t0) return true
    const { p, done } = this.pose(m, now)
    // Turning over, it rises on its edge, clear of the felt.
    p.y += Math.abs(Math.sin(p.flip)) * (CARD_W / 2)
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

  private euler = new THREE.Euler(0, 0, 0, 'YZX')

  private placeCard(c: CardObj) {
    const p = c.pose
    // Face down, the cupped card rests on its edges.
    const y = p.y + (1 - Math.cos(p.flip)) * 0.25
    c.mesh.position.set(p.x, y, p.z)
    this.euler.set(0, p.yaw, p.flip)
    c.mesh.quaternion.setFromEuler(this.euler)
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

  private drawChips() {
    const count = new Map<Chip, number>()
    for (const c of CHIPS) count.set(c, 0)
    const put = (c: ChipObj) => {
      const mesh = this.chipMeshes.get(c.chip)!
      const i = count.get(c.chip)!
      if (i >= mesh.instanceMatrix.count) return
      this.euler.set(0, c.pose.yaw, 0)
      this.q.setFromEuler(this.euler)
      // A chip coming from or going to the tray turns to lie on its edge there.
      if (c.pose.flip) this.q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), c.pose.flip))
      this.m.compose(this.v.set(c.pose.x, c.pose.y, c.pose.z), this.q, this.one)
      mesh.setMatrixAt(i, this.m)
      count.set(c.chip, i + 1)
    }
    for (const list of this.chips.values()) for (const c of list) put(c)
    for (const c of this.flying) put(c)
    for (const list of this.tubes) for (const c of list) put(c)
    for (const [chip, mesh] of this.chipMeshes) {
      mesh.count = count.get(chip)!
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  stop() {
    cancelAnimationFrame(this.raf)
  }

  dispose() {
    this.disposed = true
    this.stop()
    this.rt.dispose()
    this.gl.dispose()
    this.gl.forceContextLoss()
  }
}

/**
 * How a player stacks their chips: of each value but the largest, enough to make change and a
 * handful more (so there is some of everything to bet with), and the rest in the largest that fit.
 */
export function bankChips(amount: number): [Chip, number][] {
  let left = Math.floor(amount)
  const out: [Chip, number][] = []
  for (let i = 0; i < CHIPS.length; i++) {
    const d = CHIPS[i]
    const next = CHIPS[i + 1]
    let n: number
    if (!next) n = Math.floor(left / d)
    else {
      n = Math.floor((left % next) / d)
      while (n < 6 && left - n * d >= next) n += next / d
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
