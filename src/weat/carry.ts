// What players made of a land, carried over to another make of the same place: what they put stands as high over the new
// ground as it did over the old, and what they dug out of the ground, or of what is there still, is dug again.

import { isInBase } from './allianceBase'
import { isByCordon } from './cordon'
import type { Kept, Tablet } from './game'
import { CHUNK, CHUNK_CELLS, chunkOf, columnAt, columnOf, cornerOf, Grid, HEIGHT, isLand, packChunk, unpackChunk } from './grid'
import { isMaterial, kindOf } from './kinds'

type Cells = (c: number) => Uint16Array

/** Ground that lies farther than this from where it was (cells) is not the same ground: a building stands there, or did. */
const SHIFT_MOST = 3

/** `kept`, of a world on the land `was`, made to be of the land `is`, whose name is `id`. Of its tablets only those of players: the land's own begin again with it. */
export function carry(kept: Kept, was: Cells, is: Cells, id: string, nobody: string): Kept {
  const [old, now] = [new Grid(was), new Grid(is)]
  // (Its first cell with nothing solid in it.)
  const groundAt = (grid: Grid, x: number, z: number) => {
    let y = 0
    while (y < HEIGHT && isMaterial(kindOf(grid.get(x, y, z)))) y++
    return y
  }
  // (As the ground lies before anything is dug of it: the next cell down of a hole is as far off as its first.)
  const found = new Map<number, number>()
  const shiftAt = (x: number, z: number) => {
    const column = columnOf(x, z)
    const d = found.get(column) ?? groundAt(now, x, z) - groundAt(old, x, z)
    found.set(column, d)
    return Math.abs(d) > SHIFT_MOST ? 0 : d
  }
  const puts = new Map<number, [y: number, cell: number][]>()
  const changed = new Set<number>()
  const set = (x: number, y: number, z: number, cell: number) => {
    if (y < 0 || y >= HEIGHT || !isLand(x, z)) return
    now.set(x, y, z, cell)
    changed.add(chunkOf(x, z))
  }
  for (const [key, value] of Object.entries(kept)) {
    if (!key.startsWith('chunk:')) continue
    const c = +key.slice(6)
    const [x0, z0] = cornerOf(c)
    const [before, after] = [was(c), unpackChunk(value as Uint8Array)]
    for (let i = 0; i < CHUNK_CELLS; i++) {
      if (before[i] === after[i]) continue
      const [x, y, z] = [x0 + Math.floor(i / HEIGHT / CHUNK), i % HEIGHT, z0 + (Math.floor(i / HEIGHT) % CHUNK)]
      // (The combat centre was built on what was there.)
      if ((isInBase(x + 0.5, z + 0.5, 1) || isByCordon(x + 0.5, z + 0.5, 2))) continue
      if (after[i]) {
        const column = columnOf(x, z)
        puts.set(column, [...(puts.get(column) ?? []), [y, after[i]]])
      } else {
        const to = y + shiftAt(x, z)
        if (y < groundAt(old, x, z) ? isMaterial(kindOf(now.get(x, to, z))) : now.get(x, to, z) === before[i]) set(x, to, z, 0)
      }
    }
  }
  // What stands together moves together: by as much as most of the ground under it.
  const shifts = new Map<number, number>()
  for (const first of puts.keys()) {
    if (shifts.has(first)) continue
    const all = [first]
    const seen = new Set(all)
    for (const at of all) {
      const [x, z] = columnAt(at)
      for (const next of [columnOf(x + 1, z), columnOf(x - 1, z), columnOf(x, z + 1), columnOf(x, z - 1)]) if (puts.has(next) && !seen.has(next)) seen.add(next), all.push(next)
    }
    const each = all.map((at) => shiftAt(...columnAt(at))).sort((a, b) => a - b)
    for (const at of all) shifts.set(at, each[each.length >> 1])
  }
  for (const [at, cells] of puts) {
    const [x, z] = columnAt(at)
    for (const [y, cell] of cells) set(x, y + shifts.get(at)!, z, cell)
  }

  const carried: Kept = { meta: { ...(kept.meta as object), land: id } }
  for (const c of changed) carried[`chunk:${c}`] = packChunk(now.chunk(c)!)
  for (const [key, value] of Object.entries(kept)) {
    if (!key.startsWith('tablet:') || (value as Tablet).ownerId === nobody) continue
    const t = structuredClone(value as Tablet)
    const by = shifts.get(columnOf(t.x, t.z)) ?? shiftAt(t.x, t.z)
    t.y += by
    if (t.body) t.body.y += by
    carried[key] = t
  }
  return carried
}
