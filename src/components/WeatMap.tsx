import { type PointerEvent, type RefObject, useEffect, useMemo, useRef } from 'react'
import { TriangleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassButton, GlassCard, GlassDialogClose, GlassDialogContent, GlassDialogTitle } from '@/components/kit'
import { SIZE } from '@/weat/grid'
import { fromMap, headingOnMap, mapTurnOf, nameTurn, NORTH_UP, northOnMap, STREET_NAMES, toMap } from '@/weat/map'
import type { Play } from '@/weat/play'

// Weat's map: a small one, always in the corner, of what is round the player; and the whole of it, opened from there,
// to drag and to zoom. Both show the picture the game keeps of the area (weat/map.ts): the small one turned as the
// camera is, with a compass that turns it back; the whole one with north up.

/** The middle of what is shown, how large (CSS pixels to a metre), and how far it is turned (rad, the way a clock goes). */
type View = { x: number; z: number; scale: number; turn: number }

/** How much is seen on the small map: CSS pixels to a metre. */
const SMALL_SCALE = 1.1
/** How large the whole map is as it opens, at least, and at most. */
const OPEN_SCALE = 0.5
const SCALE_MAX = 6
/** To a pixel of the wheel; a line of it (px); and two fingers on a trackpad, told as a wheel with Ctrl, so many times as much. */
const ZOOM_EACH_PX = 0.0016
const WHEEL_LINE_PX = 33
const PINCH_TIMES = 6
/** How fast it goes back to the player (1/s). */
const GLIDE_K = 12
const NAME_PX = 12

/** Draws a view of the map on `canvas` with every frame it has changed in. `next`: the view now, before each. */
function useMap(play: Play, canvas: RefObject<HTMLCanvasElement | null>, next: (dt: number, w: number, h: number) => View | null, isNamed: boolean, arrowPx: number) {
  const nextNow = useRef(next)
  nextNow.current = next
  useEffect(() => {
    const el = canvas.current!
    const g = el.getContext('2d')!
    let [w, h, raf, last, was] = [0, 0, 0, performance.now(), '']
    const ro = new ResizeObserver(() => {
      ;[w, h] = [el.clientWidth, el.clientHeight]
      was = ''
    })
    ro.observe(el)
    const turn = (now: number) => {
      raf = requestAnimationFrame(turn)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const me = play.where()
      const view = w && h && me && nextNow.current(dt, w, h)
      if (!view) return
      const is = [view.x, view.z, view.scale, view.turn * 10, me.x, me.z, me.facing].map((v) => v.toFixed(2)).join() + play.map.version
      if (is === was) return
      was = is
      const dpr = devicePixelRatio
      if (el.width !== Math.round(w * dpr)) el.width = Math.round(w * dpr)
      if (el.height !== Math.round(h * dpr)) el.height = Math.round(h * dpr)
      draw(g, play, view, me, w, h, dpr, isNamed, arrowPx)
    }
    raf = requestAnimationFrame(turn)
    return () => (cancelAnimationFrame(raf), ro.disconnect())
  }, [play, canvas, isNamed, arrowPx])
}

function draw(g: CanvasRenderingContext2D, play: Play, view: View, me: { x: number; z: number; facing: number }, w: number, h: number, dpr: number, isNamed: boolean, arrowPx: number) {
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

/** What is round the player; pressed, the whole map opens. At its corner the compass: pressed, the camera turns back to north (`onNorth`; none, no compass). */
export function Minimap({ play, className, onOpen, onNorth }: { play: Play; className?: string; onOpen: () => void; onNorth?: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const needle = useRef<HTMLSpanElement>(null)
  const next = () => {
    const { x, z, turn: cameraTurn } = play.where()!
    const turn = mapTurnOf(cameraTurn)
    if (needle.current) needle.current.style.rotate = `${northOnMap(turn).toFixed(3)}rad`
    return { x, z, scale: SMALL_SCALE, turn }
  }
  useMap(play, canvas, next, false, 7)
  return (
    <div className={className}>
      <GlassCard className="size-full gap-0 overflow-hidden rounded-2xl border-2 border-slate-950/70 bg-slate-950 p-0 ring-0">
        <button type="button" aria-label="地图" aria-keyshortcuts="M" className="block size-full cursor-pointer" onClick={onOpen}>
          <canvas ref={canvas} className="block size-full" />
        </button>
      </GlassCard>
      {/* (Half off the map, so that a thumb finds the one or the other.) */}
      {onNorth && (
        <GlassButton aria-label="转回正北" className="absolute -bottom-4 -left-4 w-10 rounded-full !px-0" onClick={onNorth}>
          <span ref={needle} className="flex size-full flex-col items-center gap-px pt-1 text-[12px] leading-none font-semibold">
            <HugeiconsIcon icon={TriangleIcon} className="!size-2.5 text-red-500 [&_path]:fill-current" />
            北
          </span>
        </GlassButton>
      )}
    </div>
  )
}

/** The whole map, in a dialog. */
export function WholeMap({ play }: { play: Play }) {
  return (
    <GlassDialogContent className="block h-[min(82dvh,860px)] max-h-none w-[min(94vw,1100px)] max-w-none gap-0 overflow-hidden bg-slate-950 p-0 sm:max-w-none landscape-phone:h-[calc(100dvh-1rem)] landscape-phone:w-[calc(100vw-2*max(12px,env(safe-area-inset-left),env(safe-area-inset-right)))] landscape-phone:p-0">
      <GlassDialogTitle className="sr-only">地图</GlassDialogTitle>
      <Sheet play={play} />
    </GlassDialogContent>
  )
}

/** The map itself: dragged, and zoomed by the wheel or by two fingers. */
function Sheet({ play }: { play: Play }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<View | null>(null)
  const isGoingBack = useRef(false)
  const pointers = useMemo(() => new Map<number, { x: number; y: number }>(), [])
  useEffect(() => {
    play.isMapOpen = true
    return () => void (play.isMapOpen = false)
  }, [play])

  /** All of it in sight. */
  const leastFor = (w: number, h: number) => Math.min(w, h) / (SIZE * (Math.abs(Math.cos(NORTH_UP)) + Math.abs(Math.sin(NORTH_UP))))
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
  useMap(
    play,
    canvas,
    (dt, w, h) => {
      const me = play.where()!
      const v = (view.current ??= { x: me.x, z: me.z, scale: Math.max(OPEN_SCALE, leastFor(w, h)), turn: NORTH_UP })
      if (isGoingBack.current) {
        const k = 1 - Math.exp(-dt * GLIDE_K)
        ;(v.x += (me.x - v.x) * k), (v.z += (me.z - v.z) * k)
        if (Math.hypot(me.x - v.x, me.z - v.z) * v.scale < 0.5) isGoingBack.current = false
      }
      v.scale = clamp(v.scale, leastFor(w, h), SCALE_MAX)
      return v
    },
    true,
    10,
  )

  /** What was under (x, y) of the canvas comes under (toX, toY), `times` as large. */
  const move = (x: number, y: number, toX: number, toY: number, times: number) => {
    const [v, el] = [view.current, canvas.current]
    if (!v || !el) return
    isGoingBack.current = false
    const [w, h] = [el.clientWidth, el.clientHeight]
    const scale = clamp(v.scale * times, leastFor(w, h), SCALE_MAX)
    const [ax, az] = fromMap((x - w / 2) / v.scale, (y - h / 2) / v.scale, v.turn)
    const [bx, bz] = fromMap((toX - w / 2) / scale, (toY - h / 2) / scale, v.turn)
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
  const onMove = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return
    const was = grip()
    pointers.set(e.pointerId, pointOf(e))
    const is = grip()
    move(was.x, was.y, is.x, is.y, was.far > 1 ? is.far / was.far : 1)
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

  return (
    <>
      <canvas
        ref={canvas}
        className="block size-full cursor-grab touch-none select-none active:cursor-grabbing"
        onPointerDown={(e) => {
          if (e.button) return
          e.currentTarget.setPointerCapture(e.pointerId)
          pointers.set(e.pointerId, pointOf(e))
        }}
        onPointerMove={onMove}
        onPointerUp={(e) => pointers.delete(e.pointerId)}
        onPointerCancel={(e) => pointers.delete(e.pointerId)}
      />
      <GlassDialogClose className="absolute top-3 right-3">关闭</GlassDialogClose>
      <GlassButton className="absolute right-3 bottom-3" onClick={() => (isGoingBack.current = true)}>
        我的位置
      </GlassButton>
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="absolute bottom-3 left-3 rounded-full bg-slate-950/70 px-2 py-1 text-[11px] leading-4 text-white">
        © OpenStreetMap contributors
      </a>
    </>
  )
}
