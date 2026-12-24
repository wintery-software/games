import { type ReactNode, useLayoutEffect, useRef } from 'react'

import { CookDialog, StoreDialog } from '@/components/WeatHome'
import { ForgeDialog } from '@/components/WeatForge'
import { ACCENT } from '@/components/accent'
import { GlassButton, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/kit'
import { Coins } from '@/components/WeatCoins'
import { ShopPanel } from '@/components/WeatShop'
import { SITE_PANELS } from '@/components/WeatSites'
import { t } from '@/i18n'
import type { GearKind } from '@/weat/gear'
import type { Own } from '@/weat/net'
import type { Play } from '@/weat/play'
import type { Fixture } from '@/weat/rooms'
import { doingName, placeName, thingName } from '@/weat/say'
import { KEY, PANEL_SMALL, VALUE } from '@/weat/style'

// What there is to do with the things in the rooms behind the map's doors (weat/rooms.ts), on the screen: the menu
// round a thing, and its panel. Each kind of room has its panels in a file of its own.

export type PanelProps = {
  fixture: Fixture
  own: Own
  play: Play
  /** What the thing last had to show (`show` of weat/roomActs.ts); undefined: nothing yet. */
  shows: unknown
  /** Asks something of it: its act on the server hears it. */
  ask: (what?: Record<string, unknown>) => void
  onClose: () => void
  pictureOf: (kind: GearKind) => string | undefined
}
/**
 * By a fixture's `does`. A `dialog` is all of a GlassDialogContent, open from when the thing is put to use to its close;
 * one `beside` the thing is there as long as one is at it.
 */
export type Panel = { is: 'dialog' | 'beside'; View: (props: PanelProps) => ReactNode }

export const PANELS: Record<string, Panel> = {
  ...SITE_PANELS,
  shop: { is: 'dialog', View: ShopPanel },
  cupboard: { is: 'dialog', View: StoreDialog },
  fridge: { is: 'dialog', View: StoreDialog },
  dress: { is: 'dialog', View: StoreDialog },
  cook: { is: 'dialog', View: CookDialog },
  forge: { is: 'dialog', View: ForgeDialog },
}

/** Something that stands on the screen at a thing in the room, and goes with it: laid out about the thing's middle (play.ts keeps all of it on the screen). */
export function AtThing({ play, thing, children }: { play: Play; thing: string; children: ReactNode }) {
  const at = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => play.pin(at.current!, thing), [play, thing])
  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      <div ref={at} className="absolute top-0 left-0 w-max">
        {children}
      </div>
    </div>
  )
}

/** How far from a thing's middle what there is to do with it stands (px), and how long after each the next one comes (ms). */
const RING_PX = 40
const RING_EACH_MS = 35
/** In a list: how far under it the first is, and from one to the next (a finger finds each). */
const LIST_PX = 20
const LIST_EACH_PX = 48
/** Where each stands, of so many: from the right, round under the thing, to the left (its name is over it); more than three go on up both sides. */
const ringAt = (i: number, n: number) => {
  const over = n > 3 ? Math.PI / 5 : 0
  return n === 1 ? 0 : -over + (i / (n - 1)) * (Math.PI + over * 2)
}

/** Small, its words as large as the thing's name, so that little of the room is behind it; a finger finds it 8 px round it too (48 px high). */
const FINGER = "relative pointer-coarse:before:absolute pointer-coarse:before:-inset-2 pointer-coarse:before:content-['']"

/** What there is to do with a thing, in a ring round it. `isKeyed`: with the key that does each (a number does the first too). */
export function ThingMenu({ play, thing, isKeyed }: { play: Play; thing: Fixture; isKeyed: boolean }) {
  const doings = play.doingsWith(thing)
  /** (A tap that opened the menu ends in a click on whatever has come under the finger: only what is pressed anew is meant.) */
  const isPressed = useRef(false)
  /** (Those with coins to them have long names: one under another.) */
  const isList = doings.some((doing) => doing.coins)
  return (
    <AtThing play={play} thing={thing.id}>
      {doings.map((doing, i) => {
        const angle = ringAt(i, doings.length)
        const [x, y] = [Math.cos(angle), Math.sin(angle)]
        return (
          // (Each reaches outward from the ring: its near side is on it. A press on one that is off goes no farther, to the world.)
          <div key={doingName(doing)} role="group" aria-label={thingName(thing)} className="pointer-events-auto absolute" style={{ transform: isList ? `translate(-50%, ${LIST_PX + i * LIST_EACH_PX}px)` : `translate(${x * RING_PX}px, ${y * RING_PX}px) translate(${(x - 1) * 50}%, ${(y - 1) * 50}%)` }}>
            <GlassButton
              size="sm"
              material={i ? 'clear' : 'tinted'}
              className={`${i ? '' : ACCENT} ${FINGER} pointer-events-auto gap-1.5 px-3 text-[13px] shadow-lg transition-[opacity,scale] duration-200 ease-out starting:scale-75 starting:opacity-0 motion-reduce:transition-none`}
              disabled={doing.isOff}
              style={{ transitionDelay: `${i * RING_EACH_MS}ms` }}
              aria-keyshortcuts={i ? `${i + 1}` : 'F 1'}
              onPointerDown={() => void (isPressed.current = true)}
              onClick={(e) => (isPressed.current || !e.detail) && play.do(thing, doing)}
            >
              {doingName(doing)}
              {!!(doing.coins ?? doing.price) && <Coins n={(doing.coins ?? doing.price)!} />}
              {isKeyed && <kbd className={KEY}>{i ? i + 1 : 'F'}</kbd>}
            </GlassButton>
          </div>
        )
      })}
    </AtThing>
  )
}

/** The first time at a building of flats: whether to live there. */
export function ClaimDialog({ place, onClaim, onClose }: { /** The place's id. */ place: string | null; onClaim: () => void; onClose: () => void }) {
  return (
    <GlassDialog data-window="claim" open={!!place} onOpenChange={(on) => !on && onClose()}>
      <GlassDialogContent className={PANEL_SMALL}>
        <div>
          <GlassDialogTitle>{t('weat.claim.title')}</GlassDialogTitle>
          <GlassDialogDescription className={VALUE}>{place && placeName(place)}</GlassDialogDescription>
        </div>
        <p className="text-[15px] leading-6">{t.rich('weat.claim.text', { br: () => <br /> })}</p>
        <GlassDialogFooter>
          <GlassDialogClose>{t('shared.do.cancel')}</GlassDialogClose>
          <GlassButton size="md" material="tinted" className={ACCENT} onClick={onClaim}>
            {t('weat.claim.claim')}
          </GlassButton>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
