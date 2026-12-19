import { useEffect } from 'react'

import DoudizhuCanvas from '@/components/DoudizhuCanvas'
import BlackjackCanvas from '@/components/BlackjackCanvas'
import type { Scene } from '@/components/Scenes'
import EightBallCanvas from '@/components/EightBallCanvas'
import AnycubeCanvas from '@/components/AnycubeCanvas'
import FlashFilm from '@/components/FlashFilm'
import { gameOf } from '@/flash/games'

// The menus' scenes drawn live, as they stand behind the menus, for filming (scripts/film.mjs): the
// films the menus play (Scenes.tsx, public/films) are made from this page. On the dev server only.

/** Where the card room's camera keeps the table: right of the words on a wide screen, above them on a narrow one (CSS px). */
function heroInsets(w: number, h: number) {
  return w >= 1024 ? { top: h * 0.08, bottom: h * 0.06, left: w * 0.38 } : { top: 200, bottom: h * 0.4 }
}

export default function FilmStage({ scene }: { scene: Scene }) {
  // `?take=n`, read here: the page is built ahead, so it never sees the query.
  const take = Number(new URLSearchParams(location.search).get('take') ?? 1) || 1
  // Ready to film once the scene has drawn (layouts/curtain.ts).
  useEffect(() => {
    const ready = () => ((window as { __booted?: boolean }).__booted = true)
    addEventListener('scene-ready', ready, { once: true })
    return () => removeEventListener('scene-ready', ready)
  }, [])
  return (
    <div data-scene={scene} className="fixed inset-0">
      {scene.startsWith('flash/') ? (
        // A Flash game playing itself, where the Flash room's menu shows it.
        <FlashFilm game={gameOf(scene.slice('flash/'.length))} take={take} />
      ) : scene === 'pool' ? (
        // The pool hall over the whole window (EightBallCanvas's wide picture); the table where this box is.
        <div className="absolute top-[23%] left-[-16%] aspect-[16/9] w-[132%] sm:top-[14%] sm:left-[-6%] sm:w-[112%] lg:top-[7%] lg:right-[1%] lg:bottom-[9%] lg:left-[36%] lg:aspect-auto lg:w-auto">
          <EightBallCanvas mode="demo" wide sound={false} />
        </div>
      ) : scene === 'anycube' ? (
        // The board playing itself, right of the words on a wide screen, above them on a narrow one.
        <AnycubeCanvas demo insets={() => ({ left: 0, right: 0, ...heroInsets(innerWidth, innerHeight) })} />
      ) : scene === 'doudizhu' ? (
        // The dou dizhu table over the whole screen, from the first seat's place (its hand in the film too).
        <DoudizhuCanvas demo sound={false} seat={0} />
      ) : (
        // The card room's camera over the whole screen; the table to the right of the words.
        <BlackjackCanvas demo sound={false} insets={heroInsets} />
      )}
    </div>
  )
}
