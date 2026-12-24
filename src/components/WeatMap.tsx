import React, { type ComponentProps, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowExpand01Icon, ArrowShrink02Icon, Cancel01Icon, DragDropIcon, Gps01Icon, RotateCcwIcon, RotateCwIcon } from '@hugeicons/core-free-icons'

import { useDock, useIsInUse, useWindowKeys } from '@/components/FloatingWindow'
import { Icon } from '@/components/Icon'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassDialogClose, GlassDialogContent, GlassDialogTitle, Tip, UprightSlider } from '@/components/kit'
import { Compass, type TurnCompass } from '@/components/WeatCompass'
import { hudBoxes } from '@/components/hudBoxes'
import { smallMapZoom, setSmallMapZoom, useSmallMapZoom } from '@/components/smallMapZoom'
import { PIN_PX, useMap, useMapSheet } from '@/components/useWeatMap'
import { keepNoFocus } from '@/components/weatPlace'
import { Scale } from '@/components/WeatScale'
import { t } from '@/i18n'
import type { Camera } from '@/shared/settings'
import { wholePixel } from '@/shared/pixelText'
import { SQUARE_PX } from '@/shared/squares'
import { cn } from '@/lib/utils'
import { toLatLon } from '@/weat/geo'
import { mapTurnOf, northOnMap } from '@/weat/map'
import { glideZoom, landScale, ZOOM_LEAST, ZOOM_MOST } from '@/weat/mapZoom'
import type { Play } from '@/weat/play'
import { PIN } from '@/weat/mapSigns'
import { pictureOfSquares } from '@/weat/pixels'
import { KEY, LABEL } from '@/weat/style'

// Weat's map: a small one, round, always in the corner, of what is round the player; and the whole of it, opened from there,
// to drag, to turn and to zoom, in a window or over all of the screen. Both show the picture the game keeps of the area (weat/map.ts), and its places on it
// (weat/landmarks.ts), with their names on the whole one: the small one turned as the
// camera is, with a compass that turns it back, and a bar beside it that zooms it; the whole one with north up. In a room the small one shows the room.

/** The least the bar beside the small map moves by. */
const ZOOM_STEP = 0.01
/** The player's latitude and longitude to so many digits. */
const PLACE_DIGITS = 4
/** They are told anew so often (ms). */
const TOLD_EACH_MS = 250
/** So near the middle of the pin (px), it is the pin that is pressed. */
const PIN_R_PX = 22
const PIN_PICTURE = pictureOfSquares(PIN)

/** What is round the player, in a circle, or the room they are in; pressed, the whole map opens. Half on its rim, at the lower left, the compass: pressed, the camera turns to north, and from there to the way they face (`onCompass`; none, no compass; `isKeyed`: played with a keyboard); and at the lower right, its picture's middle on the rim, `children`: the weather. Beside it, 28 px more at its right, the bar that zooms it. (`className` gives its width.) */
export function Minimap({ play, className, isHidden = false, isKeyed = false, onOpen, onCompass, children }: { play: Play; className?: string; /** Out of sight for a while. */ isHidden?: boolean; isKeyed?: boolean; onOpen: () => void; onCompass?: () => void; children?: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const needle = useRef<TurnCompass>(null)
  const [camera, setCamera] = useState<Camera>('north')
  const name = t(`weat.camera.${camera === 'north' ? 'forward' : 'north'}`)
  const isTouch = useRef(false)
  const zoom = useRef(smallMapZoom())
  const next = (dt: number, w: number) => {
    const { x, z, turn: cameraTurn } = play.where()!
    const turn = mapTurnOf(cameraTurn)
    needle.current?.(northOnMap(turn), play.camera)
    setCamera(play.camera)
    zoom.current = glideZoom(zoom.current, smallMapZoom(), dt)
    const scale = landScale(zoom.current)
    play.mapSeenR = w / 2 / scale
    return { x, z, scale, turn, room: play.roomNow(), zoom: zoom.current }
  }
  useMap(play, canvas, next, null)
  return (
    <div inert={isHidden} className={cn('transition-opacity duration-500 ease-out inert:opacity-0', className)}>
      <button type="button" aria-label={t('weat.hud.map')} aria-keyshortcuts="M" className="block aspect-square w-full rounded-full" onClick={onOpen}>
        {/* (The button is what the mouse is over: it ends at the rim, the canvas's corners do not.) */}
        <canvas ref={canvas} className="pointer-events-none block size-full [image-rendering:pixelated]" />
      </button>
      <SmallMapZoom isKeyed={isKeyed} />
      {/* (Where a line at half a right angle from the middle meets the rim.) */}
      {onCompass && (
        <Tip
          side="left"
          isTapped={false}
          content={
            <span className="flex items-center gap-1.5">
              {name}
              {isKeyed && <kbd className={KEY}>V</kbd>}
            </span>
          }
        >
          {/* (A finger's press is heard as it is let go of: with another on the stick, Safari tells of no click.) */}
          <GlassButton
            aria-label={name}
            aria-description={t(`weat.camera.${camera}`)}
            aria-keyshortcuts="V"
            data-compass=""
            className="absolute top-[85.4%] left-[14.6%] size-fit !h-auto -translate-x-1/2 -translate-y-1/2 rounded-full border-0 !bg-transparent !p-0 before:absolute before:-inset-1.5 before:rounded-full"
            onMouseDown={keepNoFocus}
            onPointerDown={(e: React.PointerEvent) => void (isTouch.current = e.pointerType === 'touch')}
            onPointerUp={(e: React.PointerEvent<HTMLElement>) => e.pointerType === 'touch' && e.currentTarget.contains(document.elementFromPoint(e.clientX, e.clientY)) && onCompass()}
            onClick={(e: React.MouseEvent) => !(e.detail && isTouch.current) && onCompass()}
          >
            <Compass needle={needle} square={SQUARE_PX} />
          </GlassButton>
        </Tip>
      )}
      <div className="absolute top-[85.4%] left-[85.4%] -translate-x-1/2">{children}</div>
    </div>
  )
}

/** The bar that zooms the small map, as high as it and beside it: up, nearer. A finger finds it 8 px round it too. */
export function ZoomBar({ zoom, onZoom, className, ...rest }: { zoom: number; onZoom?: (to: number) => void; className?: string } & Omit<ComponentProps<'div'>, 'children'>) {
  return (
    <div
      {...rest}
      className={cn('absolute inset-y-0 left-full w-9', className)}
      // (The keys stay the game's, once it is let go of.)
      onPointerUp={() => (document.activeElement as HTMLElement | null)?.blur()}
    >
      <UprightSlider label={t('weat.map.zoom')} min={ZOOM_LEAST} max={ZOOM_MOST} step={ZOOM_STEP} value={zoom} onChange={onZoom} className="size-full" />
    </div>
  )
}
function SmallMapZoom({ isKeyed }: { isKeyed: boolean }) {
  return (
    <Tip
      side="bottom"
      isTapped={false}
      content={
        <span className="flex items-center gap-1.5">
          {t('weat.map.zoom')}
          {isKeyed && <kbd className={KEY}>N</kbd>}
        </span>
      }
    >
      <ZoomBar zoom={useSmallMapZoom()} onZoom={setSmallMapZoom} />
    </Tip>
  )
}

/** The pin that marks a place, as it is on the map: its point at the foot. */
export const Pin = ({ className }: { className?: string }) => <img src={PIN_PICTURE} alt="" draggable={false} style={{ height: PIN_PX }} className={cn('pointer-events-none max-w-none [image-rendering:pixelated]', className)} />

/** What turns a map and brings it back, at its lower right: the same on the whole map and the dev panel's. */
export function MapButtons({ needle, onTurn, onNorth, onPlayer, size = 'md', className }: ReturnType<typeof useMapSheet>['buttons'] & { size?: 'sm' | 'md'; className?: string }) {
  return (
    <GlassButtonGroup orientation="vertical" size={size} aria-label={t('weat.map.controls')} className={cn('absolute overflow-hidden', className)}>
      <GlassButtonGroupItem aria-label={t('weat.map.turnLeft')} aria-keyshortcuts="E" className="rounded-none" onClick={() => onTurn(-1)}>
        <Icon icon={RotateCcwIcon} />
      </GlassButtonGroupItem>
      <GlassButtonGroupItem aria-label={t('weat.map.turnRight')} aria-keyshortcuts="Q" className="rounded-none" onClick={() => onTurn(1)}>
        <Icon icon={RotateCwIcon} />
      </GlassButtonGroupItem>
      <GlassButtonGroupItem aria-label={t('weat.map.north')} className="rounded-none" onClick={onNorth}>
        <Compass needle={needle} />
      </GlassButtonGroupItem>
      <GlassButtonGroupItem aria-label={t('weat.map.me')} className="rounded-none" onClick={onPlayer}>
        <Icon icon={Gps01Icon} />
      </GlassButtonGroupItem>
    </GlassButtonGroup>
  )
}

function write(el: HTMLElement | null, text: string) {
  if (el && el.textContent !== text) el.textContent = text
}

/** The player's latitude and longitude. */
function Coordinates({ play, className }: { play: Play; className?: string }) {
  const text = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const tell = () => {
      const me = play.where()
      if (!me) return
      const { lat, lon } = toLatLon(me.x, me.z)
      write(text.current, `${lat.toFixed(PLACE_DIGITS)}  ${lon.toFixed(PLACE_DIGITS)}`)
    }
    tell()
    const timer = setInterval(tell, TOLD_EACH_MS)
    return () => clearInterval(timer)
  }, [play])
  return <span ref={text} className={cn(LABEL, 'whitespace-pre', className)} />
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
      <GlassDialogTitle className="sr-only">{t('weat.hud.map')}</GlassDialogTitle>
      <Sheet {...{ play, isFull, onSize }} />
    </GlassDialogContent>
  )
}

/** The way to the place marked on the map, over the world: a pin on it, or, out of sight, at the page's edge towards it, clear of all that lies there; and how far it is. */
export function Guide({ play, isHidden = false }: { play: Play; isHidden?: boolean }) {
  const page = useRef<HTMLDivElement>(null)
  const at = useRef<HTMLDivElement>(null)
  const far = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const tellFar = (n: number) => write(far.current, t('weat.unit.metres', { n: Math.round(n) }))
    return play.followMark(
      (way) => {
        const { style } = at.current!
        style.visibility = way ? '' : 'hidden'
        if (!way) return
        style.transform = `translate(${wholePixel(way.x)}px, ${wholePixel(way.y)}px) translate(-50%, -100%)`
        tellFar(way.far)
      },
      (n) => {
        tellFar(n)
        const { left, top, right, bottom } = page.current!.getBoundingClientRect()
        return { page: { left, top, right, bottom }, boxes: hudBoxes(), w: at.current!.offsetWidth, h: at.current!.offsetHeight }
      },
    )
  }, [play])
  return (
    <div data-guide="" inert={isHidden} className="pointer-events-none fixed inset-0 overflow-hidden transition-opacity duration-500 ease-out inert:opacity-0">
      {/* How far out it goes. */}
      <div ref={page} className="invisible absolute top-[max(12px,env(safe-area-inset-top))] right-[max(12px,env(safe-area-inset-right))] bottom-[max(12px,env(safe-area-inset-bottom))] left-[max(12px,env(safe-area-inset-left))]" />
      <div ref={at} data-moving="" style={{ visibility: 'hidden' }} className="absolute top-0 left-0 flex w-max flex-col items-center gap-1 will-change-transform">
        <span ref={far} className={LABEL} />
        <Pin />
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
  const zoomed = useRef<() => void>(null)
  const { spin, hears, buttons, pxPerMetre, pointOn, landmarkAt } = useMapSheet(play, canvas, {
    onTap: (_, x, y) => {
      if (isPin(x, y)) return play.setMark(null)
      const place = landmarkAt(x, y)
      if (place) play.setMark(place.to)
    },
    onHold: (to, x, y) => play.setMark(isPin(x, y) ? null : to),
    onZoom: () => zoomed.current?.(),
    isPressable: (x, y) => isPin(x, y) || !!landmarkAt(x, y),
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
      <canvas ref={canvas} data-map="" className="block size-full touch-none select-none" {...hears} />
      <Coordinates play={play} className="absolute top-(--edge-t) left-(--edge-l)" />
      {/* (On the same ground as the buttons that turn it: bare, as in other panels, they would be lost on the map.) */}
      <div className="absolute top-(--edge-t) right-(--edge-r) flex gap-2">
        {/* (The map itself is dragged, and it has no head: the window is moved by this.) */}
        {!isFull && !isDocked && (
          <GlassButton aria-label={t('weat.map.move')} data-window-grip="" tabIndex={-1} className="cursor-grab w-10 !px-0">
            <Icon icon={DragDropIcon} />
          </GlassButton>
        )}
        <GlassButton aria-label={t(isFull ? 'weat.map.smaller' : 'weat.map.larger')} className="w-10 !px-0" onClick={onSize}>
          <Icon icon={isFull ? ArrowShrink02Icon : ArrowExpand01Icon} />
        </GlassButton>
        <GlassDialogClose data-head-close="" aria-label={t('shared.do.close')} className="w-10 !px-0">
          <Icon icon={Cancel01Icon} />
        </GlassDialogClose>
      </div>
      <MapButtons {...buttons} className="right-(--edge-r) bottom-(--edge-b)" />
      <div className="pointer-events-none absolute bottom-(--edge-b) left-(--edge-l) flex flex-col items-start gap-2">
        <Scale zoomed={zoomed} pxPerMetre={pxPerMetre} />
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className={cn('pointer-events-auto', LABEL)}>
          © OpenStreetMap contributors
        </a>
      </div>
    </>
  )
}
