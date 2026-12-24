// The zones of the land, by its real streets: how strong the robots of each are (robots.ts `robotOf`), and how the
// zones grow worse as more and more of them are killed there. Where players come in and live the levels stand still; all
// else rises with what everyone has killed in it, to a most, and by and by comes down again.
//
// No one player brings a zone up far. One who is well past its robots counts for nothing there (robots.ts `shareOf`), no one counts
// for more than so many a day, and what has been counted is worth less with every day: the most that one player alone
// can ever hold it at is one level up.
//
// All the numbers of it are here: ZONES, and the constants after it. The page and the server go by the same.

import { isLand } from './grid'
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
  // The rest of the city: between its great roads, too, their lines drawn from the map's own (OpenStreetMap), to 8 m.
  saratoga: { name: 'Saratoga Avenue', from: 6, to: 8, most: 12, at: [457, 3471], line: [[-312, 1024], [-280, 1160], [-272, 1160], [272, 1528], [-112, 2136], [-272, 2368], [-280, 2568], [-336, 2640], [-624, 2848], [-752, 2976], [-952, 3248], [-1104, 3488], [-1208, 3608], [-1208, 3616], [-1200, 3616], [-1200, 3624], [-784, 3960], [-576, 4256], [-400, 4552], [-224, 4680], [64, 4752], [248, 4968], [248, 4976], [752, 4640], [1088, 4448], [1224, 4336], [1528, 4152], [1808, 3960], [1976, 3880], [1984, 3832], [1648, 3344], [1568, 3112], [1568, 2936], [1648, 2648], [1816, 1856], [1928, 1440], [1920, 1320], [1592, 1024]] },
  scott: { name: 'Scott Boulevard', from: 7, to: 9, most: 13, at: [-1614, 1449], line: [[-2856, 0], [-2928, 256], [-2928, 272], [-2792, 488], [-2680, 608], [-2400, 1000], [-2344, 1176], [-2352, 1560], [-2320, 1688], [-2104, 2040], [-1824, 2448], [-1824, 2464], [-1144, 2040], [-672, 1728], [-568, 1600], [-288, 1160], [-280, 1160], [-312, 1024], [-1024, 1024], [-1024, 0]] },
  benton: { name: 'Benton Street', from: 7, to: 9, most: 13, at: [-1111, 2623], line: [[-288, 1160], [-568, 1600], [-672, 1728], [-1144, 2040], [-1824, 2464], [-1824, 2472], [-1816, 2472], [-1456, 3024], [-1408, 3160], [-1368, 3464], [-1208, 3600], [-1208, 3608], [-1104, 3488], [-952, 3248], [-752, 2976], [-624, 2848], [-336, 2640], [-280, 2568], [-272, 2368], [-112, 2136], [272, 1528], [-272, 1160]] },
  winchester: { name: 'Winchester Boulevard', from: 9, to: 11, most: 15, at: [1576, 4664], line: [[1592, 1024], [1920, 1320], [1928, 1440], [1816, 1856], [1648, 2648], [1568, 2936], [1568, 3112], [1648, 3344], [1984, 3832], [1976, 3880], [1808, 3960], [1528, 4152], [1224, 4336], [1088, 4448], [752, 4640], [248, 4976], [248, 4992], [224, 5120], [2048, 5120], [2048, 1024]] },
  kiely: { name: 'Kiely Boulevard', from: 9, to: 11, most: 15, at: [-2584, 3908], line: [[-1848, 2472], [-2032, 2608], [-2664, 2992], [-2992, 3216], [-3416, 3472], [-3664, 3648], [-3904, 3792], [-3904, 3800], [-3896, 3800], [-3816, 3920], [-3568, 4208], [-3352, 4560], [-3064, 4976], [-2992, 5112], [-2968, 5112], [-2464, 4776], [-2144, 4584], [-1896, 4408], [-1712, 4304], [-1440, 3952], [-1320, 3760], [-1200, 3632], [-1200, 3616], [-1208, 3616], [-1208, 3600], [-1368, 3464], [-1408, 3160], [-1456, 3024], [-1816, 2472]] },
  bowers: { name: 'Bowers Avenue', from: 9, to: 12, most: 16, at: [-3541, 1973], line: [[-5368, 1392], [-5368, 1424], [-5216, 1640], [-5144, 1824], [-4912, 2216], [-4760, 2392], [-4384, 2944], [-3904, 3776], [-3904, 3792], [-3664, 3648], [-3416, 3472], [-2992, 3216], [-2664, 2992], [-2032, 2608], [-1848, 2472], [-1824, 2472], [-1824, 2448], [-2104, 2040], [-2320, 1688], [-2352, 1560], [-2344, 1176], [-2400, 1000], [-2680, 608], [-2792, 488], [-2928, 272], [-2928, 264], [-3336, 528], [-3664, 720], [-4048, 680], [-4256, 680], [-4544, 856], [-4888, 1096]] },
  pruneridge: { name: 'Pruneridge Avenue', from: 10, to: 12, most: 16, at: [-1456, 5106], line: [[-1200, 3624], [-1200, 3632], [-1320, 3760], [-1440, 3952], [-1712, 4304], [-1896, 4408], [-2144, 4584], [-2464, 4776], [-2968, 5112], [-2984, 5112], [-2984, 5128], [-2584, 5704], [-2352, 6088], [-2264, 6320], [-2096, 6512], [-1984, 6416], [-1656, 6216], [-1408, 6040], [-936, 5752], [-320, 5336], [0, 5144], [0, 5120], [224, 5120], [248, 4992], [248, 4968], [64, 4752], [-224, 4680], [-400, 4552], [-576, 4256], [-784, 3960]] },
  lawrence: { name: 'Lawrence Expressway', from: 12, to: 14, most: 18, at: [-4613, 3580], line: [[-5384, 1400], [-5768, 1656], [-6024, 1960], [-6144, 2032], [-6144, 2048], [-5120, 2048], [-5120, 4096], [-4336, 4096], [-3920, 3800], [-3904, 3800], [-3904, 3776], [-4384, 2944], [-4760, 2392], [-4912, 2216], [-5144, 1824], [-5216, 1640], [-5368, 1424], [-5368, 1400]] },
  lochinvar: { name: 'Lochinvar Avenue', from: 12, to: 14, most: 18, at: [-3628, 4975], line: [[-3920, 3800], [-4336, 4096], [-4096, 4096], [-4096, 5832], [-3720, 5584], [-3480, 5448], [-3296, 5312], [-2984, 5120], [-2984, 5112], [-2992, 5112], [-3064, 4976], [-3352, 4560], [-3568, 4208], [-3816, 3920], [-3896, 3800]] },
  oakmead: { name: 'Oakmead Parkway', from: 12, to: 15, most: 19, at: [-5181, 556], line: [[-3296, -520], [-4360, -272], [-4416, -280], [-4440, -280], [-4504, -240], [-4792, -184], [-5560, 8], [-5864, 64], [-6144, 144], [-6144, 224], [-5952, 472], [-5776, 776], [-5584, 1048], [-5376, 1400], [-5368, 1400], [-5368, 1392], [-4888, 1096], [-4544, 856], [-4256, 680], [-4048, 680], [-3664, 720], [-3336, 528], [-2928, 264], [-2928, 256], [-2856, 0], [-3072, 0], [-3072, -432], [-3232, -520]] },
  montague: { name: 'Montague Expressway', from: 13, to: 16, most: 20, at: [-2899, -1287], line: [[-3016, -1648], [-3280, -1144], [-3304, -848], [-3240, -520], [-3232, -520], [-3072, -432], [-3072, -1024], [-2040, -1024], [-2184, -1208], [-2416, -1304], [-2696, -1480], [-3000, -1648]] },
  arques: { name: 'Arques Avenue', from: 13, to: 16, most: 20, at: [-5816, 1298], line: [[-6144, 224], [-6144, 2032], [-6024, 1960], [-5768, 1656], [-5384, 1400], [-5376, 1400], [-5584, 1048], [-5776, 776], [-5952, 472]] },
  stevensCreek: { name: 'Stevens Creek Boulevard', from: 13, to: 16, most: 20, at: [-3232, 6304], line: [[-4096, 5832], [-4096, 7168], [-1024, 7168], [-1024, 6144], [0, 6144], [0, 5144], [-320, 5336], [-936, 5752], [-1408, 6040], [-1656, 6216], [-1984, 6416], [-2096, 6512], [-2264, 6320], [-2352, 6088], [-2584, 5704], [-2984, 5128], [-2984, 5120], [-3296, 5312], [-3480, 5448], [-3720, 5584]] },
  trimble: { name: 'Trimble Road', from: 14, to: 17, most: 20, at: [-1872, -2032], line: [[-3008, -1648], [-3000, -1648], [-2696, -1480], [-2416, -1304], [-2184, -1208], [-2040, -1024], [-1024, -1024], [-1024, -3072], [-2048, -3072], [-2048, -3328], [-2232, -3072], [-2600, -2448], [-2816, -1992]] },
  agnew: { name: 'Agnew Road', from: 14, to: 17, most: 20, at: [-4069, -1317], line: [[-4888, -2696], [-4896, -2696], [-5184, -2168], [-5320, -2024], [-5536, -1872], [-5536, -1848], [-5392, -1632], [-5224, -1312], [-5128, -1176], [-4952, -1000], [-4744, -856], [-4608, -712], [-4504, -544], [-4432, -280], [-4416, -280], [-4360, -272], [-3296, -520], [-3240, -520], [-3304, -848], [-3280, -1144], [-3016, -1648], [-3032, -1648], [-3184, -1752], [-3456, -1888], [-3784, -2088], [-4328, -2376], [-4400, -2432]] },
  tasman: { name: 'Tasman Drive', from: 15, to: 18, most: 20, at: [-3448, -3072], line: [[-6144, -3288], [-6056, -3408], [-5936, -3352], [-5784, -3192], [-5520, -3056], [-4904, -2696], [-4888, -2696], [-4400, -2432], [-4328, -2376], [-3784, -2088], [-3456, -1888], [-3184, -1752], [-3032, -1648], [-3008, -1648], [-2816, -1992], [-2600, -2448], [-2232, -3072], [-2048, -3328], [-2048, -4096], [-6144, -4096]] },
  missionCollege: { name: 'Mission College Boulevard', from: 15, to: 18, most: 20, at: [-5506, -660], line: [[-5560, -1864], [-5736, -1736], [-6056, -1576], [-6384, -1368], [-6648, -1160], [-6864, -1024], [-6144, -1024], [-6144, 144], [-5864, 64], [-5560, 8], [-4792, -184], [-4504, -240], [-4440, -280], [-4432, -280], [-4504, -544], [-4608, -712], [-4744, -856], [-4952, -1000], [-5128, -1176], [-5224, -1312], [-5392, -1632], [-5536, -1848], [-5536, -1864]] },
  greatAmerica: { name: 'Great America Parkway', from: 16, to: 19, most: 20, at: [-5463, -2515], line: [[-6144, -3288], [-6144, -3072], [-6272, -3072], [-5904, -2424], [-5784, -2256], [-5552, -1864], [-5536, -1864], [-5536, -1872], [-5320, -2024], [-5184, -2168], [-4896, -2696], [-4904, -2696], [-5520, -3056], [-5784, -3192], [-5936, -3352], [-6056, -3408]] },
  patrickHenry: { name: 'Patrick Henry Drive', from: 16, to: 19, most: 20, at: [-6496, -2104], line: [[-6864, -1024], [-6648, -1160], [-6384, -1368], [-6056, -1576], [-5736, -1736], [-5560, -1864], [-5552, -1864], [-5784, -2256], [-5904, -2424], [-6272, -3072], [-7168, -3072], [-7168, -1024]] },
} satisfies Record<string, Zone>

export type ZoneId = keyof typeof ZONES
/** Those whose land is there (LAND_PARTS): a part of the city that is still to be made has its zones told already. */
export const ZONE_IDS = (Object.keys(ZONES) as ZoneId[]).filter((id) => isLand(ZONES[id].at[0], ZONES[id].at[1]))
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
