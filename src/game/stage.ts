// The table in 3D (three.js): rails, cushions, cloth, pockets, balls and the cue, lit as a
// tournament table is, by a canopy of lamps as big as the table hung over it, and filmed by a camera
// hung straight over it, as a broadcast films a match. Its lens sees in perspective, so the cushions'
// faces and the balls' sides show towards the edges, and it is set so that at the height of the balls'
// middles the picture lines up with the 2D world exactly (render.ts keeps the mapping and draws the aim on top).
//
// What makes it look filmed: the canopy lights the cloth evenly and shows in every ball as a soft
// bright window; a fast ball smears along its way, as it does in a 1/60 s exposure; and the colour is
// graded as a broadcast camera's is, plain and a little soft.
//
// All light and shade is three's, from the lights and the shapes: none is painted on (no drawn shadow,
// highlight, glow or darkening; see CLAUDE.md).
//
// The look follows a tournament table: wine-red lacquered mahogany rails, tournament green cloth,
// leather shells over the pockets, mother-of-pearl sights, a 2540 × 1270 mm bed.
//
// Axes: three's X is the world's x, Y is up (mm over the cloth), Z is the world's y.

import * as THREE from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'

import { Post } from './post'
import { Chalk, type Layer, type Rub } from './props'
import { type Key, kelvinColor, onTuning, tuning } from './tuning'
import type { Scene, Sinking } from './render'
import { BALL_COLORS, CUSHION, D, FOOT_X, FRAME, HEAD_X, L, POCKET_DEPTH, POCKETS, R, RAIL, W, cushionPolys, isStripe, type Pocket } from './table'

/** The canopy of lamps: this high over the cloth (mm), and this long and wide, over the middle of the table. */
const CANOPY_H = 1000
const CANOPY_L = 2600
const CANOPY_W = 1300
// The lamps' light (see tuning.ts: kelvin, canopy, lamp): warm, as old bulbs in a hall that has had them
// for years, and low, the hall dim round a table that is only just lit; the cool light thrown back in the
// shadows (bounce) against it.
/** Heights over the cloth (mm): the cushions' nose and back, the rail's top. */
const NOSE_H = 36
const BACK_H = 41
const RAIL_H = 50
/** The cue: length, radius at the tip and at the butt (mm), and how steeply it rises from the tip. */
const CUE_LEN = 1380
const CUE_TIP = 6.4
const CUE_BUTT = 14.5
const CUE_RISE = 0.09
/** How the cue clears what is in its way (mm): the larger, the more it tilts and the less its tip lifts (see cuePose). */
const CUE_LIFT = 200

/** The camera, this high over the balls' middles (mm); its shutter is open this long (s). */
// High, as a broadcast's overhead camera on a long lens: the lower it hangs, the more it sees of each
// ball's side away from the middle, and the more a ball at the table's far side hides its own shadow
// (on the side away from the lamp), while one on the near side shows all of its.
const CAMERA_H = 5000
/**
 * A full lean of the device (see tilt.ts) moves the camera this far (mm) to the side that rose, still
 * looking straight down, as if the screen were a window onto the table: the rails, the pockets and the
 * highlights shift a little, the balls do not.
 */
const LEAN = 500
const SHUTTER = 1 / 60
/** How many shots' marks the cloth keeps (see Stage.mark): the oldest go when there are more. */
const MARKS = 400
/**
 * Shots struck in the same place (within MARK_NEAR mm) wear it no deeper than this many marks: a cloth
 * wears pale where it is struck most, the spot where the break is played, and no paler than so.
 */
const MARK_DEPTH = 4
const MARK_NEAR = 10
/** At most this many copies of a fast ball, besides itself, make its smear (see Stage.place). */
const GHOSTS = 7

/**
 * Frame pacing (see Stage.ratio): frames timed at once, and the most ms each may take on average.
 * (Over 33 ms: a phone saving its battery shows 30 frames a second however little there is to draw.)
 */
const FRAMES = 20
const SLOW = 36
/**
 * The lamp's shadow map (texels along the table): this fine (about 3 mm a texel at the cloth, over all
 * the cue can reach: see SHADOW_SPAN), and halved on a device too slow for it (see pace), down to SHADOW_MIN.
 * (A shadow's edge is soft, tuning.shadowSoft mm, a few texels even at this size. three softens it with
 * five samples spread over that width: the fewer texels it is, the closer together, and the faster.)
 */
const SHADOW = 2048
const SHADOW_MIN = 512
/** The hall's floor, this far under the cloth (mm), as a table's bed stands. */
const FLOOR = 790
/**
 * The lamp that casts the shadows: a spotlight off the table's middle towards the screen's top left (mm,
 * for each mm up, along the table's length and across it: tuning.along, tuning.across), as lamps in a room seldom hang dead over it:
 * every shadow falls a little to the bottom right, the cushions' and the rails' too. No further off, and
 * the less of it across the table, the narrower way: the camera hangs over the middle, and the lamp's
 * reflection in the lacquer would land on a rail, a white patch there, rather than on the cloth.
 *
 * It is far off (LAMP_H mm up), so that its light is all but parallel: every shadow falls the same way.
 * (Near, its shadows would spread out from under it, the way of the rails off to each side.) Its beam
 * lights all of the table evenly, and from just past the table's corners it fades out (tuning.fade, as a
 * share of the corners' angle off its middle), so the floor round the table falls off into the dark hall.
 */
const LAMP_H = 40000
/**
 * What the shadow map spans (mm at the cloth): the table, rails and all, and round it as far as the cue
 * reaches past the rail (its length and its pull, from a cue ball at the cushion), over the floor.
 */
const SHADOW_REACH = 1500
const SHADOW_SPAN = ((L + FRAME * 2 + SHADOW_REACH * 2) * LAMP_H) / (LAMP_H + FLOOR)
const SHADOW_SPAN_W = ((W + FRAME * 2 + SHADOW_REACH * 2) * LAMP_H) / (LAMP_H + FLOOR)

const CLOTH = '#1d9a4d'
const WOOD = '#4a0f1d'
/** The pockets' leather shells. */
const SHELL = '#c9bda7'

type P = [number, number]

// The grade's curve, as a film camera's: AgX, which rolls bright colours off towards white as film does
// (and keeps a saturated green from going flat and electric), then an S-curve for contrast, deeper
// darks and brighter lights round an unchanged middle (how much: tuning.curve, set on post.ts's OutputPass). The rest of the grade is post.ts's.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `uniform float toneCurve;
  vec3 CustomToneMapping( vec3 color ) {
    vec3 c = AgXToneMapping( color );
    vec3 g = pow( saturate( c ), vec3( 1.0 / 2.2 ) );
    g = mix( g, g * g * ( 3.0 - 2.0 * g ), toneCurve );
    return pow( g, vec3( 2.2 ) );
  }`,
)

// The lamp has a size. three lights a surface from a spot as from a point, and in something as glossy as
// a ball that shines back as a highlight a fraction of a pixel across, which flickers on and off as the
// ball rolls over the pixels. A lamp LAMP_SIZE radians across instead widens the gloss's lobe towards
// it by as much (Karis, "Real Shading in Unreal Engine 4", 2013: alpha + size / 2), so its highlight is
// the lamp's size, as bright in all; the canopy (a RectAreaLight) has a size of its own already.
const LAMP_SIZE = 0.12
THREE.ShaderChunk.lights_physical_pars_fragment = THREE.ShaderChunk.lights_physical_pars_fragment
  .replace(
    'void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {',
    `void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial surface, inout ReflectedLight reflectedLight ) {
    PhysicalMaterial material = surface;
    material.roughness = sqrt( min( 1.0, pow2( surface.roughness ) + ${(LAMP_SIZE / 2).toFixed(4)} ) );
    #ifdef USE_CLEARCOAT
      material.clearcoatRoughness = sqrt( min( 1.0, pow2( surface.clearcoatRoughness ) + ${(LAMP_SIZE / 2).toFixed(4)} ) );
    #endif`,
  )

/** A pocket's circle (of radius r) against the bed's edge (the cushions' backs): where it crosses it, from `a` to `b` going round the bed clockwise. */
function crossings(p: Pocket, r = p.r): { a: P; b: P } {
  const C = CUSHION
  const dy = (y: number) => Math.sqrt(Math.max(0, r * r - (y - p.y) ** 2))
  const dx = (x: number) => Math.sqrt(Math.max(0, r * r - (x - p.x) ** 2))
  if (p.middle) {
    const y = p.y < W / 2 ? -C : W + C
    const s = dy(y)
    // Clockwise is left to right along the top, right to left along the bottom.
    return p.y < W / 2 ? { a: [p.x - s, y], b: [p.x + s, y] } : { a: [p.x + s, y], b: [p.x - s, y] }
  }
  const x = p.x < L / 2 ? -C : L + C
  const y = p.y < W / 2 ? -C : W + C
  const onTop: P = [p.x + (p.x < L / 2 ? 1 : -1) * dy(y), y]
  const onSide: P = [x, p.y + (p.y < W / 2 ? 1 : -1) * dx(x)]
  // Top left: up the left side, then along the top. Top right: along the top, then down the side. And so on round.
  if (p.x < L / 2) return p.y < W / 2 ? { a: onSide, b: onTop } : { a: onTop, b: onSide }
  return p.y < W / 2 ? { a: onTop, b: onSide } : { a: onSide, b: onTop }
}

const insideBed = (x: number, y: number) => x > -CUSHION && x < L + CUSHION && y > -CUSHION && y < W + CUSHION

/** Points along a pocket's circle (of radius r) from a to b, the way that runs outside the bed (`out`) or over it. */
function arc(p: Pocket, a: P, b: P, out: boolean, n = 28, r = p.r): P[] {
  const a0 = Math.atan2(a[1] - p.y, a[0] - p.x)
  let a1 = Math.atan2(b[1] - p.y, b[0] - p.x)
  if (a1 <= a0) a1 += Math.PI * 2
  // The other way round, if this one's middle is on the wrong side.
  const mid = (a0 + a1) / 2
  const midOut = !insideBed(p.x + Math.cos(mid) * r, p.y + Math.sin(mid) * r)
  const span = midOut === out ? a1 - a0 : a1 - a0 - Math.PI * 2
  const pts: P[] = []
  for (let i = 0; i <= n; i++) {
    const t = a0 + (span * i) / n
    pts.push([p.x + Math.cos(t) * r, p.y + Math.sin(t) * r])
  }
  return pts
}

/** Clockwise from the top left, the order the pockets come in round the bed. */
const ROUND = [1, 2, 5, 4, 3, 0].map((i) => POCKETS[i])

/** The bed's edge with the pockets taken out of it (`out` false: the cloth) or added to it (`out` true: the hole in the rail), each pocket `grow` mm wider. */
function edge(out: boolean, grow = 0): P[] {
  const pts: P[] = []
  for (const p of ROUND) {
    const { a, b } = crossings(p, p.r + grow)
    pts.push(...arc(p, a, b, out, 28, p.r + grow))
  }
  return pts
}

/**
 * How far the leather rolls over into a pocket (mm): from the rail's top this far out from the hole,
 * round a quarter circle down into it, then straight down to the bed. The rail is cut back to make room.
 */
const ROLL = 22
/** How much the rail's rounded edge (its bevel) widens its cut at the top (mm). */
const BEVEL = 12

/**
 * The leather rolled over the cut in the rail round a pocket: the quarter round and the drop below
 * it swept round the pocket, outside the bed. Near the bed's edge, where the cushions are, what
 * would be over the bed is pressed back to the edge.
 */
function rollGeometry(p: Pocket) {
  const outer = p.r + ROLL
  const { a, b } = crossings(p, outer)
  const round = arc(p, a, b, true, 56, outer)
  // (Out from the hole's edge, height.)
  // (Starting a little out over the rail's flat top, so that no seam shows between them.)
  const profile: [number, number][] = [[ROLL + 4, RAIL_H + 0.3]]
  const STEPS = 14
  for (let i = 0; i <= STEPS; i++) {
    const t = (i / STEPS) * (Math.PI / 2)
    profile.push([ROLL * (1 - Math.sin(t)), RAIL_H + 0.3 - ROLL * (1 - Math.cos(t))])
  }
  profile.push([0, -0.5])
  const C = CUSHION
  const pos: number[] = []
  for (const [x, y] of round) {
    const ux = (x - p.x) / outer
    const uy = (y - p.y) / outer
    // Where the way out from the pocket's middle (which is over the bed) leaves the bed.
    let leave = Infinity
    for (const [u, c, lo, hi] of [
      [ux, p.x, -C, L + C],
      [uy, p.y, -C, W + C],
    ]) {
      if (Math.abs(u) > 1e-6) leave = Math.min(leave, ((u > 0 ? hi : lo) - c) / u)
    }
    for (const [out, h] of profile) {
      const d = Math.max(p.r + out, leave)
      pos.push(p.x + ux * d, h, p.y + uy * d)
    }
  }
  const rows = profile.length
  const idx: number[] = []
  for (let c = 0; c < round.length - 1; c++) {
    for (let r = 0; r < rows - 1; r++) {
      const i = c * rows + r
      idx.push(i, i + 1, i + rows, i + 1, i + rows + 1, i + rows)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  // Its top facing up.
  if (geo.getAttribute('normal').getY(Math.floor(round.length / 2) * rows + 1) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
    geo.setIndex(idx)
    geo.computeVertexNormals()
  }
  return geo
}

/** A Path or Shape through points, with y turned over (see `flat`). */
function trace<T extends THREE.Path>(path: T, pts: P[]) {
  pts.forEach(([x, y], i) => (i ? path.lineTo(x, -y) : path.moveTo(x, -y)))
  path.closePath()
  return path
}

/** A shape drawn on the world's (x, y) laid flat on the table at height h, facing up. (Shapes are drawn with y turned over: turned down onto the table, it comes out the right way.) */
function flat(geo: THREE.BufferGeometry, h = 0) {
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, h, 0)
  return geo
}

function roundRect(shape: THREE.Shape, x: number, y: number, w: number, h: number, r: number) {
  const pts: P[] = []
  const corner = (cx: number, cy: number, from: number) => {
    for (let i = 0; i <= 8; i++) {
      const t = from + (Math.PI / 2) * (i / 8)
      pts.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r])
    }
  }
  corner(x + w - r, y + r, -Math.PI / 2)
  corner(x + w - r, y + h - r, 0)
  corner(x + r, y + h - r, Math.PI / 2)
  corner(x + r, y + r, Math.PI)
  return trace(shape, pts)
}

/** A canvas of `w` × `h` drawn by `paint`, as a texture. */
function canvasTexture(w: number, h: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  return t
}

function seeded(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
}

/**
 * What a shot leaves on the cloth where the cue ball stood: a faint pale mark where it was driven into
 * the cloth (the harder, the paler), and now and then a speck of chalk off it. One alone is hard to see;
 * where shots are struck again and again (the break) the cloth wears visibly pale, so far (MARK_DEPTH). On the bed's
 * picture (see bedTexture), as it is drawn: 2048 px over L + 2 CUSHION mm, the cloth's edge at CUSHION.
 */
type Mark = { x: number; y: number; power: number; chalk: number; turn: number }

/**
 * Chalk rubbed onto the cloth or the rail with the cube (see props.ts): blue powder that soon goes,
 * full for HOLD seconds, then fading out over FADE more. Drawn on a canvas over the whole table, RUB_MM
 * mm a pixel; the powder's colour only, lit like the rest by the engine (see CLAUDE.md).
 */
const RUB_MM = 3
/** The grain the chalk catches on (see chalkGrain): mm a texel of it, and its side (texels). */
const GRAIN_MM = 2
const GRAIN = 256
const RUB_HOLD = 0.6
const RUB_FADE = 2.4
/** A rub is drawn in pieces this long (s), each fading on its own. */
const RUB_PIECE = 0.25
type RubPiece = { on: Layer; t: number; pts: { x: number; z: number }[]; seed: number }

/**
 * What chalk catches on: the tops of the cloth's nap and the wood's grain take it, the hollows between
 * do not. Where little has been rubbed on only the highest points are blue, and as more is it fills
 * in, as chalk on a board does (see rubLayer). Specks a texel or two across, in clumps, the clumps
 * drawn out a little along the way it was not rubbed.
 */
function chalkGrain() {
  const rnd = seeded(41)
  const N = GRAIN
  const fine = new Float32Array(N * N).map(() => rnd())
  // Clumps: value noise on a coarse lattice, smoothly between.
  const C = 16
  const lattice = new Float32Array(C * C).map(() => rnd())
  const at = (i: number, j: number) => lattice[((j + C) % C) * C + ((i + C) % C)]
  const data = new Uint8Array(N * N * 4)
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = (x / N) * C
      const v = (y / N) * C
      const i = Math.floor(u)
      const j = Math.floor(v)
      const fu = (u - i) * (u - i) * (3 - 2 * (u - i))
      const fv = (v - j) * (v - j) * (3 - 2 * (v - j))
      const clump = (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv
      // A speck: its own height, a little of its neighbours'.
      const f = (fine[y * N + x] * 2 + fine[y * N + ((x + 1) % N)] + fine[((y + 1) % N) * N + x]) / 4
      const h = Math.max(0, Math.min(1, f * 0.65 + clump * 0.35))
      data.set([h * 255, h * 255, h * 255, 255], (y * N + x) * 4)
    }
  }
  const t = new THREE.DataTexture(data, N, N)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

function drawRubs(g: CanvasRenderingContext2D, pieces: RubPiece[], now: number, on: Layer) {
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, g.canvas.width, g.canvas.height)
  g.setTransform(1 / RUB_MM, 0, 0, 1 / RUB_MM, FRAME / RUB_MM, FRAME / RUB_MM)
  g.lineCap = g.lineJoin = 'round'
  for (const p of pieces) {
    const age = (now - p.t) / 1000
    const a = Math.max(0, Math.min(1, 1 - (age - RUB_HOLD) / RUB_FADE))
    if (!a || p.pts.length < 2) continue
    const path = (off: number) => {
      g.beginPath()
      p.pts.forEach((q, i) => {
        const n = p.pts[Math.min(i + 1, p.pts.length - 1)]
        const b = p.pts[Math.max(i - 1, 0)]
        const d = Math.hypot(n.x - b.x, n.z - b.z) || 1
        // Off to its side, across the way it went.
        const x = q.x + ((b.z - n.z) / d) * off
        const z = q.z + ((n.x - b.x) / d) * off
        if (i) g.lineTo(x, z)
        else g.moveTo(x, z)
      })
      g.stroke()
    }
    // (Nothing over a pocket's hole: see the end.)
    // How much chalk is laid on (the alpha; see chalkGrain for how it shows): most down the middle of
    // the chalk's face, thinning to its edges, and more in a few streaks where it pressed harder.
    g.strokeStyle = `rgba(58, 120, 228, ${0.4 * a})`
    for (const w of [18, 12, 6]) {
      g.lineWidth = w
      path(0)
    }
    let k = p.seed
    for (let i = 0; i < 3; i++) {
      k = (k * 9301 + 49297) % 233280
      g.strokeStyle = `rgba(58, 120, 228, ${(0.3 + (k / 233280) * 0.3) * a})`
      g.lineWidth = 2 + (k % 7) * 0.5
      path(((k / 233280) * 2 - 1) * 7)
    }
  }
  // The chalk's face can hang over an edge: what it rubbed there is on nothing, so it is not drawn. Not
  // over a pocket's hole; on a cushion's layer, only on the cushions (not in a pocket's mouth between them).
  if (on === 'cushion') {
    g.globalCompositeOperation = 'destination-in'
    g.beginPath()
    for (const poly of cushionPolys()) {
      poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.closePath()
    }
    g.fill()
  }
  g.globalCompositeOperation = 'destination-out'
  for (const p of POCKETS) {
    g.beginPath()
    g.arc(p.x, p.y, p.r, 0, Math.PI * 2)
    g.fill()
  }
  g.globalCompositeOperation = 'source-over'
}
function drawMark(g: CanvasRenderingContext2D, m: Mark) {
  const sx = 2048 / (L + CUSHION * 2)
  const sy = 1024 / (W + CUSHION * 2)
  const x = (m.x + CUSHION) * sx
  const y = (m.y + CUSHION) * sy
  const r = (8 + m.power * 6) * sx
  const gr = g.createRadialGradient(x, y, 0, x, y, r)
  gr.addColorStop(0, `rgba(255, 255, 250, ${0.05 + m.power * 0.06})`)
  gr.addColorStop(0.5, `rgba(255, 255, 250, ${(0.05 + m.power * 0.06) * 0.6})`)
  gr.addColorStop(1, 'rgba(255, 255, 250, 0)')
  g.fillStyle = gr
  g.fillRect(x - r, y - r, r * 2, r * 2)
  if (m.chalk < 0.3) {
    const d = (6 + m.chalk * 30) * sx
    const cx = x + Math.cos(m.turn) * d
    const cy = y + Math.sin(m.turn) * d
    const cr = 2.5 * sx
    const cg = g.createRadialGradient(cx, cy, 0, cx, cy, cr)
    cg.addColorStop(0, 'rgba(70, 130, 255, 0.07)')
    cg.addColorStop(1, 'rgba(70, 130, 255, 0)')
    g.fillStyle = cg
    g.fillRect(cx - cr, cy - cr, cr * 2, cr * 2)
  }
}

/** The cloth's weave: light grey noise, tiling. */
function clothTexture() {
  const rnd = seeded(5)
  const t = canvasTexture(128, 128, (g, w, h) => {
    const img = g.createImageData(w, h)
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 222 + rnd() * 33
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v
      img.data[i + 3] = 255
    }
    g.putImageData(img, 0, 0)
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  // One tile every 50 mm (the geometry's UVs are millimetres).
  t.repeat.set(1 / 50, 1 / 50)
  return t
}

/**
 * How light the cloth and wood pictures are where nothing marks them (0 to 255). Below white, so that
 * a mark can be lighter as well as darker; the material's colour is raised to match (see `lifted`).
 */
const PLAIN = 200

/** A colour raised so that times a picture at PLAIN it comes out as itself. */
function lifted(color: string) {
  const plain = new THREE.Color().setRGB(PLAIN / 255, PLAIN / 255, PLAIN / 255, THREE.SRGBColorSpace)
  return new THREE.Color(color).multiplyScalar(1 / plain.r)
}

/**
 * The bed's cloth, all of it in one picture (about 1.3 mm a pixel, or k times as fine): a worsted cloth's
 * colour a shade uneven in wide soft patches (but no streaks: it has no nap to lie in them), and the
 * rack's outline drawn round the foot spot in pencil.
 */
function bedTexture(k = 1, marks: Mark[] = []) {
  const C = CUSHION
  // Drawn at 2048 × 1024 and k times as fine.
  const cw = 2048
  const ch = 1024
  const sx = cw / (L + C * 2)
  const sy = ch / (W + C * 2)
  const px = (x: number) => (x + C) * sx
  const py = (y: number) => (y + C) * sy
  const rnd = seeded(11)
  const t = canvasTexture(cw * k, ch * k, (g) => {
    g.scale(k, k)
    g.fillStyle = `rgb(${PLAIN}, ${PLAIN}, ${PLAIN})`
    g.fillRect(0, 0, cw, ch)
    // Wide patches a shade lighter or darker.
    for (let i = 0; i < 320; i++) {
      const x = rnd() * cw
      const y = rnd() * ch
      const r = 40 + rnd() * 200
      const gr = g.createRadialGradient(x, y, 0, x, y, r)
      const rgb = rnd() < 0.5 ? '255, 255, 255' : '0, 0, 0'
      gr.addColorStop(0, `rgba(${rgb}, ${0.008 + rnd() * 0.014})`)
      gr.addColorStop(1, `rgba(${rgb}, 0)`)
      g.fillStyle = gr
      g.fillRect(x - r, y - r, r * 2, r * 2)
    }
    // The rack's outline, in pencil, a millimetre outside the balls.
    {
      const rows = (D + 0.08) * Math.cos(Math.PI / 6)
      const cx = FOOT_X + (rows * 8) / 3
      const grow = ((rows * 4) / 3 + R + 1) / ((rows * 4) / 3)
      const corner = (x: number, y: number): P => [px(cx + (x - cx) * grow), py(W / 2 + (y - W / 2) * grow)]
      const pts = [corner(FOOT_X, W / 2), corner(FOOT_X + rows * 4, W / 2 - (D + 0.08) * 2), corner(FOOT_X + rows * 4, W / 2 + (D + 0.08) * 2)]
      g.strokeStyle = 'rgba(20, 20, 20, 0.3)'
      g.lineWidth = 1
      g.beginPath()
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.closePath()
      g.stroke()
    }
    // Years of play (but brushed every day: no dust, no lint). Its own random numbers, so the patches above stay where they are.
    const use = seeded(29)
    const spot = (x: number, y: number, r: number, rgb: string, a: number) => {
      const gr = g.createRadialGradient(px(x), py(y), 0, px(x), py(y), r * sx)
      gr.addColorStop(0, `rgba(${rgb}, ${a})`)
      gr.addColorStop(1, `rgba(${rgb}, 0)`)
      g.fillStyle = gr
      g.fillRect(px(x) - r * sx, py(y) - r * sx, r * sx * 2, r * sx * 2)
    }
    // Where the most is played, the cloth a shade paler, its colour worn thin: the rack and the break.
    spot(FOOT_X + 60, W / 2, 260, '255, 255, 255', 0.035)
    spot(HEAD_X - 120, W / 2, 220, '255, 255, 255', 0.025)
    // Ball burns: the pale marks a hard break leaves, where the cue ball sits for it and where it meets the rack.
    for (let i = 0; i < 26; i++) {
      const head = i < 14
      const x = head ? HEAD_X - 30 - use() * 260 : FOOT_X - 15 + use() * 40
      const y = W / 2 + (use() - 0.5) * (head ? 300 : 60)
      spot(x, y, 4 + use() * 7, '255, 255, 250', 0.14 + use() * 0.14)
    }
    // Chalk: blue rubbed off the cue's tip, a speck or a short smear where it struck, most about the
    // head of the table and the pockets.
    const chalk = '70, 130, 255'
    for (let i = 0; i < 90; i++) {
      const near = use() < 0.4 ? POCKETS[Math.floor(use() * POCKETS.length)] : null
      const x = near ? near.x + (use() - 0.5) * 300 : use() < 0.5 ? HEAD_X + (use() - 0.7) * 700 : use() * L
      const y = near ? near.y + (use() - 0.5) * 300 : use() * W
      if (x < 0 || x > L || y < 0 || y > W) continue
      if (use() < 0.7) {
        spot(x, y, 2 + use() * 5, chalk, 0.16 + use() * 0.2)
      } else {
        const a = use() * Math.PI * 2
        const len = 8 + use() * 25
        g.strokeStyle = `rgba(${chalk}, ${0.1 + use() * 0.12})`
        g.lineWidth = (2 + use() * 3) * sx
        g.lineCap = 'round'
        g.beginPath()
        g.moveTo(px(x), py(y))
        g.lineTo(px(x + Math.cos(a) * len), py(y + Math.sin(a) * len))
        g.stroke()
      }
    }
    for (const m of marks) drawMark(g, m)
  })
  // The bed's UVs are its points in mm, (x, -y): one picture over the whole bed.
  t.repeat.set(1 / (L + C * 2), 1 / (W + C * 2))
  t.offset.set(C / (L + C * 2), (W + C) / (W + C * 2))
  return t
}

/**
 * Lacquered mahogany, a strip of it 3 m long and 150 mm wide that repeats: wavy grain running along
 * it, the darker and lighter bands that the grain makes, mahogany's ribbon figure across it (which the
 * lacquer makes shimmer), and its open pores as short dark dashes. As `relief`, the same strip as a
 * height (white high, for a bump map): the grain's dark lines sunk as grooves, its pale ones raised,
 * the pores as pits; the bands and the figure are colour only.
 */
function paintWood(g: CanvasRenderingContext2D, relief: boolean) {
  const rnd = seeded(9)
  const w = 2048
  const h = 256
  g.fillStyle = relief ? 'rgb(150, 150, 150)' : `rgb(${PLAIN}, ${PLAIN}, ${PLAIN})`
  g.fillRect(0, 0, w, h)
  // Whole waves along the strip, so that it repeats without a seam.
  const wave = () => {
    const k1 = 1 + Math.floor(rnd() * 3)
    const k2 = 4 + Math.floor(rnd() * 6)
    const a1 = rnd() * 6
    const a2 = rnd() * 1.5
    const p1 = rnd() * Math.PI * 2
    const p2 = rnd() * Math.PI * 2
    return (x: number) => Math.sin((x / w) * Math.PI * 2 * k1 + p1) * a1 + Math.sin((x / w) * Math.PI * 2 * k2 + p2) * a2
  }
  const line = (y: number, width: number, style: string | null) => {
    const f = wave()
    if (!style) return
    g.strokeStyle = style
    g.lineWidth = width
    for (const dy of [-h, 0, h]) {
      g.beginPath()
      for (let x = 0; x <= w; x += 8) {
        const yy = y + dy + f(x)
        if (x) g.lineTo(x, yy)
        else g.moveTo(x, yy)
      }
      g.stroke()
    }
  }
  // Bands, wide and soft, then the grain lines. (Each draw takes its numbers whether it is drawn or
  // not, so that the two pictures stay the same wood.)
  for (let i = 0; i < 34; i++) {
    const y = rnd()
    const width = 8 + rnd() * 26
    const dark = rnd() < 0.55
    const a = dark ? 0.06 + rnd() * 0.1 : 0.05 + rnd() * 0.08
    line(y * h, width, relief ? null : dark ? `rgba(40, 10, 0, ${a})` : `rgba(255, 200, 160, ${a})`)
  }
  for (let i = 0; i < 70; i++) {
    const y = rnd()
    const width = 0.8 + rnd() * 2
    const dark = rnd() < 0.7
    const a = dark ? 0.08 + rnd() * 0.16 : 0.06 + rnd() * 0.1
    line(y * h, relief ? width + 1 : width, relief ? (dark ? `rgba(0, 0, 0, ${Math.min(1, a * 3)})` : `rgba(255, 255, 255, ${Math.min(1, a * 3)})`) : dark ? `rgba(50, 15, 5, ${a})` : `rgba(255, 215, 180, ${a})`)
  }
  // Ribbon figure: soft stripes across the grain, by turns lighter and darker.
  let x = 0
  let light = true
  while (x < w) {
    const width = 20 + rnd() * 70
    const a = 0.04 + rnd() * 0.06
    if (!relief) {
      const gr = g.createLinearGradient(x, 0, x + width, 0)
      const c = light ? '255, 210, 170' : '30, 5, 0'
      gr.addColorStop(0, `rgba(${c}, 0)`)
      gr.addColorStop(0.5, `rgba(${c}, ${a})`)
      gr.addColorStop(1, `rgba(${c}, 0)`)
      g.fillStyle = gr
      g.fillRect(x, 0, width, h)
    }
    x += width * 0.8
    light = !light
  }
  // Pores.
  for (let i = 0; i < 2500; i++) {
    const a = 0.12 + rnd() * 0.25
    g.fillStyle = relief ? `rgba(0, 0, 0, ${Math.min(1, a * 2.5)})` : `rgba(30, 8, 0, ${a})`
    g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 9, 0.8 + rnd() * 0.6)
  }
}

/** The mahogany's colour (see paintWood), drawn at 2048 × 256 and k times as fine. */
function woodTexture(k = 1) {
  const t = canvasTexture(2048 * k, 256 * k, (g) => {
    g.scale(k, k)
    paintWood(g, false)
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** The mahogany's grain as a height, white high (see paintWood): the rail's bump map. */
function woodRelief() {
  const t = canvasTexture(2048, 256, (g) => {
    // Softened a little: worn grain has no sharp edges.
    g.filter = 'blur(0.8px)'
    paintWood(g, true)
  }, false)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/**
 * The hall's floor: dark oak boards FLOOR_TILE mm a side to a picture (it tiles), FLOOR_BOARD mm wide,
 * of uneven lengths, each its own shade of the wood with its grain along it. And, as a height (white
 * high), the boards' bevelled edges and the joints between them, for three to light.
 */
const FLOOR_TILE = 1800
const FLOOR_BOARD = 150
function floorTextures() {
  const N = 1024
  const rows = FLOOR_TILE / FLOOR_BOARD
  const rnd = seeded(23)
  const h = N / rows
  // Each row's joints, along it (0 to 1 of the tile).
  const joints: number[][] = []
  for (let i = 0; i < rows; i++) {
    const row: number[] = []
    let x = rnd()
    while (row.length < 2) {
      row.push(x % 1)
      x += 0.35 + rnd() * 0.3
    }
    joints.push(row.sort((a, b) => a - b))
  }
  const map = canvasTexture(N, N, (g) => {
    for (let i = 0; i < rows; i++) {
      const row = joints[i]
      for (let j = 0; j < row.length; j++) {
        const a = row[j] * N
        const b = (j + 1 < row.length ? row[j + 1] : row[0] + 1) * N
        // One board, a shade of its own.
        const k = 0.88 + rnd() * 0.24
        const tone = `rgb(${Math.round(62 * k)}, ${Math.round(42 * k)}, ${Math.round(30 * k)})`
        // Its grain, along it: the same lines wherever the board is drawn (the last of a row runs off the
        // picture's right edge and on again at its left).
        const grain = Array.from({ length: 14 }, () => ({
          y: i * h + rnd() * h,
          style: rnd() < 0.6 ? `rgba(20, 10, 4, ${0.1 + rnd() * 0.15})` : `rgba(140, 100, 70, ${0.05 + rnd() * 0.08})`,
          width: 0.6 + rnd() * 1.6,
          bend: [(rnd() - 0.5) * 4, (rnd() - 0.5) * 4, (rnd() - 0.5) * 3],
        }))
        for (const dx of b > N ? [0, -N] : [0]) {
          g.fillStyle = tone
          g.fillRect(a + dx, i * h, b - a, h)
          for (const { y, style, width, bend } of grain) {
            g.strokeStyle = style
            g.lineWidth = width
            g.beginPath()
            g.moveTo(a + dx, y)
            g.bezierCurveTo(a + dx + (b - a) / 3, y + bend[0], a + dx + ((b - a) * 2) / 3, y + bend[1], b + dx, y + bend[2])
            g.stroke()
          }
        }
      }
    }
  })
  // Fine scratches in the finish, every way, paler than the wood (the finish's sheen gone from them).
  {
    const g = (map.image as HTMLCanvasElement).getContext('2d')!
    g.lineCap = 'round'
    for (let i = 0; i < 220; i++) {
      const x = rnd() * N
      const y = rnd() * N
      const a = rnd() * Math.PI * 2
      const len = 3 + rnd() * 25
      g.strokeStyle = `rgba(150, 115, 85, ${0.06 + rnd() * 0.1})`
      g.lineWidth = 0.5 + rnd() * 0.6
      for (const [dx, dy] of [[0, 0], [-N, 0], [0, -N], [-N, -N]]) {
        g.beginPath()
        g.moveTo(x + dx, y + dy)
        g.lineTo(x + dx + Math.cos(a) * len, y + dy + Math.sin(a) * len)
        g.stroke()
      }
    }
  }
  const bump = canvasTexture(
    N,
    N,
    (g) => {
      g.fillStyle = '#fff'
      g.fillRect(0, 0, N, N)
      g.fillStyle = '#000'
      for (let i = 0; i < rows; i++) {
        // The joint along the board's side, then those across its ends.
        g.fillRect(0, i * h, N, 1.5)
        for (const x of joints[i]) g.fillRect(x * N - 0.75, i * h, 1.5, h)
      }
    },
    false,
  )
  for (const t of [map, bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
  }
  return { map, bump }
}

/**
 * Years of feet round the table, a picture FLOOR_WEAR mm long and as wide in proportion, centred on the
 * table (nothing beyond it): in red, the floor's finish walked off, in a band round the table where
 * the players stand and step, most at the ends; in green, chalk dropped near the corners where they
 * chalk up; in blue, black heel scuffs.
 */
const FLOOR_WEAR = 7200
const FLOOR_WEAR_W = 5600
function floorWear() {
  const k = 1 / 6
  const w = Math.round(FLOOR_WEAR * k)
  const h = Math.round(FLOOR_WEAR_W * k)
  const rnd = seeded(37)
  const t = canvasTexture(
    w,
    h,
    (g) => {
      g.fillStyle = '#000'
      g.fillRect(0, 0, w, h)
      g.globalCompositeOperation = 'lighter'
      // The table's middle at the picture's.
      const X = (x: number) => (x - L / 2 + FLOOR_WEAR / 2) * k
      const Y = (y: number) => (y - W / 2 + FLOOR_WEAR_W / 2) * k
      const blot = (x: number, y: number, r: number, rgb: string, a: number) => {
        const gr = g.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r * k)
        gr.addColorStop(0, `rgba(${rgb}, ${a})`)
        gr.addColorStop(1, `rgba(${rgb}, 0)`)
        g.fillStyle = gr
        g.fillRect(X(x) - r * k, Y(y) - r * k, r * k * 2, r * k * 2)
      }
      const F = FRAME
      // A point `out` mm beyond the rail's outer edge, somewhere round the table.
      const around = (out: number): [number, number] => {
        const len = (L + W + F * 4) * 2
        let d = rnd() * len
        const a = L + F * 2
        const b = W + F * 2
        if (d < a) return [-F + d, -F - out]
        d -= a
        if (d < b) return [L + F + out, -F + d]
        d -= b
        if (d < a) return [L + F - d, W + F + out]
        d -= a
        return [-F - out, W + F - d]
      }
      for (let i = 0; i < 700; i++) {
        const [x, y] = around(150 + rnd() * 700)
        // The ends, where the break is played and the balls racked, are walked the most.
        const end = x < 0 || x > L ? 1 : 0.6
        blot(x, y, 120 + rnd() * 260, '255, 0, 0', (0.03 + rnd() * 0.05) * end)
      }
      for (let i = 0; i < 30; i++) {
        const c = POCKETS.filter((p) => !p.middle)[Math.floor(rnd() * 4)]
        const ox = c.x < L / 2 ? -1 : 1
        const oy = c.y < W / 2 ? -1 : 1
        blot(c.x + ox * (F + 150 + rnd() * 450), c.y + oy * (F + 150 + rnd() * 450), 10 + rnd() * 30, '0, 255, 0', 0.1 + rnd() * 0.15)
      }
      g.lineCap = 'round'
      for (let i = 0; i < 60; i++) {
        const [x, y] = around(200 + rnd() * 600)
        const a = rnd() * Math.PI * 2
        const len = 20 + rnd() * 60
        g.strokeStyle = `rgba(0, 0, 255, ${0.3 + rnd() * 0.4})`
        g.lineWidth = (2 + rnd() * 4) * k * 2
        g.beginPath()
        g.moveTo(X(x), Y(y))
        g.quadraticCurveTo(X(x + Math.cos(a) * len * 0.5 + (rnd() - 0.5) * 15), Y(y + Math.sin(a) * len * 0.5 + (rnd() - 0.5) * 15), X(x + Math.cos(a) * len), Y(y + Math.sin(a) * len))
        g.stroke()
      }
    },
    false,
  )
  t.flipY = false
  return t
}

/**
 * A ball's skin, wrapped round a sphere (SphereGeometry's UVs): its colour, for a stripe a band
 * round the middle and white caps, and on two opposite sides a white disc with the number.
 */
function ballTexture(n: number) {
  const W2 = 512
  const H2 = 256
  const glyph = document.createElement('canvas')
  glyph.width = glyph.height = 96
  const gg = glyph.getContext('2d')!
  gg.fillStyle = '#000'
  gg.font = `700 ${n >= 10 ? 52 : 62}px Geist, ui-sans-serif, system-ui, sans-serif`
  gg.textAlign = 'center'
  gg.textBaseline = 'middle'
  gg.fillText(String(n), 48, 52)
  // A 6 and a 9 are underlined, as on real balls, so that turned over one is not taken for the other.
  if (n === 6 || n === 9) gg.fillRect(34, 80, 28, 6)
  const ink = gg.getImageData(0, 0, 96, 96).data
  const hex = BALL_COLORS[n]
  const base = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
  const white = [244, 242, 234]
  const stripe = isStripe(n)
  return canvasTexture(W2, H2, (g) => {
    const img = g.createImageData(W2, H2)
    const d = img.data
    for (let j = 0; j < H2; j++) {
      const theta = ((j + 0.5) / H2) * Math.PI
      for (let i = 0; i < W2; i++) {
        const phi = ((i + 0.5) / W2) * Math.PI * 2
        const x = -Math.cos(phi) * Math.sin(theta)
        const y = Math.cos(theta)
        const z = Math.sin(phi) * Math.sin(theta)
        let col = n === 0 ? white : stripe && Math.abs(y) > 0.5 ? white : base
        // The number's discs face ±x.
        if (n !== 0 && Math.abs(x) > 0.9) {
          col = white
          const s = Math.sign(x)
          // Seen from outside, facing the disc with y up, its right is -z on the +x side and +z on the other.
          const u = (-z * s) / Math.abs(x)
          const v = -y / Math.abs(x)
          const gx = Math.round(48 + (u / 0.42) * 48)
          const gy = Math.round(48 + (v / 0.42) * 48)
          if (gx >= 0 && gx < 96 && gy >= 0 && gy < 96) {
            const a = ink[(gy * 96 + gx) * 4 + 3] / 255
            col = [col[0] * (1 - a) + 15 * a, col[1] * (1 - a) + 23 * a, col[2] * (1 - a) + 42 * a]
          }
        }
        const k = (j * W2 + i) * 4
        d[k] = col[0]
        d[k + 1] = col[1]
        d[k + 2] = col[2]
        d[k + 3] = 255
      }
    }
    g.putImageData(img, 0, 0)
  })
}

/**
 * The cue's skin, unrolled (CylinderGeometry's UVs: across is round it, down is along it from the
 * tip): chalked leather tip, ivory ferrule, maple shaft, steel joint, ebony forearm with four pale
 * inlaid points, linen wrap between rings, ebony butt.
 */
function cueTexture() {
  const rnd = seeded(3)
  return canvasTexture(64, 2048, (g, w, h) => {
    const at = (f: number) => f * h
    const mm = (x: number) => (x / CUE_LEN) * h
    const band = (from: number, to: number, fill: string | CanvasGradient) => {
      g.fillStyle = fill
      g.fillRect(0, from, w, to - from)
    }
    const maple = g.createLinearGradient(0, 0, 0, at(0.56))
    maple.addColorStop(0, '#f2e4c6')
    maple.addColorStop(1, '#dcc08e')
    band(0, at(0.56), maple)
    g.strokeStyle = 'rgba(140, 100, 52, 0.18)'
    g.lineWidth = 0.6
    for (let i = 0; i < 10; i++) {
      const x = rnd() * w
      g.beginPath()
      g.moveTo(x, mm(30))
      g.bezierCurveTo(x + rnd() * 3, at(0.2), x - rnd() * 3, at(0.4), x, at(0.56))
      g.stroke()
    }
    band(0, mm(10), '#22509a')
    band(mm(10), mm(31), '#f3eee2')
    band(at(0.56), at(0.58), '#c7ced8')
    band(at(0.58), h, '#1a120e')
    g.strokeStyle = 'rgba(120, 90, 70, 0.22)'
    for (let i = 0; i < 8; i++) {
      const x = rnd() * w
      g.beginPath()
      g.moveTo(x, at(0.58))
      g.lineTo(x + (rnd() - 0.5) * 4, h)
      g.stroke()
    }
    for (let k = 0; k < 4; k++) {
      const cx = (k + 0.5) * (w / 4)
      for (const [fill, grow] of [['#0369a1', 2], ['#efe2c8', 0]] as const) {
        g.beginPath()
        g.moveTo(cx - 6 - grow, at(0.66))
        g.lineTo(cx, at(0.585) - grow * 3)
        g.lineTo(cx + 6 + grow, at(0.66))
        g.closePath()
        g.fillStyle = fill
        g.fill()
      }
    }
    band(at(0.66), at(0.672), '#0369a1')
    band(at(0.672), at(0.676), '#e2e8f0')
    band(at(0.676), at(0.86), '#1c2433')
    g.strokeStyle = 'rgba(148, 163, 184, 0.22)'
    g.lineWidth = 1
    for (let y = at(0.676); y < at(0.86); y += 3) {
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(w, y + 6)
      g.stroke()
    }
    band(at(0.86), at(0.864), '#e2e8f0')
    band(at(0.864), at(0.872), '#0369a1')
  })
}

/**
 * Where the cue's tip is, at (x, y), how high (mm), and how steeply the cue rises from it, going back
 * along (ux, uy), as a player holds it over the table's edge. It lies at the cue ball's middle rising
 * at CUE_RISE, unless that would take it through a cushion, the rail behind or another ball: then it
 * passes over them, a few mm clear. Close behind the tip, what is in the way lifts the tip; further
 * back, it raises the butt. The two blend, so the cue moves smoothly as the tip goes back and forth
 * over an edge or a ball.
 */
function cuePose(x: number, y: number, ux: number, uy: number, balls: Scene['balls']) {
  // How far back along the cue it leaves the bed, `m` mm beyond the cushions' noses.
  const exit = (m: number) => {
    let t = Infinity
    if (ux < 0) t = Math.min(t, (-m - x) / ux)
    else if (ux > 0) t = Math.min(t, (L + m - x) / ux)
    if (uy < 0) t = Math.min(t, (-m - y) / uy)
    else if (uy > 0) t = Math.min(t, (W + m - y) / uy)
    return t
  }
  const radius = (d: number) => CUE_TIP + ((CUE_BUTT - CUE_TIP) * Math.max(0, d)) / CUE_LEN
  // What the cue's middle line must pass over: how far back along the cue, and how high there.
  const over: [number, number][] = []
  const nose = exit(0)
  const back = exit(CUSHION)
  if (Number.isFinite(nose)) over.push([nose, BACK_H + 3 + radius(nose)])
  if (Number.isFinite(back)) over.push([back, RAIL_H + 3 + radius(back)])
  for (const b of balls) {
    if (!b.on || b.n === 0) continue
    const rx = b.x - x
    const ry = b.y - y
    const along = rx * ux + ry * uy
    // Off to the side of the cue's line; for a ball under the tip, how far from the tip.
    const side = along > 0 ? Math.abs(rx * uy - ry * ux) : Math.hypot(rx, ry)
    const reach = R + radius(along) + 4
    if (side < reach) over.push([Math.max(0, along), R + Math.sqrt(reach * reach - side * side)])
  }
  let h = R
  for (const [d, top] of over) h = Math.max(h, d <= 0 ? top : top - (d * d) / CUE_LIFT)
  let slope = Math.tan(CUE_RISE)
  for (const [d, top] of over) if (d > 0) slope = Math.max(slope, (top - h) / d)
  return { h, rise: Math.min(Math.atan(slope), 1.2) }
}

/** How much of its picture's width the head string's mark takes, and a spot's (see inkLine, inkSpot). */
const INK_LINE = 0.5
const INK_SPOT = 0.6

/**
 * The fibres of the nap through a mark's edge, and the specks where the mark did not take: one stroke of
 * the given length out from (x, y) along (dx, dy), a little crooked, as a fibre lies.
 */
function fibres(g: CanvasRenderingContext2D, rnd: () => number, n: number, at: () => [number, number, number, number], len: number) {
  g.lineCap = 'round'
  for (let i = 0; i < n; i++) {
    const [x, y, dx, dy] = at()
    const l = len * (0.3 + rnd())
    const bend = (rnd() - 0.5) * 0.5
    g.strokeStyle = `rgba(255, 255, 255, ${0.25 + rnd() * 0.5})`
    g.lineWidth = 0.6 + rnd() * 0.9
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + dx * l * 0.5 - dy * l * bend, y + dy * l * 0.5 + dx * l * bend, x + dx * l, y + dy * l)
    g.stroke()
  }
}

/** Where a mark did not take on the cloth: small specks rubbed out of it, more of them where it thins. */
function specks(g: CanvasRenderingContext2D, rnd: () => number, n: number, w: number, h: number) {
  g.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(0, 0, 0, ${0.15 + rnd() * 0.45})`
    g.beginPath()
    g.ellipse(rnd() * w, rnd() * h, 0.4 + rnd() * 1.4, 0.3 + rnd() * 0.8, rnd() * Math.PI, 0, Math.PI * 2)
    g.fill()
  }
  g.globalCompositeOperation = 'source-over'
}

/**
 * The head string's mark (an alpha map): across the picture, a band INK_LINE of its width, soft at its
 * edges and fraying into the fibres of the nap, which runs along the table, across the line; along the
 * picture, the line's length.
 */
function inkLine() {
  const rnd = seeded(23)
  return canvasTexture(48, 2048, (g, w, h) => {
    const band = (w * INK_LINE) / 2
    const across = g.createLinearGradient(0, 0, w, 0)
    across.addColorStop(0.5 - INK_LINE / 2, 'rgba(255, 255, 255, 0)')
    across.addColorStop(0.5 - INK_LINE / 2 + 0.06, 'rgba(255, 255, 255, 0.85)')
    across.addColorStop(0.5, '#fff')
    across.addColorStop(0.5 + INK_LINE / 2 - 0.06, 'rgba(255, 255, 255, 0.85)')
    across.addColorStop(0.5 + INK_LINE / 2, 'rgba(255, 255, 255, 0)')
    g.fillStyle = across
    g.fillRect(0, 0, w, h)
    // Fibres out of both edges, along the nap.
    fibres(g, rnd, 2600, () => {
      const side = rnd() < 0.5 ? -1 : 1
      return [w / 2 + side * band * (0.6 + rnd() * 0.4), rnd() * h, side, (rnd() - 0.5) * 0.3]
    }, band * 0.7)
    specks(g, rnd, 1800, w, h)
  }, false)
}

/** A spot's mark (an alpha map): a disc INK_SPOT of the picture across, its edge frayed into the nap. */
function inkSpot() {
  const rnd = seeded(29)
  return canvasTexture(128, 128, (g, w, h) => {
    const r = (w * INK_SPOT) / 2
    const disc = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, r)
    disc.addColorStop(0, '#fff')
    disc.addColorStop(0.82, 'rgba(255, 255, 255, 0.92)')
    disc.addColorStop(1, 'rgba(255, 255, 255, 0)')
    g.fillStyle = disc
    g.fillRect(0, 0, w, h)
    fibres(g, rnd, 260, () => {
      const a = rnd() * Math.PI * 2
      const at = r * (0.85 + rnd() * 0.15)
      return [w / 2 + Math.cos(a) * at, h / 2 + Math.sin(a) * at, Math.cos(a), Math.sin(a) + (rnd() - 0.5) * 0.4]
    }, r * 0.22)
    specks(g, rnd, 90, w, h)
  }, false)
}

/** How round a cushion's knuckle is, where its nose turns into the jaw (mm). */
const KNUCKLE = 12

/** Where the lines through a and b (each a point and a direction) cross. */
function cross(a: P, da: P, b: P, db: P): P {
  const det = da[0] * db[1] - da[1] * db[0]
  const t = ((b[0] - a[0]) * db[1] - (b[1] - a[1]) * db[0]) / det
  return [a[0] + da[0] * t, a[1] + da[1] * t]
}

/**
 * A cushion: cloth over rubber, along its polygon (nose edge first, then the back). Its nose runs on
 * round the knuckles at both ends and down the jaws to the rail, with the same rounded profile all
 * the way, as a real cushion's rubber does.
 */
function cushionGeometry(poly: P[]) {
  // (How far in from the nose (mm), height.) The nose is rounded by the shared normals.
  // The rubber's face is cut back under its nose, which is rounded: where it turns up towards the light it catches more light than the top.
  const C = CUSHION
  // The nose a round of NOSE_R from under it (cut back towards the bed) over to the top, finely enough
  // that its shading turns smoothly: in a few facets it showed as stripes along the cushion.
  const NOSE_R = 6
  const round: [number, number][] = Array.from({ length: 13 }, (_, i) => {
    const t = (-70 + (160 * i) / 12) * (Math.PI / 180)
    return [NOSE_R - NOSE_R * Math.cos(t), NOSE_H - 3 + NOSE_R * Math.sin(t)]
  })
  const profile: [number, number][] = [[0.14 * C, 0], [0.06 * C, NOSE_H - 20], ...round, [0.3 * C, NOSE_H + 3.6], [C, BACK_H]]
  const [n0, n1, b1, b0] = poly
  const mid: P = [(n0[0] + n1[0] + b0[0] + b1[0]) / 4, (n0[1] + n1[1] + b0[1] + b1[1]) / 4]
  // The nose's three lines, jaw, nose, jaw, each a point, a direction, and the way into the rubber.
  const line = (a: P, b: P) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const dir: P = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    let inward: P = [-dir[1], dir[0]]
    if ((mid[0] - a[0]) * inward[0] + (mid[1] - a[1]) * inward[1] < 0) inward = [-inward[0], -inward[1]]
    return { a, dir, inward }
  }
  const jaw0 = line(b0, n0)
  const nose = line(n0, n1)
  const jaw1 = line(n1, b1)
  const back = line(b1, b0)
  const shift = (l: ReturnType<typeof line>, d: number): P => [l.a[0] + l.inward[0] * d, l.a[1] + l.inward[1] * d]
  const ARC = 8
  // A knuckle, d in from the nose: a quarter-round of what is left of its radius, or once that is used up, a corner.
  const knuckle = (l0: ReturnType<typeof line>, l1: ReturnType<typeof line>, d: number): P[] => {
    if (d >= KNUCKLE) {
      const c = cross(shift(l0, d), l0.dir, shift(l1, d), l1.dir)
      return Array.from({ length: ARC + 1 }, () => c)
    }
    const c = cross(shift(l0, KNUCKLE), l0.dir, shift(l1, KNUCKLE), l1.dir)
    const r = KNUCKLE - d
    const a0 = Math.atan2(-l0.inward[1], -l0.inward[0])
    let a1 = Math.atan2(-l1.inward[1], -l1.inward[0])
    // The short way round.
    while (a1 - a0 > Math.PI) a1 -= Math.PI * 2
    while (a1 - a0 < -Math.PI) a1 += Math.PI * 2
    return Array.from({ length: ARC + 1 }, (_, i) => {
      const t = a0 + ((a1 - a0) * i) / ARC
      return [c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r] as P
    })
  }
  const pos: number[] = []
  const uv: number[] = []
  let cols = 0
  for (const [d, h] of profile) {
    const row: P[] = [
      cross(shift(jaw0, d), jaw0.dir, back.a, back.dir),
      ...knuckle(jaw0, nose, d),
      ...knuckle(nose, jaw1, d),
      cross(shift(jaw1, d), jaw1.dir, back.a, back.dir),
    ]
    cols = row.length
    for (const [x, z] of row) {
      pos.push(x, h, z)
      uv.push(x, z + h)
    }
  }
  const idx: number[] = []
  for (let r = 0; r < profile.length - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const i = r * cols + c
      idx.push(i, i + cols, i + 1, i + 1, i + cols, i + cols + 1)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  // Wound the wrong way round for this cushion (its top facing down): turn it over.
  const top = (profile.length - 2) * cols + Math.floor(cols / 2)
  const ny = geo.getAttribute('normal').getY(top)
  if (ny < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
    geo.setIndex(idx)
    geo.computeVertexNormals()
  }
  return geo
}

/**
 * What shiny things mirror: a dark hall, its ceiling and floor near black, with the lamps of other
 * tables far off round the walls; and, with `cloth`, the lit green cloth below, which a ball or the
 * cue mirrors low down. (The canopy is a light of its own: see Stage.) In metres, the mirror at the middle.
 */
function hall(cloth: boolean) {
  const scene = new THREE.Scene()
  const box = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 20), new THREE.MeshBasicMaterial({ color: '#0b0f17', side: THREE.BackSide }))
  box.position.y = 2
  scene.add(box)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: '#05070b' }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -1.9
  scene.add(floor)
  const glow = (x: number, z: number, w: number, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe9cc').multiplyScalar(k) }))
    m.position.set(x, 1.2, z)
    m.lookAt(0, 1.2, 0)
    scene.add(m)
  }
  glow(-9.8, -3, 3, 2.2)
  glow(9.8, 2, 3, 2.2)
  glow(4, -9.8, 4, 1.4)
  glow(-3, 9.8, 4, 1.4)
  glow(-6, -9.8, 2, 0.8)
  if (cloth) {
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(CLOTH).multiplyScalar(0.9) }))
    bed.rotation.x = -Math.PI / 2
    bed.position.y = -0.03
    scene.add(bed)
  }
  return scene
}

/**
 * Leather's grain, as a height (white high): small rounded pebbles with fine creases between them,
 * cells of a jittered grid (so that it tiles), each domed. LEATHER_TILE mm a side.
 */
const LEATHER_TILE = 40
function leatherTexture() {
  const N = 256
  const G = 13
  const rnd = seeded(17)
  const seeds: P[] = []
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) seeds.push([(i + 0.15 + rnd() * 0.7) / G, (j + 0.15 + rnd() * 0.7) / G])
  const t = canvasTexture(N, N, (g) => {
    const img = g.createImageData(N, N)
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const u = (x + 0.5) / N
        const v = (y + 0.5) / N
        const gi = Math.floor(u * G)
        const gj = Math.floor(v * G)
        let f1 = 9
        let f2 = 9
        for (let dj = -2; dj <= 2; dj++) {
          for (let di = -2; di <= 2; di++) {
            const ci = (gi + di + G) % G
            const cj = (gj + dj + G) % G
            const [sx, sy] = seeds[cj * G + ci]
            // The seed's copy nearest this cell, across the tile's edge if need be.
            const px = sx + Math.floor((gi + di) / G)
            const py = sy + Math.floor((gj + dj) / G)
            const d = Math.hypot(px - u, py - v) * G
            if (d < f1) {
              f2 = f1
              f1 = d
            } else if (d < f2) f2 = d
          }
        }
        // Creases where two cells meet; each cell a low dome.
        const crease = Math.min(1, (f2 - f1) * 5)
        const h = crease * (1 - 0.35 * f1 * f1)
        const k = (y * N + x) * 4
        img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.round(255 * Math.max(0, h))
        img.data[k + 3] = 255
      }
    }
    g.putImageData(img, 0, 0)
  }, false)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
let leather: THREE.Texture | undefined
/** How high the leather's pebbles stand (mm), for every material with shells (see tuning.ts). */
const leatherBump = { value: tuning.leatherBump }

/**
 * Years of use on the rail and the pockets' leather, a picture over the rail in the world's mm
 * (x from -FRAME, y from -FRAME): in red, the lacquer worn thin and fine-scratched where hands rest to
 * bridge, along the rail's inner edge, most along the long rails and at the head end, where the break is
 * played; in green, chalk, blue fingermarks; in blue, the leather darkened and smoothed by the hands
 * that take the balls out, round each pocket's mouth.
 */
const WEAR_PX = 1.5
function railWear() {
  const F = FRAME
  const w = Math.round((L + F * 2) / WEAR_PX)
  const h = Math.round((W + F * 2) / WEAR_PX)
  const rnd = seeded(31)
  const t = canvasTexture(
    w,
    h,
    (g) => {
      g.fillStyle = '#000'
      g.fillRect(0, 0, w, h)
      g.globalCompositeOperation = 'lighter'
      const X = (x: number) => (x + F) / WEAR_PX
      const Y = (y: number) => (y + F) / WEAR_PX
      const blot = (x: number, y: number, r: number, rgb: string, a: number) => {
        const gr = g.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r / WEAR_PX)
        gr.addColorStop(0, `rgba(${rgb}, ${a})`)
        gr.addColorStop(1, `rgba(${rgb}, 0)`)
        g.fillStyle = gr
        g.fillRect(X(x) - r / WEAR_PX, Y(y) - r / WEAR_PX, (r * 2) / WEAR_PX, (r * 2) / WEAR_PX)
      }
      // A point on the rail's top, `inward` mm out from its inner edge, at `t` (0 to 1) round the table.
      const C = CUSHION
      const round = (t: number, inward: number): [number, number] => {
        const len = (L + W) * 2
        let d = t * len
        const o = C + inward
        if (d < L) return [d, -o]
        d -= L
        if (d < W) return [L + o, d]
        d -= W
        if (d < L) return [L - d, W + o]
        return [-o, W - (d - L)]
      }
      // How much a stretch of rail is leant on: the long rails' middles, and the head end (x near 0).
      const leant = (x: number, y: number) => {
        const side = y < 0 || y > W
        return side ? 0.55 + 0.45 * Math.sin((x / L) * Math.PI) - 0.25 * (x / L) : x < L / 2 ? 0.9 : 0.5
      }
      for (let i = 0; i < 900; i++) {
        const [x, y] = round(rnd(), Math.pow(rnd(), 1.6) * (RAIL - 20))
        blot(x, y, 15 + rnd() * 45, '255, 0, 0', (0.04 + rnd() * 0.08) * leant(x, y))
      }
      // Fine scratches, every way, where the wear is.
      g.lineCap = 'round'
      for (let i = 0; i < 450; i++) {
        const [x, y] = round(rnd(), Math.pow(rnd(), 1.3) * (RAIL - 10))
        if (rnd() > leant(x, y)) continue
        const a = rnd() * Math.PI * 2
        const len = 4 + rnd() * 30
        g.strokeStyle = `rgba(255, 0, 0, ${0.04 + rnd() * 0.1})`
        g.lineWidth = 0.6
        g.beginPath()
        g.moveTo(X(x), Y(y))
        g.lineTo(X(x + Math.cos(a) * len), Y(y + Math.sin(a) * len))
        g.stroke()
      }
      // Chalky fingermarks.
      for (let i = 0; i < 7; i++) {
        const [x, y] = round(rnd(), 10 + rnd() * 70)
        for (let j = 0; j < 2; j++) blot(x + (rnd() - 0.5) * 20, y + (rnd() - 0.5) * 20, 8 + rnd() * 8, '0, 255, 0', 0.12 + rnd() * 0.12)
      }
      // The leather's dark polish round each pocket's mouth.
      for (const p of POCKETS) {
        for (let j = 0; j < 40; j++) {
          const a = rnd() * Math.PI * 2
          const r = p.r + rnd() * 50
          blot(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 20 + rnd() * 30, '0, 0, 255', 0.06 + rnd() * 0.06)
        }
      }
    },
    false,
  )
  // (Row 0 at y = -FRAME, as drawn.)
  t.flipY = false
  return t
}
let wear: THREE.Texture | undefined

/**
 * Leather shells over the pockets, as on a tournament table: the rail's top and sides, round each
 * pocket, leather instead of wood (a rounded square over a corner, a band across the rail at a
 * middle pocket), with a line of stitching a little in from its edge.
 */
function shells(mat: THREE.MeshPhysicalMaterial) {
  // Each pocket's middle, and how far its shell reaches along x and y (mm).
  const reach = POCKETS.map((p) => (p.middle ? new THREE.Vector4(p.x, p.y, 100, 100) : new THREE.Vector4(p.x, p.y, 128, 128)))
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.shellReach = { value: reach }
    shader.uniforms.shellColor = { value: new THREE.Color(SHELL) }
    shader.uniforms.shellGrain = { value: (leather ??= leatherTexture()) }
    shader.uniforms.leatherBump = leatherBump
    shader.uniforms.railWear = { value: (wear ??= railWear()) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vShellAt;')
      // The rail stands where it was made: its points are the world's.
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShellAt = position.xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vShellAt;
uniform vec4 shellReach[ ${POCKETS.length} ];
uniform vec3 shellColor;
uniform sampler2D shellGrain;
uniform float leatherBump;
uniform sampler2D railWear;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float shell = 0.0;
float stitch = 0.0;
// How many mm a pixel spans here: the shell's edge is never sharper than a pixel, and a stitch line thinner than one fades.
float px = max( length( fwidth( vShellAt ) ), 1e-3 );
float soft = max( 0.6, px * 0.75 );
for ( int i = 0; i < ${POCKETS.length}; i ++ ) {
  vec2 d = abs( vShellAt - shellReach[ i ].xy ) / shellReach[ i ].zw;
  // A rounded square: 1 at its edge.
  float e = pow( pow( d.x, 3.0 ) + pow( d.y, 3.0 ), 1.0 / 3.0 );
  float mm = ( 1.0 - e ) * min( shellReach[ i ].z, shellReach[ i ].w );
  shell = max( shell, smoothstep( - soft, soft, mm ) );
  stitch = max( stitch, smoothstep( max( 1.0, px ), 0.0, abs( mm - 9.0 ) ) * min( 1.0, 1.2 / px ) );
}
// The grain: its pebbles tilt the surface (below), and the lights show them.
vec2 grainAt = vShellAt / ${LEATHER_TILE.toFixed(1)};
float grain = texture2D( shellGrain, grainAt ).r;
vec2 grainSlope = vec2( texture2D( shellGrain, grainAt + dFdx( grainAt ) ).r - grain, texture2D( shellGrain, grainAt + dFdy( grainAt ) ).r - grain );
diffuseColor.rgb = mix( diffuseColor.rgb, shellColor * ( 1.0 - 0.2 * stitch ), shell );
// Years of use (see railWear): the lacquer worn thin to the paler wood under it, chalk, the leather darkened by hands.
vec3 used = texture2D( railWear, ( vShellAt + ${FRAME.toFixed(1)} ) / vec2( ${(L + FRAME * 2).toFixed(1)}, ${(W + FRAME * 2).toFixed(1)} ) ).rgb;
float worn = min( 1.0, used.r ) * ( 1.0 - shell );
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.2, 0.06, 0.04 ), worn * 0.4 );
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.13, 0.33, 0.8 ), min( 1.0, used.g ) * 0.55 );
diffuseColor.rgb *= 1.0 - 0.35 * min( 1.0, used.b ) * shell;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix( roughnessFactor, mix( 0.7, 0.42, grain ), shell );
roughnessFactor = mix( roughnessFactor, 0.62, worn );
roughnessFactor = mix( roughnessFactor, 0.3, min( 1.0, used.b ) * shell );`)
      // The pebbles, leatherBump mm high, tilt the surface; off the leather, the wood's grain does, from
      // its bump map (bumpScale mm deep). As three's bump map does, after Mikkelsen, but here so that the
      // grain stops at the leather's edge. The lacquer over them follows them (below).
      .replace(
        '#include <normal_fragment_maps>',
        `#if defined( USE_NORMALMAP_OBJECTSPACE ) || defined( USE_NORMALMAP_TANGENTSPACE )
#include <normal_fragment_maps>
#endif
vec3 reliefSx = dFdx( - vViewPosition );
vec3 reliefSy = dFdy( - vViewPosition );
vec3 reliefR1 = cross( reliefSy, normal );
vec3 reliefR2 = cross( normal, reliefSx );
float reliefDet = dot( reliefSx, reliefR1 ) * faceDirection;
vec2 reliefDh = grainSlope * leatherBump * shell;
#ifdef USE_BUMPMAP
reliefDh += dHdxy_fwd() * ( 1.0 - shell );
#endif
vec3 reliefGrad = sign( reliefDet ) * ( reliefDh.x * reliefR1 + reliefDh.y * reliefR2 );
normal = normalize( abs( reliefDet ) * normal - reliefGrad );`,
      )
      .replace('#include <clearcoat_normal_fragment_begin>', `#include <clearcoat_normal_fragment_begin>
#ifdef USE_CLEARCOAT
clearcoatNormal = normalize( abs( reliefDet ) * clearcoatNormal - reliefGrad );
#endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
// Worn thin, the lacquer is mostly gone: little of its gloss, and none of it spread into a haze.
material.clearcoat *= ( 1.0 - 0.8 * shell ) * ( 1.0 - 0.9 * worn );`)
  }
}

type BallMesh = { mesh: THREE.Mesh; ghosts: THREE.Mesh[]; mat: THREE.MeshPhysicalMaterial; q: THREE.Quaternion; x: number; y: number }

export class Stage {
  private gl: THREE.WebGLRenderer
  /** Drawn by the processor, not a graphics card: the browser's hardware acceleration is off (or it has no driver for the card). */
  readonly software: boolean
  /** The camera's side of the picture: occlusion, bloom, tone mapping and the grade (see post.ts). */
  private post: Post
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera()
  private lamp: THREE.SpotLight
  private canopy!: THREE.RectAreaLight
  private bounce = new THREE.HemisphereLight('#3a4258', '#123d26', 0.5)
  private untune: () => void
  /** The hall round the table (wide pictures only: see the constructor). */
  private room: boolean
  private chalk!: Chalk
  private ray = new THREE.Raycaster()
  /** What the balls and the cue mirror (see hall). */
  private mirror: THREE.Texture
  private balls = new Map<number, BallMesh>()
  private cue: THREE.Group
  private cueMat: THREE.MeshPhysicalMaterial
  private ballGeo = new THREE.SphereGeometry(R, 40, 28)
  private ballMats = new Map<number, THREE.MeshPhysicalMaterial>()
  /** What was drawn last: nothing new, nothing drawn. */
  private last = new Float64Array(0)
  private stale = true
  /**
   * Device px per CSS px, the screen's own (up to 3), and lower on a device too slow for it: while frames come one
   * after another, every FRAMES of them are timed, and over SLOW ms apiece the shadows get coarser
   * (halving, down to SHADOW_MIN, then none), and after that this steps down by a quarter each time, no lower than 1. (It never steps back up: a picture going soft and sharp by turns is worse.)
   */
  private ratio = 3
  /** How much finer than at first the cloth and the wood are drawn (see sharpen). */
  private detail = 1
  private bedMat!: THREE.MeshStandardMaterial
  private woodMat!: THREE.MeshPhysicalMaterial
  private size = { w: 1, h: 1 }
  private view = { w: 1, h: 1, scale: 1, cx: L / 2, cy: W / 2, rotated: false }
  /** The head string and the spots on the cloth, sized to the screen (see inkSize). */
  private headString: THREE.Mesh | null = null
  private spots: THREE.Mesh[] = []
  /** What the shots so far have left on the cloth (see drawMark), at most MARKS of them. */
  private marks: Mark[] = []
  /** Chalk rubbed on (see drawRubs): its pieces, and the canvases they are drawn on over the cloth and the rail. */
  private rubs: RubPiece[] = []
  private rubOn: Record<Layer, THREE.Mesh> | null = null
  private grain: THREE.Texture | null = null
  private leaning = { x: 0, y: 0 }
  private frameAt = 0
  private frames = 0
  private spent = 0

  /** With `room`, the hall's floor round the table (the picture fills the window); else the table alone, on nothing. */
  constructor(canvas: HTMLCanvasElement, room = false) {
    this.room = room
    // Smoothed edges everywhere: a pocket's round edge shows steps even on a sharp screen, and a
    // phone's GPU (which draws the screen tile by tile) smooths them at little cost.
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    const ctx = this.gl.getContext()
    const named = ctx.getExtension('WEBGL_debug_renderer_info')
    const device = String(ctx.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : ctx.RENDERER))
    this.software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(device)
    this.gl.setClearColor(0x000000, 0)
    this.gl.toneMapping = THREE.CustomToneMapping
    // (AgX keeps more of the highlights than the curve before it, and is brighter in the middle for it.)
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = THREE.PCFShadowMap
    const pmrem = new THREE.PMREMGenerator(this.gl)
    this.scene.environment = pmrem.fromScene(hall(false), 0.03).texture
    this.mirror = pmrem.fromScene(hall(true), 0.02).texture
    pmrem.dispose()

    // The canopy: a panel of light as big as the table over it, as at a tournament. three works out
    // its light at each point from all of the panel: even over the cloth, a little less towards the
    // rails, which see less of it, on a cushion's face from the far side, and in a ball or a rail as
    // the panel's own shape.
    RectAreaLightUniformsLib.init()
    const canopy = (this.canopy = new THREE.RectAreaLight(0xffffff, 1, CANOPY_L, CANOPY_W))
    // Over the middle, not off with the lamp: as big as the table, moved off it hung over a rail and
    // showed in the lacquer as a white patch.
    canopy.position.set(L / 2, CANOPY_H, W / 2)
    canopy.rotation.x = -Math.PI / 2
    // A panel casts no shadow in three: a light from it does, from the same way (see placeLights), soft round the edge.
    // (No dimmer with distance: its light on the table is as strong as if it hung right over it.)
    this.lamp = new THREE.SpotLight(0xffffff, 1, 0, Math.PI / 8, 0, 0)
    this.lamp.target.position.set(L / 2, 0, W / 2)
    this.lamp.castShadow = true
    // (Looking straight down, which way is up in its picture has to be said.)
    this.lamp.shadow.camera.up.set(0, 0, -1)
    this.placeLights(false)
    this.shadowSize(SHADOW)
    // Light thrown back off the cloth, the walls and the ceiling reaches into every shadow a little.
    this.scene.add(canopy, this.lamp, this.lamp.target, this.bounce)

    this.buildTable()
    this.post = new Post(this.gl, this.scene, this.camera)
    // The settings that can be changed as it runs (see tuning.ts): all as they are now, then each as it changes.
    for (const k of Object.keys(tuning) as Key[]) this.tune(k)
    this.untune = onTuning((k) => this.tune(k))
    // For the dev server's panel (see DevPanel.tsx).
    if (import.meta.env.DEV && room) (window as unknown as { stage?: Stage }).stage = this
    this.cueMat = new THREE.MeshPhysicalMaterial({ map: cueTexture(), envMap: this.mirror, transparent: true, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.15 })
    this.cue = this.buildCue()
    this.newRack()
  }

  private buildTable() {
    const C = CUSHION
    const F = FRAME
    const cloth = new THREE.MeshStandardMaterial({ color: CLOTH, map: clothTexture(), roughness: 1 })
    const bedCloth = new THREE.MeshStandardMaterial({ color: lifted(CLOTH), map: bedTexture(), roughness: 1 })
    this.bedMat = bedCloth

    // The bed, holed for the pockets.
    const bed = new THREE.Mesh(flat(new THREE.ShapeGeometry(trace(new THREE.Shape(), edge(false)), 24)), bedCloth)
    bed.receiveShadow = true
    bed.castShadow = true
    this.scene.add(bed)

    // Cushions.
    for (const poly of cushionPolys()) {
      const m = new THREE.Mesh(cushionGeometry(poly), cloth)
      // The lights off to one side (see placeLights): on the cloth beside it on that side, its shadow.
      m.castShadow = true
      m.receiveShadow = true
      this.scene.add(m)
    }

    // The rail: lacquered mahogany, its edges rounded, cut for the pockets; the grain runs round the table.
    const ring = roundRect(new THREE.Shape(), -F, -F, L + F * 2, W + F * 2, 70)
    // Cut back round the pockets for the leather rolled over into them (see rollGeometry).
    ring.holes.push(trace(new THREE.Path(), edge(true, ROLL - BEVEL)))
    const railGeo = new THREE.ExtrudeGeometry(ring, { depth: RAIL_H - 20, bevelEnabled: true, bevelThickness: 10, bevelSize: BEVEL, bevelOffset: -BEVEL, bevelSegments: 5, curveSegments: 24 })
    flat(railGeo, 10)
    // The grain along the long rails (x) and along the short ones (y): UVs by where each point is.
    const pos = railGeo.getAttribute('position')
    const uv = railGeo.getAttribute('uv')
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const side = x < -C || x > L + C
      const end = z < -C || z > W + C
      // Mitred at the corners: whichever rail the point is further into.
      const alongY = side && !(end && Math.min(Math.abs(z + C), Math.abs(z - W - C)) > Math.min(Math.abs(x + C), Math.abs(x - L - C)))
      uv.setXY(i, alongY ? z / 3000 : x / 3000, (alongY ? x : z) / 150)
    }
    // Lacquered to a deep gloss: the canopy, straight overhead, shows in it only on the rounded edges.
    const wood = new THREE.MeshPhysicalMaterial({ color: lifted(WOOD), map: woodTexture(), bumpMap: woodRelief(), bumpScale: tuning.woodBump, roughness: 0.55, specularIntensity: 0.4, clearcoat: 1, clearcoatRoughness: 0.12 })
    shells(wood)
    this.woodMat = wood
    const rail = new THREE.Mesh(railGeo, wood)
    rail.castShadow = true
    rail.receiveShadow = true
    this.scene.add(rail)

    // Pockets: the shell's leather rolled over the cut in the rail, the cloth rolled over the bed's
    // edge into the hole, and the dark lining going down.
    const rolled = new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.4 })
    shells(rolled)
    const inside = new THREE.MeshStandardMaterial({ color: '#120c09', roughness: 0.8, side: THREE.DoubleSide })
    const bottom = new THREE.MeshStandardMaterial({ color: '#0b0908', roughness: 0.9 })
    for (const p of POCKETS) {
      const { a, b } = crossings(p)
      const roll = new THREE.Mesh(rollGeometry(p), rolled)
      roll.receiveShadow = true
      this.scene.add(roll)
      // (Just under the cloth, so only the half over the hole shows, turning down.)
      const brim = arc(p, a, b, false, 40).map(([x, y]) => new THREE.Vector3(x, -6.5, y))
      const rim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(brim), 60, 6, 10), cloth)
      rim.receiveShadow = true
      this.scene.add(rim)
      // A little wider at the top than the leather's drop, so that nothing shows past it.
      const well = new THREE.Mesh(new THREE.CylinderGeometry(p.r + 14, p.r * 0.72, POCKET_DEPTH, 40, 1, true), inside)
      well.position.set(p.x, -0.5 - POCKET_DEPTH / 2, p.y)
      well.receiveShadow = true
      this.scene.add(well)
      const floor = new THREE.Mesh(flat(new THREE.CircleGeometry(p.r * 0.72, 32), -POCKET_DEPTH), bottom)
      floor.position.set(p.x, 0, p.y)
      this.scene.add(floor)
    }

    if (this.room) this.buildRoom(wood)
    // Chalk, left on the rail, to be played with (see props.ts).
    this.chalk = new Chalk(L * 0.56, -(FRAME + CUSHION) / 2, 0.35, { rail: RAIL_H, nose: NOSE_H + 3, back: BACK_H })
    this.scene.add(this.chalk.group)
    this.rubOn = { cloth: this.rubLayer('cloth'), cushion: this.rubLayer('cushion'), rail: this.rubLayer('rail') }

    // Sights: mother-of-pearl diamonds set into the rail.
    const pearl = new THREE.MeshPhysicalMaterial({ color: '#f3efe6', roughness: 0.2, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.35, iridescenceThicknessMinimum: 200, iridescenceThicknessMaximum: 600 })
    const diamond = new THREE.Shape()
    trace(diamond, [
      [0, -12],
      [7, 0],
      [0, 12],
      [-7, 0],
    ])
    const sightGeo = flat(new THREE.ShapeGeometry(diamond), RAIL_H + 0.3)
    const mid = C + (F - C) * 0.5
    const sight = (x: number, y: number, turn: boolean) => {
      const m = new THREE.Mesh(sightGeo, pearl)
      m.position.set(x, 0, y)
      if (turn) m.rotation.y = Math.PI / 2
      this.scene.add(m)
    }
    for (let i = 1; i < 8; i++) {
      if (i === 4) continue
      sight((L / 8) * i, -mid, false)
      sight((L / 8) * i, W + mid, false)
    }
    for (let i = 1; i < 4; i++) {
      sight(-mid, (W / 4) * i, true)
      sight(L + mid, (W / 4) * i, true)
    }

    // Spots and the head string, marked on the cloth: lit as the cloth is, shadowed by the balls, and
    // with the nap's fibres through their edges (see inkLine, inkSpot). Sized to the screen (see inkSize).
    const ink = (alphaMap: THREE.Texture, opacity: number) =>
      new THREE.MeshStandardMaterial({ color: '#f1f4ec', alphaMap, transparent: true, opacity, roughness: 1, depthWrite: false })
    const spotInk = ink(inkSpot(), 0.85)
    for (const [x, y] of [
      [L / 4, W / 2],
      [(L * 3) / 4, W / 2],
      [L / 2, W / 2],
    ]) {
      const dot = new THREE.Mesh(flat(new THREE.PlaneGeometry(1, 1), 0.2), spotInk)
      dot.position.set(x, 0, y)
      dot.receiveShadow = true
      this.scene.add(dot)
      this.spots.push(dot)
    }
    const line = new THREE.Mesh(flat(new THREE.PlaneGeometry(1, W), 0.15), ink(inkLine(), 0.6))
    line.position.set(L / 4, 0, W / 2)
    line.receiveShadow = true
    this.scene.add(line)
    this.headString = line
    this.inkSize(this.view.scale)
  }

  /**
   * The head string about 2 CSS px wide and the spots 3 in radius (`scale` CSS px a mm), and never finer
   * than 3 and 9 mm: drawn in mm alone, on a phone's table they come out a fraction of a pixel and vanish.
   * (Their pictures hold the mark in the middle INK_LINE and INK_SPOT of their width, the fibres round it.)
   */
  private inkSize(scale: number) {
    const w = Math.max(3, 2 / scale)
    const r = Math.max(9, 3 / scale)
    this.headString?.scale.set(w / INK_LINE, 1, 1)
    for (const dot of this.spots) dot.scale.set((r * 2) / INK_SPOT, 1, (r * 2) / INK_SPOT)
  }

  /**
   * The hall round the table: the floor, and the table's body down to it, under the rail (hidden from
   * the camera by the rail, but in the lamp's way: its shadow on the floor).
   */
  private buildRoom(wood: THREE.Material) {
    const { map, bump } = floorTextures()
    const span = 40000
    for (const t of [map, bump]) t.repeat.set(span / FLOOR_TILE, span / FLOOR_TILE)
    const boards = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.5, roughness: 0.6 })
    const walked = floorWear()
    boards.onBeforeCompile = (shader) => {
      shader.uniforms.floorWear = { value: walked }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFloorAt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloorAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFloorAt;\nuniform sampler2D floorWear;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
// Years of feet (see floorWear): the finish walked off to the paler, greyer wood; chalk; heel scuffs.
vec2 wearAt = ( vFloorAt - vec2( ${(L / 2).toFixed(1)}, ${(W / 2).toFixed(1)} ) ) / vec2( ${FLOOR_WEAR.toFixed(1)}, ${FLOOR_WEAR_W.toFixed(1)} ) + 0.5;
vec3 used = all( greaterThan( wearAt, vec2( 0.0 ) ) ) && all( lessThan( wearAt, vec2( 1.0 ) ) ) ? texture2D( floorWear, wearAt ).rgb : vec3( 0.0 );
float worn = min( 1.0, used.r );
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.5, 0.2 ) ) ) * vec3( 1.5, 1.4, 1.3 ), worn * 0.6 );
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.13, 0.33, 0.8 ), min( 1.0, used.g ) * 0.4 );
diffuseColor.rgb *= 1.0 - 0.7 * min( 1.0, used.b );`,
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.9, worn );')
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(span, span), boards)
    floor.rotation.x = -Math.PI / 2
    floor.position.set(L / 2, -FLOOR, W / 2)
    floor.receiveShadow = true
    this.scene.add(floor)
    const inset = 60
    const top = POCKET_DEPTH + 5
    const body = new THREE.Mesh(new THREE.BoxGeometry(L + (FRAME - inset) * 2, FLOOR - top, W + (FRAME - inset) * 2), wood)
    body.position.set(L / 2, -(top + FLOOR) / 2, W / 2)
    body.castShadow = true
    body.receiveShadow = true
    this.scene.add(body)
  }

  private buildCue() {
    const geo = new THREE.CylinderGeometry(CUE_TIP, CUE_BUTT, CUE_LEN, 28, 1, false)
    // Along +x from its tip at 0 (the cylinder's top, the narrow end, is +y).
    geo.rotateZ(Math.PI / 2)
    geo.translate(CUE_LEN / 2, 0, 0)
    const shaft = new THREE.Mesh(geo, this.cueMat)
    shaft.castShadow = true
    // The tip's end, rounded.
    const cap = new THREE.Mesh(new THREE.SphereGeometry(CUE_TIP, 20, 12), new THREE.MeshStandardMaterial({ color: '#22509a', roughness: 0.9 }))
    cap.scale.set(0.35, 1, 1)
    const group = new THREE.Group()
    group.add(shaft, cap)
    this.scene.add(group)
    return group
  }

  /** Every ball turned some random way, as a new rack is. */
  newRack() {
    for (const b of this.balls.values()) b.q.random()
    this.stale = true
  }

  private ball(n: number): BallMesh {
    let b = this.balls.get(n)
    if (!b) {
      let mat = this.ballMats.get(n)
      if (!mat) {
        // Transparent so that, smeared by a fast shot, a ball lets the cloth show through it (see place).
        mat = new THREE.MeshPhysicalMaterial({ map: ballTexture(n), envMap: this.mirror, transparent: true })
        this.ballLook(mat)
        this.ballMats.set(n, mat)
      }
      const mesh = new THREE.Mesh(this.ballGeo, mat)
      mesh.castShadow = true
      this.scene.add(mesh)
      b = { mesh, ghosts: [], mat, q: new THREE.Quaternion().random(), x: NaN, y: NaN }
      this.balls.set(n, b)
    }
    return b
  }

  private axis = new THREE.Vector3()
  private turn = new THREE.Quaternion()

  private along = new THREE.Vector3()
  private spinAxis = new THREE.Vector3()
  private spin = new THREE.Quaternion()

  /**
   * A ball at (x, y, z) in three's axes, going at (vx, vy, vz) mm/s. While the shutter is open it
   * goes v × SHUTTER and turns as it rolls: it is drawn at points along that way, as many as it
   * takes to look smooth, each turned as it would be there, and averaged (the i-th drawn over the
   * others at 1 / i), so that it smears as it does on film and the cloth shows through the smear.
   * Its highlight, where the canopy shows in it, blooms.
   */
  private place(m: BallMesh, x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    const v = Math.hypot(vx, vy, vz)
    const smear = Math.min(v * SHUTTER, R * 6)
    const copies = smear < 1 ? 1 : Math.min(GHOSTS + 1, 2 + Math.ceil(smear / (R * 0.4)))
    if (copies > 1) this.along.set(vx / v, vy / v, vz / v)
    // It rolls about the level line square to its way.
    this.spinAxis.set(vz, 0, -vx)
    const rolls = this.spinAxis.lengthSq() > 1
    this.spinAxis.normalize()
    for (let i = 0; i < GHOSTS + 1; i++) {
      const mesh = i === 0 ? m.mesh : this.ghost(m, i)
      if (i >= copies) {
        mesh.visible = false
        continue
      }
      const off = copies > 1 ? ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * smear) / (copies - 1) - (copies % 2 ? 0 : smear / (copies - 1) / 2) : 0
      mesh.position.set(x + this.along.x * off, y + this.along.y * off, z + this.along.z * off)
      mesh.quaternion.copy(m.q)
      if (off && rolls) mesh.quaternion.premultiply(this.spin.setFromAxisAngle(this.spinAxis, off / R))
      mesh.visible = true
      const mat = mesh.material as THREE.MeshPhysicalMaterial
      mat.opacity = 1 / (i + 1)
      mat.depthWrite = copies === 1
    }
  }

  /** The i-th copy of a ball, for its smear (see place): no shadow of its own, drawn after the ones before it. */
  private ghost(m: BallMesh, i: number) {
    let g = m.ghosts[i - 1]
    if (!g) {
      g = new THREE.Mesh(this.ballGeo, m.mat.clone())
      g.renderOrder = i
      this.scene.add(g)
      m.ghosts[i - 1] = g
    }
    return g
  }

  /** Rolls a ball by how far it went since it was last drawn. */
  private roll(b: BallMesh, x: number, y: number) {
    if (Number.isFinite(b.x)) {
      const dx = x - b.x
      const dy = y - b.y
      const d = Math.hypot(dx, dy)
      if (d > 0.01 && d < R * 20) {
        this.axis.set(dy / d, 0, -dx / d)
        this.turn.setFromAxisAngle(this.axis, d / R)
        b.q.premultiply(this.turn).normalize()
      }
    }
    b.x = x
    b.y = y
  }

  /**
   * The lamp off the middle towards the screen's top left (see LAMP_H): on a turned
   * table (rotated, the table's length up the screen) the screen's left is the table's -y and its top the table's +x.
   */
  private placeLights(rotated: boolean) {
    const [ox, oy] = rotated ? [tuning.along, -tuning.across] : [-tuning.along, -tuning.across]
    const lamp = this.lamp
    lamp.position.set(L / 2 + ox * LAMP_H, LAMP_H, W / 2 + oy * LAMP_H)
    lamp.target.updateMatrixWorld()
    const axis = new THREE.Vector3().subVectors(lamp.target.position, lamp.position)
    const across = axis.length()
    axis.normalize()
    // The beam: full light out to the table's furthest corner (the rail's), fading out a little past it.
    const F = FRAME
    let corner = 0
    for (const [x, z] of [[-F, -F], [L + F, -F], [-F, W + F], [L + F, W + F]]) {
      corner = Math.max(corner, axis.angleTo(new THREE.Vector3(x, RAIL_H, z).sub(lamp.position)))
    }
    lamp.angle = Math.min(Math.PI / 2 - 0.01, corner * (1 + tuning.fade))
    lamp.penumbra = 1 - corner / lamp.angle
    // Its shadow map: the table and the floor round it (SHADOW_SPAN at the cloth, its map as much longer
    // than wide), seen from the lamp.
    const shadow = lamp.shadow
    shadow.focus = Math.atan(SHADOW_SPAN_W / 2 / across) / lamp.angle
    shadow.aspect = SHADOW_SPAN / SHADOW_SPAN_W / (shadow.mapSize.x / shadow.mapSize.y)
    // Only what is near the cloth casts a shadow: a cue held high casts none worth showing under so wide a light.
    shadow.camera.near = across - 300
    shadow.camera.far = across + FLOOR * 1.2 + 200
    shadow.camera.updateProjectionMatrix()
    this.stale = true
  }

  /**
   * Sizes the drawing to the canvas, `w` × `h` CSS px at `dpr`, `scale` CSS px per mm, centred on
   * the world point (cx, cy), with the world's x across the screen, or up it when `rotated`.
   */
  resize(w: number, h: number, dpr: number, scale: number, cx: number, cy: number, rotated: boolean) {
    this.ratio = Math.min(this.ratio, dpr)
    this.size = { w, h }
    this.gl.setPixelRatio(this.ratio)
    this.gl.setSize(w, h, false)
    this.post.setSize(w, h, this.ratio)
    if (rotated !== this.view.rotated) this.placeLights(rotated)
    this.view = { w, h, scale, cx, cy, rotated }
    this.inkSize(scale)
    this.aim(0, 0)
    this.sharpen(scale * this.ratio)
    this.stale = true
  }

  /**
   * On a screen sharp enough (`fine` device px a mm on the table), the cloth and the wood drawn finer,
   * to a pixel of the screen or finer (they are drawn by code, so at any size; at most twice as fine,
   * for the GPU's memory). Only ever finer.
   */
  private sharpen(fine: number) {
    const most = this.gl.capabilities.maxTextureSize
    // The cloth's picture is 2048 px over L + 2 CUSHION mm at first.
    let k = this.detail
    while (k < 2 && 2048 * k * 2 <= most && (2048 * k) / (L + CUSHION * 2) < fine) k *= 2
    if (k > this.detail) {
      this.detail = k
      const swap = (mat: THREE.MeshStandardMaterial, map: THREE.Texture) => {
        mat.map?.dispose()
        mat.map = map
        mat.needsUpdate = true
      }
      swap(this.bedMat, bedTexture(k, this.marks))
      swap(this.woodMat, woodTexture(k))
    }
  }

  /** The canopy's shadow map at `size` texels along the table (and as fine across it), made again at it, its edges as soft as ever. */
  private shadowSize(size: number) {
    const shadow = this.lamp.shadow
    shadow.mapSize.set(size, Math.ceil((size * SHADOW_SPAN_W) / SHADOW_SPAN))
    shadow.radius = (tuning.shadowSoft * size) / SHADOW_SPAN
    shadow.aspect = SHADOW_SPAN / SHADOW_SPAN_W / (shadow.mapSize.x / shadow.mapSize.y)
    shadow.map?.dispose()
    shadow.map = null
    this.stale = true
  }

  /**
   * The camera hangs over the middle of the table, moved by a lean of (tx, ty) (see LEAN), looking
   * straight down. Its picture is the part of what it sees that the canvas shows: the view's (cx, cy)
   * in the middle, at its `scale` at the balls' height, wherever the camera is. So the balls stay where
   * the 2D world has them; what is higher or lower shifts a little as the camera moves.
   */
  private aim(tx: number, ty: number) {
    const { w, h, scale, cx, cy, rotated } = this.view
    const cam = this.camera
    cam.position.set(L / 2, R + CAMERA_H, W / 2)
    cam.up.set(rotated ? 1 : 0, 0, rotated ? 0 : -1)
    cam.lookAt(L / 2, R, W / 2)
    cam.updateMatrixWorld()
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0)
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
    cam.position.addScaledVector(right, -tx * LEAN).addScaledVector(up, ty * LEAN)
    cam.updateMatrixWorld()
    const ox = (cx - cam.position.x) * right.x + (cy - cam.position.z) * right.z
    const oy = (cx - cam.position.x) * up.x + (cy - cam.position.z) * up.z
    const near = 1000
    const k = near / CAMERA_H
    const hw = w / 2 / scale
    const hh = h / 2 / scale
    cam.near = near
    cam.far = CAMERA_H + FLOOR + 500
    cam.projectionMatrix.makePerspective((ox - hw) * k, (ox + hw) * k, (oy + hh) * k, (oy - hh) * k, near, cam.far)
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    this.leaning = { x: tx, y: ty }
  }

  render(scene: Scene, cue: { tipX: number; tipY: number; dx: number; dy: number } | null) {
    // Nothing moved since the last frame: the picture stands.
    const now = performance.now()
    if (this.chalk.step(now)) this.stale = true
    if (this.fadeRubs(now)) this.stale = true
    const sig = this.signature(scene, cue)
    if (!this.stale && sig.length === this.last.length && sig.every((v, i) => v === this.last[i])) return
    this.last = sig
    this.stale = false

    const tx = scene.tilt?.x ?? 0
    const ty = scene.tilt?.y ?? 0
    if (tx !== this.leaning.x || ty !== this.leaning.y) this.aim(tx, ty)

    const seen = new Set<number>()
    for (const b of scene.balls) {
      if (!b.on) continue
      const m = this.ball(b.n)
      this.roll(m, b.x, b.y)
      this.place(m, b.x, R, b.y, b.vx, 0, b.vy)
      seen.add(b.n)
    }
    for (const k of scene.sinking) this.sink(k, seen)
    for (const [n, m] of this.balls) {
      if (seen.has(n)) continue
      m.mesh.visible = false
      for (const g of m.ghosts) g.visible = false
      m.x = m.y = NaN
    }

    if (cue && scene.cueAlpha > 0) {
      this.cue.visible = true
      const { h, rise } = cuePose(cue.tipX, cue.tipY, -cue.dx, -cue.dy, scene.balls)
      const dir = new THREE.Vector3(-cue.dx * Math.cos(rise), Math.sin(rise), -cue.dy * Math.cos(rise))
      this.cue.position.set(cue.tipX, h, cue.tipY)
      this.cue.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir)
      this.cueMat.opacity = scene.cueAlpha
    } else {
      this.cue.visible = false
    }
    this.pace()
    this.post.render()
  }

  /** A shot struck from (x, y) at `power` (0–1): its mark on the cloth (see drawMark). */
  mark(x: number, y: number, power: number) {
    // Worn as pale as it gets here already: no more.
    if (this.marks.filter((o) => Math.hypot(o.x - x, o.y - y) < MARK_NEAR).length >= MARK_DEPTH) return
    const m: Mark = { x, y, power, chalk: Math.random(), turn: Math.random() * Math.PI * 2 }
    this.marks.push(m)
    if (this.marks.length > MARKS) this.marks.shift()
    // Onto the picture as it is (drawn k times as fine: see sharpen), and up to the GPU again.
    const map = this.bedMat.map as THREE.CanvasTexture
    const g = (map.image as HTMLCanvasElement).getContext('2d')!
    g.setTransform(this.detail, 0, 0, this.detail, 0, 0)
    drawMark(g, m)
    map.needsUpdate = true
    this.stale = true
  }

  /**
   * (The dev server's, see DevPanel.tsx.) `n` shots as a night's play strikes them: a third breaking from
   * behind the head string, about the middle; the rest from wherever the cue ball came to rest.
   */
  simulateMarks(n: number) {
    for (let i = 0; i < n; i++) {
      if (Math.random() < 0.33) this.mark(HEAD_X - Math.random() * 60, W / 2 + (Math.random() - 0.5) * 160, 0.85 + Math.random() * 0.15)
      else this.mark(R + Math.random() * (L - R * 2), R + Math.random() * (W - R * 2), 0.15 + Math.random() * 0.6)
    }
  }

  /** The ray from the camera through the canvas's point (x, y) (CSS px). */
  private aimRay(x: number, y: number) {
    const { w, h } = this.size
    this.ray.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), this.camera)
    return this.ray
  }

  /**
   * A layer for chalk rubbed on (see drawRubs), lying just over the cloth, the cushions' tops or the
   * rail's top: a canvas over the whole table, seen only where there is chalk on it, and only while there is.
   */
  private rubLayer(on: Layer) {
    const EX = L + FRAME * 2
    const EZ = W + FRAME * 2
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(EX / RUB_MM)
    canvas.height = Math.ceil(EZ / RUB_MM)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.flipY = false
    let geo: THREE.BufferGeometry
    // (The cloth's goes out under the cushions to the bed's edge: between a pocket's jaws it is the bed's.)
    if (on === 'cloth') geo = new THREE.PlaneGeometry(L + CUSHION * 2, W + CUSHION * 2).rotateX(-Math.PI / 2).translate(L / 2, 0.3, W / 2)
    else if (on === 'cushion') {
      // The cushions' tops, from their noses (at the cloth's edge) up to their backs (at the rail): four
      // slopes round the cloth, a little over the rubber's top.
      const C = CUSHION
      const inner = [[0, 0], [L, 0], [L, W], [0, W]]
      const outer = [[-C, -C], [L + C, -C], [L + C, W + C], [-C, W + C]]
      const p: number[] = []
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4
        const a = [inner[i][0], NOSE_H + 4, inner[i][1]]
        const b = [inner[j][0], NOSE_H + 4, inner[j][1]]
        const c = [outer[j][0], BACK_H + 1, outer[j][1]]
        const d = [outer[i][0], BACK_H + 1, outer[i][1]]
        // Face up.
        p.push(...a, ...b, ...c, ...a, ...c, ...d)
      }
      geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
      geo.computeVertexNormals()
    } else {
      const C = CUSHION
      // Drawn in (x, -z), so that laid flat, face up, its y is the world's z.
      const at = (x: number, z: number) => new THREE.Vector2(x, -z)
      const ring = new THREE.Shape([at(-FRAME, -FRAME), at(L + FRAME, -FRAME), at(L + FRAME, W + FRAME), at(-FRAME, W + FRAME)])
      ring.holes.push(new THREE.Path([at(-C, -C), at(-C, W + C), at(L + C, W + C), at(L + C, -C)]))
      geo = new THREE.ShapeGeometry(ring).rotateX(-Math.PI / 2).translate(0, RAIL_H + 0.3, 0)
    }
    // Each point's place on the canvas, from where it is over the table.
    const pos = geo.getAttribute('position')
    const uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = (pos.getX(i) + FRAME) / EX
      uv[i * 2 + 1] = (pos.getZ(i) + FRAME) / EZ
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    const mat = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    // The chalk shows where the grain stands higher than what is left bare by how much was rubbed on (see chalkGrain).
    const grain = (this.grain ??= chalkGrain())
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.grainMap = { value: grain }
      shader.uniforms.grainScale = { value: new THREE.Vector2(EX / (GRAIN * GRAIN_MM), EZ / (GRAIN * GRAIN_MM)) }
      shader.fragmentShader = 'uniform sampler2D grainMap;\nuniform vec2 grainScale;\n' + shader.fragmentShader.replace(
        '#include <map_fragment>',
        `vec4 chalk = texture2D( map, vMapUv );
        float grain = texture2D( grainMap, vMapUv * grainScale ).r;
        float bare = 1.0 - chalk.a;
        diffuseColor.rgb *= chalk.rgb;
        diffuseColor.a *= smoothstep( bare - 0.04, bare + 0.04, grain ) * step( 0.02, chalk.a );`,
      )
    }
    const mesh = new THREE.Mesh(geo, mat)
    mesh.receiveShadow = true
    mesh.visible = false
    this.scene.add(mesh)
    return mesh
  }

  /** A stroke of chalk rubbed on with the cube, at `now` (ms): onto the piece it is part of, or a new one. */
  private rub(r: Rub, now: number) {
    const last = this.rubs[this.rubs.length - 1]
    const end = last?.pts[last.pts.length - 1]
    if (last && last.on === r.on && end.x === r.x0 && end.z === r.z0 && now - last.t < RUB_PIECE * 1000) last.pts.push({ x: r.x1, z: r.z1 })
    // A new piece, carrying on from where the last one ended.
    else this.rubs.push({ on: r.on, t: now, pts: [{ x: r.x0, z: r.z0 }, { x: r.x1, z: r.z1 }], seed: (Math.random() * 233280) | 0 })
  }

  /** Redraws the chalk rubbed on, as faded as it is by `now` (ms), dropping what has gone: whether any is left. */
  private fadeRubs(now: number) {
    if (!this.rubOn) return false
    this.rubs = this.rubs.filter((p) => now - p.t < (RUB_HOLD + RUB_FADE) * 1000)
    for (const on of ['cloth', 'cushion', 'rail'] as const) {
      const mesh = this.rubOn[on]
      const pieces = this.rubs.filter((p) => p.on === on)
      if (!pieces.length && !mesh.visible) continue
      const map = (mesh.material as THREE.MeshStandardMaterial).map as THREE.CanvasTexture
      drawRubs((map.image as HTMLCanvasElement).getContext('2d')!, pieces, now, on)
      map.needsUpdate = true
      mesh.visible = pieces.length > 0
    }
    return this.rubs.length > 0
  }

  /** Where the ray through the canvas's point (x, y) meets the level `h` (mm over the cloth). */
  private onLevel(x: number, y: number, h: number) {
    const p = new THREE.Vector3()
    return this.aimRay(x, y).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), p)
  }

  /** Takes hold of a thing to play with under the canvas's point (x, y), if there is one there: whether there was. */
  grab(x: number, y: number) {
    if (!this.chalk.hit(this.aimRay(x, y))) return false
    const p = this.onLevel(x, y, this.chalk.level)
    if (!p) return false
    this.chalk.grab(p)
    this.stale = true
    return true
  }

  /** Moves what is held to under the canvas's point (x, y), on the table's top there, at whatever height it is. */
  hold(x: number, y: number) {
    // Where the finger's ray meets the table: at the height it is where the ray meets that height, twice over.
    let p = this.onLevel(x, y, this.chalk.level)
    for (let i = 0; i < 2 && p; i++) p = this.onLevel(x, y, this.chalk.under(p))
    const r = p && this.chalk.drag(p)
    if (r) this.rub(r, performance.now())
    this.stale = true
  }

  /** Lets go of what is held. */
  letGo() {
    this.chalk.release(performance.now())
    this.stale = true
  }

  private pace() {
    const now = performance.now()
    const gap = now - this.frameAt
    this.frameAt = now
    if (gap > 100) return
    this.spent += gap
    if (++this.frames < FRAMES) return
    if (this.spent / this.frames > SLOW) {
      const shadow = this.lamp.shadow
      if (shadow.mapSize.x > SHADOW_MIN) {
        // First the shadows a little coarser.
        this.shadowSize(shadow.mapSize.x / 2)
      } else if (this.post.occlusion) {
        // Then no ambient occlusion, the costliest of the camera's passes (the shadow map stays:
        // never no shadows, as none are drawn by hand to stand in for them).
        this.post.occlusion = false
        this.stale = true
      } else if (this.ratio > 1) {
        this.ratio = Math.max(1, this.ratio - 0.25)
        this.gl.setPixelRatio(this.ratio)
        this.gl.setSize(this.size.w, this.size.h, false)
        this.post.setSize(this.size.w, this.size.h, this.ratio)
      }
    }
    this.frames = this.spent = 0
  }

  /** A ball in a pocket: falling into the hole, then rolling off under the table (out of sight under the cloth). */
  private sink(k: Sinking, seen: Set<number>) {
    const m = this.ball(k.n)
    this.roll(m, k.x, k.y)
    this.place(m, k.x, R - k.z, k.y, k.out ? 0 : k.vx, k.out ? 0 : -k.vz, k.out ? 0 : k.vy)
    seen.add(k.n)
  }

  /** What the picture depends on, to a fraction of a pixel (mm to a tenth, turns to a ten-thousandth): the same, and the last frame stands. Off the table is -1e9 (NaN never equals itself). */
  private signature(scene: Scene, cue: { tipX: number; tipY: number; dx: number; dy: number } | null) {
    const mm = (x: number) => Math.round(x * 10)
    const fine = (x: number) => Math.round(x * 1e4)
    const v: number[] = [fine(scene.tilt?.x ?? 0), fine(scene.tilt?.y ?? 0), fine(scene.cueAlpha), cue ? mm(cue.tipX) : -1e9, cue ? mm(cue.tipY) : 0, cue ? fine(cue.dx) : 0, cue ? fine(cue.dy) : 0]
    // And how far each is smeared (a ball can stop where it was last drawn going).
    for (const b of scene.balls) v.push(b.on ? mm(b.x) : -1e9, mm(b.y), Math.round(Math.hypot(b.vx, b.vy) * SHUTTER))
    for (const k of scene.sinking) v.push(k.n, mm(k.x), mm(k.y), mm(k.z), Math.round(Math.hypot(k.vx, k.vy, k.vz) * SHUTTER))
    return Float64Array.from(v)
  }

  /** Puts the setting `k` (see tuning.ts) into the picture. */
  private tune(k: Key) {
    const t = tuning
    switch (k) {
      case 'kelvin': {
        const [r, g, b] = kelvinColor(t.kelvin)
        this.canopy.color.setRGB(r, g, b, THREE.SRGBColorSpace)
        this.lamp.color.setRGB(r, g, b, THREE.SRGBColorSpace)
        break
      }
      case 'canopy':
        this.canopy.intensity = t.canopy
        break
      case 'lamp':
        this.lamp.intensity = t.lamp
        break
      case 'bounce':
        this.bounce.intensity = t.bounce
        break
      case 'exposure':
        this.gl.toneMappingExposure = t.exposure
        break
      case 'along':
      case 'across':
      case 'fade':
        this.placeLights(this.view.rotated)
        break
      case 'shadowSoft':
        this.lamp.shadow.radius = (t.shadowSoft * this.lamp.shadow.mapSize.x) / SHADOW_SPAN
        break
      case 'shadowDark':
        this.lamp.shadow.intensity = t.shadowDark
        break
      case 'shadowBias':
        this.lamp.shadow.bias = t.shadowBias
        break
      case 'shadowNormalBias':
        this.lamp.shadow.normalBias = t.shadowNormalBias
        break
      case 'woodBump':
        this.woodMat.bumpScale = t.woodBump
        break
      case 'leatherBump':
        leatherBump.value = t.leatherBump
        break
      case 'ballRough':
      case 'ballCoatRough':
      case 'ballCoat':
        for (const b of this.balls.values()) this.ballLook(b.mat)
        for (const b of this.balls.values()) for (const g of b.ghosts) this.ballLook(g.material as THREE.MeshPhysicalMaterial)
        break
      default:
        this.post.tune(k)
    }
    this.stale = true
  }

  /** A ball's gloss, as the settings have it (see tuning.ts). */
  private ballLook(m: THREE.MeshPhysicalMaterial) {
    m.roughness = tuning.ballRough
    m.clearcoat = tuning.ballCoat
    m.clearcoatRoughness = tuning.ballCoatRough
  }

  dispose() {
    this.untune()
    this.post.dispose()
    this.gl.dispose()
    // Browsers allow only so many live contexts: give this one back now, not when it is collected.
    this.gl.forceContextLoss()
  }
}
