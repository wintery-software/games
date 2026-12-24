import { GlassButtonGroup, GlassButtonGroupItem, Tip } from '@/components/kit'
import { FreePoints } from '@/components/WeatDetails'
import { keepNoFocus, placeLook, PLACES } from '@/components/weatPlace'
import { cn } from '@/lib/utils'
import { MENU_ICONS } from '@/weat/menuIcons'
import type { Own } from '@/weat/net'
import { KEY } from '@/weat/style'

// Weat's menu: the ways to all of the player's screens, in one row in the corner at the lower right, as in an MMORPG;
// each a picture drawn for it (weat/menuIcons.ts). Its name, and its key, are in its tip.

export type MenuEntry = keyof typeof MENU_ICONS
const ENTRIES: Record<MenuEntry, { name: string; key?: string }> = {
  player: { name: '人物', key: 'C' },
  pack: { name: '背包', key: 'B' },
  codex: { name: '图鉴', key: 'J' },
  settings: { name: '设置' },
}
const ALL = Object.keys(ENTRIES) as MenuEntry[]

/** An entry's picture. */
export const MenuPicture = ({ of, className }: { of: MenuEntry; className?: string }) => <img src={MENU_ICONS[of]} alt="" draggable={false} className={cn('pointer-events-none size-9 max-w-none [image-rendering:pixelated]', className)} />

/** `isKeyed`: played with a keyboard. */
export function Menu({ own, isKeyed, onOpen, className }: { own: Pick<Own, 'xp' | 'points'>; isKeyed: boolean; onOpen: (entry: MenuEntry) => void; className?: string }) {
  return (
    <GlassButtonGroup size="lg" aria-label="菜单" className={cn(PLACES, 'w-48 shrink-0 grid-cols-4', className)}>
      {ALL.map((entry) => {
        const { name, key } = ENTRIES[entry]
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
            </GlassButtonGroupItem>
          </Tip>
        )
      })}
    </GlassButtonGroup>
  )
}
