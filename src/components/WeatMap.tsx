import { type ReactNode, useEffect, useRef } from 'react'
import { TriangleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassButton, GlassCard, GlassDialogClose, GlassDialogContent, GlassDialogTitle } from '@/components/kit'
import { useMap, useMapSheet } from '@/components/useWeatMap'
import { cn } from '@/lib/utils'
import { toLatLon } from '@/weat/geo'
import { mapTurnOf, NORTH_UP, northOnMap } from '@/weat/map'
import type { Play } from '@/weat/play'

// Weat's map: a small one, always in the corner, of what is round the player; and the whole of it, opened from there,
// to drag and to zoom. Both show the picture the game keeps of the area (weat/map.ts): the small one turned as the
// camera is, with a compass that turns it back; the whole one with north up.

/** How much is seen on the small map: CSS pixels to a metre; and on the whole one as it opens, at least. */
const SMALL_SCALE = 1.1
const OPEN_SCALE = 0.5
/** The player's latitude and longitude to so many digits: a cell, a metre, is told from the next. */
const PLACE_DIGITS = 5

/** What is round the player; pressed, the whole map opens. At its corner the compass: pressed, the camera turns back to north (`onNorth`; none, no compass). Under it, where the player is, and `children`. */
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
      {/* (On one line under the large map, on two under a phone's; clear of the compass.) */}
      <div className="pointer-events-none absolute top-full right-0 mt-1.5 flex w-full flex-col items-end gap-1.5">
        <p className="flex max-w-[calc(100%-28px)] flex-wrap justify-end gap-x-1.5 rounded-lg bg-slate-950/70 px-1.5 py-0.5 font-mono text-[11px] leading-4 text-white">
          <span ref={lat} />
          <span ref={lon} />
        </p>
        {children}
      </div>
    </div>
  )
}

function write(el: HTMLElement | null, text: string) {
  if (el && el.textContent !== text) el.textContent = text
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
  useEffect(() => {
    play.isMapOpen = true
    return () => void (play.isMapOpen = false)
  }, [play])
  const { goTo, hears } = useMapSheet(play, canvas, { turn: NORTH_UP, openScale: OPEN_SCALE, arrowPx: 10 })

  return (
    <>
      <canvas ref={canvas} className="block size-full cursor-grab touch-none select-none active:cursor-grabbing" {...hears} />
      <GlassDialogClose className="absolute top-3 right-3">关闭</GlassDialogClose>
      <GlassButton className="absolute right-3 bottom-3" onClick={() => goTo(null)}>
        我的位置
      </GlassButton>
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="absolute bottom-3 left-3 rounded-full bg-slate-950/70 px-2 py-1 text-[11px] leading-4 text-white">
        © OpenStreetMap contributors
      </a>
    </>
  )
}
