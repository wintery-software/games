import type { ReactNode } from 'react'
import { HandPointingRight01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'

import { CookDialog, Rest, StoreDialog } from '@/components/WeatHome'
import { ACCENT } from '@/components/accent'
import { GlassButton, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/kit'
import { ShopPanel } from '@/components/WeatShop'
import { SITE_PANELS } from '@/components/WeatSites'
import type { GearKind } from '@/weat/gear'
import type { Own } from '@/weat/net'
import type { Play } from '@/weat/play'
import type { Fixture } from '@/weat/rooms'

// What there is to do with the things in the rooms behind the map's doors (weat/rooms.ts), on the screen: the button
// that shows as one comes to a thing, and its panel. Each kind of room has its panels in a file of its own.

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
 * By a fixture's `does`. A `dialog` is all of a GlassDialogContent, open from the button to its close; one `beside`
 * the controls is there as long as one is at the thing, and the button only asks (with nothing) of it.
 */
export type Panel = { is: 'dialog' | 'beside'; View: (props: PanelProps) => ReactNode }

export const PANELS: Record<string, Panel> = {
  ...SITE_PANELS,
  shop: { is: 'dialog', View: ShopPanel },
  cupboard: { is: 'dialog', View: StoreDialog },
  fridge: { is: 'dialog', View: StoreDialog },
  dress: { is: 'dialog', View: StoreDialog },
  cook: { is: 'dialog', View: CookDialog },
  sleep: { is: 'beside', View: Rest },
}

/** Uses the thing one is at. */
export function UseButton({ near, onUse, className }: { near: Fixture; onUse: () => void; className?: string }) {
  return (
    <GlassButton size="lg" material="tinted" aria-label={near.name} aria-keyshortcuts="F" className={cn('w-12 !px-0', ACCENT, className)} onClick={onUse}>
      <HugeiconsIcon icon={HandPointingRight01Icon} />
    </GlassButton>
  )
}

/** The first time at a building of flats: whether to live there. */
export function ClaimDialog({ name, onClaim, onClose }: { name: string | null; onClaim: () => void; onClose: () => void }) {
  return (
    <GlassDialog open={!!name} onOpenChange={(on) => !on && onClose()}>
      <GlassDialogContent className="w-[min(92vw,400px)]">
        <div>
          <GlassDialogTitle>认领公寓</GlassDialogTitle>
          <GlassDialogDescription>{name}</GlassDialogDescription>
        </div>
        <p className="text-[15px] leading-6">认领后即为您唯一的家，可从任意公寓的入口或车库进入。</p>
        <GlassDialogFooter>
          <GlassDialogClose>取消</GlassDialogClose>
          <GlassButton size="md" material="tinted" className={ACCENT} onClick={onClaim}>
            认领
          </GlassButton>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
