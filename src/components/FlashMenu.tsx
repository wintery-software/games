import ConsoleMenu, { type Entry } from '@/components/ConsoleMenu'
import { FLASH_TILE } from '@/components/ui'
import { type Game, hrefOf, isSeries, ROOM, type Series, SERIES, seriesHrefOf } from '@/flash/games'

// The Flash room: the Flash games (flash/games.json), each opened as it is, and the series, each a menu of its
// own games (FlashSeriesMenu).

const gameEntry = (g: Game): Entry => ({
  id: g.id,
  name: g.name,
  art: `flash/${g.id}`,
  tile: FLASH_TILE,
  scene: `flash/${g.id}`,
  start: { label: '开始游戏', href: hrefOf(g) },
  levels: g.save && { count: g.save.levels, href: (level: number) => hrefOf(g, level) },
  activities: [],
})

/** A series, as the room lists it: its first game's scene behind it, and a card for each of its games. */
const seriesEntry = (s: Series): Entry => ({
  id: s.id,
  name: s.name,
  art: `flash/${s.id}`,
  tile: FLASH_TILE,
  scene: `flash/${s.games[0].id}`,
  start: { label: '进入', href: seriesHrefOf(s) },
  activities: s.games.map((g) => ({ href: hrefOf(g), title: g.name, art: `flash/${g.id}` as const })),
})

const ENTRIES: Entry[] = ROOM.map((item) => (isSeries(item) ? seriesEntry(item) : gameEntry(item)))

export default function FlashMenu() {
  return <ConsoleMenu entries={ENTRIES} back="/" />
}

/** A series' own menu, by its id: its games, as the room lists a game. */
export function flashSeriesScreen(id: string) {
  const entries = SERIES.find((s) => s.id === id)!.games.map(gameEntry)
  return { default: () => <ConsoleMenu entries={entries} back="/flash/" /> }
}
