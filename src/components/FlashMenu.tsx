import ConsoleMenu, { type Entry } from '@/components/ConsoleMenu'
import { FLASH_TILE } from '@/components/ui'
import { GAMES, hrefOf } from '@/flash/games'

// The Flash room: the Flash games (flash/games.json), each opened as it is.

const ENTRIES: Entry[] = GAMES.map((g) => ({
  id: g.id,
  name: g.name,
  art: `flash/${g.id}`,
  tile: FLASH_TILE,
  scene: `flash/${g.id}`,
  start: { label: '开始游戏', href: hrefOf(g) },
  levels: g.save && { count: g.save.levels, href: (level: number) => hrefOf(g, level) },
  activities: [],
}))

export default function FlashMenu() {
  return <ConsoleMenu entries={ENTRIES} back="/" />
}
