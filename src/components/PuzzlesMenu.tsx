import ConsoleMenu, { type Entry } from '@/components/ConsoleMenu'
import { PUZZLE_TILE } from '@/components/ui'

// The puzzles: each with its own scene behind it.

const GAMES: Entry[] = [
  {
    id: 'anycube',
    name: 'anycube',
    art: 'anycube',
    tile: PUZZLE_TILE,
    scene: 'anycube',
    start: { label: '继续游戏', href: '/puzzles/anycube/' },
    activities: [
      { href: '/puzzles/anycube/?level=1', title: '新游戏', art: 'anycube' },
      { href: '/puzzles/anycube/?pick', title: '选择世界线', art: 'puzzles' },
    ],
  },
]

export default function PuzzlesMenu() {
  return <ConsoleMenu entries={GAMES} back="/" />
}
