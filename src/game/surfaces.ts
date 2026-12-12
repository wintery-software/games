// Surfaces both rooms are made of, painted by code: a material's own colour and pattern only, never
// light falling on it (see CLAUDE.md). The pool hall (stage.ts) and the card room (src/cards/props.ts)
// build their tables' wood from the same lacquered mahogany.

import * as THREE from 'three'

/** Lacquered mahogany's colour (a picture at PLAIN shows it as itself: see `lifted`). */
export const MAHOGANY = '#4a0f1d'
/** The mahogany picture's size (mm): UVs in these units put the grain at its real scale. */
export const MAHOGANY_STRIP = { length: 3000, width: 150 }

function seeded(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
}

/**
 * How light the cloth and wood pictures are where nothing marks them (0 to 255). Below white, so that
 * a mark can be lighter as well as darker; the material's colour is raised to match (see `lifted`).
 */
export const PLAIN = 200

/** A colour raised so that times a picture at PLAIN it comes out as itself. */
export function lifted(color: string) {
  const plain = new THREE.Color().setRGB(PLAIN / 255, PLAIN / 255, PLAIN / 255, THREE.SRGBColorSpace)
  return new THREE.Color(color).multiplyScalar(1 / plain.r)
}

/** A picture painted on a canvas, as a texture (in sRGB unless it is data: `srgb` false). */
export function canvasTexture(w: number, h: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  return t
}

/**
 * Lacquered mahogany, a strip 3 m long and 150 mm wide that repeats (MAHOGANY_STRIP), 1.5 mm a pixel
 * at 2048 × 256: wavy grain running along it, the darker and lighter bands that the grain makes,
 * mahogany's ribbon figure across it (which the lacquer makes shimmer), and its open pores as short
 * dark dashes. As `relief`, the same strip as a height (white high, for a bump map): the grain's dark
 * lines sunk as grooves, its pale ones raised, the pores as pits; the bands and the figure are colour
 * only.
 */
function paintMahogany(g: CanvasRenderingContext2D, relief: boolean) {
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

/** Lacquered mahogany's picture (MAHOGANY times it: see `lifted`; see paintMahogany), k times as fine. */
export function mahoganyTexture(k = 1) {
  const t = canvasTexture(2048 * k, 256 * k, (g) => {
    g.scale(k, k)
    paintMahogany(g, false)
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** The mahogany's grain as a height, white high (see paintMahogany): a bump map. */
export function mahoganyRelief() {
  const t = canvasTexture(
    2048,
    256,
    (g) => {
      // Softened a little: worn grain has no sharp edges.
      g.filter = 'blur(0.8px)'
      paintMahogany(g, true)
    },
    false,
  )
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
