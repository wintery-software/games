// The whole land seen from straight above, a pixel to a cell: the dev panel's map. As the land began: what players have
// built or dug since is not on it.

import { CHUNK, CHUNKS, cornerOf, inChunk, SIZE, WATER_Y } from './grid'
import { isCar, isMaterial, kindOf, treeOf } from './kinds'
import type { Land } from './land'
import { TONES } from './model'
import { farTone } from './tiles'

const WATER = [47, 134, 168]
const LEAF = [75, 125, 55]
const CAR = [214, 219, 222]
const OTHER = [111, 123, 134]
/** How long it draws at a stretch (ms). */
const DRAW_MS = 6

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

function toneOf(cell: number, y: number): readonly number[] {
  const kind = kindOf(cell)
  if (y < Math.floor(WATER_Y)) return WATER
  if (isCar(kind)) return CAR
  return farTone(cell) ?? (isMaterial(kind) ? rgb(TONES[kind][0]) : OTHER)
}

/** Draws it, a stretch at a time between frames, until `isDone` says no more is wanted; whether all of it was drawn. */
export async function drawMap(land: Land, canvas: HTMLCanvasElement, isDone: () => boolean) {
  canvas.width = canvas.height = SIZE
  const g = canvas.getContext('2d')!
  const image = g.createImageData(CHUNK, CHUNK)
  const trees: [x: number, z: number, r: number][] = []
  let since = performance.now()
  for (let c = 0; c < CHUNKS * CHUNKS; c++) {
    const cells = land.chunk(c)
    const [x0, z0] = cornerOf(c)
    const top = land.topOf(c)
    for (let x = 0; x < CHUNK; x++)
      for (let z = 0; z < CHUNK; z++) {
        let y = top
        let tone: readonly number[] = WATER
        for (; y >= 0; y--) {
          const cell = cells[inChunk(x, y, z)]
          if (!cell) continue
          const kind = kindOf(cell)
          if (kind === 'tree' || kind === 'pine') {
            trees.push([x0 + x + 0.5, z0 + z + 0.5, treeOf(cell).r])
            continue
          }
          tone = toneOf(cell, y)
          break
        }
        image.data.set([...tone, 255], (z * CHUNK + x) * 4)
      }
    g.putImageData(image, x0, z0)
    if (performance.now() - since < DRAW_MS) continue
    await new Promise(requestAnimationFrame)
    if (isDone()) return false
    since = performance.now()
  }
  g.fillStyle = `rgb(${LEAF.join()})`
  for (const [x, z, r] of trees) g.beginPath(), g.arc(x, z, r, 0, Math.PI * 2), g.fill()
  return true
}
