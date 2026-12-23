import { useCallback, useEffect, useRef, useState } from 'react'

import GameBase from '@/components/GameBase'
import { useLandscapePhone } from '@/components/layout'
import { useForcedLook } from '@/components/look'
import { go } from '@/components/nav'
import { type PadZone, usePad } from '@/components/Pad'
import { useSettings } from '@/components/useSettings'
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassMenuItem,
  GlassMenuSeparator,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
} from '@/components/kit'
import { gameOf, KEYS, parentOf, shellOf, swfOf, type Game } from '@/flash/games'
import { loadRuffle, type RuffleElement } from '@/flash/ruffle'
import { useKeyChange } from '@/flash/keyChange'
import { placeIn, useFlashSave } from '@/flash/save'
import { useFlashSound } from '@/flash/sound'
import { ROOT, shellIn } from '@/flash/shell'
import { sceneReady } from '@/layouts/curtain'
import type { PadHold } from '@/shared/pad'

// A Flash game's screen: the original SWF played in Ruffle (flash/ruffle.ts), as large as the screen
// lets it be at its own shape. On a computer it is played with the keyboard and the mouse; on a phone
// the screen is touched as the mouse, and the pad (Pad.tsx) stands in for the keys: each of its actions
// holds down the key games.json gives it.

/** One of the Flash games, by its id (flash/games.json), as a screen for App. */
export function flashScreen(id: string) {
  const game = gameOf(id)
  return { default: () => <Flash game={game} /> }
}

/** Around the game's picture, clear of the bars (px). */
const MARGIN_PX = 8
/** The stick's zone: upright, the share of the screen's width it takes from the left; held sideways, the share of its height above it. */
const ZONE_W_UPRIGHT = 0.55
const ZONE_TOP_SIDEWAYS = 0.3
/** After the game comes to its title, before a level picked in the menu is set up (ms). */
const TITLE_SETTLE_MS = 500

function Flash({ game }: { game: Game }) {
  // Always plain: the game's picture changes too fast for glass over it.
  useForcedLook('plain')
  const [settings] = useSettings()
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
      // (Never focused before Ruffle listens for it: it then hears no keys until the game is clicked.)
      made.addEventListener('loadeddata', () => sceneReady(made!), { once: true })
      holder.current.append(made)
      // In its shell, which loads the game itself (scripts/flash-shell.mjs; flash/save.ts).
      void made.ruffle().load({ url: shellOf(game), parameters: { game: swfOf(game) } })
      setPlayer(made)
    })
    return () => {
      live = false
      made?.remove()
    }
  }, [game])

  // Its music and effects, as the player's settings have them.
  useFlashSound(game, player, settings.music, settings.effects)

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

  // An action of the pad's held or let go: its key, sent to the game as the keyboard would send it.
  const onHold = useCallback<PadHold>(
    (action, isDown) => {
      const code = action !== 'run' && game.keyOf[action]
      if (!code || !player) return
      // Ruffle hears keys only while the player holds the page's focus, which a touch anywhere else
      // takes from it: the pad gives it back. (Ruffle is listening by then, so it sees the focus come.)
      if (isDown && document.activeElement !== player) player.focus({ preventScroll: true })
      player.dispatchEvent(new KeyboardEvent(isDown ? 'keydown' : 'keyup', { ...KEYS[code], bubbles: true, cancelable: true }))
    },
    [game, player],
  )
  // Where a thumb calls the stick up: upright, the lower left under the game's picture; held sideways, the lower
  // left between the side column and the picture.
  const stickColumn = useRef<HTMLDivElement>(null)
  const [zone, setZone] = useState<PadZone | null>(null)
  useEffect(() => {
    const el = holder.current
    if (!el || !size) return
    const find = () => {
      const picture = el.getBoundingClientRect()
      const column = stickColumn.current?.getBoundingClientRect()
      setZone(
        sideways
          ? column
            ? { left: column.left, top: innerHeight * ZONE_TOP_SIDEWAYS, right: Math.max(column.right, picture.left), bottom: innerHeight }
            : null
          : { left: 0, top: picture.bottom, right: innerWidth * ZONE_W_UPRIGHT, bottom: innerHeight },
      )
    }
    find()
    addEventListener('resize', find)
    return () => removeEventListener('resize', find)
  }, [size, sideways])
  const pad = usePad(game.pad, onHold, zone)
  const keyChange = useKeyChange(game, player)
  const save = useFlashSave(game, player)
  // The menu takes the keys' focus: given back to the game once the level is set up.
  const playFrom = (level?: number) => void save.resume(level).then(() => player?.focus({ preventScroll: true }))
  // A level picked in the Flash menu (?level=n): set up once the game waits at its title, a moment after it comes.
  const [picked] = useState(() => {
    const level = Number(new URLSearchParams(location.search).get('level'))
    return game.save && Number.isInteger(level) && level >= 1 && level <= game.save.levels ? level : null
  })
  useEffect(() => {
    const title = game.save?.title
    if (!picked || !title || !player) return
    history.replaceState(history.state, '', location.pathname)
    let live = true
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
    void (async () => {
      while (live && shellIn(player)?.shellGet(`${ROOT}._currentframe`) !== title) await wait(100)
      await wait(TITLE_SETTLE_MS)
      if (live) playFrom(picked)
    })()
    return () => {
      live = false
    }
    // (Once, when the game is made.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, player, picked])

  return (
    <GameBase
      inGame={{ quit: () => go(parentOf(game)), away: false }}
      music={!!game.music}
      report={{ kinds: game.save ? ['progress'] : [], about: () => placeIn(game, player, save.progress) }}
      bottomLeft={pad.bottomLeft}
      bottomRight={pad.bottomRight}
      menu={
        (pad.menu || game.save) && (
          <>
            {pad.menu}
            {game.save && (
              <>
                {pad.menu && <GlassMenuSeparator />}
                {save.progress && (
                  <GlassMenuItem value="resume" disabled={!save.isIn} onSelect={() => playFrom()}>
                    从第 {save.progress.level} 关继续
                  </GlassMenuItem>
                )}
                <GlassMenuSub>
                  <GlassMenuSubTrigger disabled={!save.isIn}>选择关卡</GlassMenuSubTrigger>
                  <GlassMenuSubContent className="max-h-[min(60vh,24rem)] overflow-y-auto">
                    {Array.from({ length: game.save.levels }, (_, i) => (
                      <GlassMenuItem key={i} value={`level-${i + 1}`} onSelect={() => playFrom(i + 1)}>
                        第 {i + 1} 关
                      </GlassMenuItem>
                    ))}
                  </GlassMenuSubContent>
                </GlassMenuSub>
              </>
            )}
          </>
        )
      }
    >
      {/* Between the bars: held sideways, the column at the left and the one at the right; else the bar and the foot. */}
      <div
        className="fixed flex"
        style={
          sideways
            ? { top: 0, bottom: 0, left: 'var(--side)', right: pad.bottomRight ? 'var(--end)' : 0 }
            : { top: 'var(--bar)', bottom: 'var(--foot, 0px)', left: 0, right: 0 }
        }
      >
        {/* Held sideways, the stick under the left thumb, at the foot of its own column. */}
        {pad.sidewaysStick && sideways && <div ref={stickColumn} className="flex shrink-0 items-end pb-[max(12px,env(safe-area-inset-bottom))] pl-3">{pad.sidewaysStick}</div>}
        <div ref={box} className="grid min-w-0 flex-1 place-items-center">
          <div ref={holder} className="overflow-hidden bg-black" style={size ? { width: size.w, height: size.h } : { visibility: 'hidden' }} />
        </div>
      </div>
      {/* The game's own key settings: a key changed there is one the pad no longer presses. */}
      <GlassDialog open={keyChange.isAsking} onOpenChange={(on) => !on && keyChange.agree()}>
        <GlassDialogContent className="w-[min(92vw,380px)]">
          <GlassDialogTitle>更改按键</GlassDialogTitle>
          <GlassDialogDescription>更改按键后，屏幕上的摇杆和按钮将无法使用。</GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>确定</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </GameBase>
  )
}
