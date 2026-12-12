// The table in 3D (three.js): rails, cushions, cloth, pockets, balls and the cue, lit as a
// tournament table is, by a canopy of lamps as big as the table hung over it, and filmed by a camera
// hung straight over it, as a broadcast films a match. Its lens sees in perspective, so the cushions'
// faces and the balls' sides show towards the edges, and it is set so that at the height of the balls'
// middles the picture lines up with the 2D world exactly (render.ts keeps the mapping and draws the aim on top).
//
// What makes it look filmed: the canopy lights the cloth evenly and shows in every ball as a soft
// bright window; highlights bloom a little, as they do in a lens; a fast ball smears along its way, as
// it does in a 1/60 s exposure; and the colour is graded as a broadcast camera's is, plain and a little soft.
//
// The look follows a tournament table: wine-red lacquered mahogany rails, tournament green cloth,
// leather shells over the pockets, mother-of-pearl sights, a 2540 × 1270 mm bed.
//
// Axes: three's X is the world's x, Y is up (mm over the cloth), Z is the world's y.

import * as THREE from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'

import type { Scene, Sinking } from './render'
import { BALL_COLORS, CUSHION, D, FOOT_X, FRAME, L, POCKET_DEPTH, POCKETS, R, W, cushionPolys, isStripe, type Pocket } from './table'

/** The canopy of lamps: this high over the cloth (mm), and this long and wide, over the middle of the table. */
const CANOPY_H = 1000
const CANOPY_L = 2600
const CANOPY_W = 1300
/** How bright its panel is. */
const CANOPY_LIGHT = 2.2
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
const CAMERA_H = 3000
/**
 * A full lean of the device (see tilt.ts) moves the camera this far (mm) to the side that rose, still
 * looking straight down, as if the screen were a window onto the table: the rails, the pockets and the
 * highlights shift a little, the balls do not.
 */
const LEAN = 300
const SHUTTER = 1 / 60
/** At most this many copies of a fast ball, besides itself, make its smear (see Stage.place). */
const GHOSTS = 7

/**
 * Frame pacing (see Stage.ratio): frames timed at once, and the most ms each may take on average.
 * (Over 33 ms: a phone saving its battery shows 30 frames a second however little there is to draw.)
 */
const FRAMES = 20
const SLOW = 36
/**
 * The canopy's shadow map (texels along the table): this fine, finer still on a screen sharp enough to
 * show it (see sharpen), and halved on a device too slow for it (see pace), down to SHADOW_MIN.
 * (A shadow's edge is soft, SHADOW_SOFT mm, a few texels even at this size. three softens it with
 * five samples spread over that width: the fewer texels it is, the closer together, and the faster.)
 */
const SHADOW = 1024
const SHADOW_MIN = 512
/** What the shadow map spans (mm): the table, rails and all, a little over. */
const SHADOW_SPAN = L + FRAME * 2 + 40
const SHADOW_SPAN_W = W + FRAME * 2 + 40
/** How soft the shadows' edges are (mm on the table): the canopy is wide, so they are soft. */
const SHADOW_SOFT = 8

const CLOTH = '#1d9a4d'
const WOOD = '#4a0f1d'
/** The pockets' leather shells. */
const SHELL = '#c9bda7'

type P = [number, number]

// The grade, as a broadcast camera's: Khronos's neutral curve, which keeps colours as they are and
// only rolls bright ones off to white (ACES makes them richer, and the picture looks painted), then
// an S-curve for contrast (as a camera's picture profile has: darks deeper, lights brighter, the
// middle as it was), and shadows a hair cool.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    vec3 c = NeutralToneMapping( color );
    float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    c *= mix( vec3( 0.97, 1.0, 1.03 ), vec3( 1.0 ), smoothstep( 0.03, 0.35, l ) );
    vec3 g = pow( saturate( c ), vec3( 1.0 / 2.2 ) );
    g = mix( g, g * g * ( 3.0 - 2.0 * g ), 0.4 );
    return pow( g, vec3( 2.2 ) );
  }`,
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
 * The bed's cloth, all of it in one picture (about 1.3 mm a pixel, or k times as fine), as a camera sees a table in use:
 * the nap a little uneven, in wide soft patches and in streaks running from the head to the foot, and
 * the rack's outline drawn round the foot spot. (Nothing a pixel small: drawn at about a pixel of the
 * screen, it would only flicker as grain.)
 */
function bedTexture(k = 1) {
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
    const blob = (x: number, y: number, r: number, rgb: string, a: number) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r)
      gr.addColorStop(0, `rgba(${rgb}, ${a})`)
      gr.addColorStop(1, `rgba(${rgb}, 0)`)
      g.fillStyle = gr
      g.fillRect(x - r, y - r, r * 2, r * 2)
    }
    // The nap: wide patches a shade lighter or darker, and streaks along it.
    for (let i = 0; i < 320; i++) blob(rnd() * cw, rnd() * ch, 40 + rnd() * 200, rnd() < 0.5 ? '255, 255, 255' : '0, 0, 0', 0.008 + rnd() * 0.014)
    g.lineCap = 'round'
    for (let i = 0; i < 1200; i++) {
      const x = rnd() * cw
      const y = rnd() * ch
      const len = 10 + rnd() * 120
      g.strokeStyle = rnd() < 0.5 ? `rgba(255, 255, 255, ${0.01 + rnd() * 0.025})` : `rgba(0, 0, 0, ${0.01 + rnd() * 0.02})`
      g.lineWidth = 1 + rnd() * 2
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + len, y + (rnd() - 0.5) * 3)
      g.stroke()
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
  })
  // The bed's UVs are its points in mm, (x, -y): one picture over the whole bed.
  t.repeat.set(1 / (L + C * 2), 1 / (W + C * 2))
  t.offset.set(C / (L + C * 2), (W + C) / (W + C * 2))
  return t
}

/**
 * Lacquered mahogany, a strip of it 3 m long and 150 mm wide that repeats: wavy grain running along
 * it, the darker and lighter bands that the grain makes, mahogany's ribbon figure across it (which the
 * lacquer makes shimmer), and its open pores as short dark dashes.
 */
function woodTexture(k = 1) {
  const rnd = seeded(9)
  // Drawn at 2048 × 256 and k times as fine.
  const w = 2048
  const h = 256
  const t = canvasTexture(w * k, h * k, (g) => {
    g.scale(k, k)
    g.fillStyle = `rgb(${PLAIN}, ${PLAIN}, ${PLAIN})`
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
    const line = (y: number, width: number, style: string) => {
      const f = wave()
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
    // Bands, wide and soft, then the grain lines.
    for (let i = 0; i < 34; i++) line(rnd() * h, 8 + rnd() * 26, rnd() < 0.55 ? `rgba(40, 10, 0, ${0.06 + rnd() * 0.1})` : `rgba(255, 200, 160, ${0.05 + rnd() * 0.08})`)
    for (let i = 0; i < 70; i++) line(rnd() * h, 0.8 + rnd() * 2, rnd() < 0.7 ? `rgba(50, 15, 5, ${0.08 + rnd() * 0.16})` : `rgba(255, 215, 180, ${0.06 + rnd() * 0.1})`)
    // Ribbon figure: soft stripes across the grain, by turns lighter and darker.
    let x = 0
    let light = true
    while (x < w) {
      const width = 20 + rnd() * 70
      const gr = g.createLinearGradient(x, 0, x + width, 0)
      const c = light ? '255, 210, 170' : '30, 5, 0'
      const a = 0.04 + rnd() * 0.06
      gr.addColorStop(0, `rgba(${c}, 0)`)
      gr.addColorStop(0.5, `rgba(${c}, ${a})`)
      gr.addColorStop(1, `rgba(${c}, 0)`)
      g.fillStyle = gr
      g.fillRect(x, 0, width, h)
      x += width * 0.8
      light = !light
    }
    // Pores.
    for (let i = 0; i < 2500; i++) {
      g.fillStyle = `rgba(30, 8, 0, ${0.12 + rnd() * 0.25})`
      g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 9, 0.8 + rnd() * 0.6)
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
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

/** A soft dark spot, for where a ball meets the cloth and for the table's shadow on the page. */
function softSpot(size: number, inner: number) {
  return canvasTexture(size, size, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
    gr.addColorStop(0, 'rgba(0, 0, 0, 1)')
    gr.addColorStop(inner, 'rgba(0, 0, 0, 0.6)')
    gr.addColorStop(1, 'rgba(0, 0, 0, 0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, w)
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

/** A highlight's bloom: bright in the middle, its glow falling off fast. */
function glowTexture() {
  return canvasTexture(64, 64, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
    gr.addColorStop(0, 'rgba(255, 255, 255, 1)')
    gr.addColorStop(0.12, 'rgba(255, 255, 255, 0.55)')
    gr.addColorStop(0.35, 'rgba(255, 255, 255, 0.12)')
    gr.addColorStop(1, 'rgba(255, 255, 255, 0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, w)
  })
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
  const profile: [number, number][] = [
    [0.14 * C, 0],
    [0.05 * C, NOSE_H - 22],
    [0.01 * C, NOSE_H - 10],
    [0, NOSE_H - 5],
    [0.012 * C, NOSE_H - 1],
    [0.04 * C, NOSE_H + 1.5],
    [0.1 * C, NOSE_H + 3],
    [C, BACK_H],
  ]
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
const LEATHER_BUMP = 0.15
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
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vShellAt;')
      // The rail stands where it was made: its points are the world's.
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShellAt = position.xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vShellAt;
uniform vec4 shellReach[ ${POCKETS.length} ];
uniform vec3 shellColor;
uniform sampler2D shellGrain;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float shell = 0.0;
float stitch = 0.0;
// How many mm a pixel spans here: the shell's edge is never sharper than a pixel, and a stitch line thinner than one fades.
float px = max( length( fwidth( vShellAt ) ), 1e-3 );
float soft = max( 0.6, px * 0.75 );
// How far in from the shell's edge (mm): the leather is rolled over there, a little darker.
float edge = 0.0;
for ( int i = 0; i < ${POCKETS.length}; i ++ ) {
  vec2 d = abs( vShellAt - shellReach[ i ].xy ) / shellReach[ i ].zw;
  // A rounded square: 1 at its edge.
  float e = pow( pow( d.x, 3.0 ) + pow( d.y, 3.0 ), 1.0 / 3.0 );
  float mm = ( 1.0 - e ) * min( shellReach[ i ].z, shellReach[ i ].w );
  shell = max( shell, smoothstep( - soft, soft, mm ) );
  stitch = max( stitch, smoothstep( max( 1.0, px ), 0.0, abs( mm - 9.0 ) ) * min( 1.0, 1.2 / px ) );
  edge = max( edge, mm );
}
// The grain: darker in its creases, and (below) the light catching on its pebbles.
vec2 grainAt = vShellAt / ${LEATHER_TILE.toFixed(1)};
float grain = texture2D( shellGrain, grainAt ).r;
vec2 grainSlope = vec2( texture2D( shellGrain, grainAt + dFdx( grainAt ) ).r - grain, texture2D( shellGrain, grainAt + dFdy( grainAt ) ).r - grain );
diffuseColor.rgb = mix( diffuseColor.rgb, shellColor * ( 1.0 - 0.2 * stitch ) * mix( 0.62, 1.0, smoothstep( 0.0, 12.0, edge ) ) * mix( 0.72, 1.06, grain ), shell );`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, mix( 0.7, 0.42, grain ), shell );')
      // The pebbles, LEATHER_BUMP mm high, tilt the surface (as three's bump map does, after Mikkelsen,
      // but in mm: as steep on any screen).
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 sx = dFdx( - vViewPosition );
  vec3 sy = dFdy( - vViewPosition );
  vec3 r1 = cross( sy, normal );
  vec3 r2 = cross( normal, sx );
  float det = dot( sx, r1 ) * faceDirection;
  vec2 dh = grainSlope * ${LEATHER_BUMP.toFixed(2)} * shell;
  vec3 grad = sign( det ) * ( dh.x * r1 + dh.y * r2 );
  normal = normalize( abs( det ) * normal - grad );
}`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - 0.8 * shell;')
  }
}

/** A strip of the bed along a cushion's nose, `width` mm out from it: v runs 0 at the nose to 1 at its far edge. */
function footGeometry(poly: P[], width: number) {
  const [n0, n1, b1, b0] = poly
  let ix = -(n1[1] - n0[1])
  let iz = n1[0] - n0[0]
  const len = Math.hypot(ix, iz)
  ix /= len
  iz /= len
  // Away from the cushion's back.
  const bx = (b0[0] + b1[0]) / 2 - (n0[0] + n1[0]) / 2
  const bz = (b0[1] + b1[1]) / 2 - (n0[1] + n1[1]) / 2
  if (ix * bx + iz * bz > 0) {
    ix = -ix
    iz = -iz
  }
  // A little under the nose too, so no light line shows between.
  const s = -3
  const pos = [
    n0[0] + ix * s, 0.3, n0[1] + iz * s,
    n1[0] + ix * s, 0.3, n1[1] + iz * s,
    n1[0] + ix * width, 0.3, n1[1] + iz * width,
    n0[0] + ix * width, 0.3, n0[1] + iz * width,
  ]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2))
  geo.setIndex([0, 2, 1, 0, 3, 2, 0, 1, 2, 0, 2, 3])
  return geo
}

type BallMesh = { mesh: THREE.Mesh; ghosts: THREE.Mesh[]; spot: THREE.Mesh; glow: THREE.Sprite; mat: THREE.MeshPhysicalMaterial; q: THREE.Quaternion; x: number; y: number }

export class Stage {
  private gl: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera()
  private lamp: THREE.DirectionalLight
  /** What the balls and the cue mirror (see hall). */
  private mirror: THREE.Texture
  private balls = new Map<number, BallMesh>()
  private cue: THREE.Group
  private cueMat: THREE.MeshPhysicalMaterial
  private ballGeo = new THREE.SphereGeometry(R, 40, 28)
  private spotGeo = new THREE.PlaneGeometry(R * 2.6, R * 2.6)
  private spotMat: THREE.MeshBasicMaterial
  private glowMat: THREE.SpriteMaterial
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
  /** Too slow for finer shadows (see pace): sharpen makes them no finer. */
  private slow = false
  /** How much finer than at first the cloth and the wood are drawn (see sharpen). */
  private detail = 1
  private bedMat!: THREE.MeshStandardMaterial
  private woodMat!: THREE.MeshPhysicalMaterial
  private size = { w: 1, h: 1 }
  private view = { w: 1, h: 1, scale: 1, cx: L / 2, cy: W / 2, rotated: false }
  /** The head string and the spots on the cloth, sized to the screen (see inkSize). */
  private headString: THREE.Mesh | null = null
  private spots: THREE.Mesh[] = []
  private leaning = { x: 0, y: 0 }
  private frameAt = 0
  private frames = 0
  private spent = 0

  constructor(canvas: HTMLCanvasElement) {
    // Smoothed edges everywhere: a pocket's round edge shows steps even on a sharp screen, and a
    // phone's GPU (which draws the screen tile by tile) smooths them at little cost.
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.gl.setClearColor(0x000000, 0)
    this.gl.toneMapping = THREE.CustomToneMapping
    this.gl.toneMappingExposure = 1.15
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
    const canopy = new THREE.RectAreaLight(0xfff4e8, CANOPY_LIGHT, CANOPY_L, CANOPY_W)
    canopy.position.set(L / 2, CANOPY_H, W / 2)
    canopy.rotation.x = -Math.PI / 2
    // A panel casts no shadow in three: a light straight down from it does, under each ball, soft round the edge.
    this.lamp = new THREE.DirectionalLight(0xfff4e8, 1)
    this.lamp.position.set(L / 2, 1500, W / 2)
    this.lamp.target.position.set(L / 2, 0, W / 2)
    this.lamp.castShadow = true
    const shade = this.lamp.shadow.camera
    // (Looking straight down, which way is up in its picture has to be said.)
    shade.up.set(0, 0, -1)
    shade.left = -SHADOW_SPAN / 2
    shade.right = SHADOW_SPAN / 2
    shade.top = SHADOW_SPAN_W / 2
    shade.bottom = -SHADOW_SPAN_W / 2
    // Only what is near the cloth casts a shadow: a cue held high casts none worth showing under so wide a light.
    shade.near = 1500 - 300
    shade.far = 1500 + POCKET_DEPTH + 100
    this.lamp.shadow.bias = -0.0004
    this.lamp.shadow.normalBias = 0.6
    this.shadowSize(SHADOW)
    this.lamp.shadow.intensity = 1
    // Light thrown back off the cloth, the walls and the ceiling reaches into every shadow a little.
    this.scene.add(canopy, this.lamp, this.lamp.target, new THREE.HemisphereLight('#3a4258', '#123d26', 0.5))

    this.buildTable()
    this.spotMat = new THREE.MeshBasicMaterial({ map: softSpot(64, 0.35), transparent: true, depthWrite: false, opacity: 0.6, color: 0x000000 })
    this.glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff4e6, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5, toneMapped: false })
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

    // Cushions, and along the foot of each the cloth a little darker, where the light is hidden from it.
    const foot = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: canvasTexture(4, 64, (g, w, h) => {
      const fade = g.createLinearGradient(0, 0, 0, h)
      fade.addColorStop(0, '#fff')
      fade.addColorStop(0.35, '#666')
      fade.addColorStop(1, '#000')
      g.fillStyle = fade
      g.fillRect(0, 0, w, h)
    }, false), transparent: true, opacity: 0.55, depthWrite: false })
    for (const poly of cushionPolys()) {
      const m = new THREE.Mesh(cushionGeometry(poly), cloth)
      // (With the light straight down, a cushion's shadow is under it: it need cast none.)
      m.receiveShadow = true
      this.scene.add(m)
      this.scene.add(new THREE.Mesh(footGeometry(poly, 18), foot))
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
    const wood = new THREE.MeshPhysicalMaterial({ color: lifted(WOOD), map: woodTexture(), roughness: 0.55, specularIntensity: 0.4, clearcoat: 1, clearcoatRoughness: 0.12 })
    shells(wood)
    this.woodMat = wood
    const rail = new THREE.Mesh(railGeo, wood)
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
        mat = new THREE.MeshPhysicalMaterial({ map: ballTexture(n), envMap: this.mirror, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true })
        this.ballMats.set(n, mat)
      }
      const mesh = new THREE.Mesh(this.ballGeo, mat)
      mesh.castShadow = true
      const spot = new THREE.Mesh(this.spotGeo, this.spotMat)
      spot.rotation.x = -Math.PI / 2
      spot.position.y = 0.4
      const glow = new THREE.Sprite(this.glowMat.clone())
      glow.scale.setScalar(R * 1.6)
      this.scene.add(mesh, spot, glow)
      b = { mesh, ghosts: [], spot, glow, mat, q: new THREE.Quaternion().random(), x: NaN, y: NaN }
      this.balls.set(n, b)
    }
    return b
  }

  private axis = new THREE.Vector3()
  private turn = new THREE.Quaternion()

  private toLamp = new THREE.Vector3()
  private toCamera = new THREE.Vector3()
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
    // The highlight: on the ball, half way between the way up to the canopy and the way to the camera.
    this.toLamp.set(0, 1, 0)
    this.toCamera.set(this.camera.position.x - x, this.camera.position.y - y, this.camera.position.z - z).normalize()
    const n = this.toLamp.add(this.toCamera).normalize()
    m.glow.position.set(x + n.x * R, y + n.y * R + 2, z + n.z * R)
    m.glow.material.opacity = (this.glowMat.opacity * R * 2) / (R * 2 + smear)
    m.glow.visible = true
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
   * Sizes the drawing to the canvas, `w` × `h` CSS px at `dpr`, `scale` CSS px per mm, centred on
   * the world point (cx, cy), with the world's x across the screen, or up it when `rotated`.
   */
  resize(w: number, h: number, dpr: number, scale: number, cx: number, cy: number, rotated: boolean) {
    this.ratio = Math.min(this.ratio, dpr)
    this.size = { w, h }
    this.gl.setPixelRatio(this.ratio)
    this.gl.setSize(w, h, false)
    this.view = { w, h, scale, cx, cy, rotated }
    this.inkSize(scale)
    this.aim(0, 0)
    this.sharpen(scale * this.ratio)
    this.stale = true
  }

  /**
   * On a screen sharp enough (`fine` device px a mm on the table), the cloth and the wood drawn finer,
   * to a pixel of the screen or finer (they are drawn by code, so at any size; at most twice as fine,
   * for the GPU's memory), and the shadow map
   * finer to match, as far as the GPU takes. Only ever finer.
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
      swap(this.bedMat, bedTexture(k))
      swap(this.woodMat, woodTexture(k))
    }
    let size = this.lamp.shadow.mapSize.x
    // (A shadow's edge is soft, SHADOW_SOFT mm: a texel of up to one and a half px does not show.)
    while (!this.slow && size < SHADOW * 2 && size * 2 <= most && size / SHADOW_SPAN < fine / 1.5) size *= 2
    if (size > this.lamp.shadow.mapSize.x) this.shadowSize(size)
  }

  /** The canopy's shadow map at `size` texels along the table (and as fine across it), made again at it, its edges as soft as ever. */
  private shadowSize(size: number) {
    const shadow = this.lamp.shadow
    shadow.mapSize.set(size, Math.ceil((size * SHADOW_SPAN_W) / SHADOW_SPAN))
    shadow.radius = (SHADOW_SOFT * size) / SHADOW_SPAN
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
    cam.far = CAMERA_H + 1000
    cam.projectionMatrix.makePerspective((ox - hw) * k, (ox + hw) * k, (oy + hh) * k, (oy - hh) * k, near, cam.far)
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    this.leaning = { x: tx, y: ty }
  }

  render(scene: Scene, cue: { tipX: number; tipY: number; dx: number; dy: number } | null) {
    // Nothing moved since the last frame: the picture stands.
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
      m.spot.visible = true
      m.spot.position.set(b.x, 0.4, b.y)
      seen.add(b.n)
    }
    for (const k of scene.sinking) this.sink(k, seen)
    for (const [n, m] of this.balls) {
      if (seen.has(n)) continue
      m.mesh.visible = false
      for (const g of m.ghosts) g.visible = false
      m.spot.visible = false
      m.glow.visible = false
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
    this.gl.render(this.scene, this.camera)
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
        this.slow = true
      } else if (this.lamp.castShadow) {
        // Then none from the canopy (with its light straight down, they are mostly under the balls,
        // and the dark spot each ball sits in stays): half the work of a frame on a slow GPU.
        this.lamp.castShadow = false
      } else if (this.ratio > 1) {
        this.ratio = Math.max(1, this.ratio - 0.25)
        this.gl.setPixelRatio(this.ratio)
        this.gl.setSize(this.size.w, this.size.h, false)
      }
    }
    this.frames = this.spent = 0
  }

  /** A ball in a pocket: falling into the hole, then rolling off under the table (out of sight under the cloth). */
  private sink(k: Sinking, seen: Set<number>) {
    const m = this.ball(k.n)
    this.roll(m, k.x, k.y)
    this.place(m, k.x, R - k.z, k.y, k.out ? 0 : k.vx, k.out ? 0 : -k.vz, k.out ? 0 : k.vy)
    // Down in the pocket the canopy's light hardly reaches it.
    m.glow.material.opacity *= Math.max(0, 1 - k.z / (R * 1.5))
    m.spot.visible = false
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

  dispose() {
    this.gl.dispose()
    // Browsers allow only so many live contexts: give this one back now, not when it is collected.
    this.gl.forceContextLoss()
  }
}
