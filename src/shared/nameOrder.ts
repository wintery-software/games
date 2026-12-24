// The one order names are listed in: by the letter they begin with, in the language they are in. A Chinese name goes by its
// pinyin's, among the Latin ones that begin with it (T 恤 beside 铁铲), which a collator alone does not do: it has all the
// Chinese ones first. A name that begins with a number is before all letters, the lesser number first.
//
// Every list whose things have no order of their own is made by these two, `byName` and `inGroups`; what has one (levels,
// qualities, times, places in a pack) keeps it.

/** Each letter that pinyin begins with, and the first character there is under it. */
const PINYIN = Object.entries({ A: '阿', B: '八', C: '嚓', D: '哒', E: '妸', F: '发', G: '旮', H: '哈', J: '讥', K: '咔', L: '垃', M: '妈', N: '拏', O: '噢', P: '妑', Q: '七', R: '呥', S: '仨', T: '他', W: '屲', X: '夕', Y: '丫', Z: '帀' })
const PINYIN_LOCALE = 'zh-CN'

type Order = { compare: (a: string, b: string) => number; letterOf: (name: string) => string }
const orders = new Map<string, Order>()
function orderIn(locale: string): Order {
  const known = orders.get(locale)
  if (known) return known
  const { compare } = new Intl.Collator(locale, { numeric: true })
  const letterOf = (name: string) => {
    const first = /[\p{L}\p{N}]/u.exec(name)?.[0] ?? ''
    if (locale !== PINYIN_LOCALE || !/\p{Script=Han}/u.test(first)) return first.normalize('NFD').charAt(0).toUpperCase()
    return PINYIN.findLast(([, from]) => compare(first, from) >= 0)?.[0] ?? 'A'
  }
  const order = { compare, letterOf }
  orders.set(locale, order)
  return order
}

/** Things by their names, in that language. */
export function byName<T>(all: readonly T[], nameOf: (one: T) => string, locale: string): T[] {
  const { compare, letterOf } = orderIn(locale)
  const named = all.map((one) => {
    const name = nameOf(one)
    return { one, name, number: parseFloat(name), letter: letterOf(name) }
  })
  return named
    .sort((a, b) => {
      const [isA, isB] = [!Number.isNaN(a.number), !Number.isNaN(b.number)]
      if (isA !== isB) return isA ? -1 : 1
      return (isA ? a.number - b.number : compare(a.letter, b.letter)) || compare(a.name, b.name)
    })
    .map(({ one }) => one)
}

export type Grouped<G, T> = { group: G; all: T[] }
/** Things in their groups, those in the order given (one it has not comes last), and in each by name; no group is empty. */
export function inGroups<T, G>(all: readonly T[], groupOf: (one: T) => G, groups: readonly G[], nameOf: (one: T) => string, locale: string): Grouped<G, T>[] {
  const found = Map.groupBy(all, groupOf)
  return [...new Set([...groups, ...found.keys()])].flatMap((group) => (found.has(group) ? [{ group, all: byName(found.get(group)!, nameOf, locale) }] : []))
}
