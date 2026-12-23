import { type ReactNode, type RefObject, useEffect, useRef } from 'react'
import { Cancel01Icon, Gps01Icon, RotateLeft01Icon, RotateRight01Icon, TriangleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassCard, GlassDialogClose, GlassDialogContent, GlassDialogTitle } from '@/components/kit'
import { useMap, useMapSheet } from '@/components/useWeatMap'
import { cn } from '@/lib/utils'
import { toLatLon } from '@/weat/geo'
import { mapTurnOf, northOnMap } from '@/weat/map'
import type { Play } from '@/weat/play'

// Weat's map: a small one, always in the corner, of what is round the player; and the whole of it, opened from there,
// to drag, to turn and to zoom. Both show the picture the game keeps of the area (weat/map.ts): the small one turned as the
// camera is, with a compass that turns it back; the whole one with north up.

/** How much is seen on the small map: CSS pixels to a metre. */
const SMALL_SCALE = 1.1
/** The player's latitude and longitude to so many digits. */
const PLACE_DIGITS = 4

/** What is round the player; pressed, the whole map opens. At its corner the compass: pressed, the camera turns back to north (`onNorth`; none, no compass). At its foot, one with it, where the player is, and `children`. (`className` gives its width.) */
export function Minimap({ play, className, isHidden = false, onOpen, onNorth, children }: { play: Play; className?: string; /** Out of sight for a while. */ isHidden?: boolean; onOpen: () => void; onNorth?: () => void; children?: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const needle = useRef<HTMLSpanElement>(null)
  const [lat, lon] = [useRef<HTMLSpanElement>(null), useRef<HTMLSpanElement>(null)]
  const next = () => {
    const { x, z, turn: cameraTurn } = play.where()!
    const turn = mapTurnOf(cameraTurn)
    if (needle.current) needle.current.style.rotate = `${northOnMap(turn).toFixed(3)}rad`
    const at = toLatLon(x, z)
    write(lat.current, at.lat.toFixed(PLACE_DIGITS))
    write(lon.current, at.lon.toFixed(PLACE_DIGITS))
    return { x, z, scale: SMALL_SCALE, turn }
  }
  useMap(play, canvas, next, false, 7)
  return (
    <div inert={isHidden} className={cn('transition-opacity duration-500 ease-out inert:opacity-0', className)}>
      <GlassCard className="flex w-full flex-col gap-0 overflow-hidden rounded-2xl border-2 border-slate-950/70 bg-slate-950 p-0 text-white ring-0">
        <button type="button" aria-label="地图" aria-keyshortcuts="M" className="block aspect-square w-full cursor-pointer" onClick={onOpen}>
          <canvas ref={canvas} className="block size-full" />
        </button>
        <div className="flex w-full flex-col items-center pt-1 font-mono text-[11px] leading-4 tabular-nums">
          {/* (On one line under the large map, on two under a phone's, their points in line.) */}
          <p className="flex gap-x-2 max-sm:flex-col max-sm:items-end landscape-phone:flex-col landscape-phone:items-end">
            <span ref={lat} />
            <span ref={lon} />
          </p>
          {children}
        </div>
      </GlassCard>
      {/* (Half off the map, so that a thumb finds the one or the other.) */}
      {onNorth && (
        <div className="pointer-events-none absolute inset-x-0 top-0 aspect-square">
          <GlassButton aria-label="转回正北" className="pointer-events-auto absolute bottom-1 -left-5 w-10 rounded-xl !px-0" onClick={onNorth}>
            <Needle needle={needle} />
          </GlassButton>
        </div>
      )}
    </div>
  )
}

/** Where north is: turned as the map is, by whoever draws it. */
function Needle({ needle }: { needle: RefObject<HTMLSpanElement | null> }) {
  return (
    <span ref={needle} className="flex size-full flex-col items-center gap-px pt-1 text-[12px] leading-none font-semibold">
      <HugeiconsIcon icon={TriangleIcon} className="!size-2.5 text-red-500 [&_path]:fill-current" />
      北
    </span>
  )
}

/** What turns a map and brings it back, at its lower right: the same on the whole map and the dev panel's. */
export function MapButtons({ needle, onTurn, onNorth, onPlayer, size = 'md', className }: ReturnType<typeof useMapSheet>['buttons'] & { size?: 'sm' | 'md'; className?: string }) {
  return (
    <GlassButtonGroup orientation="vertical" size={size} aria-label="地图控制" className={cn('absolute overflow-hidden rounded-xl', className)}>
      <GlassButtonGroupItem aria-label="向左旋转" aria-keyshortcuts="E" className="rounded-none" onClick={() => onTurn(-1)}>
        <HugeiconsIcon icon={RotateLeft01Icon} />
      </GlassButtonGroupItem>
      <GlassButtonGroupItem aria-label="向右旋转" aria-keyshortcuts="Q" className="rounded-none" onClick={() => onTurn(1)}>
        <HugeiconsIcon icon={RotateRight01Icon} />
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

/** The whole map, over all of the screen, with nothing round it. */
export function WholeMap({ play }: { play: Play }) {
  return (
    <GlassDialogContent className="block h-dvh max-h-none w-screen max-w-none overflow-hidden rounded-none bg-slate-950 p-0 ring-0 sm:max-w-none landscape-phone:p-0">
      <GlassDialogTitle className="sr-only">地图</GlassDialogTitle>
      <Sheet play={play} />
    </GlassDialogContent>
  )
}

/** The map itself: dragged, and zoomed by the wheel or by two fingers. */
function Sheet({ play }: { play: Play }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    play.isMapOpen = true
    return () => void (play.isMapOpen = false)
  }, [play])
  const { spin, hears, buttons } = useMapSheet(play, canvas, { arrowPx: 10 })
  // Q and E turn it as they turn the camera, for as long as they are held.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const way = e.code === 'KeyQ' ? 1 : e.code === 'KeyE' ? -1 : 0
      if (way && !e.ctrlKey && !e.metaKey && !e.altKey) spin(e.type === 'keydown' ? way : 0)
    }
    const stop = () => spin(0)
    addEventListener('keydown', onKey)
    addEventListener('keyup', onKey)
    addEventListener('blur', stop)
    return () => (removeEventListener('keydown', onKey), removeEventListener('keyup', onKey), removeEventListener('blur', stop))
  }, [])

  return (
    <>
      <canvas ref={canvas} className="block size-full cursor-grab touch-none select-none active:cursor-grabbing" {...hears} />
      {/* (Bare, over any colour of the map: edged as the names on it are.) */}
      <GlassDialogClose
        data-head-close=""
        aria-label="关闭"
        className="absolute top-[max(8px,env(safe-area-inset-top))] right-[max(8px,env(safe-area-inset-right))] h-12 w-12 !bg-transparent !px-0 text-white [filter:drop-shadow(0_0_1.5px_#0f172a)_drop-shadow(0_0_1.5px_#0f172a)] focus-visible:!border-transparent focus-visible:!ring-0"
      >
        <HugeiconsIcon icon={Cancel01Icon} className="size-7" />
      </GlassDialogClose>
      <MapButtons {...buttons} className="right-[max(12px,env(safe-area-inset-right))] bottom-[max(12px,env(safe-area-inset-bottom))]" />
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="absolute bottom-[max(12px,env(safe-area-inset-bottom))] left-[max(12px,env(safe-area-inset-left))] rounded-lg bg-slate-950/70 px-2 py-1 text-[11px] leading-4 text-white">
        © OpenStreetMap contributors
      </a>
    </>
  )
}
