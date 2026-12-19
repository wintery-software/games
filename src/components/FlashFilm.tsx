import { useEffect, useRef } from 'react'

import { DEMOS } from '@/flash/demos'
import { KEYS, shellOf, swfOf, type Game } from '@/flash/games'
import { loadRuffle } from '@/flash/ruffle'
import { resumeIn } from '@/flash/save'
import { shellIn } from '@/flash/shell'
import { sceneReady } from '@/layouts/curtain'

// A Flash game playing itself (flash/demos.ts) where the Flash room's menu shows its scene, for filming
// (scripts/film.mjs): upright, in the band between the menu's tiles and its words; on a wide screen, as
// tall as the screen at its right. Take `take` starts on a level of its own and plays its own game.

/** The band a phone held upright keeps for the scene: from the tiles' foot to the words' top (shares of its height). */
const BAND = { top: 0.1625, bottom: 0.7656 }

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** A seeded random number in [0, 1), the same each time for one take. */
function randomOf(seed: number) {
  let s = seed
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
}

export default function FlashFilm({ game, take }: { game: Game; take: number }) {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = box.current!
    const W = innerWidth
    const H = innerHeight
    if (H > W) {
      const top = H * BAND.top
      const room = H * (BAND.bottom - BAND.top)
      const s = Math.min(W / game.width, room / game.height)
      Object.assign(el.style, { width: `${game.width * s}px`, height: `${game.height * s}px`, left: `${(W - game.width * s) / 2}px`, top: `${top + (room - game.height * s) / 2}px` })
    } else {
      const s = Math.min(W / game.width, H / game.height)
      Object.assign(el.style, { width: `${game.width * s}px`, height: `${game.height * s}px`, left: `${W - game.width * s}px`, top: `${(H - game.height * s) / 2}px` })
    }

    const demo = DEMOS[game.id]
    let stop = () => {}
    let live = true
    void loadRuffle().then(async (ruffle) => {
      const player = ruffle.createPlayer()
      player.className = 'block size-full'
      el.append(player)
      await player.ruffle().load({ url: shellOf(game), parameters: { game: swfOf(game) } })
      player.ruffle().volume = 0
      // The game in, at its title: then on to the take's level, as its kept progress would be taken up.
      while (live && shellIn(player)?.shellGet('_level1._currentframe') !== game.save!.title) await wait(100)
      const shell = shellIn(player)!
      await wait(500)
      await resumeIn(shell, game.save!, { level: demo.levels[(take - 1) % demo.levels.length], values: {} })
      player.focus({ preventScroll: true })
      await wait(demo.settleMs)
      if (!live) return
      const press = (code: string, isDown: boolean) => player.dispatchEvent(new KeyboardEvent(isDown ? 'keydown' : 'keyup', { ...KEYS[code], bubbles: true, cancelable: true }))
      stop = demo.play(shell, press, randomOf(take * 7919))
      sceneReady(player)
    })
    return () => {
      live = false
      stop()
    }
  }, [game, take])

  return <div ref={box} className="absolute" />
}
