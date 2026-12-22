import { useEffect, useMemo, useRef } from 'react'
import { Billiard02Icon, CardsIcon, EarthIcon, FlashIcon, PuzzleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { artSrc } from '@/components/art'
import { GlassSearch, type GlassSearchItem, type GlassSearchLayer } from '@/components/kit'
import { launch } from '@/components/launch'
import { find, ROOMS, type Listing, type RoomId } from '@/components/search'
import { FELT_TILE, CASINO_TILE, FLASH_TILE, PUZZLE_TILE, WORLD_TILE } from '@/components/ui'

// The site's search, over the menus (Bar.tsx opens it): the field, near the top where the hand and the eye are and
// clear of a phone's keyboard, over the screen dimmed behind it. Its layers are the rooms (search.ts ROOMS), so a
// press on one looks in that room alone, and lists all of it while nothing is typed. A result opens its game as a
// menu's card does (launch.ts), its picture coming forward. Escape in the empty field, or a press beside it, closes it.

const ICONS = { billiards: Billiard02Icon, cards: CardsIcon, puzzles: PuzzleIcon, flash: FlashIcon, world: EarthIcon } as const
const TILES: Record<RoomId, string> = { billiards: FELT_TILE, cards: CASINO_TILE, puzzles: PUZZLE_TILE, flash: FLASH_TILE, world: WORLD_TILE }

function itemOf(l: Listing): GlassSearchItem {
  return {
    value: l.href,
    label: l.name,
    description: l.note,
    icon: (
      <span data-search-art={l.href} className={`grid size-7 place-items-center overflow-hidden rounded-[8px] ${TILES[l.room]}`}>
        <img src={artSrc(l.art)} alt="" draggable={false} className="size-full" />
      </span>
    ),
    disabled: l.isLocked?.(),
  }
}

export default function Search({ onClose }: { onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const layers = useMemo<GlassSearchLayer[]>(
    () =>
      ROOMS.map((r) => ({
        value: r.id,
        label: r.name,
        icon: <HugeiconsIcon icon={ICONS[r.id]} />,
        search: async (query) => find(query, r.id).map(itemOf),
      })),
    [],
  )

  useEffect(() => {
    root.current?.querySelector('input')?.focus({ preventScroll: true })
  }, [])

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal
      aria-label="搜索"
      className="fixed inset-0 z-50 flex justify-center px-[max(16px,env(safe-area-inset-left))] pt-[calc(max(12px,env(safe-area-inset-top))+8px)] sm:pt-[14vh] landscape-phone:pt-[max(8px,env(safe-area-inset-top))]"
      // The menu under it hears none of its keys (useNav: the arrows, Escape and Backspace are the menu's).
      onKeyDown={(e) => e.stopPropagation()}
      onKeyDownCapture={(e) => {
        // Escape in the empty field, with no room chosen, closes it (else the field empties first, then lets the room go).
        const input = root.current?.querySelector('input')
        if (e.key === 'Escape' && !input?.value && !root.current?.querySelector('[aria-pressed=true], [data-pressed]')) onClose()
      }}
    >
      <div aria-hidden className="absolute inset-0 animate-in bg-[#040303]/55 duration-200 fade-in" onPointerDown={onClose} />
      <div className="relative w-full max-w-[560px]">
        <GlassSearch
          label="搜索游戏"
          placeholder="搜索游戏"
          layers={layers}
          arrive
          empty="无匹配结果"
          limit={8}
          className="w-full"
          onAction={(item) => {
            const art = root.current?.querySelector<HTMLElement>(`[data-search-art="${CSS.escape(item.value)}"]`) ?? null
            launch(item.value, art)
            onClose()
          }}
        />
      </div>
    </div>
  )
}
