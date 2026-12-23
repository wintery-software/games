import { type PointerEvent, type RefObject, useEffect, useMemo, useRef } from 'react'
import { Backpack01Icon } from '@hugeicons/core-free-icons'

import { SIZE } from '@/weat/grid'
import { fromMap, headingOnMap, nameTurn, STREET_NAMES, toMap } from '@/weat/map'
import type { Play } from '@/weat/play'

// Weat's map on a canvas: the picture the game keeps of the area (weat/map.ts), with the player on it. The player's maps
// (WeatMap.tsx) and the dev panel's (WeatDev.tsx) are drawn, dragged and zoomed by this.

/** The middle of what is shown, how large (CSS pixels to a metre), and how far it is turned (rad, the way a clock goes). */
export type View = { x: number; z: number; scale: number; turn: number }

const SCALE_MAX = 6
/** A finger, or the mouse, is dragging once it has gone so far (px); until then it is a tap. */
const DRAG_FROM_PX = 6
/** To a pixel of the wheel; a line of it (px); and two fingers on a trackpad, told as a wheel with Ctrl, so many times as much. */
const ZOOM_EACH_PX = 0.0016
const WHEEL_LINE_PX = 33
const PINCH_TIMES = 6
/** How fast it goes back to the player (1/s). */
const GLIDE_K = 12
const NAME_PX = 12
const MARK_R_PX = 4
/** A zombie, red; those within so far of the player are shown (m). */
const ZOMBIE = '#ef4444'
const ZOMBIE_R_PX = 3
const ZOMBIES_R = 100
/** Where what they lost lies: a backpack on a dark tile, so large, the icon in it (drawn on a square of 24) so large. */
const SPILT_PX = 20
const SPILT_ICON_PX = 15
const SPILT = '#fcd34d'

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
      const is = [view.x, view.z, view.scale, view.turn * 10, me.x, me.z, me.facing].map((v) => v.toFixed(2)).join() + play.map.version + play.spilt.map((s) => [s.x, s.z].join()).join() + zombies.map((z) => [z.x.toFixed(1), z.z.toFixed(1)].join()).join() + now.current.marks.map((m) => [m.x.toFixed(2), m.z.toFixed(2), m.color].join())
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

  // Where what they lost lies; on the small map, off it, at the edge it is beyond.
  for (const { x, z } of play.spilt) {
    const [px, py] = at(x, z)
    const over = isNamed ? 1 : Math.max(1, Math.abs(px) / (w / 2 - SPILT_PX / 2 - 3), Math.abs(py) / (h / 2 - SPILT_PX / 2 - 3))
    g.save()
    g.translate(px / over, py / over)
    g.beginPath()
    g.roundRect(-SPILT_PX / 2, -SPILT_PX / 2, SPILT_PX, SPILT_PX, 6)
    g.fillStyle = '#0f172a'
    g.fill()
    g.lineWidth = 1.5
    g.strokeStyle = SPILT
    g.stroke()
    g.scale(SPILT_ICON_PX / 24, SPILT_ICON_PX / 24)
    g.translate(-12, -12)
    g.lineWidth = 2
    g.lineJoin = g.lineCap = 'round'
    for (const [, { d }] of Backpack01Icon) g.stroke(new Path2D(String(d)))
    g.restore()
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
 * The map as a sheet: dragged, and zoomed by the wheel or by two fingers. `turn`: how far it is turned; `openScale`: how
 * large it is at first; `onTap`: a tap on the land, with where on the canvas it was. Gives what the canvas hears, and
 * the way to a place, or (null) to the player.
 */
export function useMapSheet(
  play: Play,
  canvas: RefObject<HTMLCanvasElement | null>,
  { turn, openScale, arrowPx, marks, onTap }: { turn: number; openScale: number; arrowPx: number; marks?: Mark[]; onTap?: (to: Place, x: number, y: number, timeMs: number) => void },
) {
  const view = useRef<View | null>(null)
  const goal = useRef<Place | 'player' | null>(null)
  const pointers = useMemo(() => new Map<number, { x: number; y: number }>(), [])
  /** Where the first finger came down, for as long as it may be a tap. */
  const tap = useRef<{ x: number; y: number } | null>(null)

  /** All of it in sight. */
  const leastFor = (w: number, h: number) => Math.min(w, h) / (SIZE * (Math.abs(Math.cos(turn)) + Math.abs(Math.sin(turn))))
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
  useMap(
    play,
    canvas,
    (dt, w, h) => {
      const me = play.where()!
      const v = (view.current ??= { x: me.x, z: me.z, scale: Math.max(openScale, leastFor(w, h)), turn })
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
    goTo: (to: Place | null) => void (goal.current = to ?? 'player'),
    hears: {
      onPointerDown: (e: PointerEvent) => {
        if (e.button) return
        e.currentTarget.setPointerCapture(e.pointerId)
        // (Two fingers are never a tap.)
        tap.current = pointers.size ? null : pointOf(e)
        pointers.set(e.pointerId, pointOf(e))
      },
      onPointerMove: (e: PointerEvent) => {
        if (!pointers.has(e.pointerId)) return
        const to = pointOf(e)
        if (tap.current && Math.hypot(to.x - tap.current.x, to.y - tap.current.y) < DRAG_FROM_PX) return
        tap.current = null
        const was = grip()
        pointers.set(e.pointerId, to)
        const is = grip()
        move(was.x, was.y, is.x, is.y, was.far > 1 ? is.far / was.far : 1)
      },
      onPointerUp: (e: PointerEvent) => {
        pointers.delete(e.pointerId)
        const [at, v] = [tap.current, view.current]
        tap.current = null
        if (!at || !v || !onTap) return
        const [dx, dz] = landAt(v, canvas.current!, at.x, at.y)
        const to = { x: v.x + dx, z: v.z + dz }
        if (to.x >= 0 && to.x < SIZE && to.z >= 0 && to.z < SIZE) onTap(to, at.x, at.y, e.timeStamp)
      },
      onPointerCancel: (e: PointerEvent) => {
        pointers.delete(e.pointerId)
        tap.current = null
      },
    },
  }
}
