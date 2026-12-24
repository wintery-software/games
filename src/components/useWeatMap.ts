import { type MouseEvent, type PointerEvent, type RefObject, useEffect, useMemo, useRef } from 'react'

import { colourOf } from '@/components/colours'
import { drawPin, drawPlayer, drawSign, drawSkull, drawRobots, drawZones } from '@/components/mapMarks'
import type { TurnCompass } from '@/components/WeatCompass'
import { drawRoom } from '@/components/weatRoomMap'
import { SmallMap } from '@/components/weatSmallMap'
import { SQUARE_PX } from '@/shared/squares'
import { useLocale } from '@/i18n'
import { CORDON_LINES } from '@/weat/cordon'
import { isLand, LAND_FROM, LAND_TO, PART_SIZE } from '@/weat/grid'
import type { Landmark } from '@/weat/landmarks'
import { fromMap, headingOnMap, NORTH_UP, northOnMap, toMap } from '@/weat/map'
import { type MapNames, namesOn, type Over, sightOf, type Writing } from '@/weat/mapNames'
import { type CanvasText, canvasText, pixelFontsReady } from '@/shared/pixelText'
import { PIN, SKULL } from '@/weat/mapSigns'
import type { Play, RoomNow } from '@/weat/play'
import { holdPointer } from '@/weat/pointers'
import { placesOnMap } from '@/weat/say'
import { shopNamesAt } from '@/weat/shopNames'
import { DRAG_RAD } from '@/weat/turning'
import { isHard } from '@/weat/zones'

// Weat's map on a canvas: the picture the game keeps of the area (weat/map.ts), with the player on it. The player's maps
// (WeatMap.tsx) and the dev panel's (WeatDev.tsx) are drawn, dragged and zoomed by this.

/** The middle of what is shown, how large (CSS pixels to a metre), and how far it is turned (rad, the way a clock goes). */
export type View = { x: number; z: number; scale: number; turn: number; /** The room the player is in, to be drawn instead of the land: how much of it is seen is its own matter (weat/roomMap.ts). */ room?: RoomNow | null; /** But for how near the small map is (weat/mapZoom.ts). */ zoom?: number; /** Drawn as the whole map is, though nothing is written on it. */ isWhole?: boolean }

const SCALE_MAX = 6
/** The wall round the land is so wide on the whole map (px), and what lies beyond it so much darker. */
const CORDON_PX = 2
const BEYOND = 0.6
/** A finger, or the mouse, is dragging once it has gone so far (px); until then it is a tap. */
const DRAG_FROM_PX = 6
/** A finger so long at one place is held there (ms). */
const HOLD_MS = 450
/** To a pixel of the wheel; a line of it (px); and two fingers on a trackpad, told as a wheel with Ctrl, so many times as much. */
const ZOOM_EACH_PX = 0.0016
const WHEEL_LINE_PX = 33
const PINCH_TIMES = 6
/** One line of a name is so many times its height over the next. */
const LINE_H = 1.15
/** How fast it goes to a place, or comes to a turn, asked for (1/s); so much is a press of a turning button (rad), and so much a key held (rad/s). */
const GLIDE_K = 12
const TURN_EACH = Math.PI / 4
const TURN_V = 2.2
const OVER_STEP_PX = 4
/** So near the middle of a place's icon (px), it is pressed. */
const BADGE_R_PX = 20
const MARK_R_PX = 4
/** Half a place's plate on the small map, and half the player's home there (px). */
const PLATE_R_PX = 11
/** The robots within so far of the player are shown (m). */
const ROBOTS_R = 100
/** The player's arrow, half its size, and where they last fell, all of it (px). */
const ARROW_R_PX = 11
const SKULL_PX = SKULL.length * SQUARE_PX
/** Each part's own picture is shown from so many pixels of the screen to a metre on: before that, the one of all the land is as fine. */
const OWN_PICTURES_FROM = 0.3
/** The way they are led along: so wide, with a darker rim so wide on each side (px). */
const ROUTE_PX = 5
const ROUTE_RIM_PX = 1.5
/** The place marked: a pin so high, its point on the place. */
export const PIN_PX = PIN.length * SQUARE_PX

export type Place = { x: number; z: number }
/** A dot on the map. */
export type Mark = Place & { color: string }

/** Draws a view of the map on `canvas` with every frame it has changed in. `next`: the view now, before each. `names`: what is written on it is kept there; none, for the small map: nothing is written on that. */
export function useMap(play: Play, canvas: RefObject<HTMLCanvasElement | null>, next: (dt: number, w: number, h: number) => View | null, names: RefObject<MapNames | null> | null, marks: Mark[] = []) {
  const now = useRef({ next, marks })
  now.current = { next, marks }
  const locale = useLocale()
  useEffect(() => {
    const el = canvas.current!
    const g = el.getContext('2d')!
    let [w, h, raf, last, was] = [0, 0, 0, performance.now(), '']
    let [landmarks, flat, named, laid] = [placesOnMap(play.flat), play.flat, shopNamesAt(), '']
    let text = canvasText('key')
    let textAt = devicePixelRatio
    const widths = new Map<string, number>()
    const widthOf = (said: string) => {
      const known = widths.get(said)
      if (known !== undefined) return known
      g.font = text.font
      const { width } = g.measureText(said)
      widths.set(said, width)
      return width
    }
    /** Its letters anew: on a screen with so many pixels to a CSS pixel, or come only now. */
    const write = (dpr: number) => {
      text = canvasText('key')
      textAt = dpr
      widths.clear()
      laid = was = ''
    }
    void pixelFontsReady().then(() => write(textAt))
    const writingNow = (): Writing => ({ widthOf, namePx: text.px, linePx: Math.round(text.px * LINE_H) })
    const ro = new ResizeObserver(() => {
      ;[w, h] = [el.clientWidth, el.clientHeight]
      was = ''
    })
    ro.observe(el)
    const turn = (time: number) => {
      raf = requestAnimationFrame(turn)
      const dt = Math.min(0.1, Math.max(0, time - last) / 1000)
      last = time
      const me = play.where()
      const view = w && h && me && now.current.next(dt, w, h)
      if (!view) return
      const { room } = view
      const robots = room ? room.robots : play.robotsNear(ROBOTS_R)
      const is = (room ? [room.slot, room.me.x.toFixed(2), room.me.z.toFixed(2), room.me.facing.toFixed(2)].join() : '') + [view.x, view.z, view.scale * 100, view.turn * 10, me.x, me.z, me.facing].map((v) => v.toFixed(2)).join() + play.map.version + `${play.flat},${shopNamesAt()},${play.fellAt?.x},${play.fellAt?.z},${play.mark?.x},${play.mark?.z},${play.routeIs},${play.level},${JSON.stringify(play.rises)}` + robots.map((z) => [z.x.toFixed(1), z.z.toFixed(1)].join()).join() + now.current.marks.map((m) => [m.x.toFixed(2), m.z.toFixed(2), m.color].join())
      if (is === was) return
      was = is
      const isSmall = !names && !view.isWhole
      const dpr = isSmall ? 1 / SQUARE_PX : devicePixelRatio
      // (The page zoomed, or on another screen: its letters are of another size.)
      if (dpr !== textAt) write(dpr)
      if (el.width !== Math.round(w * dpr)) el.width = Math.round(w * dpr)
      if (el.height !== Math.round(h * dpr)) el.height = Math.round(h * dpr)
      if (room) return drawRoom(g, room, view.turn, w, view.zoom)
      if (play.flat !== flat || shopNamesAt() !== named) [landmarks, flat, named, laid] = [placesOnMap(play.flat), play.flat, shopNamesAt(), '']
      if (isSmall) return drawSmall(g, play, view, me, w, landmarks, robots)
      if (names) {
        // What lies over the names, to a few pixels: they are laid out anew only once it has gone so far.
        const over = (p: Place, r: number, up = 0): Over => {
          const [x, y] = toMap(p.x * view.scale, p.z * view.scale, view.turn)
          return { x: Math.round(x / OVER_STEP_PX) * OVER_STEP_PX, y: Math.round((y - up) / OVER_STEP_PX) * OVER_STEP_PX, r }
        }
        const overs = [over(me, ARROW_R_PX), ...(play.mark ? [over(play.mark, PIN_PX / 2, PIN_PX / 2)] : []), ...(play.fellAt ? [over(play.fellAt, SKULL_PX / 2)] : [])]
        const sight = sightOf(view.x, view.z, view.scale, view.turn, w, h)
        const as = JSON.stringify([view.scale, view.turn, overs, play.rises, sight])
        if (as !== laid) (names.current = namesOn(landmarks, view.scale, view.turn, writingNow(), overs, play.rises, sight)), (laid = as)
      }
      g.font = text.font
      draw(g, play, view, me, w, h, dpr, text, names?.current ?? null, landmarks, now.current.marks, robots)
    }
    raf = requestAnimationFrame(turn)
    return () => (cancelAnimationFrame(raf), ro.disconnect())
  }, [play, canvas, names, locale])
}

/** The land, and the way they are led along, on a canvas whose middle is its zero. */
function drawLand(g: CanvasRenderingContext2D, play: Play, view: View, dpr: number, isSmooth: boolean) {
  g.save()
  g.rotate(view.turn)
  g.scale(view.scale, view.scale)
  g.imageSmoothingEnabled = isSmooth
  g.imageSmoothingQuality = 'high'
  // (From farther off the one picture of all the land does; nearer, each part's own, of those in sight.)
  const whole = play.wholePicture
  if (whole) g.drawImage(whole, LAND_FROM[0] - view.x, LAND_FROM[1] - view.z, LAND_TO[0] - LAND_FROM[0], LAND_TO[1] - LAND_FROM[1])
  const far = Math.hypot(g.canvas.width, g.canvas.height) / 2 / (view.scale * dpr) + PART_SIZE * Math.SQRT1_2
  play.mapSheets.forEach(({ x, z, canvas }, i) => {
    if (Math.hypot(x + PART_SIZE / 2 - view.x, z + PART_SIZE / 2 - view.z) > far) return
    const picture = view.scale * dpr > OWN_PICTURES_FROM ? play.partPicture(i) : null
    if (picture) g.drawImage(picture, x - view.x, z - view.z, PART_SIZE, PART_SIZE)
    if (canvas.width) g.drawImage(canvas, x - view.x, z - view.z)
  })
  g.restore()
}

/** The wall round the land: a line `wide` px across, and all that lies beyond it darker. */
function drawCordon(g: CanvasRenderingContext2D, at: (x: number, z: number) => [number, number], wide: number, w: number, h: number) {
  const wall = new Path2D()
  for (const line of CORDON_LINES) {
    for (const [i, [x, z]] of line.entries()) i ? wall.lineTo(...at(x, z)) : wall.moveTo(...at(x, z))
    wall.closePath()
  }
  const beyond = new Path2D(wall)
  beyond.rect(-w, -h, 2 * w, 2 * h)
  g.globalAlpha = BEYOND
  g.fillStyle = colourOf('map-beyond')
  g.fill(beyond, 'evenodd')
  g.globalAlpha = 1
  g.lineJoin = 'miter'
  g.lineWidth = wide
  g.strokeStyle = colourOf('map-cordon')
  g.stroke(wall)
}

/** The way they are led along. */
function drawRoute(g: CanvasRenderingContext2D, play: Play, at: (x: number, z: number) => [number, number]) {
  const { route } = play
  if (!route) return
  g.beginPath()
  for (const p of route) g.lineTo(...at(p.x, p.z))
  g.lineJoin = g.lineCap = 'round'
  g.lineWidth = ROUTE_PX + ROUTE_RIM_PX * 2
  g.strokeStyle = colourOf('map-route-edge')
  g.stroke()
  g.lineWidth = ROUTE_PX
  g.strokeStyle = colourOf('highlight')
  g.stroke()
}

/** The small map: round, in squares (weatSmallMap.ts), with nothing written on it. */
function drawSmall(g: CanvasRenderingContext2D, play: Play, view: View, me: { x: number; z: number; facing: number }, size: number, landmarks: readonly Landmark[], robots: Place[]) {
  const map = new SmallMap(g, size)
  const at = (x: number, z: number) => toMap((x - view.x) * view.scale, (z - view.z) * view.scale, view.turn)
  map.begin()
  drawLand(g, play, view, 1 / SQUARE_PX, true)
  map.dim()
  drawCordon(g, at, CORDON_PX * 2, size, size)
  drawRoute(g, play, at)
  // Those near by, the first in rank where two would lie over each other; the player's home always, if only the way it lies.
  const there: (readonly [number, number])[] = []
  for (const { id, kind, x, z } of landmarks) {
    const isOwn = id === play.flat
    const is = at(x, z)
    if (!isOwn && Math.hypot(...is) > size / 2) continue
    const [px, py] = isOwn ? map.inSight(is, PLATE_R_PX) : is
    if (there.some(([a, b]) => Math.hypot(px - a, py - b) < 2 * PLATE_R_PX)) continue
    there.push([px, py])
    map.sign(kind, [px, py])
  }
  map.robots(robots.map(({ x, z }) => at(x, z)))
  if (play.fellAt) map.skull(at(play.fellAt.x, play.fellAt.z))
  if (play.mark) map.pin(at(play.mark.x, play.mark.z))
  map.end(at(me.x, me.z), headingOnMap(me.facing, view.turn))
}

function draw(g: CanvasRenderingContext2D, play: Play, view: View, me: { x: number; z: number; facing: number }, w: number, h: number, dpr: number, { square }: CanvasText, names: MapNames | null, landmarks: readonly Landmark[], marks: Mark[], robots: Place[]) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, w, h)
  g.translate(w / 2, h / 2)
  // (Its cells are seen once they are large enough to be.)
  drawLand(g, play, view, dpr, view.scale * dpr < 3)
  const at = (x: number, z: number) => toMap((x - view.x) * view.scale, (z - view.z) * view.scale, view.turn)

  drawCordon(g, at, CORDON_PX, w, h)
  drawRoute(g, play, at)

  if (names) {
    drawZones(g, at)
    const [ox, oy] = at(0, 0)
    const isSeen = (x: number, y: number, r: number) => Math.abs(x + ox) < w / 2 + r && Math.abs(y + oy) < h / 2 + r
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    // (A line a square wide round each letter, its corners square as theirs.)
    g.lineJoin = 'miter'
    g.lineWidth = square * 2
    g.strokeStyle = colourOf('popover')
    g.fillStyle = colourOf('foreground')
    const write = (text: string, x: number, y: number) => (g.strokeText(text, x, y), g.fillText(text, x, y))
    for (const { name, x, y, turn, w: wide } of names.streets) {
      if (!isSeen(x, y, wide)) continue
      g.save()
      g.translate(x + ox, y + oy)
      g.rotate(turn)
      write(name, 0, 0)
      g.restore()
    }
    for (const { word, levels, from, x, y, w: wide } of names.zones) {
      if (!isSeen(x, y, wide)) continue
      g.textAlign = 'left'
      const [left, middle] = [x + ox - wide / 2, y + oy]
      g.strokeText(word + levels, left, middle)
      g.fillStyle = colourOf('muted-foreground')
      g.fillText(word, left, middle)
      g.fillStyle = colourOf(isHard(from, play.level) ? 'destructive' : 'foreground')
      g.fillText(levels, left + g.measureText(word).width, middle)
      g.textAlign = 'center'
      g.fillStyle = colourOf('foreground')
    }
    for (const { of, x, y, text } of names.places) {
      if (!isSeen(x, y, 200)) continue
      drawSign(g, dpr, of.kind, [x + ox, y + oy])
      text?.lines.forEach((line, i) => write(line, text.x + ox, text.y + oy + (i - (text.lines.length - 1) / 2) * (text.h / text.lines.length)))
    }
  } else for (const { kind, x, z, rank } of landmarks) if (!rank) drawSign(g, dpr, kind, at(x, z))

  g.lineWidth = 2
  g.strokeStyle = colourOf('foreground')
  for (const { x, z, color } of marks) {
    g.beginPath()
    g.arc(...at(x, z), MARK_R_PX, 0, Math.PI * 2)
    g.fillStyle = color
    g.fill()
    g.stroke()
  }

  drawRobots(g, dpr, robots.map(({ x, z }) => at(x, z)))

  if (play.fellAt) drawSkull(g, dpr, at(play.fellAt.x, play.fellAt.z))
  if (play.mark) drawPin(g, dpr, at(play.mark.x, play.mark.z))
  drawPlayer(g, dpr, at(me.x, me.z), headingOnMap(me.facing, view.turn))
}

/**
 * The map as a sheet, north up at first: dragged by a finger or the mouse's left or middle button, turned by its right one
 * (as the camera is: play.ts), and zoomed by the wheel or by two fingers. The mouse's pointer is the plain one over it, the
 * hand over what a tap does something to (`isPressable`), and the shut hand only while it is dragged. `openScale`: how large it is at first (none: as
 * large as fills the canvas with the land, round its middle); `onTap`: a tap on the land, with where on the canvas it was;
 * `onHold`: a finger held there, or the mouse's right button clicked; `onZoom`: it is zoomed. Gives what the canvas hears, what
 * is at a point of it, the way to a place, or (null) to the player, and what its buttons do (MapButtons).
 */
export function useMapSheet(
  play: Play,
  canvas: RefObject<HTMLCanvasElement | null>,
  { openScale, marks, onTap, onHold, onZoom, isPressable }: { openScale?: number; marks?: Mark[]; onTap?: (to: Place, x: number, y: number, timeMs: number) => void; onHold?: (to: Place, x: number, y: number) => void; onZoom?: () => void; isPressable?: (x: number, y: number) => boolean },
) {
  const view = useRef<View | null>(null)
  const names = useRef<MapNames | null>(null)
  const goal = useRef<Place | 'player' | null>(null)
  /** How far it is to be turned; and, by a key held, which way it goes on turning. */
  const turn = useRef(NORTH_UP)
  const spin = useRef(0)
  const needle = useRef<TurnCompass>(null)
  const pointers = useMemo(() => new Map<number, { x: number; y: number }>(), [])
  /** Where the first finger came down, for as long as it may be a tap. */
  const tap = useRef<{ x: number; y: number } | null>(null)
  const hold = useRef(0)
  const letGo = () => clearTimeout(hold.current)
  useEffect(() => letGo, [])
  /** Whether the mouse drags it, moving it or turning it. */
  const isDragged = useRef(false)
  const drag = (is: boolean) => {
    if (isDragged.current === is) return
    isDragged.current = is
    holdPointer(is ? 'shut' : null)
  }
  useEffect(() => () => drag(false), [])
  /** Where the mouse is over it. (Asked with every picture: the map moves under a mouse that is still, too.) */
  const over = useRef<{ x: number; y: number } | null>(null)
  const tellPressable = () => void canvas.current?.toggleAttribute('data-pressable', !!over.current && !!isPressable?.(over.current.x, over.current.y))
  /** The right button held: where it was last; it turns the map once it has gone farther than a click does. */
  const right = useRef<{ x: number; y: number; isDrag: boolean } | null>(null)

  /** All of it in sight, however it is turned. */
  const leastFor = (w: number, h: number) => Math.min(w, h) / Math.hypot(LAND_TO[0] - LAND_FROM[0], LAND_TO[1] - LAND_FROM[1])
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
  useMap(
    play,
    canvas,
    (dt, w, h) => {
      const me = play.where()!
      const v = (view.current ??= { x: me.x, z: me.z, scale: openScale ?? Math.hypot(w, h) / PART_SIZE, turn: NORTH_UP })
      turn.current += spin.current * TURN_V * dt
      const left = turn.current - v.turn
      v.turn = Math.abs(left) < 1e-3 ? turn.current : v.turn + left * (1 - Math.exp(-dt * GLIDE_K))
      needle.current?.(northOnMap(v.turn))
      if (goal.current) {
        const to = goal.current === 'player' ? me : goal.current
        const k = 1 - Math.exp(-dt * GLIDE_K)
        ;(v.x += (to.x - v.x) * k), (v.z += (to.z - v.z) * k)
        if (Math.hypot(to.x - v.x, to.z - v.z) * v.scale < 0.5) goal.current = null
      }
      v.scale = clamp(v.scale, leastFor(w, h), SCALE_MAX)
      tellPressable()
      return v
    },
    names,
    marks,
  )

  const landAt = (v: View, el: HTMLElement, x: number, y: number, scale = v.scale) => fromMap((x - el.clientWidth / 2) / scale, (y - el.clientHeight / 2) / scale, v.turn)
  /** What was under (x, y) of the canvas comes under (toX, toY), `times` as large. */
  const move = (x: number, y: number, toX: number, toY: number, times: number) => {
    const [v, el] = [view.current, canvas.current]
    if (!v || !el) return
    goal.current = null
    const scale = clamp(v.scale * times, leastFor(el.clientWidth, el.clientHeight), SCALE_MAX)
    const [ax, az] = landAt(v, el, x, y)
    const [bx, bz] = landAt(v, el, toX, toY, scale)
    view.current = { x: clamp(v.x + ax - bx, LAND_FROM[0], LAND_TO[0]), z: clamp(v.z + az - bz, LAND_FROM[1], LAND_TO[1]), scale, turn: v.turn }
    if (times !== 1) onZoom?.()
  }
  const pointOf = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  /** The land under a point of the canvas; null: off it. */
  const placeAt = ({ x, y }: { x: number; y: number }): Place | null => {
    const v = view.current
    if (!v) return null
    const [dx, dz] = landAt(v, canvas.current!, x, y)
    const to = { x: v.x + dx, z: v.z + dz }
    return isLand(to.x, to.z) ? to : null
  }
  /** The finger, or the button, has been held there: no tap any more. */
  const holdAt = (at: { x: number; y: number }) => {
    tap.current = null
    const to = placeAt(at)
    if (to) onHold?.(to, at.x, at.y)
  }
  /** The middle of the fingers, and how far they are from it. */
  const grip = () => {
    const all = [...pointers.values()]
    const [x, y] = [all.reduce((s, p) => s + p.x, 0) / all.length, all.reduce((s, p) => s + p.y, 0) / all.length]
    return { x, y, far: all.reduce((s, p) => s + Math.hypot(p.x - x, p.y - y), 0) / all.length }
  }
  // (Listened to by hand: only so can it keep the browser from zooming the page.)
  useEffect(() => {
    const el = canvas.current!
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const { x, y } = pointOf(e)
      move(x, y, x, y, Math.exp(-e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE_PX : 1) * (e.ctrlKey ? PINCH_TIMES : 1) * ZOOM_EACH_PX))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  return {
    /** CSS pixels to a metre. */
    pxPerMetre: () => view.current!.scale,
    /** Where on the canvas a place is (px). */
    pointOn: (to: Place) => {
      const [v, el] = [view.current!, canvas.current!]
      const [x, y] = toMap((to.x - v.x) * v.scale, (to.z - v.z) * v.scale, v.turn)
      return { x: el.clientWidth / 2 + x, y: el.clientHeight / 2 + y }
    },
    /** The place whose icon, or whose name, is at a point of the canvas (px). */
    landmarkAt: (x: number, y: number): Landmark | null => {
      const [v, el] = [view.current, canvas.current]
      if (!v || !el) return null
      const [ox, oy] = toMap(-v.x * v.scale, -v.z * v.scale, v.turn)
      const [px, py] = [x - el.clientWidth / 2 - ox, y - el.clientHeight / 2 - oy]
      const places = names.current?.places ?? []
      const far = (p: (typeof places)[number]) => Math.hypot(p.x - px, p.y - py)
      const [nearest] = places.filter((p) => far(p) < BADGE_R_PX).sort((a, b) => far(a) - far(b))
      return (nearest ?? places.find(({ text: t }) => t && Math.abs(px - t.x) < t.w / 2 && Math.abs(py - t.y) < t.h / 2))?.of ?? null
    },
    goTo: (to: Place | null) => void (goal.current = to ?? 'player'),
    /** By a key held: 1 the way a clock goes, -1 the other, 0 no more. */
    spin: (way: number) => void (spin.current = way),
    buttons: {
      needle,
      onTurn: (way: 1 | -1) => void (turn.current += way * TURN_EACH),
      // (The short way round.)
      onNorth: () => void (turn.current = NORTH_UP + Math.round((turn.current - NORTH_UP) / (2 * Math.PI)) * 2 * Math.PI),
      onPlayer: () => void (goal.current = 'player'),
    },
    hears: {
      onPointerDown: (e: PointerEvent) => {
        if (e.button > 2) return
        e.currentTarget.setPointerCapture(e.pointerId)
        if (e.button === 2) return void (right.current = { ...pointOf(e), isDrag: false })
        // (Two fingers are never a tap.)
        const at = pointOf(e)
        tap.current = pointers.size || e.button ? null : at
        letGo()
        if (tap.current && onHold && e.pointerType !== 'mouse') hold.current = window.setTimeout(() => holdAt(at), HOLD_MS)
        pointers.set(e.pointerId, pointOf(e))
      },
      onPointerMove: (e: PointerEvent) => {
        const to = pointOf(e)
        if (e.pointerType === 'mouse') over.current = to
        const held = right.current
        if (held) {
          if (!held.isDrag && Math.hypot(to.x - held.x, to.y - held.y) < DRAG_FROM_PX) return
          if (held.isDrag) turn.current += (held.x - to.x) * DRAG_RAD
          drag(e.pointerType === 'mouse')
          return void (right.current = { ...to, isDrag: true })
        }
        if (!pointers.has(e.pointerId)) return
        if (tap.current && Math.hypot(to.x - tap.current.x, to.y - tap.current.y) < DRAG_FROM_PX) return
        tap.current = null
        letGo()
        drag(e.pointerType === 'mouse')
        const was = grip()
        pointers.set(e.pointerId, to)
        const is = grip()
        move(was.x, was.y, is.x, is.y, was.far > 1 ? is.far / was.far : 1)
      },
      onPointerUp: (e: PointerEvent) => {
        drag(false)
        const click = right.current
        right.current = null
        if (click) return click.isDrag ? undefined : holdAt(click)
        pointers.delete(e.pointerId)
        letGo()
        const at = tap.current
        tap.current = null
        const to = at && placeAt(at)
        if (to) onTap?.(to, at.x, at.y, e.timeStamp)
      },
      onPointerCancel: (e: PointerEvent) => {
        drag(false)
        right.current = null
        pointers.delete(e.pointerId)
        letGo()
        tap.current = null
      },
      onPointerLeave: () => void (over.current = null),
      // (The middle button scrolls nothing.)
      onMouseDown: (e: MouseEvent) => e.button === 1 && e.preventDefault(),
    },
  }
}
