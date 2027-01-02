// The site's games, as the account service has them in every player's library (worker/plays.ts), and whose time each screen's is.
// An `id` is known there for good: it never changes, and is never another game's.

import flash from '../flash/games.json'

export type CatalogGame = {
  id: string
  name: { 'zh-CN': string; en: string }
  /** Its screen; those under it are the same game's, but for one with an entry of its own. */
  path: string
  /** Its picture, public/icons/games/<icon>.png. */
  icon: string
}

export const CATALOG: CatalogGame[] = [
  { id: 'eight_ball', name: { 'zh-CN': '中式八球', en: 'Chinese Eight-Ball' }, path: '/billiards/eight-ball/', icon: 'eight-ball' },
  { id: 'blackjack', name: { 'zh-CN': '21点', en: 'Blackjack' }, path: '/cards/blackjack/', icon: 'blackjack' },
  { id: 'doudizhu', name: { 'zh-CN': '斗地主', en: 'Dou Dizhu' }, path: '/cards/doudizhu/', icon: 'doudizhu' },
  { id: 'gandengyan_classic', name: { 'zh-CN': '干瞪眼', en: 'Gan Deng Yan' }, path: '/cards/gandengyan/classic/', icon: 'gandengyan-classic' },
  { id: 'gandengyan_infinite', name: { 'zh-CN': '干瞪眼：无限', en: 'Gan Deng Yan: Infinite' }, path: '/cards/gandengyan/', icon: 'gandengyan' },
  { id: 'chip_merchant', name: { 'zh-CN': '筹码商人', en: 'Chip Merchant' }, path: '/cards/chipmerchant/', icon: 'chipmerchant' },
  { id: 'anycube', name: { 'zh-CN': 'Anycube', en: 'Anycube' }, path: '/puzzles/anycube/', icon: 'anycube' },
  { id: 'anycube_mirage', name: { 'zh-CN': 'Anycube Mirage', en: 'Anycube Mirage' }, path: '/puzzles/anycube/mirage/', icon: 'anycube' },
  // (In English, the first of its names that is.)
  ...flash.games.map(({ id, name, ...game }) => ({
    id: id.replaceAll('-', '_'),
    name: { 'zh-CN': name, en: [name, ...(game.aliases ?? [])].find((n) => /^[ -~]+$/.test(n))! },
    path: `/flash/${id}/`,
    icon: `flash/${id}`,
  })),
]

/** The game whose screen, or a screen under it, is at `path`. */
export const gameAt = (path: string) => CATALOG.filter((game) => path.startsWith(game.path)).sort((a, b) => b.path.length - a.path.length)[0]
