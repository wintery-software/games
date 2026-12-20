// The site's search (src/components/search.ts): each way a player may write what they look for finds the game.

import { describe, expect, test } from 'vitest'

import { distance, find, LISTINGS, ROOMS } from '@/components/search'
import { screenOf } from '@/components/nav'

/** What the query finds first: its name and its note. */
const first = (query: string, room?: Parameters<typeof find>[1]) => {
  const l = find(query, room)[0]
  return l && [l.name, l.note].filter(Boolean).join(' · ')
}
const names = (query: string) => [...new Set(find(query).map((l) => l.name))]

describe('the search', () => {
  test('every listing opens one of the screens', () => {
    for (const l of LISTINGS) expect(screenOf(new URL(l.href, 'https://x').pathname), l.href).not.toBeNull()
  })

  test('by the name, in Chinese or in another name', () => {
    expect(first('斗地主')).toBe('斗地主')
    expect(first('地主')).toBe('斗地主')
    expect(first('21点')).toBe('21点')
    expect(first('blackjack')).toBe('21点')
    expect(first('Black')).toBe('21点')
    expect(first('二十一点')).toBe('21点')
    expect(first('doudizhu')).toBe('斗地主')
    expect(first('Landlord')).toBe('斗地主')
    expect(first('orbox')).toBe('Orbox B')
    expect(first('ＯＲＢＯＸ')).toBe('Orbox B')
    expect(first('anycube')).toBe('Anycube')
    expect(first('mirage')).toBe('Anycube Mirage')
    expect(first('工坊')).toBe('创意工坊 · Anycube')
  })

  test('by the pinyin, whole, by its first letters, or mixed', () => {
    expect(first('ddz')).toBe('斗地主')
    expect(first('DDZ')).toBe('斗地主')
    expect(first('doudz')).toBe('斗地主')
    expect(first('gdy')).toBe('干瞪眼')
    expect(first('gandengyan')).toBe('干瞪眼')
    expect(names('gdywx')).toEqual(['干瞪眼：无限'])
    expect(first('wuxian')).toBe('干瞪眼：无限')
    expect(first('21d')).toBe('21点')
    expect(names('zsbq')).toEqual(['中式八球'])
    expect(first('sjsjx')).toBe('随机世界线 · Anycube')
    expect(first('cygf')).toBe('创意工坊 · Anycube')
  })

  test('by the first letters of the words of a name', () => {
    expect(first('sma')).toBe('Super Metal Armor')
  })

  test('by a word that sounds the same', () => {
    expect(first('斗地猪')).toBe('斗地主')
    expect(first('干登眼')).toBe('干瞪眼')
  })

  test('fuzzily: letters in order, or one or two wrong', () => {
    expect(first('blakjack')).toBe('21点')
    expect(first('balckjack')).toBe('21点')
    expect(first('doudizu')).toBe('斗地主')
    expect(first('gandenyan')).toBe('干瞪眼')
    expect(first('anycub')).toBe('Anycube')
    expect(first('anycueb')).toBe('Anycube')
    expect(first('spr mtl')).toBe('Super Metal Armor')
    expect(find('qqqqq')).toEqual([])
  })

  test('by the kind of game: its room or its tags', () => {
    expect(names('棋牌')).toEqual(['21点', '斗地主', '干瞪眼', '干瞪眼：无限'])
    expect(names('扑克')).toEqual(['21点', '斗地主', '干瞪眼', '干瞪眼：无限'])
    expect(names('台球')).toEqual(['中式八球'])
    // (Every Flash game, the Crazy Flashers first, whose name has the word in it.)
    expect(names('flash').sort()).toEqual([...new Set(find('', 'flash').map((l) => l.name))].sort())
    expect(names('射击').sort()).toEqual(['Super Metal Armor', '小小特警', '闪客快打4', '闪客快打5'].sort())
    expect(first('人机')).toBe('中式八球 · 人机对战')
    expect(first('双人')).toBe('中式八球 · 双人对战')
  })

  test('only by the kind: 类型:, type: and #', () => {
    expect(names('类型:解谜')).toEqual(['Anycube', '随机世界线', 'Anycube Mirage', '创意工坊'])
    expect(names('类型：解谜')).toEqual(names('类型:解谜'))
    expect(names('type:puzzle')).toEqual(names('类型:解谜'))
    expect(names('#益智')).toEqual(['Anycube', '随机世界线', 'Anycube Mirage', '创意工坊', 'Orbox B'])
    // (Only the kind: a game named so is not found by it.)
    expect(find('type:斗地主')).toEqual([])
  })

  test("a Flash series' games, by the series' name, and the series' menu", () => {
    expect(names('闪客快打').slice(0, 5).sort()).toEqual(['闪客快打', '闪客快打2', '闪客快打3', '闪客快打4', '闪客快打5'])
    expect(first('Crazy Flasher 3')).toBe('闪客快打3')
    expect(names('小小作品')).toEqual(expect.arrayContaining(['过关斩将', '小小特警', '过关斩将 II', '小小作品6', '小小作品']))
    expect(find('过关斩将')[0].note).toBe('小小作品')
  })

  test('every word must fit', () => {
    expect(names('棋牌 人机')).toEqual(['斗地主', '干瞪眼', '干瞪眼：无限'])
    expect(first('八球 人机')).toBe('中式八球 · 人机对战')
    expect(first('zsbq 双人')).toBe('中式八球 · 双人对战')
    expect(find('斗地主 台球')).toEqual([])
  })

  test('an empty query lists every game, or every game in a room', () => {
    expect(find('')).toHaveLength(LISTINGS.length)
    for (const r of ROOMS) expect(find('', r.id).every((l) => l.room === r.id)).toBe(true)
    expect(find('ddz', 'flash')).toEqual([])
  })

  test('the distance between two words', () => {
    expect(distance('blakjack', 'blackjack')).toBe(1)
    expect(distance('balckjack', 'blackjack')).toBe(1)
    expect(distance('abc', 'abc')).toBe(0)
    expect(distance('', 'abc')).toBe(3)
  })
})
