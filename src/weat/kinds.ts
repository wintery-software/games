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

/** What grows: each is one cell to the world, however tall it stands. What it gives when cut. */
export const GROWTHS = {
  tree: { id: 50, name: '树', hits: 3, gives: { wood: 4 }, tough: 2 },
  pine: { id: 51, name: '松树', hits: 3, gives: { wood: 4 }, tough: 2 },
  bush: { id: 52, name: '灌木', hits: 1, gives: { straw: 1 }, tough: 1 },
  wheat: { id: 53, name: '麦子', hits: 1, gives: { straw: 2 }, tough: 1 },
} as const satisfies Record<string, { id: number; name: string; hits: number; gives: Partial<Record<Material, number>>; tough: number }>
export type Growth = keyof typeof GROWTHS

export type Kind = Material | Part | Growth
/** A bag: how many of each material. */
export type Bag = Partial<Record<Material, number>>

const BY_ID: (Kind | undefined)[] = []
for (const [k, v] of [...Object.entries(MATERIALS), ...Object.entries(PARTS), ...Object.entries(GROWTHS)]) BY_ID[v.id] = k as Kind

/** Which way a thing faces: 0 +z (to the lower left of the picture), 1 +x (lower right), 2 -z, 3 -x. */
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
export const isShape = (k: unknown): k is Shape => isKeyOf(SHAPES, k)

export const AIR = 0
/** Dirt as the land has it: under grass, and ploughed. (Its facing says which; dug up and put down again, it is bare.) */
export const GRASS = 1 | (1 << 9)
export const SOIL = 1 | (2 << 9)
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
  return id > 0 && id < 11 && id !== 7 && (cell >> 6 & 7) === 0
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
