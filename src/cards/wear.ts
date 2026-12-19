// What years of play leave on a table, as the materials' own properties: never light (see CLAUDE.md).
//
// - Acrylic and lacquer: hairline scratches, wiping swirls and fingerprints, as a roughness map (a
//   scratch is a rougher line in a smooth surface; the lights show it, or do not).
// - Felt: its fibres as a normal map, so its nap is a surface the light rakes across.
// - The armrest's leather: its pebbled grain, the welt seams where its panels meet and their stitches,
//   as a normal map; and where elbows have rested at each seat, the leather rubbed smoother (roughness)
//   and its black top coat worn a shade grey (colour).
//
// All in mm, drawn once.

import * as THREE from 'three'

import { canvas } from './art'
import { seeded } from '@/shared/random'

type G = CanvasRenderingContext2D

function tex(c: HTMLCanvasElement, srgb: boolean, repeat = true) {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** A normal map from heights (0–1, `w` × `h`), `k` as steep; wrapping across (and down, if `wrapY`). */
export function normalMap(height: Float32Array, w: number, h: number, k: number, wrapY = true) {
  const at = (x: number, y: number) => height[(wrapY ? (y + h) % h : Math.min(h - 1, Math.max(0, y))) * w + ((x + w) % w)]
  const c = canvas(w, h, (g) => {
    const img = g.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = (at(x - 1, y) - at(x + 1, y)) * k
        const ny = (at(x, y - 1) - at(x, y + 1)) * k
        const l = Math.hypot(nx, ny, 1)
        const i = (y * w + x) * 4
        img.data[i] = ((nx / l) * 0.5 + 0.5) * 255
        img.data[i + 1] = ((-ny / l) * 0.5 + 0.5) * 255
        img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255
        img.data[i + 3] = 255
      }
    }
    g.putImageData(img, 0, 0)
  })
  const t = tex(c, false, wrapY)
  // Always round (across); down too if it wraps that way.
  t.wrapS = THREE.RepeatWrapping
  return t
}

/** A grey picture's red channel as heights, 0–1. */
function heights(c: HTMLCanvasElement) {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
  const out = new Float32Array(c.width * c.height)
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255
  return out
}

/** Draws `paint` at x, and again a tile's width to each side, so what crosses an edge comes in at the other. */
function wrapped(g: G, size: number, paint: (dx: number, dy: number) => void) {
  for (const dy of [-size, 0, size]) for (const dx of [-size, 0, size]) paint(dx, dy)
}

/**
 * Acrylic or lacquer's roughness, `base` where it is untouched: hairline scratches every way, swirls
 * where it has been wiped, and fingerprints. A tile `mm` across (512 px).
 */
export function scuffs(seed: number, base: number, mm = 160) {
  const N = 512
  const rnd = seeded(seed)
  const px = N / mm
  const grey = (v: number, a: number) => `rgba(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)},${a})`
  const c = canvas(N, N, (g) => {
    g.fillStyle = grey(base, 1)
    g.fillRect(0, 0, N, N)
    g.lineCap = 'round'
    // Wiping: arcs of fine scratches round a few centres.
    for (let s = 0; s < 4; s++) {
      const cx = rnd() * N
      const cy = rnd() * N
      for (let i = 0; i < 40; i++) {
        const r = (10 + rnd() * 60) * px
        const a0 = rnd() * Math.PI * 2
        const len = 0.2 + rnd() * 0.8
        g.strokeStyle = grey(base + 0.12 + rnd() * 0.1, 0.25 + rnd() * 0.3)
        g.lineWidth = 0.6
        wrapped(g, N, (dx, dy) => {
          g.beginPath()
          g.arc(cx + dx, cy + dy, r, a0, a0 + len)
          g.stroke()
        })
      }
    }
    // Hairlines: straight, every way, some deeper.
    for (let i = 0; i < 140; i++) {
      const x = rnd() * N
      const y = rnd() * N
      const a = rnd() * Math.PI
      const l = (3 + rnd() * rnd() * 40) * px
      const deep = rnd() < 0.15
      g.strokeStyle = grey(base + (deep ? 0.35 : 0.15) + rnd() * 0.1, deep ? 0.8 : 0.4 + rnd() * 0.3)
      g.lineWidth = deep ? 1.1 : 0.6
      wrapped(g, N, (dx, dy) => {
        g.beginPath()
        g.moveTo(x + dx, y + dy)
        g.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l)
        g.stroke()
      })
    }
    // Fingerprints: whorls of skin oil, a little rougher (duller) than the clean surface.
    for (let i = 0; i < 3; i++) {
      const x = rnd() * N
      const y = rnd() * N
      const r = (7 + rnd() * 3) * px
      const turn = rnd() * Math.PI
      g.strokeStyle = grey(base + 0.18, 0.3)
      g.lineWidth = 0.7
      wrapped(g, N, (dx, dy) => {
        for (let k = 1; k < 9; k++) {
          g.beginPath()
          g.ellipse(x + dx, y + dy, (r * k) / 9, (r * k * 1.35) / 9, turn, 0, Math.PI * 2)
          g.stroke()
        }
      })
    }
  })
  const t = tex(c, false)
  return t
}

/** The felt's fibres: a nap of short crossing hairs and the odd pill, as heights; a tile 24 mm across. */
export function feltNap(seed: number) {
  const N = 256
  const mm = 24
  const px = N / mm
  const rnd = seeded(seed)
  const c = canvas(N, N, (g) => {
    g.fillStyle = '#808080'
    g.fillRect(0, 0, N, N)
    g.lineCap = 'round'
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * N
      const y = rnd() * N
      const a = rnd() * Math.PI
      const l = (0.5 + rnd() * 2) * px
      const v = rnd() < 0.5 ? 255 : 0
      g.strokeStyle = `rgba(${v},${v},${v},${0.08 + rnd() * 0.12})`
      g.lineWidth = 0.6 + rnd() * 0.8
      wrapped(g, N, (dx, dy) => {
        g.beginPath()
        g.moveTo(x + dx, y + dy)
        g.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l)
        g.stroke()
      })
    }
    // Pills: small balls of fibre, standing up off the cloth.
    for (let i = 0; i < 14; i++) {
      const x = rnd() * N
      const y = rnd() * N
      const r = (0.25 + rnd() * 0.35) * px
      wrapped(g, N, (dx, dy) => {
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
        gr.addColorStop(0, 'rgba(255,255,255,0.7)')
        gr.addColorStop(1, 'rgba(255,255,255,0)')
        g.fillStyle = gr
        g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2)
      })
    }
  })
  const t = normalMap(heights(c), N, N, 1.2)
  return { map: t, mm }
}

/**
 * The armrest's leather over its profile (`length` mm round the roll, from its inner edge to its
 * outer), for a tile `along` mm round the arc: pebbled grain, and a welt seam with stitches either
 * side of it at each of `seams` (0–1 down the profile). Returns its normal map (v down the profile).
 */
export function leatherSurface(seed: number, length: number, along: number, seams: number[]) {
  const ppm = 6
  const W = Math.round(along * ppm)
  const H = Math.round(length * ppm)
  const rnd = seeded(seed)
  const height = new Float32Array(W * H)
  // Grain: cells about 1.6 mm, tiling round the arc (their sites wrap across).
  const cell = 1.6 * ppm
  const cols = Math.max(1, Math.round(W / cell))
  const rows = Math.ceil(H / cell)
  const sites: [number, number][] = []
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) sites.push([(i + 0.15 + rnd() * 0.7) * (W / cols), (j + 0.15 + rnd() * 0.7) * cell])
  for (let y = 0; y < H; y++) {
    const gj = Math.floor(y / cell)
    for (let x = 0; x < W; x++) {
      const gi = Math.floor(x / (W / cols))
      let f1 = 1e9
      let f2 = 1e9
      for (let dj = -1; dj <= 1; dj++) {
        const j = gj + dj
        if (j < 0 || j >= rows) continue
        for (let di = -1; di <= 1; di++) {
          const i = (gi + di + cols) % cols
          const [sx, sy] = sites[j * cols + i]
          let ddx = Math.abs(sx - x)
          ddx = Math.min(ddx, W - ddx)
          const d = Math.hypot(ddx, sy - y) / cell
          if (d < f1) {
            f2 = f1
            f1 = d
          } else if (d < f2) f2 = d
        }
      }
      height[y * W + x] = 0.5 + Math.min(1, (f2 - f1) * 3) * 0.18 - f1 * f1 * 0.08
    }
  }
  // The seams: a groove where two panels meet, and stitches 3.5 mm either side, one every 4 mm, slanted.
  for (const at of seams) {
    const yc = at * H
    for (let y = Math.max(0, Math.floor(yc - 8 * ppm)); y < Math.min(H, Math.ceil(yc + 8 * ppm)); y++) {
      const dy = (y - yc) / ppm
      for (let x = 0; x < W; x++) {
        let h = height[y * W + x]
        // The groove, and the panels' edges rolled into it.
        h -= 0.35 * Math.exp(-((dy / 0.7) ** 2)) - 0.08 * Math.exp(-(((Math.abs(dy) - 1.6) / 0.8) ** 2))
        for (const side of [-1, 1]) {
          const ry = dy - side * 3.5
          if (Math.abs(ry) > 1.2) continue
          // Along a stitch: 2.6 mm of thread, a little slanted, then the hole.
          const u = (((x / ppm + ry * 0.5) % 4) + 4) % 4
          if (u < 2.6) h += 0.22 * Math.sin((Math.PI * u) / 2.6) * Math.cos((Math.PI * ry) / 2.4)
          else if (u > 3.1 && u < 3.7) h -= 0.12
        }
        height[y * W + x] = h
      }
    }
  }
  return normalMap(height, W, H, 2.2, false)
}

/**
 * The armrest's wear over its whole span (u round the arc from `a0` to `a1` radians, v down the
 * profile): where an elbow rests at each seat (angles `seats`, on the crown at v `crown`), rubbed
 * smoother and greyer. Returns a colour map (white where untouched, to multiply the leather's colour)
 * and a roughness map (`base` untouched).
 */
export function armrestWear(seed: number, a0: number, a1: number, seats: number[], crown: number, base: number) {
  const W = 2048
  const H = 128
  const rnd = seeded(seed)
  const paint = (rough: boolean) =>
    canvas(W, H, (g) => {
      g.fillStyle = rough ? `rgb(${base * 255},${base * 255},${base * 255})` : '#9a9a9a'
      g.fillRect(0, 0, W, H)
      for (const s of seats) {
        for (const side of [-1, 1]) {
          // An elbow each side of the seat's middle, not quite in the same place every time.
          for (let k = 0; k < 6; k++) {
            const u = ((s + side * 0.06 + (rnd() - 0.5) * 0.03 - a0) / (a1 - a0)) * W
            const v = (crown + (rnd() - 0.5) * 0.1) * H
            const rx = (0.025 + rnd() * 0.02) * W
            const ry = (0.12 + rnd() * 0.08) * H
            const gr = g.createRadialGradient(u, v, 0, u, v, 1)
            const c = rough ? `${base * 0.55 * 255},${base * 0.55 * 255},${base * 0.55 * 255}` : '200,198,195'
            gr.addColorStop(0, `rgba(${c},0.25)`)
            gr.addColorStop(1, `rgba(${c},0)`)
            g.save()
            g.translate(u, v)
            g.scale(rx, ry)
            g.fillStyle = gr
            g.fillRect(-1, -1, 2, 2)
            g.restore()
          }
        }
      }
      // Scuffs anywhere: a ring or a bag dragged over it, short and pale.
      g.lineCap = 'round'
      for (let i = 0; i < 90; i++) {
        const u = rnd() * W
        const v = rnd() * H
        const l = 4 + rnd() * 18
        g.strokeStyle = rough ? `rgba(${base * 1.4 * 255},${base * 1.4 * 255},${base * 1.4 * 255},0.6)` : 'rgba(170,168,165,0.5)'
        g.lineWidth = 0.6 + rnd() * 0.8
        g.beginPath()
        g.moveTo(u, v)
        g.lineTo(u + l, v + (rnd() - 0.5) * 3)
        g.stroke()
      }
    })
  const color = tex(paint(false), true, false)
  const rough = tex(paint(true), false, false)
  return { color, rough }
}

/**
 * A playing card's embossed finish (an "air-cushion" finish: a fine field of shallow dimples pressed
 * into the stock, so cards slide over each other), as a normal map; a tile 4 mm across.
 */
export function cardFinish() {
  const N = 128
  const mm = 4
  const pitch = 0.42 * (N / mm)
  const height = new Float32Array(N * N)
  const rows = Math.round(N / (pitch * 0.866))
  const cols = Math.round(N / pitch)
  const dy = N / rows
  const dx = N / cols
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      // The nearest dimple's centre, on a hexagonal grid that tiles.
      let best = 1e9
      const j0 = Math.floor(y / dy)
      for (let j = j0 - 1; j <= j0 + 1; j++) {
        const off = ((j % 2) + 2) % 2 ? dx / 2 : 0
        const i0 = Math.floor((x - off) / dx)
        for (let i = i0 - 1; i <= i0 + 1; i++) best = Math.min(best, Math.hypot(x - (i * dx + off), y - j * dy))
      }
      const r = best / (dx * 0.42)
      height[y * N + x] = r < 1 ? 0.5 - 0.5 * Math.cos(Math.PI * r) : 1
    }
  }
  return { map: normalMap(height, N, N, 0.9), mm }
}
