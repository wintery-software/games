import ConsoleMenu, { type Entry } from '@/components/ConsoleMenu'

// The card room: its games, each with its own scene behind it.

const CASINO = 'bg-[radial-gradient(120%_100%_at_50%_25%,#16684a,#082b1f)]'

const GAMES: Entry[] = [
  {
    id: 'blackjack',
    name: '21点',
    art: 'blackjack',
    tile: CASINO,
    scene: 'blackjack',
    note: '六副牌 · 庄家 17 点停牌 · Blackjack 赔 3 比 2',
    start: { label: '入座', href: '/cards/blackjack/' },
    activities: [{ href: '/cards/blackjack/', title: '21点', art: 'blackjack' }],
  },
  {
    id: 'doudizhu',
    name: '斗地主',
    art: 'doudizhu',
    tile: CASINO,
    scene: 'doudizhu',
    note: '三人 · 叫分 · 炸弹与春天翻倍',
    start: { label: '入座', href: '/cards/doudizhu/' },
    activities: [{ href: '/cards/doudizhu/', title: '斗地主', art: 'doudizhu' }],
  },
]

export default function CardRoomMenu() {
  return <ConsoleMenu entries={GAMES} back="/" />
}
