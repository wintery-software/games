import { useEffect, useRef } from 'react'

import { DEMOS, type StartStep } from '@/flash/demos'
import { KEYS, shellOf, swfOf, type Game } from '@/flash/games'
import { loadRuffle } from '@/flash/ruffle'
import { resumeIn } from '@/flash/save'
import { shellIn } from '@/flash/shell'
import { sceneReady } from '@/layouts/curtain'

// A Flash game playing itself (flash/demos.ts) where the Flash room's menu shows its scene, for filming
// (scripts/film.mjs): upright, in the band between the menu's tiles and its words; on a wide screen, as
// tall as the screen at its right. Take `take` starts on a level of its own (or from the title, by the demo's
// steps) and plays its own game.

/** The band a phone held upright keeps for the scene: from the tiles' foot to the words' top (shares of its height). */
const BAND = { top: 0.1625, bottom: 0.7656 }

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** A seeded random number in [0, 1), the same each time for one take. */
function randomOf(seed: number) {
  let s = seed
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
}

/** A step of a demo's way into play (flash/demos.ts): a click is the mouse's, on the game's picture, where the stage's point is drawn. */
async function stepIn(player: HTMLElement, game: Game, step: StartStep, press: (code: string, isDown: boolean) => void): Promise<void> {
  if ('wait' in step) return void (await wait(step.wait))
  if ('key' in step) {
    press(step.key, true)
    await wait(90)
    return press(step.key, false)
  }
  if ('hold' in step) {
    press(step.hold[0], true)
    await wait(step.hold[1])
    return press(step.hold[0], false)
  }
  const canvas = player.shadowRoot?.querySelector('canvas') ?? player
  const r = canvas.getBoundingClientRect()
  const s = Math.min(r.width / game.width, r.height / game.height)
  const clientX = r.left + (r.width - game.width * s) / 2 + step.click[0] * s
  const clientY = r.top + (r.height - game.height * s) / 2 + step.click[1] * s
  for (const type of ['pointermove', 'pointerdown', 'pointerup']) {
    canvas.dispatchEvent(new PointerEvent(type, { clientX, clientY, bubbles: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerdown' ? 1 : 0 }))
    await wait(50)
  }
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
      const press = (code: string, isDown: boolean) => player.dispatchEvent(new KeyboardEvent(isDown ? 'keydown' : 'keyup', { ...KEYS[code], bubbles: true, cancelable: true }))
      if (game.save && demo.levels) {
        // The game in, at its title: then on to the take's level, as its kept progress would be taken up.
        while (live && shellIn(player)?.shellGet('_level1._currentframe') !== game.save.title) await wait(100)
        await wait(500)
        await resumeIn(shellIn(player)!, game.save, { level: demo.levels[(take - 1) % demo.levels.length], values: {} })
        player.focus({ preventScroll: true })
      } else {
        player.focus({ preventScroll: true })
        for (const step of demo.start ?? []) {
          if (!live) return
          await stepIn(player, game, step, press)
        }
      }
      const shell = shellIn(player)!
      await wait(demo.settleMs)
      if (!live) return
      stop = demo.play(shell, press, randomOf(take * 7919), (x, y) => stepIn(player, game, { click: [x, y] }, press))
      sceneReady(player)
    })
    return () => {
      live = false
      stop()
    }
  }, [game, take])

  return <div ref={box} className="absolute" />
}
