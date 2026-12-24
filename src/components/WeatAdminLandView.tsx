import { type ReactNode, useEffect, useRef } from 'react'
import { cn } from 'cn'
import { Maximize, Minus, Plus } from 'lucide-react'

import { colourOf } from '@/components/colours'
import { Button } from '@/components/ui/button'
import AROUND from '@/weat/around.json'
import { nameIfListed } from '@/weat/brands'
import { LAND_FROM, LAND_PARTS, LAND_TO, PART_SIZE } from '@/weat/grid'
import { PICTURES, WHOLE_PICTURE } from '@/weat/land'
import { fromMap, NORTH_UP, toMap } from '@/weat/map'
import { circled, linesOf, namesAlong, type Over, roomUnder, sightOf, type StreetName } from '@/weat/mapNames'
import { STREETS } from '@/weat/places'

// Weat's land from above, on its admin pages: north up, as it lies on the earth, dragged, and zoomed by two fingers or the
// wheel. What a page shows of it is the page's own to draw (`paint`): the buildings to look through (WeatAdminMapView.tsx),
// the parts of the land (WeatAdminLand.tsx). Here are what all of them stand on: the photographs and the game's own map
// (`paintGround`), and what the roads and the places are called (`paintRoads`, `namer`).

/** The middle of what is shown (the world's metres), and how large (CSS pixels to a metre). */
export type View = { x: number; z: number; scale: number }
/** What is drawn on, and where a place on the land is there (CSS pixels). */
export type Frame = {
  g: CanvasRenderingContext2D
  view: View
  w: number
  h: number
  dpr: number
  at: (x: number, z: number) => [number, number]
  /** Whether anything within `r` px of a place is in sight. */
  isSeen: (x: number, z: number, r: number) => boolean
  /** Draws in the world's own metres. */
  inWorld: (draw: () => void) => void
  /** To be drawn once more: something it waited for is here. */
  again: () => void
  /** The page's text colour, a dark one to be read on, and its font. */
  plain: string
  ground: string
  font: string
}
export type Paint = (f: Frame) => void

const [SCALE_MIN, SCALE_MAX] = [0.015, 12]
const DRAG_FROM_PX = 6
const GLIDE_K = 9
const ZOOM_EACH_PX = 0.0016
const PINCH_TIMES = 6
const ZOOM_PRESSED = 1.8
/** So long after the page itself was scrolled, the wheel goes on scrolling it (ms). */
const SCROLLING_MS = 250

const { picture: PICTURE } = AROUND
const PICTURE_URL = '/weat/air/around.webp'
/** The photograph's corner on a map with north up (m). */
const [LEFT, TOP] = toMap(PICTURE.x, PICTURE.z, NORTH_UP)
const clamp = (v: number, from: number, to: number) => Math.min(to, Math.max(from, v))
/** Never farther off than the photograph goes. */
function within(v: View): View {
  const [r, d] = toMap(v.x, v.z, NORTH_UP)
  const [x, z] = fromMap(clamp(r, LEFT, LEFT + PICTURE.w), clamp(d, TOP, TOP + PICTURE.h), NORTH_UP)
  return { x, z, scale: clamp(v.scale, SCALE_MIN, SCALE_MAX) }
}

/** Its corners on a map with north up (m). */
const cornersOf = (x: number, z: number) => [0, 1].flatMap((a) => [0, 1].map((b) => toMap(x + a * PART_SIZE, z + b * PART_SIZE, NORTH_UP)))
const ENDS = LAND_PARTS.flatMap(([x, z]) => cornersOf(x, z))
const [ENDS_X, ENDS_Y] = [0, 1].map((k) => ENDS.map((p) => p[k])).map((of) => [Math.min(...of), Math.max(...of)])
/** All of the land. */
export function wholeLand(w: number, h: number): View {
  const [x, z] = fromMap((ENDS_X[0] + ENDS_X[1]) / 2, (ENDS_Y[0] + ENDS_Y[1]) / 2, NORTH_UP)
  return { x, z, scale: Math.min(w / (ENDS_X[1] - ENDS_X[0]), h / (ENDS_Y[1] - ENDS_Y[0])) * 0.95 }
}

/**
 * `goal`: what is to be shown; with another, it goes there. `isStill`: only a picture. `pressAt`: what a press on
 * a place does, null where it does nothing; how large a metre is there (px). `children`: what lies over it.
 */
export function LandView({ paint, goal, isStill, pressAt, label, className, children }: { paint: Paint; goal: (w: number, h: number) => View; isStill?: boolean; pressAt?: (x: number, z: number, scale: number) => (() => void) | null; label: string; className?: string; children?: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const now = useRef({ paint, goal, pressAt })
  now.current = { paint, goal, pressAt }
  const does = useRef({ draw: () => {}, go: (_: (w: number, h: number) => View) => {}, zoom: (_: number) => {} })

  useEffect(() => {
    const el = canvas.current!
    const g = el.getContext('2d')!
    let [w, h, raf, last] = [0, 0, 0, 0]
    let view: View | null = null
    let to: View | null = null
    const frame = (time: number) => {
      raf = 0
      if (!w || !h || (!view && !to)) return
      if (to) {
        const k = !view || isStill || matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1 - Math.exp(-GLIDE_K * Math.min(0.05, (time - last) / 1000))
        const next: View = view ? { x: view.x + (to.x - view.x) * k, z: view.z + (to.z - view.z) * k, scale: view.scale * (to.scale / view.scale) ** k } : to
        const isThere = Math.hypot(next.x - to.x, next.z - to.z) * to.scale < 0.3 && Math.abs(Math.log(next.scale / to.scale)) < 0.002
        view = isThere ? to : next
        if (isThere) to = null
      }
      last = time
      now.current.paint(frameOf(el, g, view!, w, h, ask))
      if (to) ask()
    }
    const ask = () => {
      if (!raf) raf = requestAnimationFrame(frame)
    }
    const go = (goal: (w: number, h: number) => View) => {
      if (!w) return
      to = within(goal(w, h))
      last = performance.now()
      ask()
    }
    /** So many times as large, (px, py) staying where it is. */
    const zoom = (by: number, px = w / 2, py = h / 2) => {
      if (!view) return
      const scale = clamp(view.scale * by, SCALE_MIN, SCALE_MAX)
      const k = 1 / view.scale - 1 / scale
      const [dx, dz] = fromMap((px - w / 2) * k, (py - h / 2) * k, NORTH_UP)
      return within({ scale, x: view.x + dx, z: view.z + dz })
    }
    does.current = {
      draw: ask,
      go,
      zoom: (by) => {
        const next = zoom(by)
        if (next) go(() => next)
      },
    }
    const ro = new ResizeObserver(() => {
      ;[w, h] = [el.clientWidth, el.clientHeight]
      if (isStill || !view) go(now.current.goal)
      ask()
    })
    ro.observe(el)
    if (isStill) return () => (ro.disconnect(), cancelAnimationFrame(raf))

    const fingers = new Map<number, { x: number; y: number }>()
    let [gone, wasMany, scrolledAt] = [0, false, -Infinity]
    const spot = (e: MouseEvent) => {
      const r = el.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const pressOf = (e: PointerEvent) => {
      if (!view) return null
      const at = spot(e)
      const [dx, dz] = fromMap((at.x - w / 2) / view.scale, (at.y - h / 2) / view.scale, NORTH_UP)
      return now.current.pressAt?.(view.x + dx, view.z + dz, view.scale) ?? null
    }
    const onDown = (e: PointerEvent) => {
      if (e.button) return
      if (!fingers.size) [gone, wasMany] = [0, false]
      fingers.set(e.pointerId, spot(e))
      wasMany ||= fingers.size > 1
      el.setPointerCapture(e.pointerId)
    }
    const onMove = (e: PointerEvent) => {
      const was = fingers.get(e.pointerId)
      // (The hand where a press does something; else the class's own, the open hand or the closed one.)
      if (!was && e.pointerType === 'mouse') el.style.cursor = pressOf(e) ? 'pointer' : ''
      if (!was || !view) return
      const is = spot(e)
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1]
      const share = other ? 2 : 1
      gone += Math.hypot(is.x - was.x, is.y - was.y)
      fingers.set(e.pointerId, is)
      if (gone < DRAG_FROM_PX && !other) return
      el.style.cursor = ''
      to = null
      const [dx, dz] = fromMap((is.x - was.x) / share / view.scale, (is.y - was.y) / share / view.scale, NORTH_UP)
      view = within({ ...view, x: view.x - dx, z: view.z - dz })
      if (other) view = zoom(Math.hypot(is.x - other.x, is.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y)), (is.x + other.x) / 2, (is.y + other.y) / 2)!
      ask()
    }
    const onUp = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId) || fingers.size || wasMany || e.type !== 'pointerup' || gone >= DRAG_FROM_PX) return
      pressOf(e)?.()
    }
    const onWheel = (e: WheelEvent) => {
      // (The page being scrolled past it goes on; two fingers on a trackpad mean the map, whatever came before.)
      if (!e.ctrlKey && performance.now() - scrolledAt < SCROLLING_MS) return
      e.preventDefault()
      const { x, y } = spot(e)
      to = null
      view = zoom(Math.exp(-e.deltaY * (e.deltaMode ? 33 : 1) * ZOOM_EACH_PX * (e.ctrlKey ? PINCH_TIMES : 1)), x, y) ?? view
      ask()
    }
    const onScroll = () => void (scrolledAt = performance.now())
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    el.addEventListener('wheel', onWheel, { passive: false })
    addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      el.removeEventListener('wheel', onWheel)
      removeEventListener('scroll', onScroll, { capture: true })
    }
  }, [isStill])

  useEffect(() => does.current.go(goal), [goal])
  useEffect(() => does.current.draw(), [paint])

  const picture = <canvas ref={canvas} role="img" aria-label={label} className={cn('block touch-none select-none', isStill ? className : 'size-full cursor-grab active:cursor-grabbing')} />
  if (isStill) return picture
  return (
    <div className={cn('relative overflow-hidden bg-background text-foreground', className)}>
      {picture}
      <div className="absolute top-3 right-3 flex flex-col gap-2">
        <Button variant="secondary" size="icon-sm" aria-label="放大" onClick={() => does.current.zoom(ZOOM_PRESSED)}>
          <Plus />
        </Button>
        <Button variant="secondary" size="icon-sm" aria-label="缩小" onClick={() => does.current.zoom(1 / ZOOM_PRESSED)}>
          <Minus />
        </Button>
        <Button variant="secondary" size="icon-sm" aria-label="显示全部" onClick={() => does.current.go(wholeLand)}>
          <Maximize />
        </Button>
      </div>
      {children}
    </div>
  )
}

function frameOf(el: HTMLCanvasElement, g: CanvasRenderingContext2D, view: View, w: number, h: number, again: () => void): Frame {
  const dpr = devicePixelRatio
  if (el.width !== Math.round(w * dpr)) el.width = Math.round(w * dpr)
  if (el.height !== Math.round(h * dpr)) el.height = Math.round(h * dpr)
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, w, h)
  const at = (x: number, z: number): [number, number] => {
    const [r, d] = toMap((x - view.x) * view.scale, (z - view.z) * view.scale, NORTH_UP)
    return [w / 2 + r, h / 2 + d]
  }
  const { color, fontFamily } = getComputedStyle(el)
  return {
    g,
    view,
    w,
    h,
    dpr,
    at,
    isSeen: (x, z, r) => {
      const [px, py] = at(x, z)
      return px > -r && py > -r && px < w + r && py < h + r
    },
    inWorld: (draw) => {
      g.save()
      g.translate(w / 2, h / 2)
      g.rotate(NORTH_UP)
      g.scale(view.scale, view.scale)
      g.translate(-view.x, -view.z)
      draw()
      g.restore()
    },
    again,
    plain: color,
    ground: colourOf('shade'),
    font: fontFamily,
  }
}

// ── The ground ──

/** The game's own map, and the photographs (scripts/weat-map.py, `checks`; scripts/weat_aerial.py), by their year. */
export const LAYERS = ['land', '2020', '2024'] as const
export type Layer = (typeof LAYERS)[number]
/** (The photographs lie in a folder beside the part's own files.) */
const sourceOf = (layer: Layer, part: number) => (layer === 'land' ? PICTURES[part] : `${PICTURES[part].replace(/[^/]+$/, '')}air/${LAND_PARTS[part].join('_')}-${layer}.webp`)
/** Each part's own picture is shown from so many pixels of the screen to a metre on: before that, one of all the land is as fine, or nearly. */
const OWN_PICTURES_FROM: Record<Layer, number> = { land: 0.3, '2020': 0.3, '2024': 0.4 }
const HALF_PART = PART_SIZE / 2
const PART_R = PART_SIZE * Math.SQRT1_2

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

export function paintGround(f: Frame, layer: Layer) {
  const { g, view, dpr } = f
  g.imageSmoothingQuality = 'high'
  g.imageSmoothingEnabled = layer !== 'land' || view.scale * dpr < 3
  const isNear = view.scale * dpr >= OWN_PICTURES_FROM[layer]
  // (That of all that lies round it too is of 2024; from farther off the game's own map stands in for 2020.)
  if (layer === '2024') {
    const all = pictureOf(PICTURE_URL, f.again)
    if (all) g.drawImage(all, ...f.at(PICTURE.x, PICTURE.z), PICTURE.w * view.scale, PICTURE.h * view.scale)
  } else if (!isNear) {
    const all = pictureOf(WHOLE_PICTURE, f.again)
    if (all) f.inWorld(() => g.drawImage(all, LAND_FROM[0], LAND_FROM[1], LAND_TO[0] - LAND_FROM[0], LAND_TO[1] - LAND_FROM[1]))
  }
  if (!isNear) return
  // (Each half a pixel over its edges: no line shows where two parts meet.)
  const over = 0.5 / view.scale / dpr
  f.inWorld(() =>
    LAND_PARTS.forEach(([x, z], i) => {
      if (!f.isSeen(x + HALF_PART, z + HALF_PART, PART_R * view.scale)) return
      const img = pictureOf(sourceOf(layer, i), f.again)
      if (img) g.drawImage(img, x - over, z - over, PART_SIZE + 2 * over, PART_SIZE + 2 * over)
    }),
  )
}

// ── What it is called ──

const ROADS = AROUND.roads as { name: string; level: number; at: number[] }[]
const LEVELS = [0, 1, 2, 3].map((level) => circled(ROADS.filter((r) => r.level === level)))
const ALL_STREETS = circled(STREETS)
/** The roads of each level (freeways, expressways, main roads, those next to them) are named from so large on, and every street of the land from the last (px to a metre). */
const ROADS_FROM = [0, 0.025, 0.05, 0.1]
const STREETS_FROM = 0.4
/** How wide each level's line is (px), and how clear. Close to, the photograph shows them itself. */
const ROAD_LINES = [[2, 0.75], [1.5, 0.55], [1, 0.4], [0.75, 0.3]] as const
let paths: Path2D[] | null = null
const pathsOf = () =>
  (paths ??= LEVELS.map((of) => {
    const path = new Path2D()
    for (const { at } of of) for (let i = 0; i < at.length; i += 2) i ? path.lineTo(at[i], at[i + 1]) : path.moveTo(at[i], at[i + 1])
    return path
  }))

export function paintRoads({ g, view, inWorld, plain }: Frame) {
  if (view.scale >= STREETS_FROM) return
  inWorld(() => {
    g.strokeStyle = plain
    g.lineJoin = 'round'
    pathsOf().forEach((path, level) => {
      if (view.scale < ROADS_FROM[level]) return
      const [wide, clear] = ROAD_LINES[level]
      g.lineWidth = wide / view.scale
      g.globalAlpha = clear
      g.stroke(path)
    })
  })
}

type Kind = 'city' | 'site' | 'suburb' | 'neighbourhood'
const PLACES = (AROUND.places as { name: string; kind: Kind; x: number; z: number }[]).map((p) => ({ ...p, name: nameIfListed(p.name) ?? p.name }))
const PLACES_FROM: Record<Kind, number> = { city: 0, site: 0.02, suburb: 0.03, neighbourhood: 0.06 }
const [CITY_PX, NAME_PX, LINE_H] = [14, 11, 1.2]
/** Tried at so many lines over or under where it would be. */
const ASIDE = [0, -1, 1, -2, 2]
type Written = { lines: string[]; x: number; y: number; px: number }

/** Writes the names of the roads and the places, as many as there is room for; none under `overs`, told in px of the canvas. Each map keeps its own. */
export function namer() {
  let was = ''
  let streets: StreetName[] = []
  let places: Written[] = []
  const widths = new Map<string, number>()
  return (f: Frame, overs: readonly Over[] = []) => {
    const { g, view, w, h } = f
    const fontOf = (px: number) => `${px === CITY_PX ? 700 : 600} ${px}px ${f.font}`
    const widthOf = (px: number) => (text: string) => {
      const key = `${px} ${text}`
      let is = widths.get(key)
      if (is === undefined) {
        g.font = fontOf(px)
        widths.set(key, (is = g.measureText(text).width))
      }
      return is
    }
    // Laid out from where the land's own (0, 0) is, so that dragging it moves them as they are.
    const [mx, my] = toMap(view.x * view.scale, view.z * view.scale, NORTH_UP)
    const [left, top] = [w / 2 - mx, h / 2 - my]
    const sight = sightOf(view.x, view.z, view.scale, NORTH_UP, w, h)
    const hides = overs.map((o) => ({ x: Math.round(o.x - left), y: Math.round(o.y - top), r: o.r }))
    const is = JSON.stringify([view.scale, sight, hides, f.font])
    if (is !== was) {
      was = is
      const room = roomUnder(hides)
      const writing = { widthOf: widthOf(NAME_PX), namePx: NAME_PX, linePx: NAME_PX * LINE_H }
      places = []
      const put = (kinds: readonly Kind[]) => {
        for (const p of PLACES) {
          if (!kinds.includes(p.kind) || view.scale < PLACES_FROM[p.kind]) continue
          const [x, y] = toMap(p.x * view.scale, p.z * view.scale, NORTH_UP)
          if (Math.abs(x - sight.x) > sight.w || Math.abs(y - sight.y) > sight.h) continue
          const px = p.kind === 'city' ? CITY_PX : NAME_PX
          const lines = linesOf(p.name, { ...writing, widthOf: widthOf(px), namePx: px })
          const half = { w: Math.max(...lines.map(widthOf(px))) / 2, h: (lines.length * px * LINE_H) / 2, turn: 0 }
          const box = ASIDE.map((n) => ({ ...half, x, y: y + n * px * LINE_H })).find((b) => room.isFree(b) && room.isSeen(b))
          if (!box) continue
          room.taken.push(box)
          places.push({ lines, x: box.x, y: box.y, px })
        }
      }
      put(['city'])
      const roads = (level: number) => (view.scale < ROADS_FROM[level] ? [] : namesAlong(LEVELS[level], view.scale, NORTH_UP, writing, sight, room))
      streets = roads(0)
      put(['site'])
      streets.push(...roads(1), ...roads(2))
      put(['suburb', 'neighbourhood'])
      streets.push(...roads(3))
      if (view.scale >= STREETS_FROM) {
        const isNamed = new Set(LEVELS.flat().map((r) => r.name))
        streets.push(...namesAlong(ALL_STREETS.filter((s) => !isNamed.has(s.name)), view.scale, NORTH_UP, writing, sight, room))
      }
    }
    g.save()
    g.translate(left, top)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    g.lineWidth = 3
    g.strokeStyle = f.ground
    g.fillStyle = f.plain
    const write = (text: string, x: number, y: number) => {
      g.strokeText(text, x, y)
      g.fillText(text, x, y)
    }
    g.font = fontOf(NAME_PX)
    for (const s of streets) {
      g.save()
      g.translate(s.x, s.y)
      g.rotate(s.turn)
      write(s.name, 0, 0)
      g.restore()
    }
    for (const { lines, x, y, px } of places) {
      g.font = fontOf(px)
      lines.forEach((l, i) => write(l, x, y + (i - (lines.length - 1) / 2) * px * LINE_H))
    }
    g.restore()
  }
}

/** Whose the photographs and the names are. */
export const LandCredits = ({ layer }: { layer: Layer }) => (
  <span className="absolute right-2 bottom-2 flex gap-1.5 rounded-md bg-popover px-1.5 py-0.5 text-xs text-muted-foreground">
    {layer !== 'land' && <span>USDA NAIP</span>}
    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
      © OpenStreetMap contributors
    </a>
  </span>
)
