import ConsoleMenu, { type Entry } from '@/components/ConsoleMenu'
import { CASINO_TILE } from '@/components/ui'

// The card room: its games, each with its own scene behind it.

const GAMES: Entry[] = [
  {
    id: 'blackjack',
    name: '21点',
    art: 'blackjack',
    tile: CASINO_TILE,
    scene: 'blackjack',
    note: '六副牌 · 庄家 17 点停牌 · Blackjack 赔 3 比 2',
    start: { label: '入座', href: '/cards/blackjack/' },
    activities: [{ href: '/cards/blackjack/', title: '21点', art: 'blackjack' }],
  },
  {
    id: 'doudizhu',
    name: '斗地主',
    art: 'doudizhu',
    tile: CASINO_TILE,
    scene: 'doudizhu',
    note: '三人 · 叫分 · 炸弹与春天翻倍',
    start: { label: '入座', href: '/cards/doudizhu/' },
    activities: [{ href: '/cards/doudizhu/', title: '斗地主', art: 'doudizhu' }],
  },
]

export default function CardRoomMenu() {
  return <ConsoleMenu entries={GAMES} back="/" />
}
