import ConsoleMenu, { type Entry } from '@/components/ConsoleMenu'
import { PUZZLE_TILE } from '@/components/ui'

// The puzzles: each with its own scene behind it.

const GAMES: Entry[] = [
  {
    id: 'andcube',
    name: 'andcube',
    art: 'andcube',
    tile: PUZZLE_TILE,
    scene: 'andcube',
    start: { label: '继续游戏', href: '/puzzles/andcube/' },
    activities: [
      { href: '/puzzles/andcube/?level=1', title: '新游戏', art: 'andcube' },
      { href: '/puzzles/andcube/?pick', title: '选择关卡', art: 'puzzles' },
    ],
  },
]

export default function PuzzlesMenu() {
  return <ConsoleMenu entries={GAMES} back="/" />
}
