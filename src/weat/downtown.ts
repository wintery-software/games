// Downtown San José, a square of the world: whoever will not tell where they are comes in at one of its streets, drawn
// by lot. Its plan (public/weat/downtown.png), and what is written on that, are made by scripts/weat-downtown.py.

import plan from './downtown.json'

/** The square, in the world's cells: its corner, and its side. (The same in the script.) */
const CORNER = { x: 4608, z: -256 }
const SIDE = 1024

/** The names on the plan, and places on its streets: shares of its width and height, from its upper left. */
export const PLAN = { ...plan, src: '/weat/downtown.png' } as unknown as { src: string; names: [name: string, x: number, y: number][]; places: [x: number, y: number][] }

/** Which of the roads' places one comes in at there, drawn by lot: its number; null while the world has none there. */
export function wayDowntown(roads: readonly (readonly [number, number])[], rnd = Math.random): number | null {
  const there = roads.flatMap(([x, z], i) => (x >= CORNER.x && z >= CORNER.z && x < CORNER.x + SIDE && z < CORNER.z + SIDE ? [i] : []))
  return there.length ? there[Math.floor(rnd() * there.length)] : null
}
