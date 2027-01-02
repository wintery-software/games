import ConsoleMenu, { type Entry } from '@/components/ConsoleMenu'
import { CASINO_TILE } from '@/components/ui'
import { DEV_PANEL_ENABLED } from '@/shared/devTools'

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
  {
    id: 'gandengyan-classic',
    name: '干瞪眼',
    art: 'gandengyan-classic',
    tile: CASINO_TILE,
    // (Its own film is still to be shot: till then, the square table's.)
    scene: 'doudizhu',
    note: '二至四人 · 两副牌 · 炸弹翻倍',
    start: { label: '入座', href: '/cards/gandengyan/classic/' },
    activities: [{ href: '/cards/gandengyan/classic/', title: '干瞪眼', art: 'gandengyan-classic' }],
  },
  {
    id: 'gandengyan',
    name: '干瞪眼：无限',
    art: 'gandengyan',
    tile: CASINO_TILE,
    // (Its own film is still to be shot: till then, the square table's.)
    scene: 'doudizhu',
    note: '二至四人 · 两副牌 · 法术、召唤物与陷阱',
    start: { label: '入座', href: '/cards/gandengyan/' },
    activities: [
      { href: '/cards/gandengyan/', title: '干瞪眼：无限', art: 'gandengyan' },
      // On the dev server: the skill cards' manager.
      ...(DEV_PANEL_ENABLED ? [{ href: '/cards/gandengyan/manager/', title: '卡牌管理器', art: 'gandengyan' as const }] : []),
    ],
  },
  {
    id: 'chipmerchant',
    name: '筹码商人',
    art: 'chipmerchant',
    tile: CASINO_TILE,
    // (Its own film is still to be shot: till then, the square table's.)
    scene: 'doudizhu',
    note: '二至四人 · 人机 · 先兑得 15 美元者胜',
    start: { label: '入座', href: '/cards/chipmerchant/' },
    activities: [{ href: '/cards/chipmerchant/', title: '筹码商人', art: 'chipmerchant' }],
  },
]

export default function CardRoomMenu() {
  return <ConsoleMenu entries={GAMES} back="/" />
}
