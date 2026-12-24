import { type RefObject, useEffect, useRef, useState } from 'react'
import { cn } from 'cn'

import { useDock } from '@/components/FloatingWindow'
import { t, useLocale } from '@/i18n'
import { BUST_H, BUST_W, living, type Server } from '@/weat/bust'
import { bagOf } from '@/weat/mutter'
import type { Play } from '@/weat/play'
import type { Fixture } from '@/weat/rooms'
import type { Muttered } from '@/weat/sound'
import { GROUND } from '@/weat/style'
import { grumblesBy, type Role } from '@/weat/tips'

// Whoever serves at an open window, beside it (bust.ts): alive, nodding as they are heard, and now and then muttering
// something to themselves (tips.ts), in a bubble over them and without a word to be heard (mutter.ts). Drawn only as
// another of their pictures is due, and only while the window is open.

/** How often it is looked at which picture is due (ms). */
const LOOK_MS = 80
/** They first mutter after so long, somewhere between, and again after so long (s); never sooner after saying something else. */
const FIRST_S = [6, 12] as const
const AGAIN_S = [22, 45] as const
const AFTER_SAID_S = 5
/** A line is there to be read for so long, and longer for each letter of it (s). */
const READ_S = 2.5
const LETTER_S = { wide: 0.14, narrow: 0.05 }
const readFor = (text: string) => READ_S + text.length * (/[぀-鿿가-힯]/.test(text) ? LETTER_S.wide : LETTER_S.narrow)
const between = ([least, most]: readonly [number, number]) => least + Math.random() * (most - least)

/** (Kept for the page: whoever is come back to goes on with what they have not said yet.) */
const bags = new Map<string, { n: number; draw: () => number }>()
function nextGrumble(role: Role, lines: readonly string[]) {
  let bag = bags.get(role)
  if (bag?.n !== lines.length) bags.set(role, (bag = { n: lines.length, draw: bagOf(lines.length, Math.random) }))
  return lines[bag.draw()]
}

/** (Under a shop's window, `--window-least`, a lower phone has no room for them over the hotbar.) */
const NO_ROOM = '[@media(max-height:780px)]:hidden'

/** Whoever is told what anyone says (`on`), and what was said last, and when (ms): a greeting comes a moment before the window it is said at. */
export type Heard = { on: ((who: string, how: Muttered) => void) | null; last: { who: string; how: Muttered; at: number } | null }
const JUST_SAID_MS = 500

/** `hears`: what anyone says. */
export function WeatBust({ play, server, thing, hears }: { play: Play; server: Server; thing: Fixture; hears: RefObject<Heard> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [said, setSaid] = useState<string | null>(null)
  const locale = useLocale()
  const dock = useDock()
  useEffect(() => {
    const images = play.bustOf(server)
    const g = canvas.current!.getContext('2d')!
    const life = living()
    const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches
    const nowS = () => performance.now() / 1000
    let shown = -1
    let grumbleAt = nowS() + between(FIRST_S)
    let silentAt = Infinity
    const look = () => {
      const now = nowS()
      const frame = isStill ? 0 : life.frameAt(now)
      if (frame !== shown) g.putImageData(images[(shown = frame)], 0, 0)
      if (now >= silentAt) (silentAt = Infinity), setSaid(null)
      if (now < grumbleAt) return
      const lines = grumblesBy(server.role, locale)
      grumbleAt = now + between(AGAIN_S)
      if (!lines.length) return
      const text = nextGrumble(server.role, lines)
      silentAt = now + readFor(text)
      setSaid(text)
      play.grumble(server, thing, text)
    }
    look()
    const timer = setInterval(look, LOOK_MS)
    const heard = hears.current
    heard.on = (who, { n, mood }) => {
      if (who !== server.id) return
      life.speak(nowS(), n, mood === 'refuses')
      grumbleAt = Math.max(grumbleAt, nowS() + AFTER_SAID_S)
    }
    if (heard.last && performance.now() - heard.last.at < JUST_SAID_MS) heard.on(heard.last.who, heard.last.how)
    return () => {
      clearInterval(timer)
      heard.on = null
    }
  }, [play, server, thing, hears, locale])
  return (
    <div className={cn(dock ? 'pointer-events-none absolute flex gap-2' : 'relative order-first self-end', dock === 'top' && 'top-full left-0 mt-2 max-w-full items-start', dock === 'top' && thing.does === 'shop' && NO_ROOM, dock === 'right' && 'top-0 right-full mr-2 w-[124px] flex-col items-end')}>
      <div data-window-grip="" className={cn(GROUND, 'shrink-0 p-1', !dock && 'cursor-grab')}>
        <canvas ref={canvas} width={BUST_W} height={BUST_H} role="img" aria-label={t(NAMES[server.role])} className={cn('block [image-rendering:pixelated]', dock ? 'h-24 w-18' : 'h-48 w-36')} />
      </div>
      {said && <p className={cn(GROUND, 'px-2.5 py-1.5 text-[13px] leading-[18px] text-pretty', !dock && 'pixel-tail absolute inset-x-0 bottom-full mb-2')}>{said}</p>}
    </div>
  )
}
const NAMES = {
  clerk: 'weat.thing.clerk',
  guns: 'weat.thing.clerk',
  soldier: 'weat.thing.supplies',
  doctor: 'weat.thing.doctor',
  power: 'weat.thing.engineerPower',
  comms: 'weat.thing.engineerComms',
  network: 'weat.thing.engineerNetwork',
  training: 'weat.thing.engineerTraining',
} as const satisfies Record<Role, string>
