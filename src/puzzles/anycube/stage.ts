// anycube's board in 3D. The board stands in one of six worlds (worlds.ts): columns of real stone, glass or
// steel (textures.ts) under that world's sky and sun, over its water, mist, lava, desert, clouds or space. The
// exit is a black hole on its column; the one who plays is a head (skins.ts). All the light and shade is the
// engine's: the sky the surfaces mirror, the sun that casts the shadows, light from round about, and the glow
// of the lava, the portals and what the black hole pulls in lighting what is near (see CLAUDE.md).
//
// The camera looks at the board without perspective, from one of its corners along a diagonal (isometric), so
// that a column one step down and one further away shows just where a nearer one's top does: game.ts makes
// such a way real. It turns round the board a quarter at a time.
//
// The moves play out here as game.ts says they go, with the camera's part in them: the board flies in as a
// level begins, the picture shakes as the head knocks into a column or lands, and closes in on the black hole
// as the head is pulled into it, the board after it. A head that goes over the edge falls, the wind echoing, the
// picture going black in big pixels, and coming back with the level as it began.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'

import { glassOn } from '@/components/look'
import { sceneReady } from '@/layouts/curtain'
import { Pacer } from '@/shared/pace'
import { Post } from '@/shared/post'
import { seeded } from '@/shared/random'
import { type RenderingKey, type SceneParts, applyRendering, isRenderingKey, isRigKey, renderingTuning } from '@/shared/rendering'
import { compileFor, compilePart, quiet } from '@/shared/warm'
import { type Action, type Board, type Direction, type Level, type Move, type State, DIRECTIONS, START_STATE, VIEWS, VOID_DEPTH, act, lavaLevel, readLevel, solve, standing, turned } from './game'
import { ALL_IN_S, Breakup, CRUMBLE_DEPTH, CRUMBLE_S, LOOSE_S, STONES, TORN_DEPTH, keepHaze, loadBreakup, loadPart } from './breakup'
import { chosenSkin } from './chosen'
import { Carpet } from './carpet'
import { Dust, type DustKind } from './dust'
import { LavaMaterial, lavaMaps } from './lava'
import { placeOf, worldIn } from './courses'
import { MOTES_LOOP_S, makeMotes } from './motes'
import { Outline } from './outline'
import { Squeeze } from './portal'
import type { Skin } from './skins'
import { Spring } from './spring'
import { type SurfaceKind, FBM_PERIOD, POINTS_PERIOD, fbmTexture, pointsTexture, prepare, surface, worldUV } from './textures'
import { CONVEYOR_SUNK, conveyorTop, runBelts } from './tops'
import { anycubeTuning as T } from './tuning'
import { type World, WORLDS } from './worlds'

/** The world `level` is set in: its set's, for one of theirs; else level `index`'s of anycube's first worlds, five levels each. */
const worldFor = (level: Level, index: number) => {
  const place = placeOf(level)
  return place ? worldIn(place.course, place.i) : WORLDS[Math.min(WORLDS.length - 1, Math.floor(index / 5))]
}

/** A column's side (mm), the gap between two, the head's side, edges' rounding. */
const CELL = 100
const GAP = 4
const CUBE = 84
const ROUND_R = 6
/** How far below height 0 the lava sea is, where it is not up to a height of the level's. */
const BELOW_Y = -3 * CELL
/** The columns go down this far, out of sight in the haze or the lava. */
const FOOT_Y = -10 * CELL
/** The camera's height over the board, as it looks along a diagonal: the board's isometric angle. */
const ISO_ELEVATION_RAD = Math.asin(1 / Math.sqrt(3))
/** How far the camera stands from the board's middle (no perspective: only so that all of it is in front). */
const CAMERA_DISTANCE = 20000
/** The chips off a column hit: how wide (mm), and the most there are at once. */
const SHARD = 44
const SHARDS_MAX = 200
/** How fast what falls loose speeds up (mm/s²). */
const SHARD_GRAVITY = CELL * 22
/** A brittle column's dust: chalk. */
const BRITTLE_DUST = '#eee4d4'
/** How long a brittle column's pieces are seen. */
const SMASH_MS = 1000
/** A level won: how long what lay on a column takes into the black hole. */
const PULL_MS = 1250
/** The black hole: a cube as big as a column is across. */
const CORE = CELL - GAP
/** How far the camera closes in on the black hole as it swallows the screen, and comes out as it gives it back. */
const SWALLOW_ZOOM = 1.5
/** A timed level's time up: how long the lava takes to well up over everything. */
const FLOOD_MS = 900
/** Where a timed level's lava starts from: low in the haze, but in sight under a small board. */
const RISE_FROM_Y = -7 * CELL
/** The portals' colours, a pair each. */
const PORTAL_COLORS = ['#38bdf8', '#e879f9']

/** Where the board's middle is: the pictured part of the screen, CSS px from each edge. */
export type Insets = { top: number; right: number; bottom: number; left: number }

export type Sound = 'slide' | 'impact' | 'land' | 'fall' | 'burn' | 'win' | 'portal' | 'spring' | 'switch' | 'crack' | 'quake' | 'rise' | 'brake' | 'arrow' | 'seen' | 'turn' | 'appear' | 'tick' | 'tear' | 'emerge' | 'smash'

export type StageOptions = {
  insets?: () => Insets
  still?: boolean
  /** A move began (`moves`: how many the level has taken now, undone ones not counted). */
  onMove?: (m: Move, moves: number) => void
  /** The head is at rest, after a move; `won` once the black hole has taken the board. */
  onRest?: (state: { moves: number; won: boolean }) => void
  /** A level came in (begun, or begun again after a loss): the clock starts. */
  onBegin?: () => void
  /** Each sound to play, as it happens (`k`: how hard, 0–1). */
  onSound?: (kind: Sound, k?: number) => void
  /** Who plays: the one chosen in this browser unless said. */
  skin?: Skin
}

/** A stretch of the head's way: from, to, how long, how it goes, and what happens as it ends. */
type Leg = { from: THREE.Vector3; to: THREE.Vector3; ms: number; kind: 'slide' | 'drop' | 'arc' | 'hop' | 'portal' | 'sink' | 'fall' | 'burn' | 'wait'; then?: () => void }

/** Something that plays over time: `fn` with how far along it is (0–1), and what follows it. */
/** What the player asks for: a move or a turn (game.ts), a stroke across the screen, or the view back as it was at first. */
type Asked = Action | { dx: number; dy: number } | 'home'
/** The most of it kept for its turn. */
const ASKED_MOST = 8
type Anim = { t0: number; ms: number; fn: (k: number) => void; then?: () => void }

/** A column of the board, and what stands on it. */
type Column = { cell: number; group: THREE.Group; body: THREE.Mesh; button?: THREE.Object3D; spring?: Spring; carpet?: Carpet; ring?: THREE.Mesh; y: number }

/** Uniformly faster over the first quarter, then on at that speed to a dead stop. */
function slideEase(t: number) {
  const a = 0.25
  const v = 1 / (1 - a / 2)
  return t < a ? (v * t * t) / (2 * a) : v * (a / 2 + t - a)
}
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
/** How far over where it comes down a spring throws the head (cells). */
const HOP_OVER = 0.6

/** A chip of stone: a lump with no two sides alike, flat where it broke. */
function chipShape() {
  const g = new THREE.IcosahedronGeometry(SHARD / 2, 0)
  const at = g.attributes.position
  const rnd = seeded(7)
  const far = new Map<string, number>()
  for (let i = 0; i < at.count; i++) {
    const key = [at.getX(i), at.getY(i), at.getZ(i)].map((v) => Math.round(v)).join()
    if (!far.has(key)) far.set(key, 0.55 + rnd() * 0.6)
    const k = far.get(key)!
    at.setXYZ(i, at.getX(i) * k, at.getY(i) * k * 0.7, at.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
}

/** How long the head takes into one portal and out of the other. */
const PORTAL_MS = 460
/** How long the head takes to go under the lava, and how deep it is in it (cells) `s` seconds after it comes onto it: held up, then going under. */
const SINK_MS = 700
const sunkIn = (s: number) => 0.55 * (1 - Math.exp(-s / 0.05)) + 0.75 * s
/** How long after it the picture starts to go black. */
const BURN_VEIL_MS = 320

/**
 * A spring's throw onto a top `up` cells higher: how long it takes, and where it is `t` (0–1) of the way on: how far across
 * (0–1), and how high (cells). Thrown up and falling as all that falls does; onto a higher top, across only once it is over it.
 */
function hopOf(up: number) {
  const g = 2 / (T.values.dropMs / 1000) ** 2
  const high = Math.max(0, up) + HOP_OVER
  const rise = Math.sqrt((2 * high) / g)
  const fall = Math.sqrt((2 * (high - up)) / g)
  const s = rise + fall
  const clear = Math.max(0, rise - fall) / s
  return {
    ms: s * 1000,
    at: (t: number) => ({
      across: up > 0 ? THREE.MathUtils.smoothstep(t, clear * 0.9, 1) : t,
      up: g * rise * t * s - (g * (t * s) ** 2) / 2,
    }),
  }
}

/** A spring let go: over and back, settling. */
const springBack = (t: number) => Math.exp(-6 * t) * Math.cos(t * Math.PI * 3.2)

/** A face of the head, its pixels as a texture (sharp, a pixel each), and how rough each is. */
function faceTextures(skin: Skin, rows: string[]) {
  const n = rows.length
  const color = new Uint8Array(n * n * 4)
  const rough = new Uint8Array(n * n * 4)
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      // (A texture's first row is its bottom.)
      const i = ((n - 1 - y) * n + x) * 4
      const c = new THREE.Color(skin.colors[ch] ?? '#ff00ff')
      color.set([c.r * 255, c.g * 255, c.b * 255, 255], i)
      const r = Math.round((skin.rough?.[ch] ?? 0.6) * 255)
      rough.set([r, r, r, 255], i)
    }),
  )
  // (The colours were read as sRGB into linear: put back.)
  for (let i = 0; i < color.length; i += 4) for (let j = 0; j < 3; j++) color[i + j] = Math.round(Math.pow(color[i + j] / 255, 1 / 2.2) * 255)
  const make = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat)
    t.magFilter = THREE.NearestFilter
    t.minFilter = THREE.NearestFilter
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.needsUpdate = true
    return t
  }
  return { map: make(color, true), roughnessMap: make(rough, false) }
}

/** A face of the head's stuff: lit, but for a skin that no light comes off. */
type HeadMaterial = THREE.MeshStandardMaterial | THREE.MeshBasicMaterial

/** A head's materials in `skin`: its face open and blinking, and its six sides (a box's: +x, -x, +y, -y, +z its front, -z). */
function headMaterials(skin: Skin) {
  const face = (rows: string[]): HeadMaterial => skin.isVoid ? new THREE.MeshBasicMaterial({ color: 0, fog: false }) : new THREE.MeshStandardMaterial({ ...faceTextures(skin, rows), roughness: 1, metalness: 0 })
  const open = face(skin.faces.front)
  const blink = face(skin.blink)
  const mats = [face(skin.faces.right), face(skin.faces.left), face(skin.faces.top), face(skin.faces.bottom), open, face(skin.faces.back)]
  return { open, blink, mats }
}

/** The sky round a world, as a scene for the surfaces to mirror: a dome from the zenith to the horizon to the ground, and the sun in it. */
function skyScene(w: World) {
  const scene = new THREE.Scene()
  const geo = new THREE.SphereGeometry(100, 48, 24)
  const [top, mid, low] = w.sky.map((c) => new THREE.Color(c))
  const colors: number[] = []
  const p = geo.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 100
    const c = y >= 0 ? mid.clone().lerp(top, Math.pow(y, 0.6)) : mid.clone().lerp(low, Math.pow(-y, 0.4))
    colors.push(c.r, c.g, c.b)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })))
  // The sun, bright enough to show as a hard highlight in what is polished.
  const sun = new THREE.Mesh(new THREE.CircleGeometry(5, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(w.sun.color).multiplyScalar(20 * w.sun.k) }))
  const el = THREE.MathUtils.degToRad(w.sun.elevation)
  const az = THREE.MathUtils.degToRad(w.sun.azimuth)
  sun.position.set(Math.cos(el) * Math.cos(az) * 90, Math.sin(el) * 90, Math.cos(el) * Math.sin(az) * 90)
  sun.lookAt(0, 0, 0)
  scene.add(sun)
  if (w.below === 'lava') {
    // The lava sea's glow from below.
    const glow = new THREE.Mesh(new THREE.CircleGeometry(80, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff4a12').multiplyScalar(3) }))
    glow.position.y = -60
    glow.rotation.x = -Math.PI / 2
    scene.add(glow)
  }
  if (w.below === 'space') {
    // A nebula's glow across the sky, for the steel to mirror.
    const band = new THREE.Mesh(new THREE.TorusGeometry(90, 14, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color('#5b4bb0').multiplyScalar(1.6) }))
    band.rotation.set(1.1, 0.3, 0)
    scene.add(band)
    // The stars, and a far galaxy's band.
    const rnd = seeded(5)
    for (let i = 0; i < 260; i++) {
      const star = new THREE.Mesh(new THREE.SphereGeometry(0.25 + rnd() * 0.4, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(0.55 + rnd() * 0.15, 0.4, 0.8).multiplyScalar(4 + rnd() * 10) }))
      const v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize().multiplyScalar(95)
      star.position.copy(v)
      scene.add(star)
    }
  }
  return scene
}

/** How each world's sky moves behind the board (the index the sky's shader goes by). */
const SKY_MOTION: Record<World['below'], number> = { water: 0, mist: 1, lava: 2, desert: 3, clouds: 4, space: 5 }

/**
 * The sky behind the board, on the whole picture, from its top to its foot, and moving: clouds drifting over a
 * sunset, mist rolling, smoke and embers going up over the lava, dust blowing over the desert, soft clouds sailing
 * by, stars twinkling. (The sky's own colours, nothing lit: drawn first, behind all.)
 */
function skyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTop: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uTime: { value: 0 }, uMotion: { value: 0 }, uAspect: { value: 1 }, uFbm: { value: fbmTexture() }, uPoints: { value: pointsTexture() } },
    depthTest: false,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = position.xy * 0.5 + 0.5;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uLow;
      uniform float uTime;
      uniform float uMotion;
      uniform float uAspect;
      uniform sampler2D uFbm;
      uniform sampler2D uPoints;
      varying vec2 vUv;
      // (The noise baked: textures.ts fbmTexture.)
      float fbm(vec2 p) { return texture2D(uFbm, p / ${FBM_PERIOD.toFixed(1)}).r; }
      // Points of light (embers, stars) on a grid of cells, one at most in each, baked (textures.ts pointsTexture):
      // how bright, and its cell's own number.
      vec2 points(vec2 p, float size, float keep) {
        vec3 c = texture2D(uPoints, p / ${POINTS_PERIOD.toFixed(1)}).rgb;
        return vec2(step(keep, c.r) * smoothstep(size, 0.0, (1.0 - c.g) * 0.25), c.r);
      }
      void main() {
        vec2 p = vec2(vUv.x * uAspect, vUv.y);
        float t = uTime;
        vec3 col = mix(uLow, uTop, smoothstep(0.25, 1.0, vUv.y));
        int m = int(uMotion + 0.5);
        if (m == 0) {
          // Sunset: long thin clouds drifting along, lit from below by the sky's own low colour.
          float c = fbm(vec2(p.x * 1.6 - t * 0.02, p.y * 7.0));
          float band = smoothstep(0.55, 0.8, c) * smoothstep(0.35, 0.75, vUv.y);
          col = mix(col, mix(uLow, vec3(1.0), 0.25), band * 0.45);
        } else if (m == 1) {
          // Mist rolling by in layers.
          float a = fbm(vec2(p.x * 2.0 - t * 0.035, p.y * 3.0 + t * 0.01));
          float b = fbm(vec2(p.x * 3.5 + t * 0.02, p.y * 5.0 + 3.0));
          col = mix(col, mix(uLow, vec3(1.0), 0.35), smoothstep(0.45, 0.85, a * 0.6 + b * 0.4) * 0.5);
        } else if (m == 2) {
          // Smoke going up over the lava, and embers rising through it.
          float s = fbm(vec2(p.x * 2.2 + sin(t * 0.1) * 0.2, p.y * 2.0 - t * 0.06));
          col = mix(col, uTop * 0.35, smoothstep(0.45, 0.9, s) * 0.7);
          vec2 q = vec2(p.x * 26.0 + sin(p.y * 6.0 + t) * 0.4, p.y * 26.0 - t * 2.2);
          float e = points(q, 0.12, 0.93).x * (1.0 - vUv.y * 0.6);
          col += vec3(1.0, 0.42, 0.12) * e * 1.6;
        } else if (m == 3) {
          // Dust blowing across the desert.
          float d = fbm(vec2(p.x * 3.0 - t * 0.12, p.y * 9.0 + sin(p.x * 2.0 + t * 0.3) * 0.3));
          col = mix(col, mix(uLow, vec3(1.0, 0.92, 0.8), 0.3), smoothstep(0.5, 0.85, d) * (1.0 - vUv.y) * 0.6);
        } else if (m == 4) {
          // Soft clouds sailing by.
          float c = fbm(vec2(p.x * 1.4 - t * 0.025, p.y * 2.4));
          col = mix(col, vec3(1.0), smoothstep(0.5, 0.78, c) * 0.55);
        } else {
          // Stars, twinkling, far ones drifting slowly past.
          vec2 q = p * 90.0 + vec2(t * 0.6, 0.0);
          vec2 n = points(q, 0.09, 0.95);
          float s = n.x * (0.6 + 0.4 * sin(t * 2.0 + n.y * 40.0));
          float f = points(p * 220.0 + vec2(t * 0.25, 0.0), 0.12, 0.97).x * 0.5;
          col += vec3(0.85, 0.9, 1.0) * (s + f);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
}

/**
 * A piece on its way round and into the black hole (or, `out`, back out of it): where it set off from, about the
 * black hole's middle (`r`, `a`: across, `y`: up), when (s after it was made) and for how long (s).
 */
/** Where the corners of a box stand on the screen, as a rectangle, and the nearest of them to the eye. */
function screenRect(camera: THREE.Camera, pts: THREE.Vector3[]) {
  const p = pts.map((v) => v.clone().project(camera))
  return { x0: Math.min(...p.map((v) => v.x)), x1: Math.max(...p.map((v) => v.x)), y0: Math.min(...p.map((v) => v.y)), y1: Math.max(...p.map((v) => v.y)), z: Math.min(...p.map((v) => v.z)) }
}

/** The eight corners of an upright box `w` wide, standing round `c`, from `bottom` to `top`. */
const boxCorners = (c: THREE.Vector3, w: number, top: number, bottom: number) => [-1, 1].flatMap((dx) => [-1, 1].flatMap((dz) => [top, bottom].map((y) => new THREE.Vector3(c.x + (dx * w) / 2, y, c.z + (dz * w) / 2))))

/** The surfaces world `w` is made of: kind, and whether cracked (see makeWorld). */
function surfacesOf(w: World): [SurfaceKind, boolean][] {
  return [
    [w.surface, false],
    [w.surface, true],
    [w.surface === 'clay' ? 'slate' : 'clay', true],
    [w.surface === 'sandstone' ? 'clay' : 'sandstone', false],
  ]
}

/** How much of its way a fall goes at the speed it starts with (the rest speeding up): its start as fast as a slide. */
const FALL_START = 0.35

type Pull = { r: number; a: number; y: number; lift: number }

/** Where a thing is on its way round and into the black hole, `u` of the way in (0: where it set off, 1: in), about the hole's middle; its size there, 0–1. */
function pulled(f: Pull, u: number, to: THREE.Vector3) {
  // Round and round (the way the baked pieces and the bits of light go), ever faster and nearer; lifted first, then down into it.
  const r = f.r * (1 - u * u)
  const a = f.a - Math.PI * 2 * 1.3 * Math.pow(u, 2.2)
  to.set(Math.cos(a) * r, f.y * (1 - easeInOut(u)) + f.lift * Math.sin(Math.PI * Math.min(1, u * 1.15)), Math.sin(a) * r)
  return 1 - Math.max(0, (u - 0.55) / 0.45) ** 2
}

export class Stage {
  private gl: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, CAMERA_DISTANCE * 3)
  private post: Post
  private pacer = new Pacer([
    () => {
      if (!this.post.occlusion) return false
      this.post.occlusion = false
      return true
    },
  ])
  private key: THREE.SpotLight
  private fill: THREE.RectAreaLight
  private bounce: THREE.HemisphereLight
  private lavaLight: THREE.RectAreaLight
  private holeLight: THREE.PointLight
  private pmrem: THREE.PMREMGenerator

  // The world and the board in it.
  private world: World = WORLDS[0]
  private worldMade: World | null = null
  private boardGroup = new THREE.Group()
  private belowGroup = new THREE.Group()
  private columns = new Map<number, Column>()
  private materials: Record<'column' | 'cracked' | 'quake' | 'brittle' | 'gate' | 'chrome' | 'button' | 'shard', THREE.MeshPhysicalMaterial>
  private portalMats = PORTAL_COLORS.map((c) => new THREE.MeshStandardMaterial({ color: '#05070a', emissive: c, emissiveIntensity: 2.4, roughness: 0.3, metalness: 0.6 }))
  private lava: THREE.Mesh | null = null
  /** The lava sea's material: made when a level first has lava. */
  private lavaMaterial: LavaMaterial | null = null
  private lavaY = 0

  // The black hole.
  private hole = new THREE.Group()
  private motes = makeMotes(CORE)
  /** When the bits of light were last moved on. */
  private motesAt = 0
  private core: THREE.Mesh
  /** How much the black hole's light and its bits of light show (0–1): none while it covers the screen. */
  private holeGlow = 1
  /** The sky behind all, moving. */
  private skyMaterial = skyMaterial()
  private skyMesh: THREE.Mesh | null = null
  /** How hard the black hole is pulling all in (0–1): a level won. */
  private pulling = 0
  /**
   * What is seen in the black hole, on all six of its faces: a deep black, far stars, laid on the screen (its middle
   * on the cube's, its size the cube's), not on the faces, so that turning round it shows always the same. (Its own
   * light, the stars': nothing here is light falling on it.)
   */
  private holeMaterial = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAspect: { value: 1 }, uSize: { value: 0.1 }, uHunger: { value: 0 }, uPoints: { value: pointsTexture() } },
    vertexShader: `
      uniform float uAspect;
      uniform float uSize;
      varying vec2 vP;
      void main() {
        vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec4 o = projectionMatrix * modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec2 d = c.xy / c.w - o.xy / o.w;
        d.x *= uAspect;
        vP = d / uSize;
        gl_Position = c;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uHunger;
      varying vec2 vP;
      uniform sampler2D uPoints;
      // (The stars baked: textures.ts pointsTexture.)
      vec3 stars(vec2 p, float scale) {
        vec3 c = texture2D(uPoints, p * scale / ${POINTS_PERIOD.toFixed(1)}).rgb;
        float lit = step(0.93, c.r) * smoothstep(0.09, 0.0, (1.0 - c.g) * 0.25);
        float twinkle = 0.75 + 0.25 * sin(uTime * 1.7 + c.r * 50.0);
        return lit * twinkle * mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.85, 0.7), c.b) * 2.2;
      }
      void main() {
        // Black, deep, and far stars.
        vec3 col = vec3(0.002, 0.0015, 0.005);
        col += (stars(vP, 7.0) + stars(vP + 3.1, 13.0) * 0.5) * (0.5 + uHunger * 0.5);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  /** The level passed: the next comes in out of the black hole. */
  private arriving = false
  private urgency = 0
  /** How big the black hole's inside is shown (its shader's uSize), and while a level is backed out into, what it was as the last went, and how far on from it. */
  private holeSizeNow = 1
  private holeSizeFrom: number | null = null
  private holeSizeK = 0

  // The head.
  private head = new THREE.Group()
  private headShape = new RoundedBoxGeometry(CUBE, CUBE, CUBE, 3, ROUND_R)
  private squeeze = new Squeeze(CUBE, ROUND_R)
  private headBody: THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>
  private outline: Outline
  private faceOpen: HeadMaterial
  private faceBlink: HeadMaterial
  private headMats: HeadMaterial[]
  private facing = 0
  private faceFrom = 0
  private faceTo = 0
  private faceT0 = 0
  private squash: { t0: number; axis: THREE.Vector3; k: number } | null = null
  private nextBlink = 0

  // The chips.
  private shards: THREE.InstancedMesh
  private shardState: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; life: number; age: number; size: number; index: number }[] = []
  /** The level's break-up, baked (see breakup.ts), once it has come; and a brittle column's and a cracked one's, one for them all. */
  private breakup: Breakup | null = null
  private baked: Partial<Record<'smash' | 'crumble', Breakup | 'asked'>> = {}
  /** What is breaking up now: each, how to be rid of it. */
  private breaking = new Set<() => void>()

  /** Where the head is from a carpet, worked out in (see stepCarpets). */
  private overCarpet = new THREE.Vector3()
  /** The dust thrown up. */
  private dust: Dust

  // Play.
  private board: Board | null = null
  private level: Level | null = null
  private state: State = START_STATE
  private at = 0
  /** The moves made since the level came in. */
  private moves = 0
  /** The way played since the level (re)began: each move and turn of the view, in turn, as game.ts's act() takes them. */
  private played: Action[] = []
  private won = false
  private legs: Leg[] = []
  private legAt = -1
  private after: (() => void) | null = null
  /** What the player asked for while the head was on its way or the view turning, each done in its turn. */
  private asked: Asked[] = []
  /** A level coming in, or going: no moves until it is over. */
  private changing = false
  /** The level the columns were last made for. */
  private builtFor: Level | null = null
  private anims: Anim[] = []

  // The camera.
  private yawNow = 0
  private turning: { from: number; to: number; t0: number } | null = null
  /** Turned by hand, from where (see spin). */
  private quarter = 0
  /** How many mm of the board a CSS px shows (the board fitted whole, whichever way it is turned). */
  private mmPerPx = 1
  private corners: THREE.Vector3[] = []
  /** Shown as the editor's preview (showLevel): from which quarter, and its whole ground framed. */
  private preview: { quarter: -1 | 0 | 1; whole: boolean } | null = null
  private middle = new THREE.Vector3()
  private zoom = 1
  /**
   * The editor's preview turned by hand, beyond the view it is seen from (orbitBy): radians round and up, how near, the
   * speed it keeps turning at once let go, and whether it is held or going back home.
   */
  private orbit = { yaw: 0, pitch: 0, zoom: 1, vYaw: 0, vPitch: 0, held: false, home: false }
  /**
   * The editor's preview centred on a cell (focusCell): the point it is centred on now and its speed, the cell's top it
   * is on its way to (null: back to the whole board), and how much it holds the picture there (0: not at all), with its speed.
   */
  private pick = { at: new THREE.Vector3(), v: new THREE.Vector3(), to: null as THREE.Vector3 | null, w: 0, wv: 0 }
  private fitting = false
  /** Where the camera closes in on (in its own plane: mm across, mm up), and how far (0: on the board's middle). */
  private focus = new THREE.Vector3()
  private focusK = 0
  private shakeUntil = 0
  private shakeK = 0
  private flyIn = 0
  private size = { w: 1, h: 1 }

  private raf = 0
  private compiled = false
  private disposed = false
  private untune: () => void
  private clockAt = performance.now()
  /** Nothing drawn and nothing played while set (kept for later, out of sight). */
  paused = false

  constructor(
    canvas: HTMLCanvasElement,
    private o: StageOptions = {},
  ) {
    this.gl = quiet(new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: glassOn() }))
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.skyMaterial)
    sky.frustumCulled = false
    this.skyMesh = sky
    sky.renderOrder = -1000
    this.scene.add(sky)
    this.gl.toneMapping = THREE.CustomToneMapping
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = THREE.PCFShadowMap
    this.pmrem = new THREE.PMREMGenerator(this.gl)

    RectAreaLightUniformsLib.init()
    this.fill = new THREE.RectAreaLight(0xffffff, 1, 1000, 1000)
    this.fill.rotation.x = -Math.PI / 2
    this.key = new THREE.SpotLight(0xffffff, 1, 0, 0.6, 0.4, 0)
    this.key.castShadow = true
    this.key.shadow.mapSize.set(2048, 2048)
    this.bounce = new THREE.HemisphereLight('#dfe6ee', '#1a1614', 1)
    // The lava's light, up from its surface.
    this.lavaLight = new THREE.RectAreaLight('#ff6a2a', 0, 1000, 1000)
    this.lavaLight.rotation.x = Math.PI / 2
    // The light of what the black hole pulls in, on what is round it.
    this.holeLight = new THREE.PointLight('#ffb27a', 0, 0, 2)
    this.scene.add(this.fill, this.key, this.key.target, this.bounce, this.lavaLight, this.camera, this.boardGroup, this.belowGroup)

    const col = () => new THREE.MeshPhysicalMaterial({ roughness: 1, metalness: 0 })
    this.materials = {
      column: col(),
      cracked: col(),
      quake: col(),
      brittle: col(),
      gate: new THREE.MeshPhysicalMaterial({ ...surface('metal'), color: '#c9ccd2', metalness: 1, roughness: 1.1 }),
      chrome: new THREE.MeshPhysicalMaterial({ color: '#e8eaee', metalness: 1, roughness: 0.12 }),
      button: new THREE.MeshPhysicalMaterial({ color: '#e0412f', metalness: 0, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }),
      shard: col(),
    }
    for (const k of STONES) this.materials[k].onBeforeCompile = keepHaze

    // The black hole: a cube standing still on the exit, and through it, as through a window, what is beyond: the
    // same from wherever it is seen (see holeMaterial). Bits of hot light spiral into it from round about.
    this.core = new THREE.Mesh(new RoundedBoxGeometry(CORE, CORE, CORE, 3, ROUND_R), this.holeMaterial)
    this.holeLight.position.set(0, 0, 0)
    this.hole.add(this.core, this.motes, this.holeLight)
    this.scene.add(this.hole)

    // The head.
    const { open, blink, mats } = headMaterials(o.skin ?? chosenSkin())
    this.faceOpen = open
    this.faceBlink = blink
    this.headMats = mats
    this.headBody = new THREE.Mesh(this.headShape, this.headMats)
    this.headBody.castShadow = this.headBody.receiveShadow = true
    this.head.add(this.headBody)
    this.outline = new Outline(this.headBody, CUBE)
    this.scene.add(this.head)

    // The chips off a column hit.
    this.shards = new THREE.InstancedMesh(worldUV(chipShape(), new THREE.Vector3()), this.materials.shard, SHARDS_MAX)
    this.shards.count = 0
    this.shards.castShadow = true
    this.shards.frustumCulled = false
    this.scene.add(this.shards)
    this.dust = new Dust(this.scene, this.gl)

    this.post = new Post(this.gl, this.scene, this.camera, renderingTuning.values, o.still)
    const tune = (k: RenderingKey | keyof typeof T.values) => {
      if (isRenderingKey(k) || isRigKey(k)) applyRendering(k, renderingTuning.values, T.values, this.parts())
      if (k === 'margin') this.fit()
      this.lightWorld()
    }
    for (const k of [...Object.keys(renderingTuning.values), ...Object.keys(T.values)] as (RenderingKey | keyof typeof T.values)[]) tune(k)
    const unshared = renderingTuning.on(tune)
    const unown = T.on(tune)
    this.untune = () => {
      unshared()
      unown()
    }
  }

  /** Who plays now another: the head the same, in its new skin. */
  setSkin(skin: Skin) {
    const was = new Set([...this.headMats, this.faceOpen, this.faceBlink])
    const { open, blink, mats } = headMaterials(skin)
    for (const [i, m] of mats.entries()) {
      m.transparent = this.headMats[i].transparent
      m.opacity = this.headMats[i].opacity
    }
    this.faceOpen = open
    this.faceBlink = blink
    this.headMats = mats
    this.headBody.material = mats
    this.outline.clear()
    for (const m of was) {
      m.map?.dispose()
      if ('roughnessMap' in m) m.roughnessMap?.dispose()
      m.dispose()
    }
    this.post.cut()
  }

  // The world.

  /** Sets the board in `w`: its columns' stuff, its sky, its sun, and what lies below. */
  private makeWorld(w: World) {
    this.world = w
    if (this.worldMade === w) return
    this.worldMade = w
    // (Every world's surfaces painted aside meanwhile, the next world's first, so that none stalls its coming in.)
    const i = WORLDS.indexOf(w)
    prepare([...WORLDS.slice(i + 1), ...WORLDS.slice(0, i)].flatMap(surfacesOf))
    void lavaMaps().catch(() => {})
    const s = surface(w.surface)
    const set = (m: THREE.MeshPhysicalMaterial, from: ReturnType<typeof surface>, color = w.color) => {
      m.map = from.map
      m.normalMap = from.normalMap
      m.roughnessMap = from.roughnessMap
      m.color.set(color)
      m.roughness = w.roughness
      m.metalness = w.metalness
      m.clearcoat = w.clearcoat
      m.clearcoatRoughness = 0.12
      m.needsUpdate = true
    }
    set(this.materials.column, s)
    set(this.materials.cracked, surface(w.surface, true))
    // The quake columns: rock of another kind, split by its faults.
    set(this.materials.quake, surface(w.surface === 'clay' ? 'slate' : 'clay', true), '#f2ece6')
    this.materials.quake.metalness = 0
    this.materials.quake.clearcoat = 0
    // The brittle columns: pale, chalky rock, soft enough to smash.
    set(this.materials.brittle, surface(w.surface === 'sandstone' ? 'clay' : 'sandstone'), '#efe6d6')
    this.materials.brittle.metalness = 0
    this.materials.brittle.clearcoat = 0
    this.materials.brittle.roughness = 1
    set(this.materials.shard, s)

    const env = this.pmrem.fromScene(skyScene(w), 0.02).texture
    this.scene.environment?.dispose()
    this.scene.environment = env
    const sky = this.skyMaterial.uniforms
    sky.uTop.value.set(w.sky[0])
    sky.uLow.value.set(w.sky[1])
    sky.uMotion.value = SKY_MOTION[w.below]
    // (Over the lava sea, the sky is hidden all the way down: not drawn.)
    if (this.skyMesh) this.skyMesh.visible = w.below !== 'lava'

    // Below the board.
    for (const o of [...this.belowGroup.children]) {
      this.belowGroup.remove(o)
      if (o instanceof THREE.Mesh) o.geometry.dispose()
    }
    this.lava = null
    this.scene.fog = w.haze.k > 0 ? new THREE.Fog(w.sky[1], 1, 2) : null
    this.lightWorld()
  }

  /** The lava sea (a level with lava, or the lava world's own below it). */
  private makeLava(on: boolean) {
    if (this.lava) {
      this.belowGroup.remove(this.lava)
      this.lava.geometry.dispose()
      this.lava = null
    }
    this.lavaLight.intensity = 0
    if (!on) return
    const b = this.board!
    this.lavaMaterial ??= new LavaMaterial(this.gl)
    const feet = [...b.heights].flatMap((h, cell) => (h < 0 ? [] : [{ x: ((cell % b.w) - (b.w - 1) / 2) * CELL, z: (Math.floor(cell / b.w) - (b.d - 1) / 2) * CELL }]))
    this.lavaMaterial.setColumns(feet, (CELL - GAP) / 2)
    this.lava = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), this.lavaMaterial)
    this.lava.receiveShadow = true
    this.lava.rotation.x = -Math.PI / 2
    this.belowGroup.add(this.lava)
    this.lavaLight.intensity = 5
  }

  /** The lights as the world and the settings have them. */
  private lightWorld() {
    const w = this.world
    const v = T.values
    this.key.color.set(w.sun.color)
    this.key.intensity = v.key * w.sun.k
    this.fill.color.set(w.sky[0]).lerp(new THREE.Color('#ffffff'), 0.6)
    this.fill.intensity = v.fill * 0.6
    this.bounce.color.set(w.bounce.sky)
    this.bounce.groundColor.set(w.bounce.ground)
    this.bounce.intensity = v.bounce * w.bounce.k
    this.scene.environmentIntensity = v.env * w.env
    this.holeLight.intensity = (w.below === 'space' ? 2.4e5 : 9e4) * (1 + this.urgency * 2) * this.holeGlow
  }

  /** The sun's place over the board, and its shadows' reach. */
  private placeSun(b: Board) {
    const span = Math.max(b.w, b.d) * CELL
    const el = THREE.MathUtils.degToRad(this.world.sun.elevation)
    const az = THREE.MathUtils.degToRad(this.world.sun.azimuth)
    const far = span * 2.6
    this.key.position.set(Math.cos(el) * Math.cos(az) * far, Math.sin(el) * far + CELL, Math.cos(el) * Math.sin(az) * far)
    this.key.target.position.set(0, 0, 0)
    this.key.angle = Math.atan((span * 0.95) / far)
    this.key.shadow.camera.near = far * 0.4
    this.key.shadow.camera.far = far * 2
    this.key.shadow.camera.updateProjectionMatrix()
    this.fill.width = this.fill.height = span * 1.4
    this.fill.position.set(0, span * 1.6, 0)
    this.lavaLight.width = this.lavaLight.height = span * 1.6
    applyRendering('shadowSoft', renderingTuning.values, T.values, this.parts())
  }

  /** What the rendering settings go into (see rendering.ts). */
  private parts(): SceneParts {
    return { gl: this.gl, scene: this.scene, post: this.post, fill: this.fill, key: this.key, bounce: this.bounce, shadowSpan: () => 2 * this.key.position.distanceTo(this.key.target.position) * Math.tan(this.key.angle) }
  }

  // The level.

  /** Sets out `level` (level `index`'s world), coming in: the columns rise into place, the black hole opens, the head drops in. */
  setLevel(level: Level, index = 0) {
    this.preview = null
    this.orbit = { yaw: 0, pitch: 0, zoom: 1, vYaw: 0, vPitch: 0, held: false, home: false }
    this.pick = { at: new THREE.Vector3(), v: new THREE.Vector3(), to: null, w: 0, wv: 0 }
    this.level = level
    this.makeWorld(worldFor(level, index))
    void this.readyBreakup(level, index)
    this.begin()
  }

  /**
   * Sets out `level` (level `index`'s world) at once, as it stands, the head on its start: the workshop's board, as it
   * is edited. `preview`: seen from that quarter round (its grid's way), its whole ground framed, not only its columns.
   */
  showLevel(level: Level, index = 0, preview: { quarter: -1 | 0 | 1; whole: boolean } | null = null) {
    this.preview = preview
    this.boardGroup.visible = this.hole.visible = true
    this.level = level
    this.makeWorld(WORLDS[Math.min(WORLDS.length - 1, Math.floor(index / 5))])
    void this.readyBreakup(level, index)
    this.begin(true)
    this.drawVeil(1, false)
  }

  /** Nothing on the board: no column, no head, no black hole (the editor's preview of a draft with no column yet); the world as it was. */
  showEmpty() {
    this.boardGroup.visible = this.hole.visible = this.head.visible = false
  }

  /** The level set out (`atOnce`: as it stands, the head on its start, behind the veil; else coming in). */
  private begin(atOnce = false) {
    const level = this.level!
    const b = readLevel(level)
    this.board = b
    // (Each level, and each go at it, seen from the same corner: view 0.)
    // (The editor's preview from the view its grid is drawn as: showLevel.)
    const q = this.preview?.quarter ?? 0
    this.state = q ? turned(START_STATE, q) : START_STATE
    this.quarter = q
    this.yawNow = q * 90
    this.turning = null
    this.moves = 0
    this.played = []
    this.won = false
    this.asked = []
    this.legs = []
    this.after = null
    this.anims = []
    this.clearShards()
    this.headBody.geometry = this.headShape
    for (const go of [...this.breaking]) go()
    this.dust.clear()
    this.urgency = 0
    if (b.tiles.some((t) => t.kind === 'brittle')) void this.readyPart('smash')
    if (b.tiles.some((t) => t.kind === 'cracked')) void this.readyPart('crumble')
    // (A timed level's lava wells up from the deep as its time runs out.)
    this.makeLava(!!b.lava || this.world.below === 'lava' || !!level.seconds)
    void this.readyDust(b)
    // (Begun again after a loss: the columns already made are only set back, by standReady.)
    if (!(atOnce && this.builtFor === level)) this.buildBoard(b)
    this.builtFor = level
    this.placeSun(b)
    this.fit()
    this.setLava(true)
    if (atOnce) this.standReady()
    else if (this.arriving) this.arrive()
    else this.comeIn()
  }

  /** The board as it stands at the start, at once, and the head on its start, ready. */
  private standReady() {
    const b = this.board!
    this.holeSizeFrom = null
    this.settle(0)
    for (const m of this.boardMaterials()) {
      m.transparent = !!m.userData.isLate
      m.opacity = 1
    }
    this.overAll(false)
    this.holeGlow = 1
    this.pulling = 0
    this.hole.scale.setScalar(1)
    this.flyIn = 0
    this.zoom = 1
    this.focusK = 0
    this.at = b.start
    this.head.visible = true
    this.head.scale.setScalar(1)
    this.head.rotation.set(0, this.facing, 0)
    for (const m of [...this.headMats, this.faceOpen, this.faceBlink]) {
      m.transparent = false
      m.opacity = 1
    }
    this.head.position.copy(this.headOn(b.start))
    for (const c of this.columns.values()) {
      c.spring?.still()
      c.carpet?.still()
    }
    this.faceWay(this.towardCamera(), true)
    this.changing = false
    this.o.onBegin?.()
    this.rest()
  }

  /** The columns, each with what is on it, and the black hole on the exit's. */
  private buildBoard(b: Board) {
    for (const c of this.columns.values()) {
      this.boardGroup.remove(c.group)
      c.group.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose())
      c.carpet?.dispose()
    }
    this.columns.clear()
    const M = this.materials
    for (let cell = 0; cell < b.heights.length; cell++) {
      const h = b.heights[cell]
      if (h < 0) continue
      const t = b.tiles[cell]
      const top = this.columnTop(cell, h)
      // The column from its top down into what lies below; a column that can stand a step higher reaches a step further down.
      // (Under a conveyor it ends a little lower, the belt standing clear of it.)
      const sunk = t.kind === 'arrow' ? CONVEYOR_SUNK : 0
      const tall = top.y - sunk - FOOT_Y
      const geo = worldUV(new RoundedBoxGeometry(CELL - GAP, tall, CELL - GAP, 2, ROUND_R), new THREE.Vector3(top.x, top.y - sunk - tall / 2, top.z))
      const mat = t.kind === 'cracked' ? M.cracked : t.kind === 'gate' ? M.gate : t.kind === 'quake' ? M.quake : t.kind === 'brittle' ? M.brittle : M.column
      const body = new THREE.Mesh(geo, mat)
      body.position.y = -sunk - tall / 2
      body.castShadow = body.receiveShadow = true
      const group = new THREE.Group()
      group.position.copy(top)
      group.add(body)
      const column: Column = { cell, group, body, y: top.y }
      const on = (o: THREE.Mesh, y: number) => {
        o.position.y = y
        o.castShadow = o.receiveShadow = true
        group.add(o)
        return o
      }
      switch (t.kind) {
        case 'arrow': {
          // A conveyor, running its way.
          const belt = conveyorTop()
          const [dx, dz] = DIRECTIONS[t.dir]
          belt.rotation.y = Math.atan2(-dz, dx)
          group.add(belt)
          break
        }
        case 'brake':
          // A carpet: the cube stops on it.
          column.carpet = new Carpet()
          group.add(column.carpet.group)
          break
        case 'spring':
          column.spring = new Spring(M.chrome)
          group.add(column.spring.group)
          break
        case 'portal': {
          const ring = on(new THREE.Mesh(new THREE.TorusGeometry(32, 5, 12, 48), this.portalMats[t.pair % 2]), 4)
          ring.rotation.x = -Math.PI / 2
          // (Turning on itself: its shadow and shade the same.)
          ring.userData.isOutsideShading = true
          column.ring = ring
          const well = on(new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 2, 40), new THREE.MeshPhysicalMaterial({ color: '#02040a', roughness: 0.05, metalness: 0, clearcoat: 1 })), 1)
          well.receiveShadow = true
          break
        }
        case 'switch': {
          on(new THREE.Mesh(new THREE.CylinderGeometry(30, 32, 6, 40), M.chrome), 3)
          column.button = on(new THREE.Mesh(new THREE.CylinderGeometry(20, 21, 10, 32), M.button), 9)
          break
        }
        case 'gate':
          // Its top a plate of yellow, that it be seen to be one.
          on(new THREE.Mesh(new RoundedBoxGeometry(CELL - 16, 3, CELL - 16, 2, 1.5), new THREE.MeshPhysicalMaterial({ color: '#f5b316', roughness: 0.45, clearcoat: 0.6 })), 1)
          break
      }
      this.boardGroup.add(group)
      this.columns.set(cell, column)
    }
    // The black hole, where a head would be on the exit.
    const e = this.columnTop(b.exit, b.heights[b.exit])
    this.hole.position.set(e.x, e.y + CORE / 2, e.z)
    // The corners of every column's top and the black hole, for the camera to take in.
    this.corners = []
    let hi = 0
    for (let i = 0; i < b.heights.length; i++) {
      if (b.heights[i] < 0) continue
      const t = this.columnTop(i, b.heights[i])
      hi = Math.max(hi, t.y + CUBE)
      for (const y of [t.y + (i === b.start ? CUBE : 0), -CELL]) for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.corners.push(new THREE.Vector3(t.x + (dx * CELL) / 2, y, t.z + (dz * CELL) / 2))
    }
    // (The hole's eight corners: its top too, which stands over the exit's.)
    for (const dy of [-1, 1]) for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.corners.push(this.hole.position.clone().add(new THREE.Vector3((dx * CORE) / 2, (dy * CORE) / 2, (dz * CORE) / 2)))
    // (The editor's preview: the whole board's ground taken in, the same however many columns are on it.)
    if (this.preview?.whole)
      for (const cell of [0, b.w - 1, b.w * (b.d - 1), b.w * b.d - 1]) {
        const t = this.columnTop(cell, 0)
        for (const y of [hi, -CELL]) for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.corners.push(new THREE.Vector3(t.x + (dx * CELL) / 2, y, t.z + (dz * CELL) / 2))
      }
    this.middle.set(0, (hi - CELL) / 2, 0)
  }

  /** The middle of the top of column `cell`, at height `h`. */
  private columnTop(cell: number, h: number) {
    const b = this.board!
    const x = cell % b.w
    const z = Math.floor(cell / b.w)
    return new THREE.Vector3((x - (b.w - 1) / 2) * CELL, h * CELL, (z - (b.d - 1) / 2) * CELL)
  }

  /** Where the head's middle is over (x, z) at height `y` (in columns' heights). */
  private headAt(x: number, z: number, y: number) {
    const b = this.board!
    return new THREE.Vector3((x - (b.w - 1) / 2) * CELL, y * CELL + CUBE / 2, (z - (b.d - 1) / 2) * CELL)
  }

  private headOn(cell: number) {
    const b = this.board!
    return this.headAt(cell % b.w, Math.floor(cell / b.w), standing(b, cell, this.state))
  }

  /** The board's columns where the state has them: up or down, there or fallen (`ms`: over that long; 0: at once). */
  private settle(ms: number) {
    const b = this.board!
    for (const c of this.columns.values()) {
      const h = standing(b, c.cell, this.state)
      if (h < 0) {
        c.group.visible = false
        continue
      }
      const to = h * CELL
      if (!c.group.visible) {
        c.group.visible = true
        c.group.position.y = to - CELL * 4
      }
      const from = c.group.position.y
      if (from === to) continue
      if (!ms) c.group.position.y = to
      else this.animate(ms, (k) => (c.group.position.y = from + (to - from) * easeInOut(k)))
    }
    // The switches' buttons down while the gates are the other way.
    for (const c of this.columns.values()) if (c.button) c.button.position.y = this.state.flipped ? 5 : 9
  }

  /** The lava where the moves made have it: up to its height, and creeping on towards the next. */
  private setLava(atOnce: boolean) {
    const b = this.board!
    if (!this.lava || this.isRising()) return this.putLava(this.risenTo())
    const level = b.lava ? lavaLevel(b, this.state) : 0
    const creep = b.lava?.every ? (this.state.moves % b.lava.every) / b.lava.every : 0
    const y = b.lava ? (level - 0.5 + creep * 0.3) * CELL : BELOW_Y
    const from = this.lavaY
    if (atOnce) this.putLava(y)
    else this.animate(900, (k) => this.putLava(from + (y - from) * easeInOut(k)))
  }

  private putLava(y: number) {
    this.lavaY = y
    if (!this.lava) return
    this.lava.position.y = y
    this.lavaLight.position.set(0, y + 2, 0)
  }

  /** Whether the lava is a timed level's, rising with its time. */
  private isRising() {
    return !!this.level?.seconds && !this.board?.lava
  }

  /** A timed level's lava, as far up as the time gone has it: from the deep to just under the lowest top. */
  private risenTo() {
    const b = this.board!
    let low = Infinity
    for (const h of b.heights) if (h >= 0) low = Math.min(low, h)
    const top = (low - 0.6) * CELL
    return RISE_FROM_Y + (top - RISE_FROM_Y) * Math.pow(this.urgency, 0.8)
  }

  /** The bits of light moved on (see motes.ts), hurrying as time runs out and as the black hole pulls all in. */
  private stepMotes(now: number) {
    const { uClock, uBig, uZoom, uPixel } = this.motes.material.uniforms
    const s = Math.min(0.1, Math.max(0, now - this.motesAt) / 1000)
    this.motesAt = now
    uClock.value = (uClock.value + (s * (1 + this.urgency * 1.5 + this.pulling * 2.5)) / MOTES_LOOP_S) % 1
    // (Round the black hole however big it is, but each as big as ever: the black hole's size undone on them.)
    uBig.value = this.hole.scale.x
    this.motes.scale.setScalar(1 / this.hole.scale.x)
    uZoom.value = this.zoom
    uPixel.value = (this.camera.right - this.camera.left) / this.camera.zoom / (this.size.w * this.gl.getPixelRatio())
  }

  /** How big the black hole must be to cover the screen, about its own middle. */
  private screenFilling() {
    const c = this.camera
    // (Its middle may be off the screen's by the bars' difference: some more than the screen's diagonal.)
    return (Math.hypot(c.right - c.left, c.top - c.bottom) / CORE) * 1.3
  }

  /** The black hole drawn over all (swallowing the screen or giving it back), or among the rest. */
  private overAll(on: boolean) {
    this.holeMaterial.depthTest = !on
    this.core.renderOrder = on ? 10 : 0
    const motes = this.motes.material
    motes.depthTest = !on
    this.motes.renderOrder = on ? 11 : 0
    // (Its light and its bits of light dimmed, not taken away: a light gone or come back has every material compiled again.)
    if (on) this.animate(250, (k) => (this.holeGlow = Math.min(this.holeGlow, 1 - k)))
    else this.animate(600, (k) => (this.holeGlow = Math.max(this.holeGlow, k)))
  }

  // Coming in and going.

  /** The level comes in: the columns rise into place from below, fading in, nearest first; the camera swings in; the black hole opens; the head drops in. */
  private comeIn() {
    const b = this.board!
    this.holeSizeFrom = null
    this.changing = true
    this.head.visible = false
    this.overAll(false)
    this.hole.scale.setScalar(0.001)
    const mats = this.boardMaterials()
    for (const m of mats) {
      m.transparent = true
      m.opacity = 0
    }
    const order = [...this.columns.values()]
    const reach = b.w + b.d
    for (const c of order) {
      const x = c.cell % b.w
      const z = Math.floor(c.cell / b.w)
      const delay = ((x + z) / reach) * 500
      const to = standing(b, c.cell, this.state) * CELL
      c.group.visible = true
      c.group.position.y = to - CELL * 5
      c.group.rotation.set(0, 0, 0)
      c.group.scale.setScalar(1)
      this.animate(
        700,
        (k) => {
          c.group.position.y = to - CELL * 5 * (1 - easeOut(k))
        },
        undefined,
        delay,
      )
    }
    this.animate(900, (k) => {
      for (const m of mats) m.opacity = k
    }, () => {
      for (const m of mats) {
        m.transparent = !!m.userData.isLate
        m.opacity = 1
        m.needsUpdate = true
      }
    })
    this.flyIn = 1
    this.animate(1200, (k) => (this.flyIn = 1 - easeOut(k)))
    this.zoom = 1
    this.focusK = 0
    this.animate(700, (k) => this.hole.scale.setScalar(Math.max(0.001, easeOut(k))), undefined, 500)
    this.o.onSound?.('appear')
    this.wait(900, () => this.drop(b.start))
  }

  /** The head dropped onto `cell` from above (a level begun, or begun again). */
  private drop(cell: number) {
    const to = this.headOn(cell)
    const from = to.clone().add(new THREE.Vector3(0, CELL * 6, 0))
    this.at = cell
    this.head.visible = true
    this.head.scale.setScalar(1)
    this.head.rotation.set(0, this.facing, 0)
    for (const m of [...this.headMats, this.faceOpen, this.faceBlink]) {
      m.transparent = false
      m.opacity = 1
    }
    this.head.position.copy(from)
    // Facing the camera, near enough.
    this.faceWay(this.towardCamera(), true)
    this.play([{ from, to, ms: T.values.dropMs * Math.sqrt(6), kind: 'drop', then: () => this.landed(0.8) }], () => {
      this.changing = false
      this.o.onBegin?.()
      this.rest()
    })
  }

  /** The way on the board most nearly toward the camera. */
  private towardCamera(): Direction {
    const [ax, , az] = VIEWS[this.state.view]
    return (Math.abs(ax) >= Math.abs(az) ? (ax > 0 ? 2 : 0) : az > 0 ? 3 : 1) as Direction
  }

  private rest() {
    if (this.changing) return
    this.o.onRest?.({ moves: this.moves, won: false })
    this.goOn()
  }

  /** Whether what the player asks for is done at once; else it is kept for its turn. */
  private isFree(a: Asked) {
    if (!this.busy && !this.turning) return true
    if (this.asked.length < ASKED_MOST) this.asked.push(a)
    return false
  }

  /** On to what the player asked for meanwhile. */
  private goOn() {
    while (this.asked.length && !this.busy && !this.turning && !this.won) {
      const a = this.asked.shift()!
      if (a === 'home') this.turnHome()
      else if (typeof a === 'object') this.stroke(a.dx, a.dy)
      else this.act(a)
    }
  }

  /** Lost: the time up, or begun again. The picture goes black in big pixels, and comes back with the level as it began. */
  lose() {
    if (!this.board || this.changing || this.won) return
    this.legs = []
    this.after = null
    this.lost()
  }

  private lost(after = 0) {
    this.changing = true
    this.asked = []
    // The screen gone to black in big pixels, top to bottom; the level set out again behind it; back, bottom to top.
    const ms = T.values.veilMs
    this.animate(ms, (k) => this.drawVeil(k, true), () => {
      this.begin(true)
      this.animate(ms, (k) => this.drawVeil(k, false), () => this.drawVeil(1, false), T.values.veilHoldMs)
    }, after)
  }

  /**
   * The veil over the picture, `k` of the way: going down (`down`), the rows from the top first turn to big pixels
   * of the picture and then black; coming back, the rows from the bottom first, black to big pixels to clear.
   */
  private drawVeil(k: number, down: boolean) {
    // (Drawn by the grade, in the picture's own pass: no copy of the picture each frame.)
    this.post.setVeil(!down && k >= 1 ? null : k, down, T.values.veilCellPx * this.gl.getPixelRatio(), T.values.veilColumnMs / T.values.veilMs)
  }

  /** The materials of what stands on the board: the columns' and their tiles'. */
  private boardMaterials() {
    const mats = new Set<THREE.Material>()
    this.boardGroup.traverse((o) => {
      if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) mats.add(m)
    })
    return [...mats]
  }

  /** A cracked column giving way: its top crumbling from below up, in pieces of its own stone, as baked, the rest of it dropping away under them. */
  private breakColumn(c: Column) {
    c.group.visible = false
    const top = c.group.position.clone()
    const baked = this.baked.crumble
    const stone = this.materials.cracked.clone()
    const rest = new THREE.Mesh(c.body.geometry, stone)
    rest.castShadow = rest.receiveShadow = true
    rest.position.copy(top).add(c.body.position)
    const y0 = (rest.position.y -= CRUMBLE_DEPTH)
    this.scene.add(rest)
    this.breakUp(
      baked instanceof Breakup ? [baked.copy(stone)] : [],
      (part) => {
        part.group.position.copy(top)
        // (No two the same way about.)
        part.group.rotation.y = (c.cell % 4) * (Math.PI / 2)
      },
      stone,
      CRUMBLE_S,
      (s) => (rest.position.y = y0 - (SHARD_GRAVITY * s * s) / 2),
      () => this.scene.remove(rest),
    )
    this.dust.add('crumble', top, { tint: this.world.dust, much: 1.6 })
  }

  /** A brittle column smashed down to height `y`, the cube coming from `way`: what was above it flying off, on, in pieces of its own stone, as baked. */
  private smashColumn(c: Column, y: number, way: Direction) {
    const top = c.group.position.clone()
    const to = y * CELL
    c.group.position.y = to
    const [dx, dz] = DIRECTIONS[way]
    const baked = this.baked.smash
    if (!(baked instanceof Breakup)) return
    // (The pieces' own stone, to fade: gone within a second, the player asked.)
    const stone = this.materials.brittle.clone()
    stone.transparent = true
    // (One of them for each cell of it, every other one the other way about.)
    const parts = Array.from({ length: Math.max(1, Math.round((top.y - to) / CELL)) }, () => baked.copy(stone))
    this.breakUp(
      parts,
      (part, i) => {
        part.group.position.set(top.x, to + i * CELL, top.z)
        part.group.rotation.y = Math.atan2(-dz, dx)
        if (i % 2) part.group.scale.z = -1
        this.dust.add('burst', part.group.position, { tint: BRITTLE_DUST, much: 0.7 })
      },
      stone,
      SMASH_MS / 1000,
      (s) => (stone.opacity = 1 - (s * 1000) / SMASH_MS),
    )
  }

  /** `parts` of `stone`, each put in its place by `put`, breaking up for `s` seconds, `step` called with how far on they are; then gone. */
  private breakUp(parts: Breakup[], put: (part: Breakup, i: number) => void, stone: THREE.Material, s: number, step: (s: number) => void, then?: () => void) {
    parts.forEach((part, i) => {
      put(part, i)
      part.loose(0, 0)
      this.scene.add(part.group)
    })
    const go = () => {
      this.breaking.delete(go)
      for (const part of parts) part.leave()
      stone.dispose()
      then?.()
    }
    this.breaking.add(go)
    this.animate(
      s * 1000,
      (k) => {
        step(k * s)
        for (const part of parts) part.at(k * s)
      },
      go,
    )
  }

  private addShard(p: THREE.Vector3, v: THREE.Vector3, life: number, size: number) {
    if (this.shards.count >= SHARDS_MAX) return
    this.shardState.push({ p, v: v.multiplyScalar(CELL * 9), r: new THREE.Euler(), w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(14), life, age: 0, size, index: this.shards.count++ })
  }

  /** Level `index`'s break-up fetched, to be there when it is won; its stones' shaders made meanwhile. */
  private async readyBreakup(level: Level, index: number) {
    this.breakup?.dispose()
    this.breakup = null
    // (A lesson's own little board has none, nor a level made elsewhere.)
    const place = placeOf(level)
    if (!place || place.course.baked === null) return
    const b = await loadBreakup(place.course.baked, place.i, STONES.map((k) => this.materials[k])).catch(() => null)
    if (!b) return
    if (this.disposed || this.level !== level) return b.dispose()
    this.breakup = b
    this.scene.add(b.group)
    // (As its stones are at the win, not still fading in with the level.)
    const stones = STONES.map((k) => this.materials[k])
    const was = stones.map((m) => m.transparent)
    for (const m of stones) m.transparent = false
    const ready = compilePart(this.gl, b.group, this.camera, this.post.target, this.scene)
    stones.forEach((m, i) => (m.transparent = was[i]))
    await ready
  }

  /** The pieces a column breaks up in fetched, once, to be there when one does; their stone's shader made meanwhile, and kept. */
  private async readyPart(name: 'smash' | 'crumble') {
    if (this.baked[name]) return
    this.baked[name] = 'asked'
    const baked = await loadPart(name).catch(() => null)
    if (!baked) return void delete this.baked[name]
    if (this.disposed) return baked.dispose()
    const stone = this.materials[name === 'smash' ? 'brittle' : 'cracked'].clone()
    stone.transparent = name === 'smash'
    // (And as what is below them has it, no bones in it: see breakColumn.)
    const all = baked.copy(stone).group
    all.add(new THREE.Mesh(this.columns.values().next().value?.body.geometry, stone))
    await compilePart(this.gl, all, this.camera, this.post.target, this.scene)
    this.baked[name] = baked
  }

  /** The dust board `b` can raise fetched, to be there when it does; its shaders made meanwhile. */
  private async readyDust(b: Board) {
    const kinds: DustKind[] = ['puff']
    if (b.tiles.some((t) => t.kind === 'brittle')) kinds.push('burst')
    if (b.tiles.some((t) => t.kind === 'cracked')) kinds.push('crumble')
    const meshes = await this.dust.ready(kinds).catch(() => [])
    if (this.disposed) return
    for (const m of meshes) await compileFor(this.gl, m, this.camera, this.post.target, this.scene)
  }

  /** How high the column at (x, z) stands (mm), or far below if none is there. */
  private solidTop(x: number, z: number) {
    const b = this.board
    if (!b) return -Infinity
    const cx = Math.round(x / CELL + (b.w - 1) / 2)
    const cz = Math.round(z / CELL + (b.d - 1) / 2)
    if (cx < 0 || cz < 0 || cx >= b.w || cz >= b.d) return -Infinity
    const c = this.columns.get(cx + cz * b.w)
    return c && c.group.visible ? c.group.position.y : -Infinity
  }

  private clearShards() {
    this.shardState = []
    this.shards.count = 0
  }

  private stepShards(dt: number) {
    if (!this.shardState.length) return false
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const g = SHARD_GRAVITY
    for (const s of this.shardState) {
      s.age += dt
      s.v.y -= g * dt
      // Grit stays out of the columns: off a column's side, and lying on its top.
      const half = (SHARD * s.size) / 2
      const ahead = s.p.clone().addScaledVector(s.v, dt)
      const top = this.solidTop(ahead.x, ahead.z)
      if (ahead.y - half < top) {
        if (s.p.y - half >= top - 1) {
          ahead.y = top + half
          s.v.set(s.v.x * 0.3, 0, s.v.z * 0.3)
        } else {
          ahead.x = s.p.x
          ahead.z = s.p.z
          s.v.x *= -0.3
          s.v.z *= -0.3
        }
      }
      s.p.copy(ahead)
      s.r.x += s.w.x * dt
      s.r.y += s.w.y * dt
      s.r.z += s.w.z * dt
      const k = Math.max(0, 1 - Math.max(0, s.age - s.life * 0.6) / (s.life * 0.4))
      m.compose(s.p, q.setFromEuler(s.r), new THREE.Vector3().setScalar(s.size * k + 1e-4))
      this.shards.setMatrixAt(s.index, m)
    }
    this.shards.instanceMatrix.needsUpdate = true
    if (this.shardState.every((s) => s.age > s.life)) this.clearShards()
    return true
  }

  // The player's moves.

  /** Whether the head is moving, or the level coming in or going. */
  get busy() {
    return this.legs.length > 0 || this.changing
  }

  /** The head sent the way a stroke across the screen (`dx`, `dy`: CSS px, y down) goes, as the view has it once its turn comes. */
  stroke(dx: number, dy: number) {
    if (!this.board || this.won || !this.isFree({ dx, dy })) return
    this.act(this.directionOf(dx, dy))
  }

  /** A move or a turn of the view, as game.ts has them (once the head is at rest and the view turned). */
  act(a: Action) {
    const b = this.board
    if (!b || this.won) return
    if (a === 'left' || a === 'right') return this.turn(a === 'left' ? -1 : 1)
    if (!this.isFree(a)) return
    const m = act(b, this.at, a, this.state)
    if (m.outcome === 'blocked') {
      // A knock against the column in the way, and nothing more.
      this.faceWay(a)
      this.bump(a)
      return
    }
    this.moves++
    this.played.push(a)
    this.o.onMove?.(m, this.moves)
    this.o.onSound?.('slide')
    this.faceWay(a)
    const before = this.state
    let way = a
    const legs: Leg[] = []
    let from = this.head.position.clone()
    let run: THREE.Vector3[] = []
    const ev = (then: () => void) => legs.push({ from, to: from, ms: 0, kind: 'wait', then })
    const endRun = () => {
      if (!run.length) return
      const to = run[run.length - 1]
      legs.push({ from, to, ms: T.values.slideFirstMs + run.length * T.values.slideMs, kind: 'slide' })
      from = to
      run = []
    }
    let state = before
    m.steps.forEach((s, i) => {
      switch (s.kind) {
        case 'slide': {
          const p = this.headAt(s.x, s.z, s.y)
          const next = m.steps[i + 1]
          const last = run.length ? run[run.length - 1] : from
          const rise = p.y - last.y
          if (next?.kind === 'seen' && next.x === s.x && next.z === s.z && rise > 0) {
            // Onto a nearer, higher top the view makes: from the same place on the screen, moved toward the eye to
            // that top's height, not up through the air, nor into the side of the column that it is the top of.
            endRun()
            const [ax, , az] = VIEWS[before.view]
            const near = last.clone().add(new THREE.Vector3(-ax * rise, rise, -az * rise))
            legs.push({ from: near, to: near, ms: 0, kind: 'wait' })
            from = near
          }
          run.push(p)
          return
        }
        case 'turn':
          endRun()
          way = s.dir
          ev(() => {
            this.faceWay(s.dir)
            this.o.onSound?.('arrow')
          })
          return
        case 'brake':
          endRun()
          ev(() => {
            this.o.onSound?.('brake')
            this.squashOn(new THREE.Vector3(...[DIRECTIONS[way][0], 0, DIRECTIONS[way][1]]), 0.3)
          })
          return
        case 'switch': {
          endRun()
          const flipped = s.flipped
          ev(() => {
            this.o.onSound?.('switch')
            this.state = { ...this.state, flipped }
            this.settle(260)
          })
          return
        }
        case 'smash': {
          endRun()
          const cell = s.cell
          const y = s.y
          // (Into it, and back.)
          const [dx, dz] = DIRECTIONS[way]
          const back = from
          const into = from.clone().add(new THREE.Vector3(dx * CELL * 0.2, 0, dz * CELL * 0.2))
          legs.push({ from, to: into, ms: 80, kind: 'slide' })
          from = into
          ev(() => {
            const c = this.columns.get(cell)
            this.o.onSound?.('smash')
            this.shake(0.5, 380)
            this.squashOn(new THREE.Vector3(DIRECTIONS[way][0], 0, DIRECTIONS[way][1]), 0.45)
            if (c) this.smashColumn(c, y, way)
          })
          legs.push({ from, to: back, ms: 180, kind: 'drop' })
          from = back
          return
        }
        case 'crack': {
          endRun()
          const cell = s.cell
          ev(() => {
            const c = this.columns.get(cell)
            this.o.onSound?.('crack')
            if (c) this.breakColumn(c)
          })
          return
        }
        case 'quake':
          endRun()
          ev(() => this.quake())
          return
        case 'rise':
          endRun()
          return
        case 'seen': {
          endRun()
          const to = this.headAt(s.x, s.z, s.y)
          legs.push({ from: to, to, ms: 0, kind: 'wait', then: () => this.o.onSound?.('seen') })
          from = to
          return
        }
        case 'portal': {
          endRun()
          const to = this.headAt(s.x, s.z, s.y)
          ev(() => this.o.onSound?.('portal'))
          legs.push({ from, to, ms: PORTAL_MS, kind: 'portal', then: () => this.squashOn(new THREE.Vector3(0, 1, 0), 0.16) })
          from = to
          return
        }
        case 'hop': {
          endRun()
          const to = this.headAt(s.x, s.z, s.y)
          // (Let go: pressed down a moment, then thrown.)
          ev(() => {
            this.o.onSound?.('spring')
            this.squashOn(new THREE.Vector3(0, 1, 0), 0.22)
          })
          legs.push({ from, to, ms: hopOf((to.y - from.y) / CELL).ms, kind: 'hop', then: () => this.landed(0.4) })
          from = to
          return
        }
        case 'drop': {
          endRun()
          const to = this.headAt(s.x, s.z, s.y)
          if (s.y <= -VOID_DEPTH + 1) {
            const burning = !!this.lava && this.lavaY >= BELOW_Y
            // Over the edge: the wind as it goes, and the picture going black in big pixels as it falls.
            if (burning) {
              // (Onto the lava, then under it; the veil once it has been seen to go in.)
              const on = new THREE.Vector3(from.x, this.lavaY + CUBE / 2, from.z)
              legs.push({ from, to: on, ms: T.values.dropMs * Math.sqrt(Math.max(0.2, (from.y - on.y) / CELL)), kind: 'burn', then: () => this.burnt() })
              legs.push({ from: on, to: on, ms: SINK_MS, kind: 'sink' })
            } else {
              ev(() => {
                this.o.onSound?.('fall')
                this.lost(T.values.veilDelayMs)
              })
              legs.push({ from, to, ms: 800, kind: 'fall' })
            }
          } else {
            const next = m.steps[i + 1]
            if (next?.kind === 'seen' && next.x === s.x && next.z === s.z) {
              // Dropped onto a top that only looks to stand below the edge, nearer the eye: first along the line of
              // sight to over it (the same place on the screen), then straight down, through no column.
              const [ax, ay, az] = VIEWS[before.view]
              const k = (to.x - from.x) / ax
              const over = from.clone().add(new THREE.Vector3(ax * k, ay * k, az * k))
              legs.push({ from: over, to: over, ms: 0, kind: 'wait' })
              from = over
            }
            const fall = Math.max(0.2, (from.y - to.y) / CELL)
            const last = i === m.steps.length - 1 || m.steps.slice(i + 1).every((x) => x.kind !== 'slide' && x.kind !== 'drop' && x.kind !== 'hop')
            legs.push({ from, to, ms: T.values.dropMs * Math.sqrt(fall), kind: 'drop', then: () => this.landed(last ? Math.min(1, fall / 3 + 0.3) : 0.3) })
          }
          from = to
          return
        }
      }
    })
    const stopped = m.outcome === 'stopped' && run.length > 0
    const n = run.length
    endRun()
    if (stopped) {
      const last = legs[legs.length - 1]
      const prev = last.then
      last.then = () => {
        prev?.()
        this.impact(way, Math.min(1, 0.35 + n * 0.12))
      }
    }
    state = m.state
    this.play(legs, () => {
      if (m.outcome === 'fell') {
        // (The veil, gone down as it fell, sets the level out again.)
        this.state = m.state
        return
      }
      this.at = m.end
      this.state = { ...state, view: this.state.view }
      this.settle(400)
      // (Standing on a column the earthquake moved: carried up or down with it.)
      const y0 = this.head.position.y
      const y1 = this.headOn(m.end).y
      // (Not once it is on its way again: the next move takes it from where it is.)
      let off = false
      if (Math.abs(y1 - y0) > 1)
        this.animate(400, (k) => {
          if (off || this.legs.length) off = true
          else this.head.position.y = y0 + (y1 - y0) * easeInOut(k)
        })
      this.setLava(false)
      if (m.steps.some((s) => s.kind === 'rise')) {
        this.o.onSound?.('rise')
        this.shake(0.35, 700)
      }
      if (m.outcome === 'won') return this.win(way)
      this.rest()
    })
  }

  /** A knock against what is in the way: the head nudged toward it and back, the picture jolted a little. */
  private bump(dir: Direction) {
    if (this.busy) return
    const [dx, dz] = DIRECTIONS[dir]
    const from = this.head.position.clone()
    const to = from.clone().add(new THREE.Vector3(dx * 10, 0, dz * 10))
    this.play([{ from, to, ms: 60, kind: 'slide' }, { from: to, to: from, ms: 120, kind: 'drop' }], () => this.rest())
    this.o.onSound?.('impact', 0.25)
    this.shake(0.15, 160)
  }

  /** The head knocking into a column: it squashes against it, the column shakes, chips fly, the picture jolts. */
  private impact(dir: Direction, k: number) {
    const [dx, dz] = DIRECTIONS[dir]
    this.o.onSound?.('impact', k)
    this.shake(k * 0.6, 260)
    this.squashOn(new THREE.Vector3(dx, 0, dz), 0.28 * k)
    // (Grit: little, off the wall beside the head, out to its sides and up: never through it.)
    const face = this.head.position.clone().add(new THREE.Vector3((dx * CELL) / 2 - dx * 6, -CUBE * 0.1, (dz * CELL) / 2 - dz * 6))
    for (let i = 0; i < 12 * k; i++) {
      const side = i % 2 ? 1 : -1
      // (Within the head's own cell, and not on a side where a column beside it stands higher: none starts inside one.)
      const off = side * (CUBE / 2 + 1 + Math.random() * 3)
      const p = face.clone().add(new THREE.Vector3(-dz * off, Math.random() * CUBE * 0.4, dx * off))
      if (this.solidTop(p.x - dz * side * CELL * 0.5, p.z + dx * side * CELL * 0.5) > p.y - SHARD * 0.2) continue
      const out = side * (0.25 + Math.random() * 0.3)
      this.addShard(p, new THREE.Vector3(-dz * out - dx * 0.15, 0.4 + Math.random() * 0.5, dx * out - dz * 0.15), 0.6, 0.07 + Math.random() ** 2 * 0.2)
    }
    const foot = this.head.position.clone().add(new THREE.Vector3(dx * CELL * 0.1, -CUBE / 2, dz * CELL * 0.1))
    this.dust.add('puff', foot, { size: 1 + 0.25 * k, much: 0.5 + 2 * k, pace: 1.2, tint: this.world.dust })
    // The column hit, jolted.
    const c = this.columns.get(this.cellAhead(dir))
    if (c) {
      const x0 = this.columnTop(c.cell, 0).x
      const z0 = this.columnTop(c.cell, 0).z
      this.animate(300, (t) => {
        c.group.position.x = x0 + dx * 4 * k * springBack(t)
        c.group.position.z = z0 + dz * 4 * k * springBack(t)
      })
    }
  }

  /** The column next to the head's resting one, the way `dir`. */
  private cellAhead(dir: Direction) {
    const b = this.board!
    const x = (this.headCell() % b.w) + DIRECTIONS[dir][0]
    const z = Math.floor(this.headCell() / b.w) + DIRECTIONS[dir][1]
    return x < 0 || z < 0 || x >= b.w || z >= b.d ? -1 : x + z * b.w
  }

  /** The column under the head, by where it is shown. */
  private headCell() {
    const b = this.board!
    const x = Math.round(this.head.position.x / CELL + (b.w - 1) / 2)
    const z = Math.round(this.head.position.z / CELL + (b.d - 1) / 2)
    return x + z * b.w
  }

  /** The head landing: it squashes and springs back, the picture jolts (`k`: how hard, 0–1). */
  private landed(k: number) {
    this.o.onSound?.('land', k)
    this.squashOn(new THREE.Vector3(0, 1, 0), 0.3 * k)
    this.shake(k * 0.45, 220)
    // (None off a spring's plate.)
    if (this.columns.get(this.headCell())?.spring) return
    const foot = this.head.position.clone()
    foot.y -= CUBE / 2
    this.dust.add('puff', foot, { size: 1.05 + 0.35 * k, much: 1.2 + 2.8 * k, tint: this.world.dust })
  }

  /** The head gone into the lava. */
  private burnt() {
    this.o.onSound?.('burn')
    this.lost(BURN_VEIL_MS)
  }

  /** An earthquake: the ground shakes hard, every column jolting, the quake columns going up or down. */
  private quake() {
    this.o.onSound?.('quake')
    this.shake(1.6, 900)
    const rnd = Math.random
    for (const c of this.columns.values()) {
      const x0 = c.group.position.x
      const z0 = c.group.position.z
      const ax = (rnd() - 0.5) * 8
      const az = (rnd() - 0.5) * 8
      // (Its dust shaken off it, here and there, now and then; off one the earthquake moves, where it comes to rest.)
      const isMoving = this.board?.tiles[c.cell].kind === 'quake'
      if (c.group.visible && (isMoving || rnd() < 0.5))
        this.wait(isMoving ? 430 + rnd() * 60 : rnd() * 450, () => this.dust.add('puff', c.group.position, { size: 0.95 + rnd() * 0.3, much: 0.8 + rnd() * 1.4, pace: 0.7 + rnd() * 0.2, from: 0.2 + rnd() * 0.12, tint: this.world.dust }))
      this.animate(800, (k) => {
        const f = Math.sin(k * Math.PI * 14) * (1 - k)
        c.group.position.x = x0 + ax * f
        c.group.position.z = z0 + az * f
      })
    }
  }

  /** The head with its face the way `dir` (turned to it, or `atOnce`). */
  private faceWay(dir: Direction, atOnce = false) {
    const [dx, dz] = DIRECTIONS[dir]
    let to = Math.atan2(dx, dz)
    // The short way round.
    while (to - this.facing > Math.PI) to -= Math.PI * 2
    while (to - this.facing < -Math.PI) to += Math.PI * 2
    this.faceFrom = atOnce ? to : this.facing
    this.faceTo = to
    this.faceT0 = performance.now()
    if (atOnce) this.facing = to
  }

  private squashOn(axis: THREE.Vector3, k: number) {
    if (this.o.still) return
    this.squash = { t0: performance.now(), axis: axis.clone().normalize(), k }
  }

  /**
   * Won: the ground shakes loose; the head and then the whole board, torn into pieces nearest first, swirl round
   * and into the black hole, faster and faster; the camera closes in on it, and it grows till it has swallowed
   * the whole screen. The next level comes out of it (see arrive).
   */
  private win(dir: Direction) {
    this.won = true
    this.changing = true
    this.shake(0.3, 600)
    const h = this.hole.position
    const at = new THREE.Vector3()
    // How long it all takes: from the first column torn to the last piece in.
    const allIn = ALL_IN_S * 1000 + 50
    // The head round and in among the pieces, stretched along its way.
    const [dx, dz] = DIRECTIONS[dir]
    const from = this.head.position.clone().sub(h)
    const head: Pull = { r: Math.max(CELL * 0.8, Math.hypot(from.x, from.z)), a: Math.hypot(from.x, from.z) > 1 ? Math.atan2(from.z, from.x) : Math.atan2(-dz, -dx), y: from.y, lift: CELL * 0.6 }
    this.animate(allIn * 0.8, (k) => {
      const size = pulled(head, k, at)
      // (Out of where it is onto its way round, first.)
      this.head.position.copy(from).lerp(at, Math.min(1, k * 4)).add(h)
      const thin = Math.max(0.02, size)
      this.head.scale.set(thin, thin, (1 + k * 0.8) * thin)
      // (Facing along its way round.)
      this.head.rotation.y = Math.PI - (head.a - Math.PI * 2 * 1.3 * Math.pow(k, 2.2))
    }, () => (this.head.visible = false))
    // The board, nearest first: each column's top broken up as it was baked, what was on it lifted off, the rest of it
    // dropping away below.
    const broken = this.breakup
    if (broken) this.animate(allIn, (k) => broken.at((k * allIn) / 1000), () => broken.hide())
    const standing = [...this.columns.values()].filter((c) => c.group.visible)
    const last = Math.max(...standing.map((c) => broken?.looseAt(c.cell) ?? LOOSE_S))
    for (const c of standing) {
      const loose = broken?.looseAt(c.cell) ?? LOOSE_S
      this.wait(loose * 1000, () => {
        this.o.onSound?.('tear', 1 - (loose - LOOSE_S) / Math.max(0.01, last - LOOSE_S))
        broken?.loose(c.cell, c.group.position.y - this.columnTop(c.cell, this.board!.heights[c.cell]).y)
        for (const o of [...c.group.children]) {
          if (o === c.body) continue
          this.scene.attach(o)
          const p = o.position.clone().sub(h)
          const f: Pull = { r: Math.hypot(p.x, p.z), a: Math.atan2(p.z, p.x), y: p.y, lift: CELL * 0.8 }
          const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.3)
          const s0 = o.scale.clone()
          this.animate(PULL_MS, (k) => {
            const size = pulled(f, k, at)
            o.position.copy(at).add(h)
            o.rotation.x += spin.x
            o.rotation.y += spin.y
            o.rotation.z += spin.z
            o.scale.copy(s0).multiplyScalar(Math.max(1e-4, size))
          }, () => {
            this.scene.remove(o)
            if (o instanceof THREE.Mesh) o.geometry.dispose()
          })
        }
        const y0 = c.group.position.y - TORN_DEPTH
        c.group.position.y = y0
        this.animate(900, (k) => (c.group.position.y = y0 - CELL * 8 * k * k), () => (c.group.visible = false))
      })
    }
    // All at once: the ground shaking harder and harder, the camera closing in, and the black hole growing as it
    // takes all in, faster and faster, till it has swallowed the whole screen.
    const total = allIn + 350
    this.o.onSound?.('win', total / 1000)
    this.setFocus(this.hole.position)
    this.urgency = 0
    const full = this.screenFilling() * SWALLOW_ZOOM
    let over = false
    this.animate(total, (k) => {
      this.shake(0.12 + 0.5 * k, 120)
      this.pulling = k
      this.focusK = easeInOut(k)
      this.zoom = 1 + easeInOut(k) * (SWALLOW_ZOOM - 1)
      const scale = Math.pow(full, Math.pow(k, 2.2))
      this.hole.scale.setScalar(scale)
      // (Drawn over all once it is big enough that columns in front would cut into it.)
      if (!over && scale > 3) {
        over = true
        this.overAll(true)
      }
    }, () => {
      this.arriving = true
      this.changing = false
      this.o.onRest?.({ moves: this.moves, won: true })
    })
  }

  /**
   * The next level, as if backing out of a tunnel: the screen all black hole at first, the camera drawing back out
   * of it, the black hole's cube (its size as ever) and the whole next level round it, as it is, coming into sight.
   */
  private arrive() {
    const b = this.board!
    this.post.cut()
    this.arriving = false
    this.changing = true
    this.pulling = 0
    this.head.visible = false
    this.flyIn = 0
    this.settle(0)
    for (const m of this.boardMaterials()) {
      m.transparent = !!m.userData.isLate
      m.opacity = 1
    }
    this.hole.scale.setScalar(1)
    this.setFocus(this.hole.position)
    this.focusK = 1
    this.zoom = 1
    this.frame()
    // What stands between the camera and the black hole: unseen while we are in it, coming into sight after.
    const front = this.inFrontOfHole()
    // (In so close that the cube fills the screen.)
    const inside = this.screenFilling()
    this.zoom = inside
    this.frame()
    this.overAll(true)
    const BACK_MS = T.values.backMs
    this.o.onSound?.('emerge', BACK_MS / 1000)
    let among = false
    this.holeSizeFrom = this.holeSizeNow
    this.holeSizeK = 0
    this.animate(BACK_MS, (k) => {
      const e = easeInOut(k)
      this.holeSizeK = e
      this.zoom = Math.exp(Math.log(inside) * (1 - e))
      // (Straight back: the black hole's way off the screen's middle, as seen, growing steadily.)
      this.focusK = 1 - e / this.zoom
      // (Among the rest again once the screen holds more than it, what stands in front of it coming into sight.)
      if (!among && this.zoom < inside / 2.5) {
        among = true
        this.overAll(false)
        this.animate(350, (f) => {
          for (const { mat } of front) mat.opacity = easeInOut(f)
        }, () => {
          for (const { mesh, was, mat } of front) {
            mesh.material = was
            mat.dispose()
          }
        })
      }
    }, () => {
      this.zoom = 1
      this.holeSizeFrom = null
    })
    this.wait(BACK_MS - 250, () => this.drop(b.start))
  }

  /**
   * The meshes of the columns standing between the camera and the black hole (as the camera is now), each given a
   * see-through copy of its material, unseen.
   */
  private inFrontOfHole() {
    this.camera.updateMatrixWorld()
    const rect = (pts: THREE.Vector3[]) => screenRect(this.camera, pts)
    const box = boxCorners
    const h = this.hole.position
    const hole = rect(box(h, CORE, h.y + CORE / 2, h.y - CORE / 2))
    const holeZ = h.clone().project(this.camera).z
    const front: { mesh: THREE.Mesh; was: THREE.Material | THREE.Material[]; mat: THREE.Material }[] = []
    for (const c of this.columns.values()) {
      const p = c.group.position
      const r = rect(box(p, CELL, p.y + CELL / 2, FOOT_Y))
      const near = p.clone().project(this.camera).z < holeZ
      if (!near || r.x1 < hole.x0 || r.x0 > hole.x1 || r.y1 < hole.y0 || r.y0 > hole.y1) continue
      c.group.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return
        const mat = (o.material as THREE.Material).clone()
        mat.transparent = true
        mat.opacity = 0
        front.push({ mesh: o, was: o.material, mat })
        o.material = mat
      })
    }
    return front
  }

  /** The level begun again. */
  restart() {
    if (!this.board || this.changing) return
    this.legs = []
    this.after = null
    this.lost()
  }

  /** How near the time is to running out (0–1): the black hole growing hungrier, the lava welling up. */
  setUrgency(k: number) {
    this.urgency = Math.max(0, Math.min(1, k))
    this.lightWorld()
    if (this.isRising()) this.putLava(this.risenTo())
  }

  /** A timed level's time up: the lava wells up over everything, and the level is lost. */
  flood() {
    if (!this.board || this.changing || this.won) return
    this.legs = []
    this.after = null
    const b = this.board
    let high = 0
    for (const h of b.heights) high = Math.max(high, h)
    const from = this.lavaY
    const to = (high + 2) * CELL
    this.o.onSound?.('burn')
    this.animate(FLOOD_MS, (k) => this.putLava(from + (to - from) * k * k))
    this.lost(FLOOD_MS * 0.7)
  }

  /**
   * The next step of the fewest way from where the head is now (null: none from here), and whether it still is (`isOn`:
   * nothing moved or turned since). Nothing while the head moves or the view turns.
   */
  hint(): { step: Action | null; isOn: () => boolean } | undefined {
    const { board, at, state } = this
    if (!board || this.won || !this.isStill) return undefined
    return { step: solve(board, at, state)?.[0] ?? null, isOn: () => !this.won && this.board === board && this.at === at && this.state === state }
  }

  /** Whether nothing moves: not the head, the view or the level, and nothing the player asked for is still to come. */
  get isStill() {
    return !this.busy && !this.turning && !this.asked.length
  }

  /** The way on the board a stroke across the screen (`dx`, `dy`: CSS px, y down) goes, as the camera sees it. */
  directionOf(dx: number, dy: number): Direction {
    const o = this.middle.clone().project(this.camera)
    let best: Direction = 0
    let most = -Infinity
    DIRECTIONS.forEach(([x, z], d) => {
      const p = this.middle.clone().add(new THREE.Vector3(x * CELL, 0, z * CELL)).project(this.camera)
      const sx = (p.x - o.x) * this.size.w
      const sy = -(p.y - o.y) * this.size.h
      const dot = (sx * dx + sy * dy) / Math.hypot(sx, sy)
      if (dot > most) {
        most = dot
        best = d as Direction
      }
    })
    return best
  }

  // The camera.

  /** The way played since the level (re)began (a copy). */
  get way(): Action[] {
    return [...this.played]
  }

  /** The view turned a quarter (the camera round the board): COUNTERCLOCKWISE or CLOCKWISE, as the board looks to go. */
  turn(by: -1 | 1) {
    // (One quarter at a time, and not while the head is on its way or the level coming or going.)
    if (!this.board || this.won || !this.isFree(by < 0 ? 'left' : 'right')) return
    this.state = turned(this.state, by)
    this.played.push(by < 0 ? 'left' : 'right')
    const from = this.yawNow
    this.quarter += by
    this.turning = { from, to: this.quarter * 90, t0: performance.now() }
    this.o.onSound?.('turn')
  }

  /** The view turned back to the one each level starts from, the shorter way round (a half turn at once). */
  turnHome() {
    if (!this.board || this.won || !this.isFree('home') || this.state.view === 0) return
    const by = this.state.view === 3 ? 1 : -this.state.view
    for (let i = 0; i < Math.abs(by); i++) {
      this.state = turned(this.state, Math.sign(by) as -1 | 1)
      this.played.push(by < 0 ? 'left' : 'right')
    }
    const from = this.yawNow
    this.quarter += by
    this.turning = { from, to: this.quarter * 90, t0: performance.now() }
    this.o.onSound?.('turn')
  }

  /** Where the head is on the screen (0–1 across and down), and which way `dir` goes there (a unit step, down positive). */
  wayOnScreen(dir: Direction) {
    this.camera.updateMatrixWorld()
    const p = this.head.position.clone().project(this.camera)
    const [dx, dz] = DIRECTIONS[dir]
    const q = this.head.position.clone().add(new THREE.Vector3(dx * CELL, 0, dz * CELL)).project(this.camera)
    const sx = (q.x - p.x) * this.size.w
    const sy = (p.y - q.y) * this.size.h
    const n = Math.hypot(sx, sy) || 1
    return { x: (p.x + 1) / 2, y: (1 - p.y) / 2, dx: sx / n, dy: sy / n }
  }

  /** The camera looking along the view's diagonal, turned `deg` round from view 0's corner. */
  private aim(deg: number) {
    const yaw = THREE.MathUtils.degToRad(-135 + deg)
    const c = this.camera
    const el = ISO_ELEVATION_RAD + THREE.MathUtils.degToRad(this.flyIn * 22)
    const turn = yaw + THREE.MathUtils.degToRad(this.flyIn * 50)
    if (this.preview && !this.fitting) {
      // (The editor's preview turned by hand, any way round and over: the same view as below with none, by a turn of the camera itself.)
      c.quaternion.setFromEuler(new THREE.Euler(-(el + this.orbit.pitch), Math.PI / 2 - turn - this.orbit.yaw, 0, 'YXZ'))
      c.position.set(0, 0, CAMERA_DISTANCE).applyQuaternion(c.quaternion).add(this.middle)
      c.updateMatrixWorld()
      return
    }
    c.position.set(this.middle.x + Math.cos(turn) * Math.cos(el) * CAMERA_DISTANCE, this.middle.y + Math.sin(el) * CAMERA_DISTANCE, this.middle.z + Math.sin(turn) * Math.cos(el) * CAMERA_DISTANCE)
    c.up.set(0, 1, 0)
    c.lookAt(this.middle)
    c.updateMatrixWorld()
  }

  /** The editor's preview turned by a drag of (dx, dy) px; `held` while the finger is down (let go, it turns on a little, slowing). */
  orbitBy(dx: number, dy: number, dt: number) {
    const k = 0.006
    this.orbit.home = false
    this.orbit.yaw += dx * k
    this.orbit.pitch += dy * k
    // (The speed it is let go at: the drag's last moments, smoothed.)
    if (dt > 0) {
      const a = Math.min(1, dt / 0.05)
      this.orbit.vYaw += ((dx * k) / dt - this.orbit.vYaw) * a
      this.orbit.vPitch += ((dy * k) / dt - this.orbit.vPitch) * a
    }
  }

  orbitHold(held: boolean) {
    this.orbit.held = held
    if (held) this.orbit.vYaw = this.orbit.vPitch = 0
  }

  /** The editor's preview nearer (k > 1) or further. */
  zoomBy(k: number) {
    this.orbit.home = false
    this.orbit.zoom = Math.max(0.5, Math.min(4, this.orbit.zoom * k))
  }

  /** The editor's preview back to the view it is seen from, easing there. */
  orbitHome() {
    const o = this.orbit
    // (The short way round.)
    o.yaw = Math.atan2(Math.sin(o.yaw), Math.cos(o.yaw))
    o.pitch = Math.atan2(Math.sin(o.pitch), Math.cos(o.pitch))
    o.vYaw = o.vPitch = 0
    o.home = true
  }

  /**
   * The editor's preview centred on the top of `cell` (null: on the whole board again), easing there from wherever it
   * is, on as fast as it was going: the view round it and how near are kept.
   */
  focusCell(cell: number | null) {
    const b = this.board
    const k = this.pick
    if (cell === null || !b || cell < 0 || cell >= b.w * b.d) {
      k.to = null
      return
    }
    const to = this.columnTop(cell, Math.max(0, b.heights[cell]))
    if (k.w < 1e-3) {
      // (Not centred on any: it begins on the cell, coming in as it takes hold.)
      k.at.copy(to)
      k.v.set(0, 0, 0)
    } else if (k.w < 1) {
      // (Half way back to the whole board: from the point the picture is centred on now, wholly held.)
      this.camera.updateMatrixWorld()
      const inv = this.camera.matrixWorldInverse
      const e = this.extent()
      const p = k.at.clone().applyMatrix4(inv)
      const now = new THREE.Vector3((e.x1 + e.x2) / 2 + (p.x - (e.x1 + e.x2) / 2) * k.w, (e.y1 + e.y2) / 2 + (p.y - (e.y1 + e.y2) / 2) * k.w, p.z)
      k.at.copy(now.applyMatrix4(this.camera.matrixWorld))
      k.w = 1
      k.wv = 0
    }
    k.to = to
  }

  /** The centring on a cell eased on by `dt` s: a spring that stops dead (about 0.3 s), keeping the speed it had. */
  private stepPick(dt: number) {
    const k = this.pick
    const om = 16
    // (Critically damped, solved exactly over the step: steady at any frame rate.)
    const e = Math.exp(-om * dt)
    const spring = (x: number, v: number, to: number) => {
      const c1 = x - to
      const c2 = v + om * c1
      return [to + (c1 + c2 * dt) * e, (c2 - om * (c1 + c2 * dt)) * e]
    }
    ;[k.w, k.wv] = spring(k.w, k.wv, k.to ? 1 : 0)
    if (!k.to && k.w < 1e-3 && Math.abs(k.wv) < 1e-3) k.w = k.wv = 0
    k.w = Math.max(0, k.w)
    if (!k.to) return
    for (const c of ['x', 'y', 'z'] as const) [k.at[c], k.v[c]] = spring(k.at[c], k.v[c], k.to[c])
  }

  private stepOrbit(dt: number) {
    const o = this.orbit
    if (o.held) return
    if (o.home) {
      // (Toward home, ever slower.)
      const k = 1 - Math.exp(-dt * 7)
      o.yaw -= o.yaw * k
      o.pitch -= o.pitch * k
      o.zoom += (1 - o.zoom) * k
      if (Math.abs(o.yaw) + Math.abs(o.pitch) + Math.abs(o.zoom - 1) < 1e-4) Object.assign(o, { yaw: 0, pitch: 0, zoom: 1, home: false })
      return
    }
    if (!o.vYaw && !o.vPitch) return
    o.yaw += o.vYaw * dt
    o.pitch += o.vPitch * dt
    const f = Math.exp(-dt * 4)
    o.vYaw *= f
    o.vPitch *= f
    if (Math.abs(o.vYaw) + Math.abs(o.vPitch) < 1e-3) o.vYaw = o.vPitch = 0
  }

  /** The board's corners as the camera now sees them: mm across and up, its own plane's. */
  private extent() {
    const inv = this.camera.matrixWorldInverse
    let x1 = Infinity
    let x2 = -Infinity
    let y1 = Infinity
    let y2 = -Infinity
    const p = new THREE.Vector3()
    for (const c of this.corners) {
      p.copy(c).applyMatrix4(inv)
      x1 = Math.min(x1, p.x)
      x2 = Math.max(x2, p.x)
      y1 = Math.min(y1, p.y)
      y2 = Math.max(y2, p.y)
    }
    return { x1, x2, y1, y2 }
  }

  private freeKept: { l: number; t: number; w: number; h: number } | null = null

  /** The picture's part the board is kept in (CSS px). */
  private free() {
    const i = this.o.insets?.() ?? { top: 0, right: 0, bottom: 0, left: 0 }
    const m = T.values.margin
    const l = i.left + m
    const t = i.top + m
    return { l, t, w: Math.max(40, this.size.w - l - i.right - m), h: Math.max(40, this.size.h - t - i.bottom - m) }
  }

  /** How much of the board a px shows: enough for all of it in the free part, whichever way it is seen. */
  private fit() {
    if (!this.corners.length) return
    const f = (this.freeKept = this.free())
    const fly = this.flyIn
    this.flyIn = 0
    this.fitting = true
    let s = 0
    for (let q = 0; q < 4; q++) {
      this.aim(q * 90)
      const e = this.extent()
      s = Math.max(s, (e.x2 - e.x1) / f.w, (e.y2 - e.y1) / f.h)
    }
    this.fitting = false
    this.flyIn = fly
    this.mmPerPx = s
    this.frame()
    // Haze from a little beyond the board's nearest, thick far below it.
    const span = Math.max(this.board?.w ?? 1, this.board?.d ?? 1) * CELL
    if (this.scene.fog instanceof THREE.Fog) {
      // (Deeper into the picture is further down, or further back: the columns' feet go into the haze first.)
      this.scene.fog.near = CAMERA_DISTANCE + span * 0.45
      this.scene.fog.far = this.scene.fog.near + CELL * (4 + 6 * (1 - this.world.haze.k))
    }
  }

  /** Where the camera closes in on: a point on the board, as its own plane has it. */
  private setFocus(p: THREE.Vector3) {
    this.focus.copy(p)
  }

  /** The camera as it is now: turned, closed in, shaken, the board in the middle of the free part. */
  private frame(now = performance.now()) {
    const { w, h } = this.size
    this.aim(this.yawNow)
    const e = this.extent()
    let cx = (e.x1 + e.x2) / 2
    let cy = (e.y1 + e.y2) / 2
    if (this.focusK > 0) {
      const p = this.focus.clone().applyMatrix4(this.camera.matrixWorldInverse)
      cx += (p.x - cx) * this.focusK
      cy += (p.y - cy) * this.focusK
    }
    if (this.preview && this.pick.w > 0) {
      const p = this.pick.at.clone().applyMatrix4(this.camera.matrixWorldInverse)
      cx += (p.x - cx) * this.pick.w
      cy += (p.y - cy) * this.pick.w
    }
    const s = (this.mmPerPx / this.zoom / (this.preview ? this.orbit.zoom : 1)) * (1 + this.flyIn * 0.35)
    if (now < this.shakeUntil && !this.o.still) {
      const left = (this.shakeUntil - now) / 1000
      const a = this.shakeK * Math.min(1, left * 4) * s * 7
      cx += (Math.random() - 0.5) * a
      cy += (Math.random() - 0.5) * a
    }
    // (Kept from the last fit: the bars' sizes are read only as they change, not each frame.)
    const f = this.freeKept ?? (this.freeKept = this.free())
    const ox = f.l + f.w / 2 - w / 2
    const oy = f.t + f.h / 2 - h / 2
    const c = this.camera
    c.left = cx - (w / 2 + ox) * s
    c.right = c.left + w * s
    c.top = cy + (h / 2 + oy) * s
    c.bottom = c.top - h * s
    c.updateProjectionMatrix()
  }

  /** The picture jolted (`k`: how hard; over `ms`). */
  private shake(k: number, ms: number) {
    const now = performance.now()
    this.shakeK = Math.max(k, now < this.shakeUntil ? this.shakeK : 0)
    this.shakeUntil = Math.max(this.shakeUntil, now + ms)
  }

  /** The picture's part the board is kept in changed (the page's bars moved). */
  refit() {
    this.fit()
  }

  resize(w: number, h: number) {
    if (w < 2 || h < 2) return
    this.size = { w, h }
    this.freeKept = null
    const ratio = devicePixelRatio || 1
    this.gl.setPixelRatio(ratio)
    this.gl.setSize(w, h, false)
    this.post.setSize(w, h, ratio)
    this.fit()
    if (this.compiled && !this.paused && !this.disposed) this.tick(performance.now())
  }

  // Drawing.

  private play(legs: Leg[], after: () => void) {
    this.legs = legs
    this.legAt = -1
    this.after = after
  }

  private animate(ms: number, fn: (k: number) => void, then?: () => void, delay = 0) {
    this.anims.push({ t0: performance.now() + delay, ms, fn, then })
  }

  private wait(ms: number, then: () => void) {
    this.animate(ms, () => {}, then)
  }

  /** The head on its way: where it is now, the legs done let go. */
  private stepHead(now: number) {
    if (this.legAt < 0) this.legAt = now
    while (this.legs.length) {
      const leg = this.legs[0]
      const t = Math.min(1, (now - this.legAt) / Math.max(1, leg.ms))
      const p = this.head.position
      switch (leg.kind) {
        case 'slide':
          p.lerpVectors(leg.from, leg.to, slideEase(t))
          break
        case 'arc':
          p.lerpVectors(leg.from, leg.to, easeInOut(t))
          p.y += Math.sin(Math.PI * t) * CELL * 0.8
          break
        case 'hop': {
          const { across, up } = hopOf((leg.to.y - leg.from.y) / CELL).at(t)
          p.lerpVectors(leg.from, leg.to, across)
          p.y = leg.from.y + up * CELL
          break
        }
        case 'portal':
          // Drawn down into the one, faster and faster, and let up out of the other, slower and slower.
          p.copy(t < 0.5 ? leg.from : leg.to)
          this.headBody.geometry = this.squeeze.geometry
          this.squeeze.bend((1 - Math.abs(t * 2 - 1)) ** 1.5)
          break
        case 'fall':
          // (Going down at once, as fast as it slid, and faster: not hanging over the edge as if flown off.)
          p.lerpVectors(leg.from, leg.to, FALL_START * t + (1 - FALL_START) * t * t)
          this.head.rotation.x = t * 2.4
          break
        case 'burn':
          p.lerpVectors(leg.from, leg.to, t * t)
          break
        case 'sink':
          p.copy(leg.from)
          p.y -= sunkIn((t * leg.ms) / 1000) * CELL
          this.head.rotation.x = 0.35 * easeInOut(t)
          break
        case 'drop':
        case 'wait':
          p.lerpVectors(leg.from, leg.to, t * t)
          break
      }
      if (t < 1) return
      this.legs.shift()
      this.legAt += leg.ms
      if (leg.kind === 'portal') this.headBody.geometry = this.headShape
      if (leg.kind === 'fall' || leg.kind === 'sink') this.head.rotation.x = 0
      leg.then?.()
    }
    const after = this.after
    this.after = null
    after?.()
  }

  start() {
    const done = () => {
      this.compiled = true
      if (!this.paused && !this.disposed) this.tick(performance.now())
    }
    void compileFor(this.gl, this.scene, this.camera, this.post.target).then(done, done)
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop)
      if (this.paused || !this.compiled || this.disposed) return
      this.tick(now)
    }
    this.raf = requestAnimationFrame(loop)
  }

  private tick(now: number) {
    const dt = Math.min(0.05, (now - this.clockAt) / 1000)
    this.clockAt = now
    if (this.turning) {
      const { from, to, t0 } = this.turning
      const t = Math.min(1, (now - t0) / T.values.turnMs)
      this.yawNow = from + (to - from) * easeInOut(t)
      if (t >= 1) this.turning = null
    }
    // What plays over time (each may start others, or set out a new level).
    const anims = this.anims
    this.anims = []
    const going: Anim[] = []
    for (const a of anims) {
      if (now < a.t0) {
        going.push(a)
        continue
      }
      const k = Math.min(1, (now - a.t0) / a.ms)
      a.fn(k)
      if (k < 1) going.push(a)
      else a.then?.()
    }
    this.anims = [...going, ...this.anims]
    if (this.legs.length || this.after) this.stepHead(now)
    this.stepShards(dt)
    this.stepSprings(dt)
    this.stepCarpets(dt)
    this.stepDust(dt)
    this.idle(now, dt)
    if (this.preview) {
      this.stepOrbit(dt)
      this.stepPick(dt)
    }
    this.frame(now)
    this.outline.step(this.camera, this.isOutlineOn(), this.world.outline)
    this.post.render()
    // (What was asked for while the view turned, now that the camera has it as it is.)
    this.goOn()
    this.pacer.frame()
    sceneReady(this.gl.domElement)
  }

  /** The dust on, with all where it stands now: the columns, the head on one of them, the black hole. */
  private stepDust(dt: number) {
    const b = this.board
    if (b && this.dust.isGoing) {
      const head = this.head.visible ? this.headCell() : -1
      this.dust.ground.set(b.w, b.d, CELL, (cell) => {
        const c = this.columns.get(cell)
        const top = c && c.group.visible ? c.group.position.y : -1e4
        return cell === b.exit ? this.hole.position.y + CORE / 2 : cell === head ? Math.max(top, this.head.position.y + CUBE / 2) : top
      })
    }
    this.dust.step(dt)
  }

  /** The carpets: their pile laid over by the head where it goes over them, and swinging back up behind it. */
  private stepCarpets(dt: number) {
    const on = this.head.visible && !this.pulling ? this.head.position : null
    for (const c of this.columns.values()) {
      if (!c.carpet) continue
      c.carpet.step(dt, on && this.overCarpet.subVectors(on, c.group.position).setY(on.y - CUBE / 2 - c.group.position.y), CUBE / 2)
    }
  }

  /** The springs: pressed by the head where it is over them, and thrown up as it leaves. */
  private stepSprings(dt: number) {
    const p = this.head.position
    for (const c of this.columns.values()) {
      if (!c.spring) continue
      const at = c.group.position
      // (Pressed down as its edge comes onto the plate.)
      const off = Math.max(Math.abs(p.x - at.x), Math.abs(p.z - at.z))
      const foot = p.y - CUBE / 2 - at.y
      const isOn = this.head.visible && !this.pulling && off < CUBE / 2 + 37 && foot > -1
      c.spring.step(dt, isOn ? Math.max(foot, 26 * THREE.MathUtils.smoothstep(off, 55, CUBE / 2 + 37)) : null)
    }
  }

  /** Whether the head shows through what hides it: not as it falls (or has fallen) or is pulled in, nor with the lava over it. */
  private isOutlineOn() {
    const kind = this.legs[0]?.kind
    const foot = this.head.position.y - CUBE / 2
    const isUnderLava = this.lava !== null && this.lavaY > foot
    return !this.won && !this.pulling && kind !== 'fall' && kind !== 'burn' && kind !== 'portal' && foot > -CELL && !isUnderLava
  }

  /** What moves of itself: the head's blink, its turning to face its way, its squash; the black hole's disk; the water and the lava. */
  private idle(now: number, dt: number) {
    // The head turning to its way.
    const ft = Math.min(1, (now - this.faceT0) / 140)
    this.facing = this.faceFrom + (this.faceTo - this.faceFrom) * easeOut(ft)
    if (!this.legs.some((l) => l.kind === 'portal')) this.head.rotation.y = this.facing
    let sx = 1
    let sy = 1
    let sz = 1
    if (this.squash) {
      const t = (now - this.squash.t0) / 420
      if (t >= 1) this.squash = null
      else {
        const f = this.squash.k * springBack(t)
        const a = this.squash.axis
        sx = 1 - f * Math.abs(a.x) + f * 0.5 * (1 - Math.abs(a.x))
        sy = 1 - f * Math.abs(a.y) + f * 0.5 * (1 - Math.abs(a.y))
        sz = 1 - f * Math.abs(a.z) + f * 0.5 * (1 - Math.abs(a.z))
      }
    }
    // (No breathing: a head at rest is still, so the shadows and the occlusion need not be worked out again.)
    // (The squash is along the board's ways, the head turned a quarter or so: into its own.)
    const c = Math.cos(this.facing)
    const s = Math.sin(this.facing)
    this.headBody.scale.set(c * c * sx + s * s * sz, sy, s * s * sx + c * c * sz)
    this.headBody.position.y = ((sy - 1) * CUBE) / 2
    // A blink now and then.
    if (now > this.nextBlink) {
      this.headMats[4] = this.faceBlink
      if (now > this.nextBlink + 120) {
        this.headMats[4] = this.faceOpen
        this.nextBlink = now + 2500 + Math.random() * 3500
      }
      this.headBody.material = this.headMats
    }
    runBelts(now)
    // The black hole turning, pulling its bits of light in, hungrier as time runs out.
    if (this.holeGlow < 1 || this.holeLight.intensity === 0) this.lightWorld()
    const u = this.holeMaterial.uniforms
    u.uTime.value = now / 1000
    const sky = this.skyMaterial.uniforms
    sky.uTime.value = now / 1000
    sky.uAspect.value = this.size.w / this.size.h
    u.uAspect.value = this.size.w / this.size.h
    // (As big on the screen as the cube is at its own size and the camera's: the cube grown or closed in on shows more of it, not the same bigger.)
    // (Backing out into a new level, framed anew: from what the last level's showed, on to this one's, as it goes.)
    const size = ((2 * CORE) / ((this.camera.top - this.camera.bottom) * this.zoom)) * (1 + this.urgency * 0.3)
    const was = this.holeSizeFrom
    u.uSize.value = was === null ? size : Math.exp(Math.log(was) + (Math.log(size) - Math.log(was)) * this.holeSizeK)
    this.holeSizeNow = u.uSize.value
    u.uHunger.value = this.urgency
    this.stepMotes(now)
    // The lava flowing, and hotter as a timed level's rises.
    if (this.lava) this.lavaMaterial!.step(dt, this.isRising() ? this.urgency : 0)
    for (const c of this.columns.values()) if (c.ring) c.ring.rotation.z += dt * 1.6
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.untune()
    this.post.dispose()
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose()
    })
    for (const m of Object.values(this.materials)) m.dispose()
    this.lavaMaterial?.dispose()
    this.outline.dispose()
    this.squeeze.dispose()
    this.headShape.dispose()
    this.dust.dispose()
    this.scene.environment?.dispose()
    this.pmrem.dispose()
    this.gl.dispose()
  }
}
