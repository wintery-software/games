import { match, pinyin } from 'pinyin-pro'

import type { Art } from '@/components/art'
import { GAMES as FLASH_GAMES, hrefOf, SERIES as FLASH_SERIES, seriesHrefOf } from '@/flash/games'
import { ANYCUBE, MIRAGE } from '@/puzzles/anycube/courses'
import { isAllPassed } from '@/puzzles/anycube/levels'

// The site's search (Search.tsx): every game and every way into one, found by what a player types. A query is
// words, each of which must fit; a word fits a game by
//   its name, in Chinese or in any other name it goes by (斗地主, Doudizhu, 21点, Blackjack): the whole name, its
//   start, the start of one of its words, or anywhere in it;
//   the name's pinyin, whole or by the first letters, or both mixed (doudizhu, ddz, doudz, 21d), in order;
//   the first letters of a name's words (sma: Super Metal Armor);
//   a word that sounds the same (斗地猪);
//   its letters in order with others between (blkjk), or one or two letters wrong (blakjack, doudizu);
//   its room, the kind of game it is (棋牌, 台球, 解谜, Flash, and their other names: 扑克, puzzle), or one of its
//   tags (人机, 双人, 联机, 益智, 射击…);
//   or only by its room or tags, written `类型:棋牌`, `type:cards` or `#益智`.
// The games that fit best come first. An empty query lists every game (in the room chosen, Search.tsx).

/** The rooms of the home screen (Console.tsx): each a kind of game, its name and the other words it goes by. */
export const ROOMS = [
  { id: 'billiards', name: '台球', words: ['桌球', '撞球', 'billiards', 'pool', 'snooker'] },
  { id: 'cards', name: '棋牌', words: ['卡牌', '纸牌', '扑克', '牌', 'cards', 'card', 'poker'] },
  { id: 'puzzles', name: '解谜', words: ['益智', '谜题', 'puzzle', 'puzzles'] },
  { id: 'flash', name: 'Flash', words: ['小游戏', 'swf'] },
  { id: 'world', name: '开放世界', words: ['沙盒', 'open world', 'sandbox'] },
] as const

export type RoomId = (typeof ROOMS)[number]['id']

/** A game, or a way into one, as the search finds it. */
export type Listing = {
  href: string
  name: string
  /** Which way into the game it is, when there are several (人机对战), or what it belongs to. */
  note?: string
  room: RoomId
  art: Art
  /** Its other names: English, short, older. */
  aliases: string[]
  tags: string[]
  /** Not yet open to the player. */
  isLocked?: () => boolean
}

const EIGHT_BALL = ['八球', '中八', '黑八', '8球', 'Chinese eight-ball', 'eight ball', '8 ball', 'pool']
const ANYCUBE_WORDS = ['魔方', '方块', '世界线', 'cube']
/** The Flash series' other names, by their id (flash/games.json). */
const SERIES_ALIASES: Record<string, string[]> = { 'crazy-flasher': ['Crazy Flasher', '闪客'], 'xiao-xiao': ['小小', '小小系列', 'Xiao Xiao', '火柴人'] }

/** Every game, in the order the menus list them. */
export const LISTINGS: Listing[] = [
  { href: '/billiards/eight-ball/?vs=online', name: '中式八球', note: '在线对战', room: 'billiards', art: 'eight-ball', aliases: EIGHT_BALL, tags: ['在线', '联机', '多人', '对战', '体育', '3D', 'online'] },
  { href: '/billiards/eight-ball/?vs=ai', name: '中式八球', note: '人机对战', room: 'billiards', art: 'eight-ball', aliases: EIGHT_BALL, tags: ['人机', '电脑', '单人', '体育', '3D', 'AI'] },
  { href: '/billiards/eight-ball/?vs=duo', name: '中式八球', note: '双人对战', room: 'billiards', art: 'duo', aliases: EIGHT_BALL, tags: ['双人', '同屏', '本地', '多人', '体育', '3D'] },
  { href: '/cards/blackjack/', name: '21点', room: 'cards', art: 'blackjack', aliases: ['二十一点', 'Blackjack', '黑杰克', 'twenty-one'], tags: ['扑克', '赌场', '联机', '多人', '单人'] },
  { href: '/cards/doudizhu/', name: '斗地主', room: 'cards', art: 'doudizhu', aliases: ['Doudizhu', 'Fight the Landlord', 'landlord'], tags: ['扑克', '联机', '多人', '人机', '三人'] },
  { href: '/cards/gandengyan/classic/', name: '干瞪眼', room: 'cards', art: 'gandengyan-classic', aliases: ['Gandengyan', '经典'], tags: ['扑克', '联机', '多人', '人机'] },
  { href: '/cards/gandengyan/', name: '干瞪眼：无限', room: 'cards', art: 'gandengyan', aliases: ['Gandengyan', 'Infinite', '技能'], tags: ['扑克', '卡牌', '法术', '策略', '联机', '多人', '人机'] },
  { href: '/puzzles/anycube/', name: ANYCUBE.name, room: 'puzzles', art: 'anycube', aliases: ANYCUBE_WORDS, tags: ['益智', '3D', '单人', '关卡'] },
  { href: '/puzzles/anycube/?pick', name: ANYCUBE.name, note: '选择世界线', room: 'puzzles', art: 'puzzles', aliases: ANYCUBE_WORDS, tags: ['益智', '3D', '单人', '关卡', '选关'] },
  { href: '/puzzles/anycube/random/', name: '随机世界线', note: ANYCUBE.name, room: 'puzzles', art: 'puzzles', aliases: ['random', '随机', '种子', 'seed'], tags: ['益智', '3D', '单人'] },
  { href: '/puzzles/anycube/mirage/', name: MIRAGE.name, room: 'puzzles', art: 'anycube', aliases: ['Mirage', ...ANYCUBE_WORDS], tags: ['益智', '3D', '单人', '关卡'], isLocked: () => !isAllPassed(ANYCUBE) },
  { href: '/puzzles/anycube/workshop/', name: '创意工坊', note: ANYCUBE.name, room: 'puzzles', art: 'anycube', aliases: ['workshop', '工坊', '关卡编辑器', '编辑器', 'editor'], tags: ['益智', '3D', '关卡', '玩家关卡'] },
  { href: '/weat/', name: 'Weat', room: 'world', art: 'weat', aliases: ['weat.io', '开放世界', '共享世界'], tags: ['在线', '联机', '多人', '建造', '沙盒', '编程', '代码', '像素', '3D', 'online'] },
  // A game of a series says so (where its name does not), and is found by the series' name too; the series' own
  // menus are found as well.
  ...FLASH_GAMES.map((g): Listing => {
    const series = FLASH_SERIES.find((s) => s.id === g.series)?.name
    return {
      href: hrefOf(g),
      name: g.name,
      note: series && !g.name.includes(series) ? series : undefined,
      room: 'flash',
      art: `flash/${g.id}`,
      aliases: series ? [...g.aliases, series] : g.aliases,
      tags: [...g.tags, '单人', ...(g.save ? ['关卡'] : [])],
    }
  }),
  ...FLASH_SERIES.map((s): Listing => ({ href: seriesHrefOf(s), name: s.name, note: '系列', room: 'flash', art: `flash/${s.id}`, aliases: SERIES_ALIASES[s.id] ?? [], tags: ['系列'] })),
]

// ---- Text, as it is compared

/** Without case, accents, or the width of full-width letters (Ｂ = b, é = e). */
const fold = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

/** Folded, and without spaces or punctuation: 干瞪眼：无限 = 干瞪眼无限, eight-ball = eightball. */
const squash = (text: string) => fold(text).replace(/[\s\p{P}\p{S}]+/gu, '')

const HAN = /\p{Script=Han}/u

/** Its pinyin, without tones, squashed: 斗地主 = doudizhu, 21点 = 21dian. */
const spell = (text: string) => squash(pinyin(text, { toneType: 'none', nonZh: 'consecutive', separator: '' }))

/** A name ready to be compared: squashed, its words, their first letters, and its pinyin. */
type Name = { text: string; words: string[]; initials: string; spelled: string; hasHan: boolean }

function nameOf(raw: string): Name {
  const words = fold(raw)
    .split(/[\s\p{P}\p{S}]+/u)
    .filter(Boolean)
  const hasHan = HAN.test(raw)
  return { text: squash(raw), words, initials: words.length > 1 ? words.map((w) => w[0]).join('') : '', spelled: hasHan ? spell(raw) : '', hasHan }
}

/** How many letters to change, put in, take out or swap round to make `a` into `b` (Damerau–Levenshtein, the restricted kind). */
export function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  return d[a.length][b.length]
}

/** Whether the letters of `a` are in `b`, in order (others may come between). */
const isInOrder = (a: string, b: string) => {
  let i = 0
  for (const c of b) if (c === a[i]) i++
  return i === a.length
}

/** How many letters may be wrong in a word this long: none in a short one. */
const slack = (length: number) => (length >= 7 ? 2 : length >= 4 ? 1 : 0)

/** A word of the query, ready to be compared. */
type Word = { text: string; spelled: string; isLatin: boolean }

const wordOf = (raw: string): Word => {
  const text = squash(raw)
  return { text, spelled: HAN.test(raw) ? spell(raw) : '', isLatin: /^[a-z0-9]+$/.test(text) }
}

/**
 * How well `w` fits the name `n`, 0 not at all, 100 the whole name. `isStrict`, for a room or a tag: only a word
 * that is it, begins it or is in it, its pinyin, or the same with a letter or two wrong.
 */
function fit(w: Word, n: Name, isStrict = false): number {
  const t = w.text
  if (!t || !n.text) return 0
  if (n.text === t) return 100
  if (n.text.startsWith(t)) return 90
  if (n.words.some((word) => word.startsWith(t))) return 85
  // A single letter only begins a name, a word of it, or its pinyin.
  const isLetter = w.isLatin && t.length === 1
  if (n.text.includes(t) && !isLetter) return 80
  if (w.isLatin && n.hasHan) {
    const at = match(n.text, t, { continuous: true })
    if (at?.[0] === 0) return 78
    if (isLetter) return 0
    if (at) return 72
    if (!isStrict && match(n.text, t)) return 60
  }
  if (isLetter) return 0
  if (n.initials.startsWith(t)) return 70
  if (w.spelled && n.spelled.includes(w.spelled)) return 65
  if (!isStrict && isInOrder(t, n.text)) return 45
  const most = slack(t.length)
  if (most) {
    const near = [n.text, n.text.slice(0, t.length), ...n.words, n.spelled, n.spelled.slice(0, t.length)].filter((s) => s.length > 1)
    const d = Math.min(...near.map((s) => distance(t, s)))
    if (d <= most) return 40 - 5 * d
  }
  return 0
}

/** The best fit of `w` among `names`. */
const best = (w: Word, names: Name[], isStrict = false) => Math.max(0, ...names.map((n) => fit(w, n, isStrict)))

type Indexed = { listing: Listing; names: Name[]; note: Name[]; kinds: Name[] }

const ROOM_NAMES = Object.fromEntries(ROOMS.map((r) => [r.id, [r.name, ...r.words].map(nameOf)])) as Record<RoomId, Name[]>

let index: Indexed[] | null = null

/** Every listing's names ready to be compared (once, on the first search). */
const indexed = () =>
  (index ??= LISTINGS.map((listing) => ({
    listing,
    names: [listing.name, ...listing.aliases].map(nameOf),
    note: listing.note ? [nameOf(listing.note)] : [],
    kinds: [...ROOM_NAMES[listing.room], ...listing.tags.map(nameOf)],
  })))

/** A word that looks only at the room and the tags: `类型:棋牌`, `type:cards`, `#益智`. */
const KIND_ONLY = /^(?:类型|分类|种类|type|kind|room)[:：](.+)$|^[#＃](.+)$/i

/** How well one word of the query fits a listing (0: not at all). */
function wordFit(raw: string, x: Indexed) {
  const only = KIND_ONLY.exec(raw)
  if (only) return best(wordOf(only[1] ?? only[2]), x.kinds, true)
  const w = wordOf(raw)
  // A room or a tag counts less than the game's own name, and only as the whole word.
  return Math.max(best(w, x.names), best(w, x.note) * 0.9, best(w, x.kinds, true) * 0.7)
}

/** The listings that fit `query`, the best first (in `room`, if given). */
export function find(query: string, room?: RoomId): Listing[] {
  const words = query.trim().split(/\s+/).filter(Boolean)
  const found: { listing: Listing; score: number }[] = []
  for (const x of indexed()) {
    if (room && x.listing.room !== room) continue
    let score = 0
    for (const w of words) {
      const s = wordFit(w, x)
      if (!s) {
        score = 0
        break
      }
      score += s
    }
    if (score || !words.length) found.push({ listing: x.listing, score })
  }
  // (A stable sort: equals keep the menus' order.)
  return found.sort((a, b) => b.score - a.score).map((f) => f.listing)
}
