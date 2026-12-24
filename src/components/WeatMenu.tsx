import { GlassButtonGroup, GlassButtonGroupItem, Tip } from '@/components/kit'
import { Due, FreePoints } from '@/components/WeatDetails'
import { keepNoFocus, placeLook, PLACES } from '@/components/weatPlace'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { MENU_ICONS } from '@/weat/menuIcons'
import type { Own } from '@/weat/net'
import { KEY } from '@/weat/style'

// Weat's menu: the ways to all of the player's screens, in one row (on a phone held sideways, two) in the corner at the lower right, as in an MMORPG;
// each a picture drawn for it (weat/menuIcons.ts). Its name, and its key, are in its tip.

const ENTRIES = {
  player: { name: 'weat.player.title', key: 'C' },
  pack: { name: 'weat.pack.title', key: 'B' },
  journal: { name: 'weat.journal.title', key: 'J' },
  codex: { name: 'weat.codex.title', key: 'K' },
  social: { name: 'weat.social.title', key: 'O' },
  settings: { name: 'shared.settings.title', key: undefined, touch: 'weat.hud.menu' },
} as const satisfies Partial<Record<keyof typeof MENU_ICONS, unknown>>
export type MenuEntry = keyof typeof ENTRIES
const ALL = Object.keys(ENTRIES) as MenuEntry[]

/** An entry's picture. */
export const MenuPicture = ({ of, className }: { of: MenuEntry; className?: string }) => <img src={MENU_ICONS[of]} alt="" draggable={false} className={cn('pointer-events-none size-9 max-w-none [image-rendering:pixelated]', className)} />

/** `isKeyed`: played with a keyboard; without one the last leads to what Escape opens (WeatSystemMenu.tsx), the settings among it. */
export function Menu({ own, askedBy, isKeyed, onOpen, className }: { own: Pick<Own, 'xp' | 'points'>; /** So many have asked the player to be friends. */ askedBy: number; isKeyed: boolean; onOpen: (entry: MenuEntry) => void; className?: string }) {
  return (
    <GlassButtonGroup size="lg" aria-label={t('weat.hud.menu')} className={cn(PLACES, 'w-[min(18rem,calc(100vw-80px))] shrink-0 grid-cols-6 landscape-phone:w-36 landscape-phone:grid-cols-3', className)}>
      {ALL.map((entry) => {
        const { name: named, key } = ENTRIES[entry]
        const name = t(entry === 'settings' && !isKeyed ? ENTRIES.settings.touch : named)
        return (
          <Tip
            key={entry}
            isTapped={false}
            content={
              <span className="flex items-center gap-1.5">
                {name}
                {isKeyed && key && <kbd className={KEY}>{key}</kbd>}
              </span>
            }
          >
            <GlassButtonGroupItem aria-label={name} aria-keyshortcuts={key} className={cn('relative w-full min-w-0 !px-0', placeLook(false))} onMouseDown={keepNoFocus} onClick={() => onOpen(entry)}>
              <MenuPicture of={entry} />
              {entry === 'player' && <FreePoints own={own} className="top-0.5 right-0.5" />}
              {entry === 'social' && <Due n={askedBy} className="top-0.5 right-0.5" />}
            </GlassButtonGroupItem>
          </Tip>
        )
      })}
    </GlassButtonGroup>
  )
}
