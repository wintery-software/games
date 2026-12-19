import ConsoleMenu, { type Entry } from '@/components/ConsoleMenu'
import { PUZZLE_TILE } from '@/components/ui'
import { ANYCUBE, MIRAGE } from '@/puzzles/anycube/courses'
import { isAllPassed } from '@/puzzles/anycube/levels'

// The puzzles: each with its own scene behind it. Anycube Mirage opens once Anycube is passed; the workshop holds
// the levels players make.

export default function PuzzlesMenu() {
  const isMirageOpen = isAllPassed(ANYCUBE)
  const entries: Entry[] = [
    {
      id: 'anycube',
      name: ANYCUBE.name,
      art: 'anycube',
      tile: PUZZLE_TILE,
      scene: 'anycube',
      start: { label: '继续游戏', href: '/puzzles/anycube/' },
      activities: [
        { href: '/puzzles/anycube/?level=1', title: '新游戏', art: 'anycube' },
        { href: '/puzzles/anycube/?pick', title: '选择世界线', art: 'puzzles' },
        { href: '/puzzles/anycube/random/', title: '随机世界线', art: 'puzzles' },
      ],
    },
    {
      id: 'mirage',
      name: MIRAGE.name,
      art: 'anycube',
      tile: PUZZLE_TILE,
      scene: 'anycube',
      note: isMirageOpen ? undefined : `通关 ${ANYCUBE.name} 后开启`,
      start: { label: '继续游戏', href: '/puzzles/anycube/mirage/', isLocked: !isMirageOpen },
      activities: isMirageOpen
        ? [
            { href: '/puzzles/anycube/mirage/?level=1', title: '新游戏', art: 'anycube' },
            { href: '/puzzles/anycube/mirage/?pick', title: '选择世界线', art: 'puzzles' },
          ]
        : [],
    },
    {
      id: 'workshop',
      name: '创意工坊',
      art: 'anycube',
      tile: PUZZLE_TILE,
      scene: 'anycube',
      start: { label: '打开', href: '/puzzles/anycube/workshop/' },
      activities: [],
    },
  ]
  return <ConsoleMenu entries={entries} back="/" />
}
