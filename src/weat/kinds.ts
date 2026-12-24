// What the world is made of. Every cell of it holds one number: what is in it (a material or a part, `kindOf`), the
// shape a material is cut to (`shapeOf`), and which way it faces (`facingOf`). 0 is air.

/** The materials, by the name code calls them: hits to dig one out, and how well it stands a blast (0 to 10). */
export const MATERIALS = {
  dirt: { id: 1, name: '土', hits: 1, tough: 2 },
  sand: { id: 2, name: '沙', hits: 1, tough: 1 },
  stone: { id: 3, name: '石', hits: 3, tough: 6 },
  wood: { id: 4, name: '木', hits: 2, tough: 3 },
  straw: { id: 5, name: '茅草', hits: 1, tough: 1 },
  brick: { id: 6, name: '砖', hits: 3, tough: 6 },
  glass: { id: 7, name: '玻璃', hits: 1, tough: 1 },
  iron: { id: 8, name: '铁皮', hits: 3, tough: 6 },
  steel: { id: 9, name: '钢', hits: 5, tough: 8 },
  alloy: { id: 10, name: '古代合金', hits: 8, tough: 9.5 },
  crystal: { id: 11, name: '晶体', hits: 3, tough: 4 },
  asphalt: { id: 12, name: '沥青', hits: 3, tough: 5 },
  concrete: { id: 13, name: '混凝土', hits: 4, tough: 7 },
  gravel: { id: 14, name: '碎石', hits: 1, tough: 2 },
  plaster: { id: 15, name: '灰泥墙', hits: 2, tough: 4 },
  panel: { id: 16, name: '金属板', hits: 3, tough: 6 },
  tile: { id: 17, name: '屋瓦', hits: 2, tough: 4 },
  window: { id: 18, name: '窗', hits: 1, tough: 1 },
} as const
export type Material = keyof typeof MATERIALS
export const MATERIAL_KEYS = Object.keys(MATERIALS) as Material[]

/** The shapes a material is cut to. */
export const SHAPES = {
  block: { id: 0, name: '整块' },
  slab: { id: 1, name: '半块' },
  pillar: { id: 2, name: '柱子' },
  wall: { id: 3, name: '薄墙' },
  roof: { id: 4, name: '屋顶' },
} as const
export type Shape = keyof typeof SHAPES
export const SHAPE_KEYS = Object.keys(SHAPES) as Shape[]

/** The parts: what each costs to make, and its own numbers. A code stone is one too. */
export const PARTS = {
  leg: { id: 32, name: '机械腿', cost: { iron: 2 }, tough: 5 },
  wheel: { id: 33, name: '轮子', cost: { iron: 1, wood: 1 }, tough: 4 },
  propeller: { id: 34, name: '螺旋桨', cost: { iron: 2 }, tough: 4 },
  eye: { id: 35, name: '眼睛', cost: { iron: 1, crystal: 1 }, tough: 3 },
  horn: { id: 36, name: '喇叭', cost: { iron: 1 }, tough: 3 },
  cannon: { id: 37, name: '炮', cost: { iron: 4 }, tough: 6 },
  claw: { id: 38, name: '抓手', cost: { iron: 2 }, tough: 4 },
  battery: { id: 39, name: '电池', cost: { iron: 2, crystal: 1 }, tough: 4 },
  solar: { id: 40, name: '太阳能板', cost: { iron: 1, glass: 1 }, tough: 2 },
  lamp: { id: 41, name: '灯', cost: { iron: 1, glass: 1 }, tough: 2 },
  powder: { id: 42, name: '火药桶', cost: { wood: 2, sand: 1 }, tough: 1 },
  tablet: { id: 43, name: '代码碑', cost: { stone: 2, crystal: 1 }, tough: 8 },
} as const satisfies Record<string, { id: number; name: string; cost: Partial<Record<Material, number>>; tough: number }>
export type Part = keyof typeof PARTS
export const PART_KEYS = Object.keys(PARTS) as Part[]

/** What stands on the land and is not built: each is one cell to the world, however tall it stands. What it gives when cut. */
export const GROWTHS = {
  tree: { id: 50, name: '树', hits: 3, gives: { wood: 4 }, tough: 2 },
  pine: { id: 51, name: '松树', hits: 3, gives: { wood: 4 }, tough: 2 },
  bush: { id: 52, name: '灌木', hits: 1, gives: { straw: 1 }, tough: 1 },
  wheat: { id: 53, name: '麦子', hits: 1, gives: { straw: 2 }, tough: 1 },
  /** A parked car: drawn from its middle; the cells round that are `carBody`, and all of it goes at once. */
  car: { id: 54, name: '汽车', hits: 5, gives: { iron: 6, glass: 2 }, tough: 5 },
  carBody: { id: 55, name: '汽车', hits: 5, gives: { iron: 6, glass: 2 }, tough: 5 },
  palm: { id: 56, name: '棕榈', hits: 3, gives: { wood: 4 }, tough: 2 },
  /** A plane at the airfield (planes.ts): drawn from its middle; what else of it is over a cell is `planeBody`. Nothing takes one apart. */
  plane: { id: 57, name: '飞机', hits: Infinity, gives: {}, tough: Infinity },
  planeBody: { id: 58, name: '飞机', hits: Infinity, gives: {}, tough: Infinity },
} as const satisfies Record<string, { id: number; name: string; hits: number; gives: Partial<Record<Material, number>>; tough: number }>
export type Growth = keyof typeof GROWTHS

export type Kind = Material | Part | Growth
/** A bag: how many of each material. */
export type Bag = Partial<Record<Material, number>>

const BY_ID: (Kind | undefined)[] = []
for (const [k, v] of [...Object.entries(MATERIALS), ...Object.entries(PARTS), ...Object.entries(GROWTHS)]) BY_ID[v.id] = k as Kind

/** Which way a thing faces (a whole block of the land's own faces no way: it says which of a material's looks it has): 0 +z (to the lower left of the picture), 1 +x (lower right), 2 -z, 3 -x. */
export type Facing = 0 | 1 | 2 | 3
export const FACINGS: readonly [number, number][] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
]

const isKeyOf = <T extends object>(o: T, k: unknown): k is keyof T => typeof k === 'string' && Object.hasOwn(o, k)
export const isMaterial = (k: unknown): k is Material => isKeyOf(MATERIALS, k)
export const isPart = (k: unknown): k is Part => isKeyOf(PARTS, k)
export const isGrowth = (k: unknown): k is Growth => isKeyOf(GROWTHS, k)
/** What stands on a trunk, its crown over it. */
export const isTree = (k: unknown) => k === 'tree' || k === 'pine' || k === 'palm'
/** What grows, of those. */
export const isPlant = (k: unknown) => isGrowth(k) && !isCar(k) && !isPlane(k)
/** A parked car, any cell of it. */
export const isCar = (k: unknown) => k === 'car' || k === 'carBody'
/** A plane, any cell of it. */
export const isPlane = (k: unknown) => k === 'plane' || k === 'planeBody'
/** The same of a cell. */
export const isPlaneCell = (cell: number) => (cell & 63) === GROWTHS.plane.id || (cell & 63) === GROWTHS.planeBody.id
export const isShape = (k: unknown): k is Shape => isKeyOf(SHAPES, k)

export const AIR = 0
/** Dirt as the land has it: under grass, ploughed, and under grass gone dry. (Its facing says which; dug up and put down again, it is bare.) */
export const GRASS = 1 | (1 << 9)
export const SOIL = 1 | (2 << 9)
export const DRY_GRASS = 1 | (3 << 9)
export const isGrass = (cell: number) => plainOf(cell) === GRASS || plainOf(cell) === DRY_GRASS
/**
 * What the land's own things have besides, in the bits a player's never use: how tall a tree stands and how wide its
 * crown is (m; 0: a small one), and which way a car or a plane faces, or where from a `carBody` the car's middle is.
 */
export const treeOf = (cell: number) => ({ h: cell >> 11, r: 0.8 + ((cell >> 6) & 7) * 0.8 })
/** A trunk's radius at its foot (m), of a tree `h` high. */
export const trunkOf = (kind: 'tree' | 'pine' | 'palm', h: number) => (kind === 'palm' ? 0.21 : kind === 'pine' ? (0.08 + h * 0.013) * 1.3 : Math.min(0.42, 0.07 + h * 0.025))
/** Which of its looks a tree has: 0, an old one's thick crown; 1, a young street tree's, light and open. */
export const growthOf = (cell: number) => (cell >> 9) & 3
/** The colour a whole block of the land's own is in, where it is drawn finer (fine.ts): its place among the land's tones; 0, none, as of all a player puts down. */
export const toneOf = (cell: number) => cell >> 11
/** The same block without it. */
export const plainOf = (cell: number) => cell & 0x7ff
export const headingOf = (cell: number) => ((cell >> 11) * Math.PI) / 16
export const lookOf = (cell: number) => (cell >> 6) & 31
export const middleOf = (cell: number): [dx: number, dz: number] => ((cell & 63) === GROWTHS.carBody.id ? [((cell >> 6) & 7) - 3, ((cell >> 9) & 7) - 3] : [0, 0])
/** A car's own reach from its middle (cells). */
export const CAR_R = 3

/** A cell's number, of what is in it. */
export const cellOf = (kind: Kind, shape: Shape = 'block', facing: Facing = 0) => {
  const id = isMaterial(kind) ? MATERIALS[kind].id : isPart(kind) ? PARTS[kind].id : GROWTHS[kind].id
  return id | (SHAPES[shape].id << 6) | (facing << 9)
}
export const kindOf = (cell: number): Kind | null => BY_ID[cell & 63] ?? null
export const shapeOf = (cell: number): Shape => SHAPE_KEYS[(cell >> 6) & 7] ?? 'block'
export const facingOf = (cell: number) => ((cell >> 9) & 3) as Facing
/** Whether a number is one a cell may hold (from a player or from a script: nothing else may be written). */
export const isCell = (cell: unknown): cell is number => typeof cell === 'number' && Number.isInteger(cell) && cell > 0 && cell < 1 << 11 && !!kindOf(cell) && ((cell >> 6) & 7) < SHAPE_KEYS.length

export const nameOf = (kind: Kind) => (isMaterial(kind) ? MATERIALS[kind].name : isPart(kind) ? PARTS[kind].name : GROWTHS[kind].name)
/** The same of a cell: dirt by what is on it. */
export const cellName = (cell: number) => (isGrass(cell) ? '草地' : plainOf(cell) === SOIL ? '耕地' : nameOf(kindOf(cell)!))
/** What it takes to put one down. */
export const costOf = (kind: Kind): Bag => (isMaterial(kind) ? { [kind]: 1 } : isPart(kind) ? PARTS[kind].cost : {})
/** What digging one out gives. */
export const givesOf = (kind: Kind): Bag => (isGrowth(kind) ? GROWTHS[kind].gives : costOf(kind))
export const hitsOf = (kind: Kind) => (isMaterial(kind) ? MATERIALS[kind].hits : isGrowth(kind) ? GROWTHS[kind].hits : 2)
export const toughOf = (kind: Kind) => (isMaterial(kind) ? MATERIALS[kind].tough : isPart(kind) ? PARTS[kind].tough : GROWTHS[kind].tough)

/** How high in its cell a thing stands, to walk on: 0, walked through; a slab, half; the rest, all of it. */
export function heightOf(cell: number) {
  if (!cell) return 0
  const kind = kindOf(cell)
  if (kind === 'wheat' || kind === 'bush') return 0
  if (isMaterial(kind) && shapeOf(cell) === 'slab') return 0.5
  return 1
}
/** A whole cube, which hides what is behind it. (Glass and crystals are seen through or round.) */
export const isCube = (cell: number) => {
  const id = cell & 63
  return id > 0 && id < 19 && id !== 7 && id !== 11 && ((cell >> 6) & 7) === 0
}

/** Half a cube of what the ground, or a wall, is made of: drawn as the cubes are. */
export const isTiledSlab = (cell: number) => {
  const id = cell & 63
  return ((cell >> 6) & 7) === 1 && (id === 1 || id === 2 || (id > 11 && id < 19))
}

/** What stands on what is under it, and is not one piece with what is beside it: on half a cube, it stands half a cube lower. */
const isStood = (cell: number) => {
  const kind = kindOf(cell)
  if (!kind) return false
  if (!isMaterial(kind)) return true
  const shape = shapeOf(cell)
  return shape === 'pillar' || shape === 'wall' || (shape === 'block' && kind === 'crystal')
}
/** How much lower than its cell a thing is drawn: `below`: the cell so many under it. */
export function sinkOf(cell: number, below: (down: number) => number) {
  if (!isStood(cell)) return 0
  let down = 1
  while (isStood(below(down))) down++
  return heightOf(below(down)) === 0.5 ? 0.5 : 0
}

/** Adds `more` to a bag, `times` over (less than 0: takes it). */
export function addTo(bag: Bag, more: Bag, times = 1) {
  for (const [k, n] of Object.entries(more) as [Material, number][]) {
    const now = (bag[k] ?? 0) + n * times
    if (now > 0) bag[k] = now
    else delete bag[k]
  }
}
/** What `bag` lacks of `cost`: null when it has it all. */
export function lackOf(bag: Bag, cost: Bag): Bag | null {
  const lack: Bag = {}
  for (const [k, n] of Object.entries(cost) as [Material, number][]) if ((bag[k] ?? 0) < n) lack[k] = n - (bag[k] ?? 0)
  return Object.keys(lack).length ? lack : null
}
/** How many of a thing `bag` has, or has the makings of. */
export const countOf = (bag: Bag, kind: Kind) => Math.min(...(Object.entries(costOf(kind)) as [Material, number][]).map(([k, n]) => Math.floor((bag[k] ?? 0) / n)))
/** 铁皮 6、木 2 */
export const bagText = (bag: Bag) => (Object.entries(bag) as [Material, number][]).map(([k, n]) => `${MATERIALS[k].name} ${n}`).join('、')
