import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowExpand01Icon, ArrowShrink02Icon, Cancel01Icon, DragDropIcon, Gps01Icon, Location01Icon, RotateCcwIcon, RotateCwIcon, TriangleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { useDock, useIsInUse, useWindowKeys } from '@/components/FloatingWindow'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassCard, GlassDialogClose, GlassDialogContent, GlassDialogTitle } from '@/components/kit'
import { PIN_PX, useMap, useMapSheet } from '@/components/useWeatMap'
import { cn } from '@/lib/utils'
import { toLatLon } from '@/weat/geo'
import { mapTurnOf, northOnMap } from '@/weat/map'
import type { Play } from '@/weat/play'
import { GROUND, LABEL, SMALL } from '@/weat/style'

// Weat's map: a small one, round, always in the corner, of what is round the player; and the whole of it, opened from there,
// to drag, to turn and to zoom, in a window or over all of the screen. Both show the picture the game keeps of the area (weat/map.ts), and its places on it
// (weat/landmarks.ts), with their names on the whole one: the small one turned as the
// camera is, with a compass that turns it back; the whole one with north up. In a room the small one shows the room.

/** How much is seen on the small map: CSS pixels to a metre. */
const SMALL_SCALE = 1.1
/** The player's latitude and longitude to so many digits. */
const PLACE_DIGITS = 4
/** North is up, near enough: the cosine of a degree or so. */
const NORTH_COS = 0.9998
/** So near the middle of the pin (px), it is the pin that is pressed. */
const PIN_R_PX = 22

/** What is round the player, in a circle, or the room they are in; pressed, the whole map opens. At its rim the compass: pressed, the camera turns back to north (`onNorth`; none, no compass). On a plate at its foot, where the player is, and `children`. (`className` gives its width.) */
export function Minimap({ play, className, isHidden = false, onOpen, onNorth, children }: { play: Play; className?: string; /** Out of sight for a while. */ isHidden?: boolean; onOpen: () => void; onNorth?: () => void; children?: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const needle = useRef<HTMLSpanElement>(null)
  const compass = useRef<HTMLDivElement>(null)
  const [lat, lon] = [useRef<HTMLSpanElement>(null), useRef<HTMLSpanElement>(null)]
  const next = () => {
    const { x, z, turn: cameraTurn } = play.where()!
    const turn = mapTurnOf(cameraTurn)
    if (needle.current) needle.current.style.rotate = `${northOnMap(turn).toFixed(3)}rad`
    compass.current?.toggleAttribute('data-north', Math.cos(northOnMap(turn)) > NORTH_COS)
    const at = toLatLon(x, z)
    write(lat.current, at.lat.toFixed(PLACE_DIGITS))
    write(lon.current, at.lon.toFixed(PLACE_DIGITS))
    return { x, z, scale: SMALL_SCALE, turn, room: play.roomNow() }
  }
  useMap(play, canvas, next, null, 7)
  return (
    <div inert={isHidden} className={cn('transition-opacity duration-500 ease-out inert:opacity-0', className)}>
      <button type="button" data-map="" aria-label="地图" aria-keyshortcuts="M" className={cn('block aspect-square w-full rounded-full p-[3px]', GROUND)} onClick={onOpen}>
        <canvas ref={canvas} className="block size-full rounded-full" />
      </button>
      {/* (A plate at the map's foot, over its rim, so that the two are one.) */}
      <GlassCard className={cn('relative mx-auto -mt-1.5 w-fit min-w-14 flex-col gap-0 overflow-hidden rounded-lg p-0 text-[11px] leading-4 tabular-nums', GROUND)}>
        {/* (On one line under the large map, on two under a phone's, their points in line; held sideways, on the open map alone.) */}
        <p className="flex gap-x-2 px-3 pt-1 max-sm:flex-col max-sm:items-end landscape-phone:hidden">
          <span ref={lat} />
          <span ref={lon} />
        </p>
        {children}
      </GlassCard>
      {/* (Outside the rim, touching it: what shows on the rim is not under it, and it is clear of the plate.) */}
      {onNorth && (
        <div ref={compass} className="group/compass pointer-events-none absolute inset-x-0 top-0 aspect-square">
          {/* (On a phone held sideways only while there is something for it to do.) */}
          <GlassButton aria-label="转回正北" className="landscape-phone:group-data-north/compass:invisible pointer-events-auto absolute top-[58%] -left-9 w-10 !px-0" onClick={onNorth}>
            <Needle needle={needle} />
          </GlassButton>
        </div>
      )}
    </div>
  )
}

/** Where north is: a point that goes round the word, turned as the map is by whoever draws it; the word stays upright. */
export function Needle({ needle }: { needle: RefObject<HTMLSpanElement | null> }) {
  return (
    <span className={cn('relative flex size-full items-center justify-center', SMALL)}>
      <span ref={needle} className="absolute inset-0 flex justify-center pt-0.5">
        <HugeiconsIcon icon={TriangleIcon} className="!size-2.5 text-danger [&_path]:fill-current" />
      </span>
      北
    </span>
  )
}

/** What turns a map and brings it back, at its lower right: the same on the whole map and the dev panel's. */
export function MapButtons({ needle, onTurn, onNorth, onPlayer, size = 'md', className }: ReturnType<typeof useMapSheet>['buttons'] & { size?: 'sm' | 'md'; className?: string }) {
  return (
    <GlassButtonGroup orientation="vertical" size={size} aria-label="地图控制" className={cn('absolute overflow-hidden', className)}>
      <GlassButtonGroupItem aria-label="向左旋转" aria-keyshortcuts="E" className="rounded-none" onClick={() => onTurn(-1)}>
        <HugeiconsIcon icon={RotateCcwIcon} />
      </GlassButtonGroupItem>
      <GlassButtonGroupItem aria-label="向右旋转" aria-keyshortcuts="Q" className="rounded-none" onClick={() => onTurn(1)}>
        <HugeiconsIcon icon={RotateCwIcon} />
      </GlassButtonGroupItem>
      <GlassButtonGroupItem aria-label="转回正北" className="rounded-none" onClick={onNorth}>
        <Needle needle={needle} />
      </GlassButtonGroupItem>
      <GlassButtonGroupItem aria-label="我的位置" className="rounded-none" onClick={onPlayer}>
        <HugeiconsIcon icon={Gps01Icon} />
      </GlassButtonGroupItem>
    </GlassButtonGroup>
  )
}

function write(el: HTMLElement | null, text: string) {
  if (el && el.textContent !== text) el.textContent = text
}

/** Whether the whole map was last seen over all of the screen. */
const FULL_KEY = 'games:weat-map-full'
function keptFull() {
  try {
    return localStorage.getItem(FULL_KEY) === '1'
  } catch {
    // (No storage: as the first time.)
    return false
  }
}

/** The whole map, with no head: in a window, as the bag is, on a phone nearly all of the screen; or over all of the screen. `--edge-*`: how far from its edges what lies on it is. */
export function WholeMap({ play }: { play: Play }) {
  const [isFull, setIsFull] = useState(keptFull)
  const onSize = () => {
    setIsFull(!isFull)
    try {
      localStorage.setItem(FULL_KEY, isFull ? '0' : '1')
    } catch {
      // (No storage: not kept.)
    }
  }
  return (
    <GlassDialogContent
      data-full-screen={isFull ? '' : undefined}
      className={cn(
        'block max-h-none max-w-none overflow-hidden p-0 sm:max-w-none landscape-phone:p-0',
        isFull
          ? 'h-dvh w-screen rounded-none ring-0 [--edge-b:max(12px,env(safe-area-inset-bottom))] [--edge-l:max(12px,env(safe-area-inset-left))] [--edge-r:max(12px,env(safe-area-inset-right))] [--edge-t:max(12px,env(safe-area-inset-top))]'
          : 'h-[min(82dvh,720px)] w-[min(94vw,960px)] [--edge-b:12px] [--edge-l:12px] [--edge-r:12px] [--edge-t:12px] landscape-phone:h-[calc(100dvh-1rem)] landscape-phone:w-[calc(100vw-2*max(8px,env(safe-area-inset-left),env(safe-area-inset-right)))]',
      )}
    >
      <GlassDialogTitle className="sr-only">地图</GlassDialogTitle>
      <Sheet {...{ play, isFull, onSize }} />
    </GlassDialogContent>
  )
}

/** The way to the place marked on the map, over the world: a pin on it, or, out of sight, towards it, and how far it is. */
export function Guide({ play, isHidden = false }: { play: Play; isHidden?: boolean }) {
  const at = useRef<HTMLDivElement>(null)
  const far = useRef<HTMLSpanElement>(null)
  useLayoutEffect(
    () =>
      play.followMark((way) => {
        const { style } = at.current!
        style.visibility = way ? '' : 'hidden'
        if (!way) return
        style.transform = `translate(${way.x.toFixed(1)}px, ${way.y.toFixed(1)}px) translate(-50%, -100%)`
        write(far.current, `${Math.round(way.far)} 米`)
      }),
    [play],
  )
  return (
    <div inert={isHidden} className="pointer-events-none fixed inset-0 overflow-hidden transition-opacity duration-500 ease-out inert:opacity-0">
      <div ref={at} style={{ visibility: 'hidden' }} className="absolute top-0 left-0 flex flex-col items-center gap-1 will-change-transform">
        <span ref={far} className={LABEL} />
        <HugeiconsIcon icon={Location01Icon} className="text-popover size-8 [&_path:first-child]:fill-highlight [&_path:last-child]:fill-current" />
      </div>
    </div>
  )
}

/** The map itself: dragged, and zoomed by the wheel or by two fingers; the right button, or a finger held, marks a place, as a press on a place's icon does at its door, and the mark pressed is gone. */
function Sheet({ play, isFull, onSize }: { play: Play; isFull: boolean; /** To all of the screen, or back to a window. */ onSize: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    play.isMapOpen = true
    return () => void (play.isMapOpen = false)
  }, [play])
  const { spin, hears, buttons, pointOn, landmarkAt } = useMapSheet(play, canvas, {
    arrowPx: 10,
    onTap: (_, x, y) => {
      if (isPin(x, y)) return play.setMark(null)
      const place = landmarkAt(x, y)
      if (place) play.setMark(place.to)
    },
    onHold: (to, x, y) => play.setMark(isPin(x, y) ? null : to),
  })
  const isPin = (x: number, y: number) => {
    if (!play.mark) return false
    const pin = pointOn(play.mark)
    return Math.hypot(x - pin.x, y - (pin.y - PIN_PX / 2)) < PIN_R_PX
  }
  // Q and E turn it as they turn the camera, for as long as they are held, while it is the window in use.
  const isInUse = useIsInUse()
  const isDocked = !!useDock()
  useWindowKeys(['KeyQ', 'KeyE'])
  useEffect(() => {
    if (!isInUse) return
    const onKey = (e: KeyboardEvent) => {
      const way = e.code === 'KeyQ' ? 1 : e.code === 'KeyE' ? -1 : 0
      if (way && !e.ctrlKey && !e.metaKey && !e.altKey) spin(e.type === 'keydown' ? way : 0)
    }
    const stop = () => spin(0)
    addEventListener('keydown', onKey)
    addEventListener('keyup', onKey)
    addEventListener('blur', stop)
    return () => (stop(), removeEventListener('keydown', onKey), removeEventListener('keyup', onKey), removeEventListener('blur', stop))
  }, [isInUse])

  return (
    <>
      <canvas ref={canvas} className="block size-full touch-none select-none" {...hears} />
      {/* (On the same ground as the buttons that turn it: bare, as in other panels, they would be lost on the map.) */}
      <div className="absolute top-(--edge-t) right-(--edge-r) flex gap-2">
        {/* (The map itself is dragged, and it has no head: the window is moved by this.) */}
        {!isFull && !isDocked && (
          <GlassButton aria-label="移动窗口" data-window-grip="" tabIndex={-1} className="cursor-grab w-10 !px-0">
            <HugeiconsIcon icon={DragDropIcon} />
          </GlassButton>
        )}
        <GlassButton aria-label={isFull ? '缩小' : '放大'} className="w-10 !px-0" onClick={onSize}>
          <HugeiconsIcon icon={isFull ? ArrowShrink02Icon : ArrowExpand01Icon} />
        </GlassButton>
        <GlassDialogClose data-head-close="" aria-label="关闭" className="w-10 !px-0">
          <HugeiconsIcon icon={Cancel01Icon} />
        </GlassDialogClose>
      </div>
      <MapButtons {...buttons} className="right-(--edge-r) bottom-(--edge-b)" />
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className={cn('absolute bottom-(--edge-b) left-(--edge-l)', LABEL)}>
        © OpenStreetMap contributors
      </a>
    </>
  )
}
