// The blackjack table in 3D, as the casino's own surveillance camera sees it: hung high over the
// players' side and looking down across the felt to the dealer's tray, through a wide lens that
// bows the picture a little at its edges. The picture is the camera's: a little soft and then
// sharpened, as such cameras do, colours plain, blacks lifted, a fine sensor noise that never stands
// still, 30 frames a second.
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

import { ARC_Z, CARD_H, CARD_W, CHIP_T, SEAT_R, onArc } from './art'
import { CHIPS, chipsFor, type Chip, type EventKind, type Snap, type TableCard, type TableEvent } from './blackjack'
import { seeded } from './deck'
import { CARD_T, DISCARD, SHOE, TRAY, TRAY_TUBES, backMaterial, buildDiscard, buildFloor, buildShoe, buildTable, buildTray, cardGeometry, chipGeometry, chipMaterials, edgeMaterial, faceMaterial, setAnisotropy, warmChips } from './props'
import { cardSound, chipSound } from './sound'

/**
 * The camera: how steeply it looks down (radians from level; on a tall narrow screen, steeper, so the
 * table's depth fills more of the height), and its lens (vertical field of view, degrees).
 */
const ELEVATION = 0.98
const ELEVATION_TALL = 1.22
const FOV = 38
/** How much the lens bows the picture (barrel distortion). */
const BARREL = 0.11
/** The camera's frame rate. */
const FPS = 30
/** At most this many pixels in the camera's own picture (about 1080p), however large the screen. */
const SENSOR_PX = 1.5e6

/** Where the player's seat is: the middle betting circle. */
const SEAT = onArc(0, SEAT_R)
/** How far apart split hands are (mm). */
const HAND_GAP = 128
/** A card's step from the one before it in a hand (mm, x and z). */
const FAN: [number, number] = [15, -19]
/** The dealer's first card, and the step to the next. */
const DEALER: [number, number] = [-52, -186]
const DEALER_STEP = 42
/** The player's chips, in a row near the armrest. */
const BANK_Z = 238
const BANK_X0 = -150
const BANK_STEP = 45
/** Tallest a stack of the player's own gets before another is started beside it. */
const BANK_STACK = 20

type Pose = { x: number; y: number; z: number; yaw: number; flip: number }
type Move = { from: Pose; to: Pose; t0: number; dur: number; lift: number; done?: () => void }

type CardObj = { id: number; mesh: THREE.Mesh; pose: Pose; move?: Move; leaving?: boolean }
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
uniform sampler2D tScene;
uniform vec2 uRes;
uniform float uAspect;
uniform float uK;
uniform float uTime;
uniform float uExposure;
varying vec2 vUv;

vec2 barrel(vec2 uv, float k) {
  vec2 p = (uv - 0.5) * vec2(uAspect, 1.0);
  float edge = 0.25 * (uAspect * uAspect + 1.0);
  p *= (1.0 + k * dot(p, p)) / (1.0 + k * edge);
  return p / vec2(uAspect, 1.0) + 0.5;
}

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 uv = barrel(vUv, uK);
  // The lens's colour fringes, growing towards the edges.
  vec2 d = uv - 0.5;
  vec3 c = vec3(texture2D(tScene, 0.5 + d * 1.0018).r, texture2D(tScene, uv).g, texture2D(tScene, 0.5 + d * 0.9982).b);
  // A camera's edge enhancement: what differs from its surroundings, more so.
  vec3 soft = textureLod(tScene, uv, 1.3).rgb;
  c = max(c + (c - soft) * 0.4, 0.0);
  // Highlights bloom a little in the lens.
  vec3 glow = textureLod(tScene, uv, 3.0).rgb * 0.5 + textureLod(tScene, uv, 5.0).rgb * 0.5;
  c += max(glow - 0.85, 0.0) * 0.3;
  c *= uExposure;
  // A soft shoulder for the highlights, then the plainer colours of a security camera, a hair green.
  c = c * (1.0 + c / 9.0) / (1.0 + c);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 0.72) * vec3(0.96, 1.0, 0.99);
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  // Its blacks never quite black, its whites never quite white.
  c = 0.035 + c * 0.93;
  // Sensor noise, a camera pixel at a time, new each frame; more in the darks.
  vec2 px = floor(vUv * uRes);
  float t = floor(uTime * ${FPS.toFixed(1)});
  float n = hash(px + t * 37.0) - 0.5;
  float m = hash(px * 1.31 + t * 11.0 + 7.0) - 0.5;
  c += (n * 0.065 + vec3(m, -0.6 * m, m) * 0.02) * (1.25 - dot(c, vec3(0.33)));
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
  /** CSS px at the top and bottom of the canvas that the page's controls cover: the table is framed between them. */
  insets?: { top: number; bottom: number }
}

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
  private chipMeshes = new Map<Chip, THREE.InstancedMesh>()
  private queue: TableEvent[] = []
  private playing: { e: TableEvent; until: number } | null = null
  private snap: Snap | null = null
  private raf = 0
  private last = 0
  private dirty = true
  private size = { w: 1, h: 1 }
  private rnd = seeded(77)
  private disposed = false

  constructor(
    canvas: HTMLCanvasElement,
    private o: RoomOptions = {},
  ) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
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
        uniforms: { tScene: { value: this.rt.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uAspect: { value: 1 }, uK: { value: BARREL }, uTime: { value: 0 }, uExposure: { value: 1 } },
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    this.post.frustumCulled = false
    this.postScene.add(this.post)

    const pmrem = new THREE.PMREMGenerator(this.gl)
    this.scene.environment = pmrem.fromScene(casino(), 0.02).texture
    this.scene.environmentIntensity = 0.5
    pmrem.dispose()
    this.scene.background = new THREE.Color('#050404')

    // The light box over the table, and a light straight down from it for the shadows (a panel casts none in three).
    RectAreaLightUniformsLib.init()
    const box = new THREE.RectAreaLight(0xffe7c8, 3.2, 1700, 950)
    box.position.set(0, 1150, -40)
    box.rotation.x = -Math.PI / 2
    // The box's light falls on the table and, past its edges, less and less on the floor round it.
    const sun = new THREE.SpotLight(0xffe7c8, 1.5, 0, 0.78, 0.55, 0)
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
    this.scene.add(box, sun, sun.target, new THREE.HemisphereLight('#4a3c30', '#200a0e', 0.22))

    this.scene.add(buildTable(maxTex), buildTray(), buildShoe(), buildFloor())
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
  }

  /** Sizes the picture to the canvas, `w` × `h` CSS px. */
  resize(w: number, h: number) {
    if (w < 2 || h < 2) return
    this.size = { w, h }
    const dpr = Math.min(devicePixelRatio || 1, 2)
    this.gl.setPixelRatio(dpr)
    this.gl.setSize(w, h, false)
    // The camera's own resolution: about 1080p at most, so on a sharp screen it is a little soft, as it is.
    const s = Math.min(dpr, Math.sqrt(SENSOR_PX / (w * h)))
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
    const aspect = w / h
    cam.aspect = aspect
    cam.clearViewOffset()
    const { top = 0, bottom = 0 } = this.o.insets ?? {}
    // The part of the picture left clear, in the picture's -1 to 1.
    const yt = 1 - (2 * Math.min(top, h * 0.3)) / h
    const yb = -1 + (2 * Math.min(bottom, h * 0.4)) / h
    const half = Math.max(300, Math.min(760, 300 + (aspect - 0.55) * 560))
    const z0 = TRAY.z - 30
    const z1 = BANK_Z + 60
    const target = new THREE.Vector3(0, 0, (z0 + z1) / 2 + 10)
    const tall = Math.min(1, Math.max(0, (1.2 - aspect) / 0.6))
    const up = ELEVATION + (ELEVATION_TALL - ELEVATION) * tall
    const dir = new THREE.Vector3(0, Math.sin(up), Math.cos(up))
    const pts = [
      [-half, 0, z0], [half, 0, z0], [-half, 0, z1], [half, 0, z1], [-half * 0.8, 60, z0], [half * 0.8, 60, z0],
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
      let wide = 0
      for (const p of pts) {
        const q = p.clone().project(cam)
        wide = Math.max(wide, Math.abs(q.x))
        lo = Math.min(lo, q.y)
        hi = Math.max(hi, q.y)
      }
      return wide < 0.92 && hi - lo < (yt - yb) * 0.94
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
    cam.setViewOffset(w, h, 0, (shift * h) / 2, w, h)
  }

  // Where things go on the table.

  private handX(j: number, n: number) {
    return SEAT[0] + (j - (n - 1) / 2) * HAND_GAP
  }

  /** A card's place: in the dealer's row, or fanned up from a hand's circle (a doubled card sideways). */
  private cardPose(t: TableCard, i: number, hand: number, n: number): Pose {
    const flip = t.up ? 0 : Math.PI
    const y = CARD_T / 2 + 0.2 + i * 0.85
    if (hand < 0) return { x: DEALER[0] + i * DEALER_STEP, y, z: DEALER[1], yaw: 0, flip }
    const x = this.handX(hand, n) - 8 + i * FAN[0] + (t.sideways ? 10 : 0)
    const z = SEAT[1] - 47 - CARD_H / 2 - 4 + i * FAN[1] + (t.sideways ? -14 : 0)
    return { x, y, z, yaw: t.sideways ? Math.PI / 2 : 0, flip }
  }

  /** Where each stack of chips stands. */
  private stackAt(key: string, n: number): [number, number] {
    const [kind, j, part] = key.split(':')
    const hx = this.handX(Number(j ?? 0), n)
    switch (kind) {
      case 'stake':
        return [hx + (part === 'a' ? -23 : part === 'b' ? 23 : 0), SEAT[1]]
      case 'win':
        return [hx + (part === 'd' ? 68 : 46), SEAT[1] + 8]
      case 'ins':
        return [-72, ARC_Z + 432]
      case 'insw':
        return [-116, ARC_Z + 430]
      default: {
        // The player's own: column j of the row by the armrest.
        const col = Number(j)
        return [BANK_X0 + (col % 8) * BANK_STEP, BANK_Z + Math.floor(col / 8) * 46]
      }
    }
  }

  /** The top of a tube of these chips in the dealer's tray. */
  private trayAt(chip: Chip): Pose {
    const i = TRAY_TUBES.indexOf(chip)
    const pitch = TRAY.w / TRAY_TUBES.length
    return { x: TRAY.x - TRAY.w / 2 + pitch * (i + 0.5), y: 52, z: TRAY.z + TRAY.d / 2 - 8, yaw: 0, flip: Math.PI / 2 }
  }

  private shoeMouth(): Pose {
    const fx = -Math.sin(SHOE.turn)
    const fz = -Math.cos(SHOE.turn)
    return { x: SHOE.x + fx * 30, y: 14, z: SHOE.z + fz * 30, yaw: SHOE.turn, flip: Math.PI }
  }

  // Playing the log.

  /** Steps to play, after any still playing. */
  play(events: TableEvent[]) {
    this.queue.push(...events)
    if (!this.playing) this.advance(performance.now())
  }

  /** Shows a table at once, with nothing moving (a page coming back to a game). */
  show(snap: Snap) {
    this.apply({ kind: 'clear', snap }, performance.now(), true)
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
    const n = snap.hands.length
    const want = new Map<number, Pose>()
    snap.dealer.forEach((t, i) => want.set(t.card.id, this.cardPose(t, i, -1, n)))
    snap.hands.forEach((h, j) => h.cards.forEach((t, i) => want.set(t.card.id, this.cardPose(t, i, j, n))))
    const cardsOf = new Map<number, TableCard>()
    for (const t of [...snap.dealer, ...snap.hands.flatMap((h) => h.cards)]) cardsOf.set(t.card.id, t)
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
      if (!c) {
        c = this.addCard(cardsOf.get(id)!, instant ? to : this.shoeMouth())
        if (!instant) {
          this.moveCard(c, to, at(dealt * 90, 460), 460, 26, undefined, false)
          if (this.o.sound !== false) window.setTimeout(() => cardSound('deal'), dealt * 90 + 40)
          dealt++
        } else c.pose = { ...to }
        continue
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

    // Chips.
    const stacks = new Map<string, number>()
    snap.hands.forEach((h, j) => {
      if (h.doubled) {
        stacks.set(`stake:${j}:a`, h.stake / 2)
        stacks.set(`stake:${j}:b`, h.stake / 2)
      } else stacks.set(`stake:${j}`, h.stake)
      stacks.set(`win:${j}${h.doubled ? ':d' : ''}`, h.win)
    })
    stacks.set('ins', snap.insurance)
    stacks.set('insw', snap.insuranceWin)
    // Keys follow the hands: a split pushes the hands after it along; a double's stake becomes its first half.
    if (prev && e.kind === 'split') this.renameStacks((j) => (j > prev.active ? j + 1 : j))
    if (prev && e.kind === 'double') {
      const j = prev.active
      const old = this.chips.get(`stake:${j}`)
      if (old) {
        this.chips.delete(`stake:${j}`)
        this.chips.set(`stake:${j}:a`, old)
      }
    }
    const fromTray = e.kind === 'settle' || (e.kind === 'insurance' && snap.insuranceWin > 0)
    const toTray: EventKind[] = ['settle', 'bust', 'insurance']
    let order = 0
    const keys = new Set([...stacks.keys(), ...[...this.chips.keys()].filter((k) => !k.startsWith('bank'))])
    for (const key of keys) {
      const amount = stacks.get(key) ?? 0
      const have = this.chips.get(key) ?? []
      const sum = have.reduce((s, c) => s + c.chip, 0)
      if (sum === amount) {
        // Still where it should be? (A split or double moves a stack.)
        this.restack(key, have, n, at(pause, 360), instant)
        continue
      }
      let add: Chip[] = []
      let remove: ChipObj[] = []
      if (amount > sum) add = chipsFor(amount - sum)
      else if (amount === 0) remove = have
      else {
        remove = have
        add = chipsFor(amount)
      }
      const dest = (c: ChipObj) => (toTray.includes(e.kind) ? this.trayAt(c.chip) : this.bankTop(c.chip))
      remove
        .slice()
        .reverse()
        .forEach((c, i) => {
          c.leaving = true
          this.flying.push(c)
          this.moveChip(c, dest(c), at(pause + order * 30 + i * 45, 420), 420, 50, () => (this.flying = this.flying.filter((f) => f !== c)), instant)
        })
      const kept = have.filter((c) => !remove.includes(c))
      this.chips.set(key, kept)
      add.forEach((chip, i) => {
        const c = this.newChip(chip, fromTray ? this.trayAt(chip) : this.bankTop(chip))
        kept.push(c)
        const delay = pause + (remove.length ? 220 : 0) + order * 30 + i * 55
        if (this.o.sound !== false && !instant) window.setTimeout(() => chipSound(i === add.length - 1 ? 2 : 1), delay + 380)
        this.restack(key, kept, n, at(delay, 420), instant, c)
      })
      if (!add.length) this.restack(key, kept, n, at(pause, 360), instant)
      if (remove.length && this.o.sound !== false && !instant) window.setTimeout(() => chipSound(3), pause + 300)
      order++
    }

    // The player's own chips: taken from at once when they go down, given to once the chips have come back.
    const bankroll = snap.bankroll
    const was = prev?.bankroll ?? -1
    if (instant || bankroll < was) this.setBank(bankroll)
    else if (bankroll > was) window.setTimeout(() => !this.disposed && this.setBank(bankroll), end + 20)

    this.dirty = true
    const minimum: Partial<Record<EventKind, number>> = { card: 420, flip: 560, settle: 650, collect: 900, shuffle: 700, clear: 400, bust: 500 }
    return instant ? 0 : Math.max(end, minimum[e.kind] ?? 260) + 40
  }

  private renameStacks(f: (j: number) => number) {
    const next = new Map<string, ChipObj[]>()
    for (const [k, v] of this.chips) {
      const parts = k.split(':')
      if ((parts[0] === 'stake' || parts[0] === 'win') && parts[1] !== undefined) parts[1] = String(f(Number(parts[1])))
      next.set(parts.join(':'), v)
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
    const c: CardObj = { id: t.card.id, mesh, pose: { ...at } }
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

  /** The player's own chips as they would stack them: a few of each small value and the rest in large (see bankChips). */
  private setBank(amount: number) {
    for (const k of [...this.chips.keys()]) if (k.startsWith('bank')) this.chips.delete(k)
    let col = 0
    for (const [chip, count] of bankChips(amount)) {
      for (let s = 0; s < count; s += BANK_STACK) {
        const list: ChipObj[] = []
        const key = `bank:${col++}`
        for (let i = 0; i < Math.min(BANK_STACK, count - s); i++) {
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
  private bankTop(chip: Chip): Pose {
    for (const [k, list] of this.chips) {
      if (!k.startsWith('bank') || !list.length || list[0].chip !== chip) continue
      const [x, z] = this.stackAt(k, 1)
      return { x, y: list.length * CHIP_T, z, yaw: 0, flip: 0 }
    }
    const [x, z] = this.stackAt('bank:3', 1)
    return { x, y: 0, z, yaw: 0, flip: 0 }
  }

  // Drawing.

  start() {
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop)
      // The camera's rate: a frame each 1/FPS s, whatever the screen's.
      if (now - this.last < 1000 / FPS - 4) return
      this.last = now
      this.tick(now)
    }
    this.raf = requestAnimationFrame(loop)
  }

  private tick(now: number) {
    if (this.playing && now >= this.playing.until) this.advance(now)
    let moving = false
    for (const c of [...this.cards.values()]) moving = this.stepCard(c, now) || moving
    for (const list of [...this.chips.values(), this.flying]) for (const c of list) moving = this.stepChip(c, now) || moving
    if (moving || this.dirty) {
      this.drawChips()
      this.gl.setRenderTarget(this.rt)
      this.gl.render(this.scene, this.camera)
      this.gl.setRenderTarget(null)
      this.dirty = false
    }
    const u = this.post.material.uniforms
    if (!this.o.still) u.uTime.value = now / 1000
    // The camera's exposure breathing, as auto-exposure does.
    u.uExposure.value = 1 + Math.sin(now / 2300) * 0.008
    this.gl.render(this.postScene, this.postCamera)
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
