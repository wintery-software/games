import { BarEnd } from '@/components/Bar'
import ConsoleMenu, { type Entry } from '@/components/ConsoleMenu'
import Install from '@/components/Install'
import { FELT_TILE, CASINO_TILE, FLASH_TILE, PUZZLE_TILE } from '@/components/ui'

// The home screen: the rooms. Each opens its own menu of games (BilliardsMenu, CardRoomMenu, PuzzlesMenu, FlashMenu); the
// cards under a room go straight to a game.

const ROOMS: Entry[] = [
  {
    id: 'billiards',
    name: '台球',
    art: 'eight-ball',
    tile: FELT_TILE,
    scene: 'pool',
    start: { label: '进入', href: '/billiards/' },
    activities: [
      { href: '/billiards/eight-ball/?vs=ai', title: '中式八球', note: '人机对战', art: 'eight-ball' },
      { href: '/billiards/eight-ball/?vs=duo', title: '中式八球', note: '双人对战', art: 'duo' },
    ],
  },
  {
    id: 'cards',
    name: '棋牌',
    art: 'cards',
    tile: CASINO_TILE,
    scene: 'blackjack',
    start: { label: '进入', href: '/cards/' },
    activities: [
      { href: '/cards/blackjack/', title: '21点', art: 'blackjack' },
      { href: '/cards/doudizhu/', title: '斗地主', art: 'doudizhu' },
      { href: '/cards/gandengyan/classic/', title: '干瞪眼', art: 'gandengyan-classic' },
      { href: '/cards/gandengyan/', title: '干瞪眼：无限', art: 'gandengyan' },
    ],
  },
  {
    id: 'puzzles',
    name: '解谜',
    art: 'puzzles',
    tile: PUZZLE_TILE,
    scene: 'anycube',
    start: { label: '进入', href: '/puzzles/' },
    activities: [{ href: '/puzzles/anycube/', title: 'anycube', art: 'anycube' }],
  },
  {
    id: 'flash',
    name: 'Flash',
    art: 'flash',
    tile: FLASH_TILE,
    scene: 'anycube',
    start: { label: '进入', href: '/flash/' },
    activities: [
      { href: '/flash/orbox-b/', title: 'Orbox B', art: 'orbox-b' },
      { href: '/flash/super-metal-armor/', title: 'Super Metal Armor', art: 'super-metal-armor' },
    ],
  },
]

export default function Console() {
  return (
    <>
      <ConsoleMenu entries={ROOMS} />
      {/* At the end of the top bar: putting the site on the home screen (Install.tsx). */}
      <BarEnd>
        <Install />
      </BarEnd>
    </>
  )
}
