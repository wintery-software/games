// The zones of the land, by its real streets: how strong the robots of each are (robots.ts `robotOf`), and how the
// zones grow worse as more and more of them are killed there. Where players come in and live the levels stand still; all
// else rises with what everyone has killed in it, to a most, and by and by comes down again.
//
// No one player brings a zone up far. One who is well past its robots counts for nothing there (robots.ts `shareOf`), no one counts
// for more than so many a day, and what has been counted is worth less with every day: the most that one player alone
// can ever hold it at is one level up.
//
// All the numbers of it are here: ZONES, and the constants after it. The page and the server go by the same.

import { numbers } from './numbers'
import { isWithin } from './places'
import type { RobotKind } from './robots'

type Point = readonly [x: number, z: number]
/** `from` and `to`: its robots' levels, as the zone begins. `most`: no robot of it is ever over that; none: its levels stand still. `kinds`: so many times as many of a kind as elsewhere. `at`: where the map tells its levels. */
export type Zone = { name: string; from: number; to: number; most?: number; kinds?: Partial<Record<RobotKind, number>>; at: Point; line: readonly Point[] }

// What they lie between: the streets, each from north or west on.
const DE_LA_CRUZ_NORTH: Point[] = [[-1278, -1024], [-1240, -860], [-1216, -720], [-1198, -699], [-1170, -640], [-1118, -596], [-1051, -567], [-937, -532], [-871, -490], [-828, -440], [-793, -382], [-671, -191], [-625, -158]]
const DE_LA_CRUZ: Point[] = [[-625, -158], [-618, -110], [-311, 369], [-270, 412], [-201, 456]]
const DE_LA_CRUZ_SOUTH: Point[] = [[-201, 456], [-140, 510], [-98, 570], [-60, 640], [-58, 700], [-60, 812]]
const MARTIN: Point[] = [[-625, -158], [-552, -184], [-509, -179], [-463, -154], [-420, -93], [-380, -57], [437, 188], [449, 198]]
const AVIATION: Point[] = [[449, 198], [575, 217], [730, 270], [779, 313], [963, 315], [1003, 293], [1024, 249]]
const COLEMAN: Point[] = [[-201, 456], [-146, 466], [150, 478], [261, 479], [342, 474], [389, 457], [435, 431]]
const COLEMAN_EAST: Point[] = [[435, 431], [528, 378], [586, 354], [645, 343], [708, 343]]
const COLEMAN_END: Point[] = [[708, 343], [1024, 343]]
const BROKAW: Point[] = [[435, 431], [414, 740], [409, 812]]
const CENTRAL: Point[] = [[-1198, -699], [-1254, -668], [-1420, -600], [-1748, -463], [-1865, -406], [-2095, -262], [-2249, -164], [-2325, -112], [-2480, 0]]
const BAYSHORE: Point[] = [[-3072, -570], [-2829, -625], [-2456, -711], [-2210, -779], [-2094, -816], [-1675, -957], [-1480, -1024]]
const SANTA_CLARA: Point[] = [[5231, -256], [5103, -1], [4968, 267], [4923, 353], [4716, 768]]
const FOURTH: Point[] = [[5116, -27], [5216, 23], [5317, 76], [5548, 190], [5632, 233]]
/** The railway, along the first part. */
const RAILWAY_Z = 812
const back = (line: Point[]) => [...line].reverse()

/** The first of them that a place is in is its own. */
export const ZONES = {
  gateway: { name: 'Gateway Crossings', from: 1, to: 2, at: [570, 700], line: [...COLEMAN_EAST, [708, RAILWAY_Z], ...back(BROKAW)] },
  saintJames: { name: 'St. James Park', from: 1, to: 2, at: [4800, 130], line: [[4608, -256], ...SANTA_CLARA, [4608, 768]] },
  crossroads: { name: 'Coleman Crossroads', from: 2, to: 4, most: 8, at: [250, 600], line: [...COLEMAN, ...BROKAW, ...back(DE_LA_CRUZ_SOUTH)] },
  highline: { name: 'Coleman Highline', from: 3, to: 5, most: 9, at: [870, 640], line: [...COLEMAN_END, [1024, RAILWAY_Z], [708, RAILWAY_Z]] },
  plaza: { name: 'Plaza de San José', from: 3, to: 5, most: 9, at: [5230, 480], line: [...FOURTH, [5632, 768], [4716, 768], [4923, 353], [4968, 267], [5103, -1]] },
  martin: { name: 'Martin Avenue', from: 4, to: 6, most: 10, at: [-40, 230], line: [...MARTIN, ...AVIATION, ...back(COLEMAN_END), ...back(COLEMAN_EAST), ...back(COLEMAN), ...back(DE_LA_CRUZ)] },
  police: { name: 'Santa Clara Police Department', from: 8, to: 10, most: 14, kinds: { riot: 4 }, at: [250, 895], line: [[118, 846], [402, 846], [402, 952], [118, 952]] },
  station: { name: 'Santa Clara Station', from: 4, to: 6, most: 10, at: [720, 930], line: [[-60, RAILWAY_Z], [1024, RAILWAY_Z], [1024, 1024], [-103, 1024], [-77, 899]] },
  reed: { name: 'Reed Street', from: 5, to: 7, most: 12, at: [-590, 480], line: [[-1024, 108], [-940, 42], ...DE_LA_CRUZ, ...DE_LA_CRUZ_SOUTH, [-77, 899], [-103, 1024], [-1024, 1024]] },
  university: { name: 'San José State University', from: 6, to: 8, most: 12, at: [5400, -90], line: [[5231, -256], [5632, -256], ...back(FOURTH), [5103, -1]] },
  airport: { name: 'San José Mineta International Airport', from: 9, to: 12, most: 16, at: [-300, -560], line: [...DE_LA_CRUZ_NORTH, ...MARTIN, ...AVIATION, [1024, 0], [0, 0], [0, -1024]] },
  central: { name: 'Central Expressway', from: 8, to: 11, most: 15, at: [-1330, -330], line: [...CENTRAL, [-1024, 0], [-1024, 108], [-940, 42], ...back(DE_LA_CRUZ_NORTH.slice(3))] },
  duane: { name: 'Duane Avenue', from: 11, to: 14, most: 18, at: [-2330, -470], line: [...DE_LA_CRUZ_NORTH.slice(0, 4), ...CENTRAL, [-3072, 0], ...BAYSHORE] },
  bayshore: { name: 'Bayshore Freeway', from: 13, to: 16, most: 20, at: [-2560, -860], line: [...BAYSHORE, [-3072, -1024]] },
} satisfies Record<string, Zone>

export type ZoneId = keyof typeof ZONES
export const ZONE_IDS = Object.keys(ZONES) as ZoneId[]
export const zoneOf = (id: ZoneId): Zone => ZONES[id]
/** Whether its levels stand still: a zone to begin in, and to live in. */
export const isSteady = (id: ZoneId) => zoneOf(id).most === undefined

const lines = new Map(ZONE_IDS.map((id) => [id, ZONES[id].line.flat() as number[]]))
/** The zone a place on the land is in; null: it is off the land. */
export const zoneAt = (x: number, z: number): ZoneId | null => ZONE_IDS.find((id) => isWithin(lines.get(id)!, x, z)) ?? null

/** So many levels each zone is up; one that is not is not among them. */
export type Rises = Partial<Record<ZoneId, number>>
/** Its robots' levels now. */
export function levelsOf(id: ZoneId, rises: Rises): { from: number; to: number } {
  const { from, to } = zoneOf(id)
  const up = rises[id] ?? 0
  return { from: from + up, to: to + up }
}
/** So many levels over one's own, a robot is told in the colour of danger. */
const HARD_GAP = 5
export const isHard = (level: number, own: number) => level >= own + HARD_GAP
export const levelIn = (id: ZoneId, rises: Rises, rnd: () => number) => {
  const { from, to } = levelsOf(id, rises)
  return from + Math.floor(rnd() * (to - from + 1))
}

// ── How they rise ──

/**
 * The first level up takes `first` killed, and each after that `more` more. One player's count in one zone for no more than
 * `dailyMost` a day. After so many days what was counted is worth half. At its most a zone holds so much `over` what
 * that takes, and no more: it begins to come down as soon as no one is at it.
 */
export const RISING = numbers('zones', { first: 100, more: 50, dailyMost: 50, halfDays: 3, over: 25 }, { first: [1, 5000, 'whole'], more: [0, 5000, 'whole'], dailyMost: [1, 5000, 'whole'], halfDays: [0.1, 60], over: [0, 5000, 'whole'] })
/** A new day begins at midnight there, winter's time. */
const DAY_MS = 24 * 3600_000
const MIDNIGHT_MS = 8 * 3600_000
const dayOf = (now: number) => Math.floor((now - MIDNIGHT_MS) / DAY_MS)

/** What is left, after so long (ms), of what was counted. */
export const leftOf = (ms: number) => 0.5 ** (Math.max(0, ms) / (RISING.halfDays * DAY_MS))
/** So many killed bring a zone up so far. */
export const killsFor = (up: number) => (up * (2 * RISING.first + RISING.more * (up - 1))) / 2
const upMost = (id: ZoneId) => (zoneOf(id).most ?? zoneOf(id).to) - zoneOf(id).to
export function upFor(kills: number, most: number) {
  let up = 0
  while (up < most && kills >= killsFor(up + 1)) up++
  return up
}

/** What is kept of one zone: how many count, as of when; and how many each player has had counted that day. */
export type ZoneKept = { kills: number; at: number; day: number; by: Record<string, number> }
export type ZonesKept = Partial<Record<ZoneId, ZoneKept>>

/** How far each zone is up, on the server. */
export class ZoneRises {
  /** As it was last told. */
  now: Rises = {}

  constructor(
    private kept: ZonesKept,
    /** The time on the earth (ms); `keep`: it is to be kept; `tell`: some zone is at another level. */
    private host: { now: () => number; keep: () => void; tell: (rises: Rises) => void },
  ) {
    this.now = this.asOf(host.now())
  }

  save = () => this.kept
  private killsOf(id: ZoneId, now: number) {
    const k = this.kept[id]
    return k ? k.kills * leftOf(now - k.at) : 0
  }
  private asOf(now: number): Rises {
    return Object.fromEntries(ZONE_IDS.flatMap((id) => { const up = upFor(this.killsOf(id, now), upMost(id)); return up ? [[id, up]] : [] }))
  }
  /** One of its robots is killed, by a player it counts for. */
  count(id: ZoneId, by: string) {
    if (isSteady(id)) return
    const now = this.host.now()
    const day = dayOf(now)
    const was = this.kept[id]
    const counted = was?.day === day ? was.by : {}
    if ((counted[by] ?? 0) >= RISING.dailyMost) return
    this.kept[id] = { kills: Math.min(killsFor(upMost(id)) + RISING.over, this.killsOf(id, now) + 1), at: now, day, by: { ...counted, [by]: (counted[by] ?? 0) + 1 } }
    this.host.keep()
    this.turn()
  }
  /** Tells of it once some zone has gone up, or come down with time. */
  turn() {
    const is = this.asOf(this.host.now())
    if (ZONE_IDS.every((id) => is[id] === this.now[id])) return
    this.now = is
    this.host.tell(is)
  }
}
