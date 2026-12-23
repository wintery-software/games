// The traffic lights: only those there are, by the map (OpenStreetMap, highway=traffic_signals), each pole and its arm
// where the survey from the air has them (USGS 3DEP lidar; NAIP 2024, for the crossings made since), and how they change.

export type SignalLight = 'red' | 'yellow' | 'green'
/** A pole, the end of its arm over the street, and which of the crossing's two ways it is for: its lights look to the left of its arm, at those who come. */
export type Signal = { crossing: number; way: 0 | 1; x: number; z: number; to: readonly [x: number, z: number] }

const at = (crossing: number, way: 0 | 1, x: number, z: number, ...to: [number, number]): Signal => ({ crossing, way, x, z, to })
export const SIGNALS: readonly Signal[] = [
  // El Camino Real and Benton Street.
  at(0, 0, 377.8, 949.4, 375.4, 963.2), at(0, 0, 393.7, 982, 394.4, 966.8), at(0, 1, 412.4, 947.2, 404.6, 943), at(0, 1, 349.6, 988.7, 357.5, 993),
  // Coleman Avenue and West Brokaw Road.
  at(1, 0, 423.4, 419.3, 431.4, 428.1), at(1, 0, 447.4, 443.4, 442.3, 434.7), at(1, 1, 446.1, 404.5, 437.6, 403.7), at(1, 1, 424.4, 457.4, 433.2, 457.3),
  // West Brokaw Road and Wondo Way.
  at(2, 0, 432.8, 571.8, 425.4, 571.3), at(2, 0, 416.2, 590.2, 423.2, 590.4), at(2, 1, 434.6, 589.2, 435, 583), at(2, 1, 414.6, 571.8, 414.4, 578),
  // Coleman Avenue and Champions Way.
  at(3, 0, 692.7, 329.4, 691.9, 341.4), at(3, 0, 719, 358.8, 718.6, 347.4), at(3, 1, 713.6, 329.4, 708.4, 329.8),
  // El Camino Real at Railroad Avenue, and at Bellomy Street: the rest of them stand off the map.
  at(4, 0, 517.8, 984.2, 513.1, 997.8), at(5, 0, 952.8, 1018.3, 952.9, 1023.6),
]

/** Those the land's own small boxes made before (weat_block.py), each by the cell its pole stands in: they had no light in them. */
export const SIGNALS_BEFORE: ReadonlySet<string> = new Set(['445,446', '447,406', '426,417', '424,458', '434,587', '434,574'])

const YELLOW_S = 4
/** All red, for the crossing to clear. */
const CLEAR_S = 2
/** How long each way has green. */
const GREEN_S = [22, 14] as const
const ROUND_S = GREEN_S[0] + GREEN_S[1] + 2 * (YELLOW_S + CLEAR_S)
/** So long after the one before it a crossing begins its round. */
const APART_S = 17

/** What a crossing shows those on one of its ways, at a time (ms, as Date.now): the same for everyone. */
export function lightOf(crossing: number, way: 0 | 1, ms: number): SignalLight {
  const from = way ? GREEN_S[0] + YELLOW_S + CLEAR_S : 0
  const s = (((ms / 1000 - crossing * APART_S - from) % ROUND_S) + ROUND_S) % ROUND_S
  return s < GREEN_S[way] ? 'green' : s < GREEN_S[way] + YELLOW_S ? 'yellow' : 'red'
}

/** How long a traffic light's arm is, and its turn, the arm being its +z. */
export const armOf = ({ x, z, to }: Signal) => ({ long: Math.hypot(to[0] - x, to[1] - z), turn: Math.atan2(to[0] - x, to[1] - z) })
