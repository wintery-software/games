import { type MouseEvent, type PointerEvent, type RefObject, useEffect, useMemo, useRef } from 'react'
import { Location01Icon, SkullIcon } from '@hugeicons/core-free-icons'

import { SIZE } from '@/weat/grid'
import { fromMap, headingOnMap, nameTurn, NORTH_UP, northOnMap, STREET_NAMES, toMap } from '@/weat/map'
import type { Play } from '@/weat/play'
import { DRAG_RAD } from '@/weat/turning'

// Weat's map on a canvas: the picture the game keeps of the area (weat/map.ts), with the player on it. The player's maps
// (WeatMap.tsx) and the dev panel's (WeatDev.tsx) are drawn, dragged and zoomed by this.

/** The middle of what is shown, how large (CSS pixels to a metre), and how far it is turned (rad, the way a clock goes). */
export type View = { x: number; z: number; scale: number; turn: number }

const SCALE_MAX = 6
/** A finger, or the mouse, is dragging once it has gone so far (px); until then it is a tap. */
const DRAG_FROM_PX = 6
/** A finger so long at one place is held there (ms). */
const HOLD_MS = 450
/** To a pixel of the wheel; a line of it (px); and two fingers on a trackpad, told as a wheel with Ctrl, so many times as much. */
const ZOOM_EACH_PX = 0.0016
const WHEEL_LINE_PX = 33
const PINCH_TIMES = 6
/** How fast it goes to a place, or comes to a turn, asked for (1/s); so much is a press of a turning button (rad), and so much a key held (rad/s). */
const GLIDE_K = 12
const TURN_EACH = Math.PI / 4
const TURN_V = 2.2
const NAME_PX = 12
const MARK_R_PX = 4
/** A zombie, red; those within so far of the player are shown (m). */
const ZOMBIE = '#ef4444'
const ZOMBIE_R_PX = 3
const ZOMBIES_R = 100
/** Where the player last fell: a white skull so large (drawn on a square of 24). */
const SKULL_PX = 22
const [SKULL, ...SKULL_FACE] = SkullIcon.map(([, { d }]) => String(d))
/** The place marked: a pin so large, its point on the place. */
export const PIN_PX = 26
const [PIN, PIN_EYE] = Location01Icon.map(([, { d }]) => String(d))

const OUTLINE = '#0f172a'

export type Place = { x: number; z: number }
/** A dot on the map. */
export type Mark = Place & { color: string }

/** Draws a view of the map on `canvas` with every frame it has changed in. `next`: the view now, before each. */
export function useMap(play: Play, canvas: RefObject<HTMLCanvasElement | null>, next: (dt: number, w: number, h: number) => View | null, isNamed: boolean, arrowPx: number, marks: Mark[] = []) {
  const now = useRef({ next, marks })
  now.current = { next, marks }
  useEffect(() => {
    const el = canvas.current!
    const g = el.getContext('2d')!
    let [w, h, raf, last, was] = [0, 0, 0, performance.now(), '']
    const ro = new ResizeObserver(() => {
      ;[w, h] = [el.clientWidth, el.clientHeight]
      was = ''
    })
    ro.observe(el)
    const turn = (time: number) => {
      raf = requestAnimationFrame(turn)
      const dt = Math.min(0.1, (time - last) / 1000)
      last = time
      const me = play.where()
      const view = w && h && me && now.current.next(dt, w, h)
      if (!view) return
      const zombies = play.zombiesNear(ZOMBIES_R)
      const is = [view.x, view.z, view.scale, view.turn * 10, me.x, me.z, me.facing].map((v) => v.toFixed(2)).join() + play.map.version + `${play.fellAt?.x},${play.fellAt?.z},${play.mark?.x},${play.mark?.z}` + zombies.map((z) => [z.x.toFixed(1), z.z.toFixed(1)].join()).join() + now.current.marks.map((m) => [m.x.toFixed(2), m.z.toFixed(2), m.color].join())
      if (is === was) return
      was = is
      const dpr = devicePixelRatio
      if (el.width !== Math.round(w * dpr)) el.width = Math.round(w * dpr)
      if (el.height !== Math.round(h * dpr)) el.height = Math.round(h * dpr)
      draw(g, play, view, me, w, h, dpr, isNamed, arrowPx, now.current.marks, zombies)
    }
    raf = requestAnimationFrame(turn)
    return () => (cancelAnimationFrame(raf), ro.disconnect())
  }, [play, canvas, isNamed, arrowPx])
}

function draw(g: CanvasRenderingContext2D, play: Play, view: View, me: { x: number; z: number; facing: number }, w: number, h: number, dpr: number, isNamed: boolean, arrowPx: number, marks: Mark[], zombies: Place[]) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, w, h)
  g.translate(w / 2, h / 2)
  g.save()
  g.rotate(view.turn)
  g.scale(view.scale, view.scale)
  // (Its cells are seen once they are large enough to be.)
  g.imageSmoothingEnabled = view.scale * dpr < 3
  g.imageSmoothingQuality = 'high'
  g.drawImage(play.mapCanvas, -view.x, -view.z)
  g.restore()
  const at = (x: number, z: number) => toMap((x - view.x) * view.scale, (z - view.z) * view.scale, view.turn)

  if (isNamed) {
    g.font = `600 ${NAME_PX}px ${getComputedStyle(document.body).fontFamily}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    g.lineWidth = 3
    g.strokeStyle = 'rgb(15 23 42 / 0.85)'
    g.fillStyle = '#fff'
    // Each name as a row of points: one that would come over another, already there, is left out.
    const taken: [number, number][] = []
    for (const { name, x, z, along } of STREET_NAMES) {
      const turn = nameTurn(along, view.turn)
      const [px, py] = at(x, z)
      const half = g.measureText(name).width / 2
      const points: [number, number][] = []
      for (let d = -half; d <= half; d += NAME_PX / 2) points.push([px + Math.cos(turn) * d, py + Math.sin(turn) * d])
      if (points.some(([a, b]) => taken.some(([c, d]) => Math.hypot(a - c, b - d) < NAME_PX * 1.4))) continue
      taken.push(...points)
      g.save()
      g.translate(px, py)
      g.rotate(turn)
      g.strokeText(name, 0, 0)
      g.fillText(name, 0, 0)
      g.restore()
    }
  }

  g.lineWidth = 2
  g.strokeStyle = '#fff'
  for (const { x, z, color } of marks) {
    g.beginPath()
    g.arc(...at(x, z), MARK_R_PX, 0, Math.PI * 2)
    g.fillStyle = color
    g.fill()
    g.stroke()
  }

  g.lineWidth = 1
  g.strokeStyle = '#450a0a'
  g.fillStyle = ZOMBIE
  for (const { x, z } of zombies) {
    g.beginPath()
    g.arc(...at(x, z), ZOMBIE_R_PX, 0, Math.PI * 2)
    g.fill()
    g.stroke()
  }

  /** An icon of the kit (on a square of 24), filled and outlined; on the small map, which is round, off it, at the rim, the way it lies. */
  const sign = (px: number, py: number, size: number, shape: string, color: string, inside: () => void) => {
    const over = isNamed ? 1 : Math.max(1, Math.hypot(px, py) / (w / 2 - size / 2 - 2))
    g.save()
    g.translate(px / over, py / over)
    g.scale(size / 24, size / 24)
    g.translate(-12, -12)
    g.lineJoin = g.lineCap = 'round'
    g.strokeStyle = OUTLINE
    g.lineWidth = 4
    g.stroke(new Path2D(shape))
    g.fillStyle = color
    g.fill(new Path2D(shape))
    g.lineWidth = 2
    inside()
    g.restore()
  }
  // Where they last fell, and the place they have marked.
  if (play.fellAt) {
    const [px, py] = at(play.fellAt.x, play.fellAt.z)
    sign(px, py, SKULL_PX, SKULL, '#fff', () => {
      for (const d of SKULL_FACE) g.stroke(new Path2D(d))
    })
  }
  if (play.mark) {
    const [px, py] = at(play.mark.x, play.mark.z)
    sign(px, py - PIN_PX / 2, PIN_PX, PIN, '#7dd3fc', () => {
      g.fillStyle = OUTLINE
      g.fill(new Path2D(PIN_EYE))
    })
  }

  // The player, facing as they do.
  g.translate(...at(me.x, me.z))
  g.rotate(headingOnMap(me.facing, view.turn))
  g.beginPath()
  g.moveTo(0, -arrowPx)
  g.lineTo(arrowPx * 0.75, arrowPx * 0.8)
  g.lineTo(0, arrowPx * 0.42)
  g.lineTo(-arrowPx * 0.75, arrowPx * 0.8)
  g.closePath()
  g.lineJoin = 'round'
  g.lineWidth = 4
  g.strokeStyle = '#fff'
  g.stroke()
  g.fillStyle = '#0284c7'
  g.fill()
}

/**
 * The map as a sheet, north up at first: dragged by a finger or the mouse's left or middle button, turned by its right one
 * (as the camera is: play.ts), and zoomed by the wheel or by two fingers. `openScale`: how large it is at first (none: as
 * large as fills the canvas with the land, round its middle); `onTap`: a tap on the land, with where on the canvas it was;
 * `onHold`: a finger held there, or the mouse's right button clicked. Gives what the canvas hears, the
 * way to a place, or (null) to the player, and what its buttons do (MapButtons).
 */
export function useMapSheet(
  play: Play,
  canvas: RefObject<HTMLCanvasElement | null>,
  { openScale, arrowPx, marks, onTap, onHold }: { openScale?: number; arrowPx: number; marks?: Mark[]; onTap?: (to: Place, x: number, y: number, timeMs: number) => void; onHold?: (to: Place, x: number, y: number) => void },
) {
  const view = useRef<View | null>(null)
  const goal = useRef<Place | 'player' | null>(null)
  /** How far it is to be turned; and, by a key held, which way it goes on turning. */
  const turn = useRef(NORTH_UP)
  const spin = useRef(0)
  const needle = useRef<HTMLSpanElement>(null)
  const pointers = useMemo(() => new Map<number, { x: number; y: number }>(), [])
  /** Where the first finger came down, for as long as it may be a tap. */
  const tap = useRef<{ x: number; y: number } | null>(null)
  const hold = useRef(0)
  const letGo = () => clearTimeout(hold.current)
  useEffect(() => letGo, [])
  /** The right button held: where it was last; it turns the map once it has gone farther than a click does. */
  const right = useRef<{ x: number; y: number; isDrag: boolean } | null>(null)

  /** All of it in sight, however it is turned. */
  const leastFor = (w: number, h: number) => Math.min(w, h) / (SIZE * Math.SQRT2)
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
  useMap(
    play,
    canvas,
    (dt, w, h) => {
      const me = play.where()!
      const v = (view.current ??= { x: me.x, z: me.z, scale: openScale ?? Math.hypot(w, h) / SIZE, turn: NORTH_UP })
      turn.current += spin.current * TURN_V * dt
      const left = turn.current - v.turn
      v.turn = Math.abs(left) < 1e-3 ? turn.current : v.turn + left * (1 - Math.exp(-dt * GLIDE_K))
      if (needle.current) needle.current.style.rotate = `${northOnMap(v.turn).toFixed(3)}rad`
      if (goal.current) {
        const to = goal.current === 'player' ? me : goal.current
        const k = 1 - Math.exp(-dt * GLIDE_K)
        ;(v.x += (to.x - v.x) * k), (v.z += (to.z - v.z) * k)
        if (Math.hypot(to.x - v.x, to.z - v.z) * v.scale < 0.5) goal.current = null
      }
      v.scale = clamp(v.scale, leastFor(w, h), SCALE_MAX)
      return v
    },
    true,
    arrowPx,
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
    view.current = { x: clamp(v.x + ax - bx, 0, SIZE), z: clamp(v.z + az - bz, 0, SIZE), scale, turn: v.turn }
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
    return to.x >= 0 && to.x < SIZE && to.z >= 0 && to.z < SIZE ? to : null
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
    /** Where on the canvas a place is (px). */
    pointOn: (to: Place) => {
      const [v, el] = [view.current!, canvas.current!]
      const [x, y] = toMap((to.x - v.x) * v.scale, (to.z - v.z) * v.scale, v.turn)
      return { x: el.clientWidth / 2 + x, y: el.clientHeight / 2 + y }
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
        const held = right.current
        if (held) {
          if (!held.isDrag && Math.hypot(to.x - held.x, to.y - held.y) < DRAG_FROM_PX) return
          if (held.isDrag) turn.current += (held.x - to.x) * DRAG_RAD
          return void (right.current = { ...to, isDrag: true })
        }
        if (!pointers.has(e.pointerId)) return
        if (tap.current && Math.hypot(to.x - tap.current.x, to.y - tap.current.y) < DRAG_FROM_PX) return
        tap.current = null
        letGo()
        const was = grip()
        pointers.set(e.pointerId, to)
        const is = grip()
        move(was.x, was.y, is.x, is.y, was.far > 1 ? is.far / was.far : 1)
      },
      onPointerUp: (e: PointerEvent) => {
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
        right.current = null
        pointers.delete(e.pointerId)
        letGo()
        tap.current = null
      },
      // (The middle button scrolls nothing.)
      onMouseDown: (e: MouseEvent) => e.button === 1 && e.preventDefault(),
    },
  }
}
