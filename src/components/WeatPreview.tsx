import { type ReactNode, useEffect, useRef, useState } from 'react'
import { cn } from 'cn'

import { settingsNow } from '@/components/useSettings'
import { type Hearing, type Host, Play } from '@/weat/play'
import { fetchSounds, loadSounds, playSound, setVolume } from '@/weat/sound'
import { shadowsOf } from '@/weat/stage'

// The game itself, played in a part of a page beside it (the admin page's, as what is edited there is tried): the game's
// own picture, bodies and sounds (weat/play.ts), of a world that runs in this page alone (weat/preview/local.ts), so that
// nothing done in it is known to the world on the server. Loaded with all of the game's code: ask for it by `lazy`.

/** What the picture shows: so wide (m), turned so, and what is in its middle (null: the player). */
export type View = Parameters<Play['setView']>[0]

const nothing = () => {}
const DEAF: Hearing = {
  shown: nothing,
  opened: nothing,
  said: nothing,
  chat: nothing,
  sound: nothing,
  acoustics: nothing,
  around: nothing,
  say: nothing,
  engines: nothing,
  moved: nothing,
  loading: nothing,
  entered: nothing,
  outdated: nothing,
  riding: nothing,
  using: nothing,
  hurt: nothing,
  stamina: nothing,
  fell: nothing,
  falling: nothing,
  rising: nothing,
  tyres: nothing,
}

export function WeatPreview({
  hostOf,
  label,
  view,
  isLoud,
  onPlay,
  children,
  className,
}: {
  /** The world it is of, made as this is shown; `keys`: where the keys pressed for it are heard. */
  hostOf: (keys: HTMLElement) => Host
  label: string
  view: View
  /** Its sounds are heard, as loud as the game's. */
  isLoud: boolean
  /** The game once it is there to be played, and null as it goes. */
  onPlay?: (play: Play | null) => void
  /** Laid over the picture. */
  children?: ReactNode
  className?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const loaded = useRef<HTMLDivElement>(null)
  const [play, setPlay] = useState<Play | null>(null)
  const now = useRef({ isLoud, view, onPlay, hostOf })
  now.current = { isLoud, view, onPlay, hostOf }

  useEffect(() => {
    const el = box.current!
    const made = new Play(
      canvas.current!,
      words.current!,
      {
        ...DEAF,
        sound: (...heard) => {
          if (now.current.isLoud) playSound(...heard)
        },
        loading: (share) => loaded.current?.style.setProperty('translate', `${(share - 1) * 100}%`),
        entered: () => {
          made.setView(now.current.view)
          setPlay(made)
          now.current.onPlay?.(made)
        },
      },
      undefined,
      now.current.hostOf(el),
    )
    made.setPicture({ sharpness: 'medium', shadows: shadowsOf(null) })
    const fit = () => {
      if (!el.clientWidth) return
      made.resize(el.clientWidth, el.clientHeight)
      made.setView(now.current.view)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    const io = new IntersectionObserver(([{ isIntersecting }]) => (made.paused = !isIntersecting))
    io.observe(el)
    made.start()
    return () => {
      ro.disconnect()
      io.disconnect()
      now.current.onPlay?.(null)
      made.end()
    }
  }, [])

  const { wide, turn, look } = view
  useEffect(() => play?.setView(now.current.view), [play, wide, turn, look?.x, look?.z])
  useEffect(() => {
    if (!isLoud) return
    setVolume(settingsNow().effectsVolume)
    fetchSounds()
    return loadSounds()
  }, [isLoud])

  const at = (e: React.PointerEvent | PointerEvent) => {
    const { left, top } = box.current!.getBoundingClientRect()
    return [e.clientX - left, e.clientY - top] as const
  }
  const isTouch = (e: React.PointerEvent) => e.pointerType === 'touch'
  return (
    <div className={cn('relative overflow-hidden rounded-2xl bg-muted', className)}>
      <div
        ref={box}
        role="application"
        aria-label={label}
        aria-busy={!play}
        tabIndex={0}
        className="weat absolute inset-0 touch-pan-y rounded-2xl outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          e.currentTarget.focus({ preventScroll: true })
          if (e.button) return play?.dragFrom(...at(e), e.button === 2)
          play?.pointerDown(e.pointerId, ...at(e), isTouch(e))
        }}
        onPointerMove={(e) => play?.pointerMove(e.pointerId, ...at(e), isTouch(e), e.buttons)}
        onPointerUp={(e) => play?.pointerUp(e.pointerId)}
        onPointerCancel={(e) => play?.pointerUp(e.pointerId, true)}
        onPointerLeave={() => play?.pointerOut()}
        onContextMenu={(e) => e.preventDefault()}
        onMouseDown={(e) => e.button === 1 && e.preventDefault()}
      >
        <canvas ref={canvas} className={cn('absolute top-0 left-0 max-w-none transition-opacity duration-300 [image-rendering:pixelated]', !play && 'opacity-0')} />
        <div ref={words} inert className="group/words pointer-events-none absolute inset-0 overflow-hidden" />
      </div>
      {!play && (
        <div role="progressbar" aria-label="加载" className="absolute inset-x-1/4 top-1/2 h-1 overflow-hidden rounded-full bg-input">
          <div ref={loaded} className="size-full -translate-x-full bg-primary" />
        </div>
      )}
      {children}
    </div>
  )
}
