// The festivals luck may go by (luck.ts), of the place the world is made after and of China: on which day each falls,
// by the calendar there (sun.ts `clockAt`).

/** Month and day, as 1225. */
export type MonthDay = number
const of = (month: number, day: number): MonthDay => month * 100 + day
const shifted = (year: number, md: MonthDay, days: number): MonthDay => {
  const at = new Date(Date.UTC(year, Math.floor(md / 100) - 1, (md % 100) + days))
  return of(at.getUTCMonth() + 1, at.getUTCDate())
}
/** The `nth` such day of the week (0: Sunday) of a month; -1: its last. */
function nthOf(year: number, month: number, weekday: number, nth: number): MonthDay {
  if (nth < 0) {
    const last = new Date(Date.UTC(year, month, 0))
    return of(month, last.getUTCDate() - ((last.getUTCDay() - weekday + 7) % 7))
  }
  return of(month, 1 + ((weekday - new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 7) % 7) + (nth - 1) * 7)
}
/** Easter Sunday (the anonymous Gregorian reckoning). */
function easter(y: number): MonthDay {
  const a = y % 19
  const b = Math.floor(y / 100)
  const c = y % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114
  return of(Math.floor(n / 31), (n % 31) + 1)
}

/** Those of the lunar calendar, year by year: the first day of the first month, the fifth of the fifth, the seventh of the seventh, the fifteenth of the eighth. (Not by `Intl`: ICU has 2027's and 2030's new year a day off, with the new moon minutes from midnight in Beijing.) Later years are to be added. */
const LUNAR: Record<number, readonly [MonthDay, MonthDay, MonthDay, MonthDay]> = {
  2026: [217, 619, 819, 925], 2027: [206, 609, 808, 915], 2028: [126, 528, 826, 1003], 2029: [213, 616, 816, 922],
  2030: [203, 605, 805, 912], 2031: [123, 624, 824, 1001], 2032: [211, 612, 812, 919], 2033: [131, 601, 801, 908],
  2034: [219, 620, 820, 927], 2035: [208, 610, 810, 916], 2036: [128, 530, 828, 1004],
}
const lunar = (i: 0 | 1 | 2 | 3, days = 0) => (y: number) => (LUNAR[y] ? shifted(y, LUNAR[y][i], days) : null)

type On = (year: number) => MonthDay | null
const FESTIVALS = {
  newYear: () => of(1, 1),
  valentine: () => of(2, 14),
  easter,
  memorial: (y) => nthOf(y, 5, 1, -1),
  independence: () => of(7, 4),
  labor: (y) => nthOf(y, 9, 1, 1),
  halloween: () => of(10, 31),
  veterans: () => of(11, 11),
  thanksgiving: (y) => nthOf(y, 11, 4, 4),
  blackFriday: (y) => shifted(y, nthOf(y, 11, 4, 4), 1),
  christmasEve: () => of(12, 24),
  christmas: () => of(12, 25),
  newYearEve: () => of(12, 31),
  springEve: lunar(0, -1),
  spring: lunar(0),
  lantern: lunar(0, 14),
  // (Of this century.)
  qingming: (y) => of(4, Math.floor((y % 100) * 0.2422 + 4.81) - Math.floor((y % 100) / 4)),
  workers: () => of(5, 1),
  dragonBoat: lunar(1),
  qixi: lunar(2),
  midAutumn: lunar(3),
  national: () => of(10, 1),
} satisfies Record<string, On>
export type Festival = keyof typeof FESTIVALS
export const FESTIVAL_KEYS = Object.keys(FESTIVALS) as Festival[]
/** Those kept there; the rest are of China. */
export const FESTIVALS_THERE: readonly Festival[] = FESTIVAL_KEYS.slice(0, FESTIVAL_KEYS.indexOf('springEve'))

export const festivalOn = (f: Festival, year: number): MonthDay | null => (FESTIVALS[f] as On)(year)
export const isFestival = (f: Festival, { year, month, day }: { year: number; month: number; day: number }) => festivalOn(f, year) === of(month, day)
