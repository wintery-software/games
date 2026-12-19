import ConsoleMenu, { type Entry } from '@/components/ConsoleMenu'
import { FLASH_TILE } from '@/components/ui'
import { GAMES } from '@/flash/games'

// The Flash room: the Flash games (flash/games.ts), each opened as it is.

const ENTRIES: Entry[] = GAMES.map((g) => ({
  id: g.id,
  name: g.name,
  art: g.id as Entry['art'],
  tile: FLASH_TILE,
  scene: 'anycube',
  start: { label: '开始游戏', href: `/flash/${g.id}/` },
  activities: [],
}))

export default function FlashMenu() {
  return <ConsoleMenu entries={ENTRIES} back="/" />
}
