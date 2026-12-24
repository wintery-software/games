import { useEffect, useRef } from 'react'

import { colourOf } from '@/components/colours'
import { LAND_FROM, LAND_PARTS, LAND_TO, PART_SIZE } from '@/weat/grid'
import { PICTURES, WHOLE_PICTURE } from '@/weat/land'
import type { CheckState, MapCheck, Ring } from '@/weat/mapChecks'

// Weat's land from above on its admin page (WeatAdminMap.tsx), as the game's map has it or as it was photographed
// (scripts/weat-map.py, `checks`), with the buildings to look through drawn over it: dragged, zoomed, and one pressed.

export const LAYERS = ['land', '2020', '2024'] as const
export type Layer = (typeof LAYERS)[number]
/** (The photographs lie in a folder beside the part's own files.) */
const sourceOf = (layer: Layer, part: number) => (layer === 'land' ? PICTURES[part] : `${PICTURES[part].replace(/[^/]+$/, '')}air/${LAND_PARTS[part].join('_')}-${layer}.webp`)

/** The pictures asked for, whoever shows them. */
const pictures = new Map<string, HTMLImageElement>()
/** One of them, once it is here; `onCome`: when it is. */
function pictureOf(src: string, onCome: () => void) {
  let img = pictures.get(src)
  if (!img) {
    img = new Image()
    img.src = src
    pictures.set(src, img)
  }
  if (img.complete) return img.naturalWidth ? img : null
  img.addEventListener('load', onCome, { once: true })
  return null
}

const COLOURS: Record<CheckState, string> = { open: 'warning', coming: 'chosen', going: 'chosen', in: 'good', out: 'muted-foreground' }
/** The middle of what is shown, and how large (CSS pixels to a metre). */
type View = { x: number; z: number; scale: number }
/** Each part's own picture is shown from so many pixels of the screen to a metre on. */
const OWN_PICTURES_FROM = 0.3
const [SCALE_MIN, SCALE_MAX] = [0.03, 12]
/** One chosen fills so much of the picture, and is never shown larger than so (px to a metre). */
const FILLS = 0.3
const SCALE_SHOWN = 7
/** Smaller than this, one is a dot of so many px. */
const DOT_FROM_PX = 9
const DOT_R_PX = 4
const NEAR_PX = 22
const DRAG_FROM_PX = 6
const GLIDE_K = 9
const ZOOM_EACH_PX = 0.0016
const PINCH_TIMES = 6

/** `isStill`: only a picture, always of the one chosen. */
export function CheckMap({ layer, checks, stateOf, picked, isStill, onPick, label, className }: { layer: Layer; checks: readonly MapCheck[]; stateOf: (c: MapCheck) => CheckState; picked: MapCheck | null; isStill?: boolean; onPick?: (c: MapCheck) => void; label: string; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<View | null>(null)
  const goal = useRef<View | null>(null)
  const now = useRef({ layer, checks, stateOf, picked, onPick })
  now.current = { layer, checks, stateOf, picked, onPick }
  const draw = useRef(() => {})

  useEffect(() => {
    const el = canvas.current!
    const g = el.getContext('2d')!
    let [w, h, raf, last] = [0, 0, 0, 0]
    const frame = (time: number) => {
      raf = 0
      const to = goal.current
      if (!w || !h || (!view.current && !to)) return
      if (to) {
        const from = view.current
        const k = !from || isStill || matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1 - Math.exp(-GLIDE_K * Math.min(0.05, (time - last) / 1000))
        const next = from ? { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k, scale: from.scale * (to.scale / from.scale) ** k } : to
        const isThere = Math.hypot(next.x - to.x, next.z - to.z) * to.scale < 0.3 && Math.abs(Math.log(next.scale / to.scale)) < 0.002
        view.current = isThere ? to : next
        if (isThere) goal.current = null
      }
      last = time
      paint(g, view.current!, w, h, el, now.current, ask)
      if (goal.current) ask()
    }
    const ask = () => {
      if (raf) return
      raf = requestAnimationFrame(frame)
    }
    draw.current = () => {
      last = performance.now()
      ask()
    }
    const ro = new ResizeObserver(() => {
      ;[w, h] = [el.clientWidth, el.clientHeight]
      if (now.current.picked && (isStill || !view.current)) goal.current = around(now.current.picked, w, h)
      else if (!view.current) goal.current = whole(w, h)
      ask()
    })
    ro.observe(el)
    if (isStill) return () => (ro.disconnect(), cancelAnimationFrame(raf))

    // ── Dragged by one, zoomed by two or by the wheel ──
    const fingers = new Map<number, { x: number; y: number }>()
    let [gone, wasMany] = [0, false]
    const zoom = (by: number, px: number, py: number) => {
      const v = view.current
      if (!v) return
      const scale = Math.min(SCALE_MAX, Math.max(SCALE_MIN, v.scale * by))
      const [dx, dz] = [px - w / 2, py - h / 2]
      goal.current = null
      view.current = { scale, x: v.x + dx / v.scale - dx / scale, z: v.z + dz / v.scale - dz / scale }
      ask()
    }
    const spot = (e: MouseEvent) => {
      const r = el.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    /** The one at a point of the picture, or the nearest to it. */
    const checkAt = (at: { x: number; y: number }) => {
      const v = view.current
      if (!v) return null
      const [x, z] = [v.x + (at.x - w / 2) / v.scale, v.z + (at.y - h / 2) / v.scale]
      const far = (c: MapCheck) => (isInside(c.shape, x, z) ? 0 : Math.hypot(c.x - x, c.z - z) * v.scale)
      return now.current.checks.reduce<[MapCheck, number] | null>((b, c) => (far(c) < (b?.[1] ?? NEAR_PX) ? [c, far(c)] : b), null)?.[0] ?? null
    }
    /** The hand over one that a press picks; else what the class says, the open hand or the closed one. */
    const tellPointer = (e: PointerEvent) => void (el.style.cursor = now.current.onPick && checkAt(spot(e)) ? 'pointer' : '')
    const onDown = (e: PointerEvent) => {
      if (e.button) return
      if (!fingers.size) [gone, wasMany] = [0, false]
      fingers.set(e.pointerId, spot(e))
      wasMany ||= fingers.size > 1
      el.setPointerCapture(e.pointerId)
    }
    const onMove = (e: PointerEvent) => {
      const was = fingers.get(e.pointerId)
      const v = view.current
      if (!was && e.pointerType === 'mouse') tellPointer(e)
      if (!was || !v) return
      const is = spot(e)
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1]
      const share = other ? 2 : 1
      gone += Math.hypot(is.x - was.x, is.y - was.y)
      fingers.set(e.pointerId, is)
      if (gone < DRAG_FROM_PX && !other) return
      el.style.cursor = ''
      goal.current = null
      view.current = { ...v, x: v.x - (is.x - was.x) / share / v.scale, z: v.z - (is.y - was.y) / share / v.scale }
      if (other) zoom(Math.hypot(is.x - other.x, is.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y)), (is.x + other.x) / 2, (is.y + other.y) / 2)
      ask()
    }
    const onUp = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId) || fingers.size || wasMany || e.type !== 'pointerup' || gone >= DRAG_FROM_PX) return
      const best = checkAt(spot(e))
      if (best) now.current.onPick?.(best)
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const { x, y } = spot(e)
      zoom(Math.exp(-e.deltaY * (e.deltaMode ? 33 : 1) * ZOOM_EACH_PX * (e.ctrlKey ? PINCH_TIMES : 1)), x, y)
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      el.removeEventListener('wheel', onWheel)
    }
  }, [isStill])

  // To the one chosen, whenever another is.
  useEffect(() => {
    const el = canvas.current!
    if (picked && el.clientWidth) goal.current = around(picked, el.clientWidth, el.clientHeight)
    draw.current()
  }, [picked])
  useEffect(() => draw.current(), [layer, checks, stateOf])

  return <canvas ref={canvas} role="img" aria-label={label} className={`block touch-none select-none ${isStill ? '' : 'cursor-grab active:cursor-grabbing'} ${className ?? ''}`} />
}

const sizeOf = ({ shape, was = [] }: MapCheck) => {
  const all = [...shape, ...was]
  return Math.max(...[0, 1].map((i) => Math.max(...all.map((p) => p[i])) - Math.min(...all.map((p) => p[i]))))
}
const middleOf = ({ shape }: MapCheck) => [0, 1].map((i) => (Math.max(...shape.map((p) => p[i])) + Math.min(...shape.map((p) => p[i]))) / 2)
function around(c: MapCheck, w: number, h: number): View {
  const [x, z] = middleOf(c)
  return { x, z, scale: Math.min(SCALE_SHOWN, (Math.min(w, h) * FILLS) / sizeOf(c)) }
}
function whole(w: number, h: number): View {
  const [[x0, z0], [x1, z1]] = [LAND_FROM, LAND_TO]
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, scale: Math.max(SCALE_MIN, Math.min(w / (x1 - x0), h / (z1 - z0)) * 0.95) }
}
function isInside(ring: Ring, x: number, z: number) {
  let is = false
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) is = !is
  })
  return is
}

function paint(g: CanvasRenderingContext2D, v: View, w: number, h: number, el: HTMLCanvasElement, { layer, checks, stateOf, picked }: { layer: Layer; checks: readonly MapCheck[]; stateOf: (c: MapCheck) => CheckState; picked: MapCheck | null }, again: () => void) {
  const dpr = devicePixelRatio
  if (el.width !== Math.round(w * dpr)) el.width = Math.round(w * dpr)
  if (el.height !== Math.round(h * dpr)) el.height = Math.round(h * dpr)
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, w, h)
  const at = (x: number, z: number): [number, number] => [w / 2 + (x - v.x) * v.scale, h / 2 + (z - v.z) * v.scale]
  const isSeen = (x: number, z: number, r: number) => {
    const [px, py] = at(x, z)
    return px > -r && py > -r && px < w + r && py < h + r
  }
  g.imageSmoothingQuality = 'high'
  g.imageSmoothingEnabled = layer !== 'land' || v.scale * dpr < 3
  // (From farther off the one picture of all the land does, whichever is chosen: each part's own is large.)
  const all = v.scale * dpr < OWN_PICTURES_FROM && pictureOf(WHOLE_PICTURE, again)
  if (all) g.drawImage(all, ...at(LAND_FROM[0], LAND_FROM[1]), (LAND_TO[0] - LAND_FROM[0]) * v.scale, (LAND_TO[1] - LAND_FROM[1]) * v.scale)
  else if (v.scale * dpr >= OWN_PICTURES_FROM) LAND_PARTS.forEach(([x, z], i) => {
    const size = PART_SIZE * v.scale
    if (!isSeen(x + PART_SIZE / 2, z + PART_SIZE / 2, size / 2)) return
    const img = pictureOf(sourceOf(layer, i), again)
    if (!img) return
    // (From one whole pixel of the screen to another: no line shows where two parts meet.)
    const [from, to] = [at(x, z), at(x + PART_SIZE, z + PART_SIZE)].map((p) => p.map((v) => Math.round(v * dpr) / dpr))
    g.drawImage(img, from[0], from[1], to[0] - from[0], to[1] - from[1])
  })
  const { color: plain, backgroundColor: ground } = getComputedStyle(el)
  const outline = (ring: Ring) => {
    g.beginPath()
    for (const [x, z] of ring) g.lineTo(...at(x, z))
    g.closePath()
  }
  /** A line that is read over dark and light alike. */
  const line = (colour: string, wide: number) => {
    g.lineJoin = 'round'
    g.lineWidth = wide + 2
    g.strokeStyle = ground
    g.stroke()
    g.lineWidth = wide
    g.strokeStyle = colour
    g.stroke()
  }
  for (const c of picked && !checks.includes(picked) ? [...checks, picked] : checks) {
    if (c === picked || !isSeen(c.x, c.z, Math.sqrt(c.area) * v.scale + 40)) continue
    const colour = colourOf(COLOURS[stateOf(c)])
    if (Math.sqrt(c.area) * v.scale < DOT_FROM_PX) {
      g.beginPath()
      g.arc(...at(c.x, c.z), DOT_R_PX, 0, 2 * Math.PI)
      g.fillStyle = colour
      line(colour, 0.5)
      g.fill()
    } else {
      outline(c.shape)
      line(colour, 1.5)
    }
  }
  if (!picked) return
  if (picked.was) {
    outline(picked.was)
    g.setLineDash([5, 4])
    line(plain, 1.5)
    g.setLineDash([])
  }
  outline(picked.shape)
  line(colourOf(COLOURS[stateOf(picked)]), 3)
}
