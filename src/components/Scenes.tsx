import { createContext, useContext, useEffect, useRef, useState } from 'react'

import { Front } from '@/components/Bar'
import { GAMES } from '@/flash/games'
import { hideAmbient } from '@/layouts/ambient'

// The scenes behind the menus (ConsoleMenu.tsx), made once for the whole visit and kept: every menu
// plays the same pool hall and card room, so going from one menu to another, or back from a game,
// never loads one again. The menu in front says which plays; the rest are kept, still. Each is a film
// of the game's own 3D picture (SceneFilm), not drawn live: a phone plays a film for next to nothing,
// and keeps its graphics for the glass over it.

/** A scene a menu can have behind it: a game's own, or a Flash game (flash/<its id>) playing itself. */
export type Scene = 'pool' | 'blackjack' | 'doudizhu' | 'anycube' | 'weat' | `flash/${string}`

const ALL: Scene[] = ['pool', 'blackjack', 'doudizhu', 'anycube', 'weat', ...GAMES.map((g) => `flash/${g.id}` as const)]

export type SceneWish = { scene: Scene; resting: boolean } | null

/** Set by the menu in front (useScene). */
export const SceneSet = createContext<(wish: SceneWish) => void>(() => {})

/** Plays `scene` behind this menu while it is in front; `resting`: kept still (something is being opened). */
export function useScene(scene: Scene, resting: boolean) {
  const set = useContext(SceneSet)
  const front = useContext(Front)
  useEffect(() => {
    if (front) set({ scene, resting })
  }, [front, scene, resting, set])
}

/** Which way the screen is: each film is made for one. */
type Shape = 'portrait' | 'landscape'

const shapeNow = (): Shape => (matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape')

/**
 * Where the films are (the R2 bucket behind media.wintery.io: scripts/upload-films.mjs; each upload a
 * new numbered folder, as the files are kept by every cache for good), and how many takes of each
 * scene: a game of its own each (scripts/film.mjs). From another origin, so asked for with CORS: the
 * glass repaints what is behind it, and a picture from elsewhere without it could not be read.
 */
const FILMS = 'https://media.wintery.io/films/5'
const TAKES = 3
/** A scene whose films are the site's own files, one take, not (yet) with the others: its path, before the shape. */
const OWN: Partial<Record<Scene, string>> = { weat: '/scenes/weat' }
/** The take each scene plays on this visit, one picked at random. */
const takes = new Map<Scene, number>()
const takeOf = (scene: Scene) => {
  if (!takes.has(scene)) takes.set(scene, 1 + Math.floor(Math.random() * TAKES))
  return takes.get(scene)!
}

/**
 * A scene as a film: the game's own 3D picture, filmed frame by frame from the engine and looped
 * (FILMS, a take picked at random for the visit). Its first frame shows as a picture from the start, and the film comes over it only
 * once it plays; where a browser does not play it, that picture stays.
 */
function SceneFilm({ scene, shape, on, onDrawn }: { scene: Scene; shape: Shape; on: boolean; onDrawn: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  // A picture that could not be had is not shown at all (no browser's sign for a missing picture), and
  // the page goes on without it: the screen's own colour is there instead.
  const [missing, setMissing] = useState(false)
  const name = OWN[scene] ? `${OWN[scene]}-${shape}` : `${FILMS}/${scene}-${shape}-${takeOf(scene)}`

  useEffect(() => {
    const v = video.current!
    // Muted before anything, as the browsers allow only muted films to play by themselves.
    v.muted = v.defaultMuted = true
    if (!on) return void v.pause()
    v.play().catch(() => {})
  }, [on, name])

  // The table on the right of a wide screen: what is cut from a screen narrower than the film is cut on the left.
  const fit = `absolute inset-0 size-full object-cover ${shape === 'landscape' ? 'object-right' : 'object-center'}`
  return (
    <>
      <img
        src={`${name}.jpg`}
        crossOrigin="anonymous"
        alt=""
        draggable={false}
        onLoad={onDrawn}
        onError={() => {
          setMissing(true)
          onDrawn()
        }}
        className={`${fit} ${missing ? 'invisible' : ''}`}
      />
      <video
        ref={video}
        src={`${name}.mp4`}
        crossOrigin="anonymous"
        muted
        loop
        playsInline
        preload="auto"
        disablePictureInPicture
        onPlaying={() => setPlaying(true)}
        className={`${fit} transition-opacity duration-300 ${playing ? 'opacity-100' : 'opacity-0'}`}
      />
    </>
  )
}

/**
 * Every scene, behind the screens. `shown`: the one to play (none under a game); the others are kept
 * still, out of sight. `onDrawn` once every scene's first picture is in.
 */
export function Scenes({ shown, onDrawn }: { shown: SceneWish; onDrawn?: () => void }) {
  // Known once in the browser (and again as the screen turns): which films, and whether they may move.
  const [shape, setShape] = useState<Shape | null>(null)
  const [still, setStill] = useState(false)
  const [drawn, setDrawn] = useState<ReadonlySet<Scene>>(new Set())
  const told = useRef(onDrawn)
  told.current = onDrawn

  useEffect(() => {
    const turned = matchMedia('(orientation: portrait)')
    const look = () => setShape(shapeNow())
    look()
    setStill(matchMedia('(prefers-reduced-motion: reduce)').matches)
    turned.addEventListener('change', look)
    // The films fill the page: the page's glow away while they are up (layouts/ambient.ts).
    const glow = hideAmbient()
    return () => {
      turned.removeEventListener('change', look)
      glow()
    }
  }, [])

  const all = drawn.size === ALL.length
  useEffect(() => {
    if (all) told.current?.()
  }, [all])

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0">
      {shape &&
        ALL.map((s) => {
          const front = shown?.scene === s
          return (
            <div key={s} data-scene={s} className={`absolute inset-0 transition-opacity duration-700 ${front ? 'opacity-100' : 'opacity-0'}`}>
              <SceneFilm key={shape} scene={s} shape={shape} on={front && !shown.resting && !still} onDrawn={() => setDrawn((d) => new Set(d).add(s))} />
            </div>
          )
        })}
    </div>
  )
}
