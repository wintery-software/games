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
    start: { label: '开始', href: '/puzzles/andcube/' },
    activities: [],
  },
]

export default function PuzzlesMenu() {
  return <ConsoleMenu entries={GAMES} back="/" />
}
