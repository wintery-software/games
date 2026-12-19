import { useCallback, useEffect, useRef, useState } from 'react'

import { FlashButtons, FlashStick, type Press } from '@/components/FlashPad'
import GameBase from '@/components/GameBase'
import { useLandscapePhone } from '@/components/layout'
import { go } from '@/components/nav'
import { useCoarse } from '@/components/useCoarse'
import { useSettings } from '@/components/useSettings'
import { gameOf, swfOf, type Game } from '@/flash/games'
import { loadRuffle, type RuffleElement } from '@/flash/ruffle'
import { sceneReady } from '@/layouts/curtain'

// A Flash game's screen: the original SWF played in Ruffle (flash/ruffle.ts), as large as the screen
// lets it be at its own shape. On a computer it is played with the keyboard and the mouse; on a phone
// the screen is touched as the mouse, and a stick and buttons stand in for the keys (FlashPad.tsx), at
// the foot held upright, held sideways the stick at the left and the buttons in the column at the right.

/** One of the Flash games, by its id (flash/games.json), as a screen for App. */
export function flashScreen(id: string) {
  const game = gameOf(id)
  return { default: () => <Flash game={game} /> }
}

/** Around the game's picture, clear of the bars (px). */
const MARGIN_PX = 8

function Flash({ game }: { game: Game }) {
  const [settings] = useSettings()
  const coarse = useCoarse()
  const sideways = useLandscapePhone()
  const box = useRef<HTMLDivElement>(null)
  const holder = useRef<HTMLDivElement>(null)
  const [player, setPlayer] = useState<RuffleElement | null>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)

  // The player, made once Ruffle is in, and the game loaded into it.
  useEffect(() => {
    let live = true
    let made: RuffleElement | null = null
    void loadRuffle().then((ruffle) => {
      if (!live || !holder.current) return
      made = ruffle.createPlayer()
      made.className = 'block size-full'
      // (Never focused from here: Ruffle then hears no keys until the game is clicked.)
      made.addEventListener('loadeddata', () => sceneReady(made!), { once: true })
      holder.current.append(made)
      void made.ruffle().load({ url: swfOf(game) })
      setPlayer(made)
    })
    return () => {
      live = false
      made?.remove()
    }
  }, [game])

  // As loud as the player's sound effects are set (on or off): a Flash game's sound is all one.
  useEffect(() => {
    if (player) player.ruffle().volume = settings.effects ? 1 : 0
  }, [player, settings.effects])

  // The largest picture of the game's own shape that fits the room it has.
  useEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => {
      const w = el.clientWidth - 2 * MARGIN_PX
      const h = el.clientHeight - 2 * MARGIN_PX
      const scale = Math.max(0, Math.min(w / game.width, h / game.height))
      setSize({ w: Math.floor(game.width * scale), h: Math.floor(game.height * scale) })
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [game])

  // A key held down or let go, sent to the game as the keyboard would send it.
  const press = useCallback<Press>(
    (key, isDown) => {
      player?.dispatchEvent(new KeyboardEvent(isDown ? 'keydown' : 'keyup', { ...key, bubbles: true, cancelable: true }))
    },
    [player],
  )

  const isPad = coarse
  const stick = <FlashStick stick={game.stick} press={press} />
  const buttons = <FlashButtons buttons={game.buttons} press={press} />
  return (
    <GameBase
      inGame={{ quit: () => go('/flash/'), away: false }}
      bottomLeft={isPad ? { upright: stick, sideways: null } : undefined}
      bottomRight={isPad ? { upright: <div className="flex items-center gap-3">{buttons}</div>, sideways: <div className="flex flex-col items-center gap-3">{buttons}</div> } : undefined}
    >
      {/* Between the bars: held sideways, the column at the left and the one at the right; else the bar and the foot. */}
      <div
        className="fixed flex"
        style={
          sideways
            ? { top: 0, bottom: 0, left: 'var(--side)', right: isPad ? 'var(--end)' : 0 }
            : { top: 'var(--bar)', bottom: 'var(--foot, 0px)', left: 0, right: 0 }
        }
      >
        {/* Held sideways, the stick under the left thumb, at the foot of its own column. */}
        {isPad && sideways && <div className="flex shrink-0 items-end pb-[max(12px,env(safe-area-inset-bottom))] pl-3">{stick}</div>}
        <div ref={box} className="grid min-w-0 flex-1 place-items-center">
          <div ref={holder} className="overflow-hidden bg-black" style={size ? { width: size.w, height: size.h } : { visibility: 'hidden' }} />
        </div>
      </div>
    </GameBase>
  )
}
